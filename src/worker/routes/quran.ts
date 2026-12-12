import { Hono } from "hono";
import { getSurah } from "../../shared/surahs";
import type { SurahText } from "../../shared/types";
import type { AppEnv } from "../env";
import { fail } from "../lib/http";
import { getSurahText } from "../lib/quran";
import { getTafsir } from "../lib/tafsir";
import { isTafsirSource, TAFSIR_SOURCE_IDS, type TafsirResponse } from "../../shared/tafsir";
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

/**
 * GET /api/quran/tafsir/:source/:surah/:ayat — tafsir satu ayat (§4.7, §9.2).
 * `from`/`to` pada respons = rentang ayat yang dibahas bersama dalam teks tersebut.
 */
quran.get("/tafsir/:source/:surah/:ayat", async (c) => {
  const source = c.req.param("source");
  if (!isTafsirSource(source)) return fail(c, 400, "invalid_tafsir_source", `Sumber tafsir harus salah satu dari: ${TAFSIR_SOURCE_IDS.join(", ")}.`);
  const n = Number(c.req.param("surah"));
  const surah = Number.isInteger(n) ? getSurah(n) : undefined;
  if (!surah) return fail(c, 400, "invalid_surah", "Nomor surat harus 1–114.");
  const ayat = Number(c.req.param("ayat"));
  if (!Number.isInteger(ayat) || ayat < 1 || ayat > surah.ayatCount) return fail(c, 400, "invalid_ayat", `Ayat harus 1–${surah.ayatCount}.`);

  let body: TafsirResponse;
  try {
    body = await getTafsir(c.env.DB, source, n, ayat, c.executionCtx);
  } catch (err) {
    console.error("tafsir: gagal mengambil", source, n, ayat, (err as Error).message);
    return fail(c, 502, "tafsir_unavailable", "Tafsir sedang tidak dapat dimuat. Coba lagi sebentar lagi.");
  }
  c.header("Cache-Control", "private, max-age=604800");
  return c.json(body);
});
