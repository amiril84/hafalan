import { getSurah } from "../../shared/surahs";
import type { Ayat, SurahText } from "../../shared/types";

const EQURAN = "https://equran.id/api/v2";
/** Versi format cache: naikkan jika bentuk data yang disimpan berubah. */
// v2: memaksa surat yang ter-cache sebelum salinan D1 ada ikut disimpan ke quran_surah.
const CACHE_VERSION = "v2";
export const QURAN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 hari (§9.3)

interface EquranAyat {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audio: Record<string, string>;
}

/** Sumber data hulu; dipisah agar mudah diganti/di-mock di tes. */
export const quranSource = {
  async fetchSurah(n: number): Promise<SurahText> {
    const res = await fetch(`${EQURAN}/surat/${n}`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`equran surat/${n}: HTTP ${res.status}`);
    const body = (await res.json()) as { data?: { nomor: number; ayat: EquranAyat[] } };
    const ayat = body.data?.ayat;
    if (!Array.isArray(ayat) || ayat.length === 0) throw new Error(`equran surat/${n}: data kosong`);
    return {
      surah: n,
      ayat: ayat.map(
        (a): Ayat => ({ n: a.nomorAyat, arab: a.teksArab, latin: a.teksLatin, id: a.teksIndonesia, audio: a.audio?.["03"] ?? "" }),
      ),
    };
  },
};

export function cacheKey(n: number) {
  return new Request(`https://cache.hafalanku.internal/quran/surah/${n}/${CACHE_VERSION}`);
}

type Ctx = { waitUntil(p: Promise<unknown>): void };

function putCache(n: number, data: SurahText, ctx?: Ctx): Promise<void> {
  const cache = (caches as unknown as { default: Cache }).default;
  const p = cache.put(
    cacheKey(n),
    new Response(JSON.stringify(data), {
      headers: { "content-type": "application/json", "cache-control": `public, max-age=${QURAN_TTL_SECONDS}` },
    }),
  );
  if (ctx) {
    ctx.waitUntil(p);
    return Promise.resolve();
  }
  return p;
}

/**
 * Teks satu surat. Urutan sumber:
 * 1. Cache API (edge, 30 hari) — tercepat;
 * 2. salinan permanen di D1 (tabel quran_surah);
 * 3. equran.id — hasilnya disimpan permanen ke D1 (hanya bila jumlah ayat lengkap) dan ke cache.
 */
export async function getSurahText(db: D1Database, n: number, ctx?: Ctx): Promise<SurahText> {
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(cacheKey(n));
  if (hit) return (await hit.json()) as SurahText;

  const row = await db.prepare("SELECT data FROM quran_surah WHERE surah = ?").bind(n).first<{ data: string }>();
  if (row) {
    const data = JSON.parse(row.data) as SurahText;
    await putCache(n, data, ctx);
    return data;
  }

  const data = await quranSource.fetchSurah(n);
  const expected = getSurah(n)?.ayatCount;
  if (data.ayat.length === expected) {
    await db
      .prepare("INSERT OR REPLACE INTO quran_surah (surah, data, ayat_count, fetched_at) VALUES (?, ?, ?, ?)")
      .bind(n, JSON.stringify(data), data.ayat.length, Date.now())
      .run();
  } else {
    console.warn("quran: jumlah ayat tidak lengkap, tidak disimpan permanen", n, data.ayat.length, expected);
  }
  await putCache(n, data, ctx);
  return data;
}
