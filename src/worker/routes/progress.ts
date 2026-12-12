import { Hono, type Context } from "hono";
import { getSurah } from "../../shared/surahs";
import type { AppEnv } from "../env";
import { loadUserList } from "../lib/hafalan";
import { fail } from "../lib/http";
import { requireAuth } from "../middleware/auth";

export const progress = new Hono<AppEnv>();
progress.use("*", requireAuth);

/**
 * Validasi :surah/:ayat dan pastikan ayat itu ada di salah satu hafalan di daftar user
 * (§13.7: user hanya bisa mengubah daftarnya sendiri).
 */
async function target(c: Context<AppEnv, "/:surah/:ayat">) {
  const surah = Number(c.req.param("surah"));
  const ayat = Number(c.req.param("ayat"));
  const s = Number.isInteger(surah) ? getSurah(surah) : undefined;
  if (!s || !Number.isInteger(ayat) || ayat < 1 || ayat > s.ayatCount) return { error: fail(c, 400, "invalid_ayat", "Nomor surat/ayat tidak valid.") };
  const list = await loadUserList(c.env.DB, c.var.user!);
  if (!list.some((x) => x.surah === surah && ayat >= x.ayatStart && ayat <= x.ayatEnd)) {
    return { error: fail(c, 403, "not_in_list", "Ayat ini tidak ada di daftar hafalanmu.") };
  }
  return { surah, ayat };
}

/** PUT /api/progress/:surah/:ayat — tandai hafal (idempoten). */
progress.put("/:surah/:ayat", async (c) => {
  const t = await target(c);
  if ("error" in t) return t.error;
  await c.env.DB.prepare("INSERT OR IGNORE INTO ayat_progress (user_id, surah, ayat, memorized_at) VALUES (?, ?, ?, ?)")
    .bind(c.var.user!.id, t.surah, t.ayat, Date.now())
    .run();
  return c.json({ ok: true, surah: t.surah, ayat: t.ayat, memorized: true });
});

/** DELETE /api/progress/:surah/:ayat — batalkan tanda hafal (idempoten). */
progress.delete("/:surah/:ayat", async (c) => {
  const t = await target(c);
  if ("error" in t) return t.error;
  await c.env.DB.prepare("DELETE FROM ayat_progress WHERE user_id = ? AND surah = ? AND ayat = ?").bind(c.var.user!.id, t.surah, t.ayat).run();
  return c.json({ ok: true, surah: t.surah, ayat: t.ayat, memorized: false });
});
