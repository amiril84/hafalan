import { getSurah } from "../../shared/surahs";
import { SPA5K_EDITIONS, TAFSIR_API_VERSION, type TafsirResponse, type TafsirSourceId } from "../../shared/tafsir";
import { TAFSIR_EMPTY, TAFSIR_GROUPS } from "../../shared/tafsir-groups";
import { QURAN_TTL_SECONDS } from "./quran";

/** Versi format cache: naikkan jika bentuk data yang disimpan berubah. */
const CACHE_VERSION = "v1";
const SPA5K = `https://raw.githubusercontent.com/spa5k/tafsir_api/${TAFSIR_API_VERSION}/tafsir`;
const EQURAN = "https://equran.id/api/v2";

type Ctx = { waitUntil(p: Promise<unknown>): void };
type Group = { from: number; to: number; text: string };

/** Sumber hulu; dipisah agar mudah di-mock di tes. */
export const tafsirSource = {
  /** Tafsir satu ayat dari spa5k/tafsir_api (file kecil per ayat). null bila tidak ada (404). */
  async fetchSpa5k(edition: string, surah: number, ayat: number): Promise<string | null> {
    const res = await fetch(`${SPA5K}/${edition}/${surah}/${ayat}.json`, { headers: { accept: "application/json" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`spa5k ${edition}/${surah}/${ayat}: HTTP ${res.status}`);
    const body = (await res.json()) as { text?: string };
    return typeof body.text === "string" ? body.text : null;
  },
  /** Tafsir Kemenag satu surat dari equran.id (hanya tersedia per surat). */
  async fetchKemenag(surah: number): Promise<Array<{ ayat: number; teks: string }>> {
    const res = await fetch(`${EQURAN}/tafsir/${surah}`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`equran tafsir/${surah}: HTTP ${res.status}`);
    const body = (await res.json()) as { data?: { tafsir?: Array<{ ayat: number; teks: string }> } };
    const rows = body.data?.tafsir;
    if (!Array.isArray(rows) || rows.length === 0) throw new Error(`equran tafsir/${surah}: data kosong`);
    return rows;
  },
};

export function tafsirCacheKey(source: TafsirSourceId, surah: number, ayat: number) {
  return new Request(`https://cache.hafalanku.internal/tafsir/${source}/${surah}/${ayat}/${CACHE_VERSION}`);
}

/** Rentang ayat yang dibahas sekaligus pada edisi spa5k (dari indeks yang dibundel). */
export function spa5kGroup(source: "mukhtashar" | "saadi", surah: number, ayat: number): { from: number; to: number } {
  const g = TAFSIR_GROUPS[source][surah]?.find(([f, t]) => ayat >= f && ayat <= t);
  return g ? { from: g[0], to: g[1] } : { from: ayat, to: ayat };
}

/** Kelompokkan ayat berurutan yang teksnya sama (cara sumber menandai ayat yang dibahas bersama). */
export function groupRows(rows: Array<{ ayat: number; text: string }>): Group[] {
  const groups: Group[] = [];
  for (const r of [...rows].sort((a, b) => a.ayat - b.ayat)) {
    const last = groups[groups.length - 1];
    if (last && last.text === r.text && last.to === r.ayat - 1) last.to = r.ayat;
    else groups.push({ from: r.ayat, to: r.ayat, text: r.text });
  }
  return groups;
}

const cache = () => (caches as unknown as { default: Cache }).default;

function remember(source: TafsirSourceId, body: TafsirResponse, ctx?: Ctx): Promise<void> {
  const p = cache().put(
    tafsirCacheKey(source, body.surah, body.ayat),
    new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json", "cache-control": `public, max-age=${QURAN_TTL_SECONDS}` },
    }),
  );
  if (ctx) {
    ctx.waitUntil(p);
    return Promise.resolve();
  }
  return p;
}

async function saveGroups(db: D1Database, source: TafsirSourceId, surah: number, groups: Group[]): Promise<void> {
  const now = Date.now();
  const stmt = db.prepare("INSERT OR REPLACE INTO quran_tafsir (source, surah, ayat_from, ayat_to, text, fetched_at) VALUES (?, ?, ?, ?, ?, ?)");
  await db.batch(groups.map((g) => stmt.bind(source, surah, g.from, g.to, g.text, now)));
}

/**
 * Tafsir satu ayat. Urutan sumber (sama seperti teks ayat, §9.3):
 * 1. Cache API (edge, 30 hari);
 * 2. salinan permanen di D1 (tabel quran_tafsir);
 * 3. sumber hulu — hasilnya disimpan permanen ke D1 lalu ke cache.
 * Ayat yang di sumbernya memang tanpa tafsir dikembalikan dengan text kosong.
 */
export async function getTafsir(db: D1Database, source: TafsirSourceId, surah: number, ayat: number, ctx?: Ctx): Promise<TafsirResponse> {
  const hit = await cache().match(tafsirCacheKey(source, surah, ayat));
  if (hit) return (await hit.json()) as TafsirResponse;

  const done = async (g: { from: number; to: number; text: string }) => {
    const body: TafsirResponse = { source, surah, ayat, from: g.from, to: g.to, text: g.text };
    await remember(source, body, ctx);
    return body;
  };

  if (source !== "kemenag" && TAFSIR_EMPTY[source][surah]?.includes(ayat)) return done({ from: ayat, to: ayat, text: "" });

  const row = await db
    .prepare("SELECT ayat_from, ayat_to, text FROM quran_tafsir WHERE source = ? AND surah = ? AND ayat_from <= ? AND ayat_to >= ? ORDER BY ayat_from DESC LIMIT 1")
    .bind(source, surah, ayat, ayat)
    .first<{ ayat_from: number; ayat_to: number; text: string }>();
  if (row) return done({ from: row.ayat_from, to: row.ayat_to, text: row.text });

  if (source === "kemenag") {
    const rows = (await tafsirSource.fetchKemenag(surah)).map((r) => ({ ayat: r.ayat, text: r.teks ?? "" }));
    const groups = groupRows(rows.filter((r) => r.text.trim()));
    const covered = groups.reduce((n, g) => n + g.to - g.from + 1, 0);
    const expected = getSurah(surah)?.ayatCount;
    if (covered === expected) await saveGroups(db, source, surah, groups);
    else console.warn("tafsir: Kemenag tidak lengkap, tidak disimpan permanen", surah, covered, expected);
    const g = groups.find((x) => ayat >= x.from && ayat <= x.to);
    if (!g) throw new Error(`equran tafsir/${surah}: ayat ${ayat} tidak ada`);
    return done(g);
  }

  const group = spa5kGroup(source, surah, ayat);
  const text = await tafsirSource.fetchSpa5k(SPA5K_EDITIONS[source]!, surah, group.from);
  if (!text?.trim()) throw new Error(`spa5k ${source} ${surah}:${group.from}: tidak ada teks`);
  await saveGroups(db, source, surah, [{ ...group, text }]);
  return done({ ...group, text });
}
