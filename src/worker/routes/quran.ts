import { Hono } from "hono";
import { getSurah } from "../../shared/surahs";
import type { SurahText } from "../../shared/types";
import type { AppEnv } from "../env";
import { fail } from "../lib/http";
import { getSurahText } from "../lib/quran";
import { requireAuth } from "../middleware/auth";

export const quran = new Hono<AppEnv>();
quran.use("*", requireAuth);

/**
 * GET /api/quran/surah/:n[?from=&to=] — teks Arab, Latin, terjemahan, dan URL audio per ayat.
 * Proxy + cache equran (§9.3). `from`/`to` opsional untuk mengirim sebagian ayat saja.
 */
quran.get("/surah/:n", async (c) => {
  const n = Number(c.req.param("n"));
  const surah = Number.isInteger(n) ? getSurah(n) : undefined;
  if (!surah) return fail(c, 400, "invalid_surah", "Nomor surat harus 1–114.");
  const from = c.req.query("from") ? Number(c.req.query("from")) : 1;
  const to = c.req.query("to") ? Number(c.req.query("to")) : surah.ayatCount;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > surah.ayatCount || to < from) {
    return fail(c, 400, "invalid_range", "Rentang ayat tidak valid.");
  }

  let data: SurahText;
  try {
    data = await getSurahText(c.env.DB, n, c.executionCtx);
  } catch (err) {
    console.error("quran: gagal mengambil surat", n, (err as Error).message);
    return fail(c, 502, "quran_unavailable", "Data Al-Qur'an sedang tidak dapat dimuat. Coba lagi sebentar lagi.");
  }
  const body: SurahText = { surah: n, ayat: data.ayat.filter((a) => a.n >= from && a.n <= to) };
  c.header("Cache-Control", "private, max-age=604800");
  return c.json(body);
});
