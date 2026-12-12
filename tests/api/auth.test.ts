import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_EMAIL, captureMail, client, createInvite, env, login, registerUser } from "./helpers";

let mail: ReturnType<typeof captureMail>;
beforeEach(() => {
  mail = captureMail();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("login admin", () => {
  it("admin login dengan OTP; akun admin dibuat otomatis saat login pertama", async () => {
    const c = client();
    const r = await c.call<{ message: string }>("POST", "/auth/login/request", { email: "Admin@Example.com" });
    expect(r.status).toBe(200);
    expect(r.body.message).toBe("Jika email terdaftar, kode telah dikirim.");
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]!.subject).toMatch(/^Kode masuk Hafalan Ku: \d{6}$/);
    expect(mail.sent[0]!.text).toContain("10 menit");

    const v = await c.call<{ isNew: boolean; user: { role: string; email: string } }>("POST", "/auth/verify", {
      email: ADMIN_EMAIL,
      otp: mail.lastOtp(ADMIN_EMAIL),
    });
    expect(v.status).toBe(200);
    expect(v.body.isNew).toBe(true);
    expect(v.body.user).toMatchObject({ role: "admin", email: ADMIN_EMAIL });

    const setCookie = v.res.headers.get("set-cookie")!;
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Max-Age=7776000/); // 90 hari

    const me = await c.call<{ role: string; pendingRequests: number }>("GET", "/me");
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ role: "admin", pendingRequests: 0 });
  });

  it("OTP disimpan sebagai hash, bukan teks asli", async () => {
    const c = client();
    await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    const code = mail.lastOtp(ADMIN_EMAIL);
    const row = await env.DB.prepare("SELECT code_hash FROM otp_codes WHERE email = ?").bind(ADMIN_EMAIL).first<{ code_hash: string }>();
    expect(row!.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.code_hash).not.toContain(code);
  });

  it("sesi disimpan sebagai hash token", async () => {
    const c = await login(ADMIN_EMAIL, mail);
    const token = c.cookie!.split("=")[1]!;
    const s = await env.DB.prepare("SELECT id FROM sessions").first<{ id: string }>();
    expect(s!.id).toMatch(/^[0-9a-f]{64}$/);
    expect(s!.id).not.toBe(token);
  });
});

describe("login user", () => {
  it("email tidak terdaftar: pesan sama persis, tetapi tidak ada email terkirim", async () => {
    const c = client();
    const r = await c.call<{ message: string }>("POST", "/auth/login/request", { email: "tidakada@example.com" });
    expect(r.status).toBe(200);
    expect(r.body.message).toBe("Jika email terdaftar, kode telah dikirim.");
    expect(mail.sent).toHaveLength(0);
  });

  it("format email salah ditolak", async () => {
    const r = await client().call("POST", "/auth/login/request", { email: "bukan-email" });
    expect(r.status).toBe(400);
  });

  it("user nonaktif tidak menerima OTP dan sesinya tidak berlaku", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const u = await registerUser(admin, mail, "nonaktif@example.com");
    await env.DB.prepare("UPDATE users SET status = 'disabled' WHERE email = 'nonaktif@example.com'").run();
    expect((await u.call("GET", "/me")).status).toBe(401);
    const before = mail.sent.length;
    await client().call("POST", "/auth/login/request", { email: "nonaktif@example.com" });
    expect(mail.sent.length).toBe(before);
  });

  it("logout mencabut sesi perangkat ini saja", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const a = await registerUser(admin, mail, "dua@example.com");
    // lewati jeda kirim ulang 60 dtk untuk login di perangkat kedua
    await env.DB.prepare("UPDATE otp_codes SET created_at = created_at - 120000").run();
    const b = await login("dua@example.com", mail);
    expect((await a.call("POST", "/auth/logout")).status).toBe(200);
    expect(a.cookie).toBeNull();
    expect((await a.call("GET", "/me")).status).toBe(401);
    expect((await b.call("GET", "/me")).status).toBe(200);
  });
});

describe("ketentuan OTP", () => {
  it("salah 5 kali membuat kode hangus", async () => {
    const c = client();
    await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    const code = mail.lastOtp(ADMIN_EMAIL);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 1; i <= 4; i++) {
      const r = await c.call<{ error: string; attemptsLeft: number }>("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: wrong });
      expect(r.status).toBe(400);
      expect(r.body).toMatchObject({ error: "otp_wrong", attemptsLeft: 5 - i });
    }
    const fifth = await c.call<{ error: string }>("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: wrong });
    expect(fifth.body.error).toBe("otp_exhausted");
    const correct = await c.call<{ error: string }>("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: code });
    expect(correct.status).toBe(400);
    expect(correct.body.error).toBe("otp_expired");
  });

  it("OTP kedaluwarsa setelah 10 menit", async () => {
    const c = client();
    await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    await env.DB.prepare("UPDATE otp_codes SET expires_at = ?").bind(Date.now() - 1).run();
    const r = await c.call<{ error: string }>("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: mail.lastOtp(ADMIN_EMAIL) });
    expect(r.body.error).toBe("otp_expired");
  });

  it("OTP hanya bisa dipakai sekali", async () => {
    const c = client();
    await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    const code = mail.lastOtp(ADMIN_EMAIL);
    expect((await c.call("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: code })).status).toBe(200);
    expect((await client().call("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: code })).status).toBe(400);
  });

  it("jeda kirim ulang 60 detik", async () => {
    const c = client();
    expect((await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL })).status).toBe(200);
    const r = await c.call<{ error: string; retryAfter: number }>("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    expect(r.status).toBe(429);
    expect(r.body.error).toBe("otp_cooldown");
    expect(r.body.retryAfter).toBeGreaterThan(50);
  });

  it("kode baru membatalkan kode sebelumnya", async () => {
    const c = client();
    await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    const first = mail.lastOtp(ADMIN_EMAIL);
    await env.DB.prepare("UPDATE otp_codes SET created_at = created_at - 120000").run();
    await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    const second = mail.lastOtp(ADMIN_EMAIL);
    if (first !== second) {
      expect((await c.call("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: first })).status).toBe(400);
    }
    expect((await c.call("POST", "/auth/verify", { email: ADMIN_EMAIL, otp: second })).status).toBe(200);
  });

  it("maksimal 5 OTP per jam per email", async () => {
    const now = Date.now();
    for (let i = 0; i < 5; i++) {
      await env.DB.prepare(
        "INSERT INTO otp_codes (id, email, purpose, code_hash, created_at, expires_at, consumed_at, request_ip) VALUES (?, ?, 'login', 'x', ?, ?, ?, '198.51.100.1')",
      )
        .bind(`o${i}`, ADMIN_EMAIL, now - 30 * 60_000 + i, now, now)
        .run();
    }
    const r = await client().call<{ error: string }>("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    expect(r.status).toBe(429);
    expect(r.body.error).toBe("otp_limit");
  });

  it("maksimal 20 OTP per jam per IP", async () => {
    const now = Date.now();
    const c = client();
    for (let i = 0; i < 20; i++) {
      await env.DB.prepare(
        "INSERT INTO otp_codes (id, email, purpose, code_hash, created_at, expires_at, consumed_at, request_ip) VALUES (?, ?, 'login', 'x', ?, ?, ?, ?)",
      )
        .bind(`p${i}`, `x${i}@example.com`, now - 30 * 60_000, now, now, c.ip)
        .run();
    }
    const r = await c.call<{ error: string }>("POST", "/auth/login/request", { email: ADMIN_EMAIL });
    expect(r.status).toBe(429);
    expect(r.body.error).toBe("otp_limit");
  });
});

describe("registrasi dengan undangan", () => {
  it("alur lengkap: cek kode → minta OTP → verifikasi → akun dibuat & undangan terpakai", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const inv = await createInvite(admin, { label: "Pak Budi" });
    expect(inv.code).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
    expect(inv.link).toBe(`https://hafalanku.masaril.dev/undangan/${inv.code}`);

    const u = client();
    const check = await u.call<{ valid: boolean }>("GET", `/invites/${inv.code.toLowerCase()}`);
    expect(check.body.valid).toBe(true);

    const r = await u.call("POST", "/auth/register/request", { code: inv.code, name: "  Budi   Santoso ", email: "Budi@Example.com" });
    expect(r.status).toBe(200);
    // Undangan belum terpakai sebelum OTP diverifikasi (§3.2.6)
    expect((await u.call<{ valid: boolean }>("GET", `/invites/${inv.code}`)).body.valid).toBe(true);

    const v = await u.call<{ isNew: boolean; user: { name: string; role: string; email: string } }>("POST", "/auth/verify", {
      email: "budi@example.com",
      otp: mail.lastOtp("budi@example.com"),
    });
    expect(v.status).toBe(200);
    expect(v.body.isNew).toBe(true);
    expect(v.body.user).toMatchObject({ name: "Budi Santoso", role: "user", email: "budi@example.com" });

    const used = await u.call<{ valid: boolean; reason: string; message: string }>("GET", `/invites/${inv.code}`);
    expect(used.body).toMatchObject({ valid: false, reason: "used" });

    const list = await admin.call<{ invites: Array<{ code: string; status: string; usedBy: { name: string } | null }> }>("GET", "/admin/invites");
    const row = list.body.invites.find((i) => i.code === inv.code)!;
    expect(row.status).toBe("used");
    expect(row.usedBy?.name).toBe("Budi Santoso");

    // Kode yang sama tidak bisa dipakai lagi
    const again = await client().call<{ error: string; reason: string }>("POST", "/auth/register/request", { code: inv.code, name: "Lain", email: "lain@example.com" });
    expect(again.status).toBe(400);
    expect(again.body.reason).toBe("used");
  });

  it("email yang sudah terdaftar diarahkan ke login dan undangan tetap aktif", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    await registerUser(admin, mail, "ada@example.com");
    const inv = await createInvite(admin);
    const r = await client().call<{ error: string }>("POST", "/auth/register/request", { code: inv.code, name: "Ada", email: "ADA@example.com" });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("already_registered");
    expect((await client().call<{ valid: boolean }>("GET", `/invites/${inv.code}`)).body.valid).toBe(true);
  });

  it("kode kedaluwarsa / dicabut / tidak dikenal ditolak dengan pesan jelas", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const expired = await createInvite(admin, { days: 1 });
    await env.DB.prepare("UPDATE invites SET expires_at = ? WHERE id = ?").bind(Date.now() - 1, expired.id).run();
    const revoked = await createInvite(admin);
    const rv = await admin.call<{ invite: { status: string } }>("POST", `/admin/invites/${revoked.id}/revoke`);
    expect(rv.body.invite.status).toBe("revoked");
    expect((await admin.call("POST", `/admin/invites/${revoked.id}/revoke`)).status).toBe(409);

    const c = client();
    const e = await c.call<{ valid: boolean; reason: string; message: string }>("GET", `/invites/${expired.code}`);
    expect(e.body).toMatchObject({ valid: false, reason: "expired" });
    expect(e.body.message).toMatch(/kedaluwarsa/);
    const r = await c.call<{ reason: string; message: string }>("GET", `/invites/${revoked.code}`);
    expect(r.body).toMatchObject({ reason: "revoked" });
    const n = await c.call<{ reason: string }>("GET", "/invites/ZZZZ-ZZZZ");
    expect(n.body.reason).toBe("not_found");
    const bad = await c.call<{ reason: string }>("GET", "/invites/abc");
    expect(bad.body.reason).toBe("not_found");

    const reg = await c.call<{ reason: string }>("POST", "/auth/register/request", { code: expired.code, name: "X", email: "x@example.com" });
    expect(reg.status).toBe(400);
    expect(reg.body.reason).toBe("expired");
  });

  it("undangan yang dicabut setelah OTP dikirim tidak bisa membuat akun", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const inv = await createInvite(admin);
    const u = client();
    await u.call("POST", "/auth/register/request", { code: inv.code, name: "Telat", email: "telat@example.com" });
    await admin.call("POST", `/admin/invites/${inv.id}/revoke`);
    const v = await u.call<{ error: string }>("POST", "/auth/verify", { email: "telat@example.com", otp: mail.lastOtp("telat@example.com") });
    expect(v.status).toBe(400);
    expect(v.body.error).toBe("invite_invalid");
    expect(await env.DB.prepare("SELECT 1 FROM users WHERE email = 'telat@example.com'").first()).toBeNull();
  });

  it("validasi nama & email", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const inv = await createInvite(admin);
    expect((await client().call("POST", "/auth/register/request", { code: inv.code, name: " ", email: "a@example.com" })).status).toBe(400);
    expect((await client().call("POST", "/auth/register/request", { code: inv.code, name: "A", email: "salah" })).status).toBe(400);
    expect((await client().call("POST", "/auth/register/request", { code: inv.code, name: "x".repeat(61), email: "a@example.com" })).status).toBe(400);
  });
});

describe("undangan (admin)", () => {
  it("membuat undangan dengan masa berlaku pilihan & teks WhatsApp", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const before = Date.now();
    const inv = await createInvite(admin, { label: "Bu Siti", days: 14 });
    expect(inv.expiresAt - before).toBeGreaterThanOrEqual(14 * 86_400_000 - 1000);
    expect(inv.whatsappText).toContain("Assalamu'alaikum. Anda diundang bergabung di *Hafalan Ku*.");
    expect(inv.whatsappText).toContain(`Buka link berikut: https://hafalanku.masaril.dev/undangan/${inv.code}`);
    expect(inv.whatsappText).toMatch(new RegExp(`Kode undangan: \\*${inv.code}\\* \\(berlaku sampai \\d{1,2} \\w{3} \\d{4}\\)`));
    expect((await admin.call("POST", "/admin/invites", { days: 5 })).status).toBe(400);
  });

  it("daftar undangan terbaru di atas", async () => {
    const admin = await login(ADMIN_EMAIL, mail);
    const a = await createInvite(admin, { label: "A" });
    await env.DB.prepare("UPDATE invites SET created_at = created_at - 1000 WHERE id = ?").bind(a.id).run();
    const b = await createInvite(admin, { label: "B" });
    const list = await admin.call<{ invites: Array<{ id: string }> }>("GET", "/admin/invites");
    expect(list.body.invites.map((i) => i.id)).toEqual([b.id, a.id]);
  });
});

describe("otorisasi & CSRF", () => {
  it("endpoint admin: 401 tanpa sesi, 403 untuk user biasa", async () => {
    expect((await client().call("GET", "/admin/invites")).status).toBe(401);
    const admin = await login(ADMIN_EMAIL, mail);
    const user = await registerUser(admin, mail, "biasa@example.com");
    const r = await user.call<{ error: string }>("GET", "/admin/invites");
    expect(r.status).toBe(403);
    expect((await user.call("POST", "/admin/invites", {})).status).toBe(403);
    expect((await user.call<{ role: string }>("GET", "/me")).body.role).toBe("user");
  });

  it("/api/me tanpa sesi → 401", async () => {
    expect((await client().call("GET", "/me")).status).toBe(401);
  });

  it("POST tanpa / dengan Origin asing ditolak 403", async () => {
    const c = client();
    expect((await c.call("POST", "/auth/login/request", { email: ADMIN_EMAIL }, { origin: "https://evil.example" })).status).toBe(403);
    const noOrigin = await (await import("cloudflare:workers")).exports.default.fetch("https://hafalanku.masaril.dev/api/auth/login/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: ADMIN_EMAIL }),
    });
    expect(noOrigin.status).toBe(403);
    expect(mail.sent).toHaveLength(0);
  });
});

describe("sesi sliding", () => {
  it("akses setelah >5 menit memperbarui akses terakhir & masa sesi", async () => {
    const c = await login(ADMIN_EMAIL, mail);
    const old = Date.now() - 10 * 60_000;
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ?, expires_at = ?").bind(old, old + 1000 * 60_000).run();
    const r = await c.call("GET", "/me");
    expect(r.status).toBe(200);
    expect(r.res.headers.get("set-cookie")).toContain("__Host-hk_session=");
    const s = await env.DB.prepare("SELECT last_seen_at, expires_at FROM sessions").first<{ last_seen_at: number; expires_at: number }>();
    expect(s!.last_seen_at).toBeGreaterThan(old);
    expect(s!.expires_at - s!.last_seen_at).toBe(90 * 86_400_000);
  });

  it("sesi kedaluwarsa tidak berlaku", async () => {
    const c = await login(ADMIN_EMAIL, mail);
    await env.DB.prepare("UPDATE sessions SET expires_at = ?").bind(Date.now() - 1).run();
    expect((await c.call("GET", "/me")).status).toBe(401);
  });
});
