import { Hono } from "hono";
import { isValidInviteCode, normalizeInviteCode } from "../../shared/invite";
import { isValidEmail, isValidOtpFormat, NAME_MAX, normalizeEmail, normalizeName } from "../../shared/validation";
import type { AppEnv } from "../env";
import { OTP_MAX_ATTEMPTS } from "../lib/config";
import { hashOtp, timingSafeEqual } from "../lib/crypto";
import { clientIp, fail, readJson, str } from "../lib/http";
import { checkInvite, INVITE_MESSAGES } from "../lib/invites";
import { checkOtpQuota, issueOtp, type OtpRow } from "../lib/otp";
import { clearSessionCookie, createSession } from "../lib/session";
import { findUserByEmail, isAdminEmail, toSessionUser, type UserRow } from "../lib/users";

export const auth = new Hono<AppEnv>();

const GENERIC_LOGIN_MESSAGE = "Jika email terdaftar, kode telah dikirim.";

async function burstLimit(rl: RateLimit, key: string): Promise<boolean> {
  try {
    return (await rl.limit({ key })).success;
  } catch {
    return true; // binding tidak tersedia → jangan blokir pengguna
  }
}

/** POST /api/auth/register/request — { code, name, email } → kirim OTP registrasi (§3.2). */
auth.post("/register/request", async (c) => {
  const body = await readJson(c);
  const code = normalizeInviteCode(str(body?.code));
  const name = normalizeName(str(body?.name));
  const email = normalizeEmail(str(body?.email));
  if (!name) return fail(c, 400, "invalid_name", "Nama wajib diisi.");
  if (name.length > NAME_MAX) return fail(c, 400, "invalid_name", `Nama maksimal ${NAME_MAX} karakter.`);
  if (!isValidEmail(email)) return fail(c, 400, "invalid_email", "Format email tidak valid.");
  if (!isValidInviteCode(code)) return fail(c, 400, "invite_invalid", INVITE_MESSAGES.not_found, { reason: "not_found" });

  const ip = clientIp(c);
  if (!(await burstLimit(c.env.RL_OTP, `ip:${ip}`))) return fail(c, 429, "rate_limited", "Terlalu banyak permintaan. Coba lagi sebentar lagi.");

  const inv = await checkInvite(c.env.DB, code);
  if (!inv.ok) return fail(c, 400, "invite_invalid", inv.message, { reason: inv.reason });

  // Email sudah terdaftar (atau email admin) → arahkan ke login; undangan tetap aktif (§3.2.7).
  if (isAdminEmail(c.env, email) || (await findUserByEmail(c.env.DB, email))) {
    return fail(c, 409, "already_registered", "Email ini sudah terdaftar. Silakan masuk.");
  }

  const quota = await checkOtpQuota(c.env.DB, email, ip);
  if (quota) return fail(c, quota.status, quota.error, quota.message, { retryAfter: quota.retryAfter });

  const sent = await issueOtp(c.env, { email, purpose: "register", ip, inviteId: inv.invite.id, pendingName: name });
  if (!sent) return fail(c, 502, "email_failed", "Email kode gagal dikirim. Coba beberapa saat lagi.");
  return c.json({ ok: true, email, resendAfter: 60 });
});

/** POST /api/auth/login/request — { email } → kirim OTP login. Respons selalu sama (§3.3). */
auth.post("/login/request", async (c) => {
  const body = await readJson(c);
  const email = normalizeEmail(str(body?.email));
  if (!isValidEmail(email)) return fail(c, 400, "invalid_email", "Format email tidak valid.");

  const ip = clientIp(c);
  if (!(await burstLimit(c.env.RL_OTP, `ip:${ip}`))) return fail(c, 429, "rate_limited", "Terlalu banyak permintaan. Coba lagi sebentar lagi.");

  const quota = await checkOtpQuota(c.env.DB, email, ip);
  if (quota) return fail(c, quota.status, quota.error, quota.message, { retryAfter: quota.retryAfter });

  const user = await findUserByEmail(c.env.DB, email);
  if ((user && user.status === "active") || isAdminEmail(c.env, email)) {
    await issueOtp(c.env, { email, purpose: "login", ip });
  }
  return c.json({ ok: true, email, message: GENERIC_LOGIN_MESSAGE, resendAfter: 60 });
});

/** POST /api/auth/verify — { email, otp } → buat sesi & set cookie. */
auth.post("/verify", async (c) => {
  const body = await readJson(c);
  const email = normalizeEmail(str(body?.email));
  const otp = str(body?.otp).replace(/\s/g, "");
  if (!isValidEmail(email) || !isValidOtpFormat(otp)) return fail(c, 400, "otp_invalid", "Masukkan kode 6 digit yang dikirim ke email Anda.");

  const ip = clientIp(c);
  if (!(await burstLimit(c.env.RL_VERIFY, `ip:${ip}`))) return fail(c, 429, "rate_limited", "Terlalu banyak percobaan. Coba lagi sebentar lagi.");
  if (!c.env.OTP_PEPPER) return fail(c, 500, "misconfigured", "Server belum dikonfigurasi (OTP_PEPPER).");

  const now = Date.now();
  const row = await c.env.DB.prepare(
    "SELECT * FROM otp_codes WHERE email = ? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1",
  )
    .bind(email)
    .first<OtpRow>();
  if (!row || row.expires_at <= now || row.attempts >= OTP_MAX_ATTEMPTS) {
    return fail(c, 400, "otp_expired", "Kode salah atau sudah kedaluwarsa. Silakan minta kode baru.");
  }

  const hash = await hashOtp(c.env.OTP_PEPPER, email, otp);
  if (!timingSafeEqual(hash, row.code_hash)) {
    const attempts = row.attempts + 1;
    const exhausted = attempts >= OTP_MAX_ATTEMPTS;
    await c.env.DB.prepare("UPDATE otp_codes SET attempts = ?, consumed_at = ? WHERE id = ?")
      .bind(attempts, exhausted ? now : null, row.id)
      .run();
    if (exhausted) return fail(c, 400, "otp_exhausted", "Kode salah 5 kali dan sudah hangus. Silakan minta kode baru.");
    return fail(c, 400, "otp_wrong", `Kode salah. Sisa percobaan: ${OTP_MAX_ATTEMPTS - attempts}.`, { attemptsLeft: OTP_MAX_ATTEMPTS - attempts });
  }

  // Tandai terpakai secara atomik (mencegah dipakai dua kali bersamaan).
  const consumed = await c.env.DB.prepare("UPDATE otp_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL").bind(now, row.id).run();
  if (!consumed.meta.changes) return fail(c, 400, "otp_expired", "Kode sudah dipakai. Silakan minta kode baru.");

  let user = await findUserByEmail(c.env.DB, email);
  let isNew = false;
  const admin = isAdminEmail(c.env, email);

  if (!user && row.purpose === "register" && !admin) {
    // Registrasi: buat akun dan tandai undangan terpakai dalam satu transaksi (§3.2.5–6).
    const userId = crypto.randomUUID();
    const [ins] = await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO users (id, email, name, role, status, follows_master, invite_id, created_at, last_seen_at)
         SELECT ?, ?, ?, 'user', 'active', 0, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM invites WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?)`,
      ).bind(userId, email, row.pending_name ?? email.split("@")[0], row.invite_id, now, now, row.invite_id, now),
      c.env.DB.prepare(
        "UPDATE invites SET used_at = ?, used_by = ? WHERE id = ? AND used_at IS NULL AND EXISTS (SELECT 1 FROM users WHERE id = ?)",
      ).bind(now, userId, row.invite_id, userId),
    ]);
    if (!ins?.meta.changes) {
      return fail(c, 400, "invite_invalid", "Kode undangan sudah tidak berlaku. Mintalah undangan baru kepada admin.");
    }
    user = await findUserByEmail(c.env.DB, email);
    isNew = true;
  } else if (!user && admin) {
    // Akun admin dibuat otomatis saat login pertama (§3.3.5).
    const userId = crypto.randomUUID();
    await c.env.DB.prepare(
      "INSERT INTO users (id, email, name, role, status, follows_master, created_at, last_seen_at) VALUES (?, ?, 'Admin', 'admin', 'active', 0, ?, ?)",
    )
      .bind(userId, email, now, now)
      .run();
    user = await findUserByEmail(c.env.DB, email);
    isNew = true;
  }

  if (!user) return fail(c, 400, "otp_expired", "Kode salah atau sudah kedaluwarsa. Silakan minta kode baru.");
  if (user.status !== "active") return fail(c, 403, "account_disabled", "Akun Anda dinonaktifkan. Silakan hubungi admin.");

  // Selaraskan kolom role dengan ADMIN_EMAIL (sumber kebenaran peran).
  const role = admin ? "admin" : "user";
  if (user.role !== role) await c.env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, user.id).run();

  await createSession(c, user.id, now);
  return c.json({ ok: true, isNew, user: toSessionUser(c.env, user as UserRow) });
});

/** POST /api/auth/logout — cabut sesi di perangkat ini. */
auth.post("/logout", async (c) => {
  if (c.var.sessionId) {
    await c.env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(Date.now(), c.var.sessionId).run();
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});
