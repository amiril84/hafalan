import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getSurah } from "../../src/shared/surahs";

const EXPECTED_SEED: Array<[number, number, number]> = [
  [2, 183, 188], [2, 200, 202], [2, 255, 255], [2, 285, 286], [3, 130, 136],
  [3, 190, 194], [6, 160, 163], [8, 1, 4], [9, 128, 129], [16, 65, 74],
  [17, 23, 28], [17, 78, 85], [20, 124, 127], [20, 132, 132], [23, 1, 11],
  [25, 63, 76], [31, 12, 19], [39, 53, 54], [46, 13, 15], [48, 28, 29],
  [50, 16, 19], [59, 18, 24], [62, 9, 11], [63, 9, 11], [71, 5, 12],
];

describe("migrasi D1", () => {
  it("membuat semua tabel skema §10", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
    ).all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual([
      "ayat_progress", "hafalan_requests", "invites", "master_hafalan", "otp_codes", "quran_surah", "quran_tafsir",
      "sessions", "user_hafalan", "user_master_items", "users",
    ]);
  });

  it("seed Master Hafalan berisi 25 hafalan / 128 ayat sesuai §12, terurut surat lalu ayat", async () => {
    const { results } = await env.DB.prepare(
      "SELECT surah, ayat_start, ayat_end FROM master_hafalan ORDER BY surah, ayat_start",
    ).all<{ surah: number; ayat_start: number; ayat_end: number }>();
    expect(results.map((r) => [r.surah, r.ayat_start, r.ayat_end])).toEqual(EXPECTED_SEED);
    expect(results.reduce((n, r) => n + r.ayat_end - r.ayat_start + 1, 0)).toBe(128);
  });

  it("semua rentang seed berada dalam jumlah ayat suratnya", () => {
    for (const [surah, start, end] of EXPECTED_SEED) {
      const s = getSurah(surah)!;
      expect(start).toBeGreaterThanOrEqual(1);
      expect(end).toBeLessThanOrEqual(s.ayatCount);
    }
  });

  it("seed idempoten: dijalankan ulang tidak menambah baris", async () => {
    const seedSql = env.TEST_MIGRATIONS!.find((m) => m.name.startsWith("0002"))!;
    for (const q of seedSql.queries) await env.DB.prepare(q).run();
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM master_hafalan").first<{ n: number }>();
    expect(row?.n).toBe(25);
  });

  it("menolak rentang terbalik dan nomor surat di luar 1–114", async () => {
    const now = Date.now();
    await expect(
      env.DB.prepare("INSERT INTO master_hafalan (id, surah, ayat_start, ayat_end, created_at) VALUES ('x1', 2, 10, 5, ?)").bind(now).run(),
    ).rejects.toThrow();
    await expect(
      env.DB.prepare("INSERT INTO master_hafalan (id, surah, ayat_start, ayat_end, created_at) VALUES ('x2', 115, 1, 1, ?)").bind(now).run(),
    ).rejects.toThrow();
  });

  it("menghapus item Master ikut menghapus user_master_items (cascade)", async () => {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES ('u1', 'a@example.com', 'A', 'user', ?)").bind(now),
      env.DB.prepare("INSERT INTO master_hafalan (id, surah, ayat_start, ayat_end, created_at) VALUES ('m1', 112, 1, 4, ?)").bind(now),
      env.DB.prepare("INSERT INTO user_master_items (user_id, master_id, state, updated_at) VALUES ('u1', 'm1', 'added', ?)").bind(now),
    ]);
    await env.DB.prepare("DELETE FROM master_hafalan WHERE id = 'm1'").run();
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM user_master_items WHERE master_id = 'm1'").first<{ n: number }>();
    expect(row?.n).toBe(0);
  });
});
