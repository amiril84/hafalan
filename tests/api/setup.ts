import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach } from "vitest";

// Dijalankan sebelum setiap file tes. applyD1Migrations idempoten.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS ?? []);

const seed = env.TEST_MIGRATIONS?.find((m) => m.name.startsWith("0002"));

/** Kosongkan data sebelum setiap tes (urutan aman terhadap foreign key), lalu seed ulang Master. */
beforeEach(async () => {
  const DB = env.DB;
  await DB.batch([
    DB.prepare("DELETE FROM ayat_progress"),
    DB.prepare("DELETE FROM quran_surah"),
    DB.prepare("DELETE FROM quran_tafsir"),
    DB.prepare("DELETE FROM user_master_items"),
    DB.prepare("DELETE FROM user_hafalan"),
    DB.prepare("DELETE FROM hafalan_requests"),
    DB.prepare("DELETE FROM sessions"),
    DB.prepare("DELETE FROM otp_codes"),
    DB.prepare("UPDATE users SET invite_id = NULL"),
    DB.prepare("UPDATE invites SET used_by = NULL"),
    DB.prepare("DELETE FROM invites"),
    DB.prepare("UPDATE master_hafalan SET created_by = NULL"),
    DB.prepare("DELETE FROM users"),
    DB.prepare("DELETE FROM master_hafalan"),
    ...(seed?.queries ?? []).map((q) => DB.prepare(q)),
  ]);
});
