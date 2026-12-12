import { HOUR, OTP_MAX_PER_EMAIL_PER_HOUR, OTP_MAX_PER_IP_PER_HOUR, OTP_RESEND_COOLDOWN, OTP_TTL } from "./config";
import { generateOtp, hashOtp } from "./crypto";
import { mailer, otpEmail } from "./email";

export interface OtpRow {
  id: string;
  email: string;
  purpose: "login" | "register";
  code_hash: string;
  invite_id: string | null;
  pending_name: string | null;
  attempts: number;
  created_at: number;
  expires_at: number;
  consumed_at: number | null;
}

export type QuotaError = { status: 429; error: string; message: string; retryAfter: number };

/** Cek jeda kirim ulang 60 dtk dan batas per jam per email & per IP (§3.4). */
export async function checkOtpQuota(db: D1Database, email: string, ip: string, now = Date.now()): Promise<QuotaError | null> {
  const since = now - HOUR;
  const [byEmail, byIp] = await db.batch<{ n: number; last: number | null; first: number | null }>([
    db.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS last, MIN(created_at) AS first FROM otp_codes WHERE email = ? AND created_at > ?").bind(email, since),
    db.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS last, MIN(created_at) AS first FROM otp_codes WHERE request_ip = ? AND created_at > ?").bind(ip, since),
  ]);
  const e = byEmail?.results[0];
  const i = byIp?.results[0];
  if (e?.last && now - e.last < OTP_RESEND_COOLDOWN) {
    const retryAfter = Math.ceil((OTP_RESEND_COOLDOWN - (now - e.last)) / 1000);
    return { status: 429, error: "otp_cooldown", message: `Tunggu ${retryAfter} detik sebelum meminta kode baru.`, retryAfter };
  }
  if (e && e.n >= OTP_MAX_PER_EMAIL_PER_HOUR) {
    const retryAfter = Math.ceil(((e.first ?? now) + HOUR - now) / 1000);
    return { status: 429, error: "otp_limit", message: "Terlalu banyak permintaan kode untuk email ini. Coba lagi nanti.", retryAfter };
  }
  if (i && i.n >= OTP_MAX_PER_IP_PER_HOUR) {
    const retryAfter = Math.ceil(((i.first ?? now) + HOUR - now) / 1000);
    return { status: 429, error: "otp_limit", message: "Terlalu banyak permintaan kode dari jaringan ini. Coba lagi nanti.", retryAfter };
  }
  return null;
}

/**
 * Buat OTP baru (kode lama milik email yang sama dinonaktifkan) lalu kirim
 * lewat email. Mengembalikan false jika email gagal dikirim.
 */
export async function issueOtp(
  env: Cloudflare.Env,
  opts: { email: string; purpose: "login" | "register"; ip: string; inviteId?: string; pendingName?: string },
  now = Date.now(),
): Promise<boolean> {
  if (!env.OTP_PEPPER) throw new Error("OTP_PEPPER belum diatur");
  const code = generateOtp();
  const id = crypto.randomUUID();
  const hash = await hashOtp(env.OTP_PEPPER, opts.email, code);
  await env.DB.batch([
    env.DB.prepare("UPDATE otp_codes SET consumed_at = ? WHERE email = ? AND consumed_at IS NULL").bind(now, opts.email),
    env.DB.prepare(
      `INSERT INTO otp_codes (id, email, purpose, code_hash, invite_id, pending_name, attempts, created_at, expires_at, request_ip)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    ).bind(id, opts.email, opts.purpose, hash, opts.inviteId ?? null, opts.pendingName ?? null, now, now + OTP_TTL, opts.ip),
  ]);
  try {
    await mailer.send(env, otpEmail(opts.email, code, opts.purpose));
    return true;
  } catch (err) {
    console.error("OTP email gagal dikirim", (err as { code?: string }).code, (err as Error).message);
    await env.DB.prepare("UPDATE otp_codes SET consumed_at = ? WHERE id = ?").bind(now, id).run();
    return false;
  }
}
