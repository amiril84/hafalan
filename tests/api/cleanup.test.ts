import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { cleanupExpired, OTP_RETENTION, REVOKED_SESSION_RETENTION } from "../../src/worker/db/cleanup";
import worker from "../../src/worker/index";

const now = Date.UTC(2026, 11, 12);

async function seed() {
  const DB = env.DB;
  await DB.batch([
    DB.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES ('u1', 'u1@example.com', 'U1', 'user', ?)").bind(now),
    // OTP: kedaluwarsa lama (hapus), kedaluwarsa baru (simpan utk rate limit), aktif (simpan)
    DB.prepare("INSERT INTO otp_codes (id, email, purpose, code_hash, created_at, expires_at) VALUES ('o-old', 'u1@example.com', 'login', 'h', ?, ?)").bind(now - 2 * OTP_RETENTION, now - OTP_RETENTION - 1),
    DB.prepare("INSERT INTO otp_codes (id, email, purpose, code_hash, created_at, expires_at) VALUES ('o-recent', 'u1@example.com', 'login', 'h', ?, ?)").bind(now - 60_000, now - 1),
    DB.prepare("INSERT INTO otp_codes (id, email, purpose, code_hash, created_at, expires_at) VALUES ('o-live', 'u1@example.com', 'login', 'h', ?, ?)").bind(now, now + 600_000),
    // Sesi: kedaluwarsa (hapus), dicabut lama (hapus), dicabut baru (simpan), aktif (simpan)
    DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at) VALUES ('s-exp', 'u1', ?, ?, ?)").bind(now - 1e10, now - 1, now - 1e9),
    DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, revoked_at) VALUES ('s-rev-old', 'u1', ?, ?, ?, ?)").bind(now, now + 1e9, now, now - REVOKED_SESSION_RETENTION - 1),
    DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, revoked_at) VALUES ('s-rev-new', 'u1', ?, ?, ?, ?)").bind(now, now + 1e9, now, now - 1000),
    DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at) VALUES ('s-live', 'u1', ?, ?, ?)").bind(now, now + 1e9, now),
  ]);
}

describe("bersih-bersih harian", () => {
  it("menghapus OTP & sesi kedaluwarsa, menyimpan yang masih relevan", async () => {
    await seed();
    const r = await cleanupExpired(env.DB, now);
    expect(r).toEqual({ otpDeleted: 1, sessionsDeleted: 2 });
    const otp = await env.DB.prepare("SELECT id FROM otp_codes ORDER BY id").all<{ id: string }>();
    expect(otp.results.map((x) => x.id)).toEqual(["o-live", "o-recent"]);
    const ses = await env.DB.prepare("SELECT id FROM sessions ORDER BY id").all<{ id: string }>();
    expect(ses.results.map((x) => x.id)).toEqual(["s-live", "s-rev-new"]);
  });

  it("handler scheduled() berjalan tanpa galat", async () => {
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ scheduledTime: now, cron: "17 19 * * *" }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(exports.default).toBeDefined();
  });
});
