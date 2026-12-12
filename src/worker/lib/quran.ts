import type { Ayat, SurahText } from "../../shared/types";

const EQURAN = "https://equran.id/api/v2";
/** Versi format cache: naikkan jika bentuk data yang disimpan berubah. */
const CACHE_VERSION = "v1";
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

function cacheKey(n: number) {
  return new Request(`https://cache.hafalanku.internal/quran/surah/${n}/${CACHE_VERSION}`);
}

/** Teks satu surat (trimmed), dari Cache API bila ada; selain itu ambil dari equran lalu simpan 30 hari. */
export async function getSurahText(n: number, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<SurahText> {
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(cacheKey(n));
  if (hit) return (await hit.json()) as SurahText;
  const data = await quranSource.fetchSurah(n);
  const put = cache.put(
    cacheKey(n),
    new Response(JSON.stringify(data), {
      headers: { "content-type": "application/json", "cache-control": `public, max-age=${QURAN_TTL_SECONDS}` },
    }),
  );
  if (ctx) ctx.waitUntil(put);
  else await put;
  return data;
}
