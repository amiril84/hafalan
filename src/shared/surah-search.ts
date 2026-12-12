import { SURAHS, type Surah } from "./surahs";

/**
 * Kunci pencarian longgar untuk nama Latin surat (§4.6): "Al-Baqarah", "al baqoroh",
 * "baqara", "Ali Imron" → kunci yang sama. Artikel "al-/an-/as-…" di depan, tanda baca,
 * huruf ganda, dan variasi vokal/ejaan umum di Indonesia diabaikan.
 */
export function looseKey(s: string): string {
  let k = s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z\s-]/g, "")
    .trim();
  // Buang artikel di depan setiap kata ("al-", "an ", "asy-", "adh-"...).
  k = k.replace(/(^|[\s-])(al|an|ar|as|asy|ash|at|ad|adh|adz|az|ats)[\s-]+/g, "$1");
  k = k
    .replace(/[\s-]/g, "")
    .replace(/sy|sh/g, "s")
    .replace(/dz|dh|zh/g, "z")
    .replace(/ts/g, "s")
    .replace(/th/g, "t")
    .replace(/kh/g, "h")
    .replace(/q/g, "k")
    .replace(/o/g, "a")
    .replace(/[ei]/g, "i")
    .replace(/(.)\1+/g, "$1")
    .replace(/h$/, "");
  return k;
}

const ARABIC_MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const arabicKey = (s: string) =>
  s
    .replace(ARABIC_MARKS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/\s/g, "");

const INDEX = SURAHS.map((s) => ({ s, latin: looseKey(s.name), arabic: arabicKey(s.arabic), meaning: s.meaning.toLowerCase() }));

/**
 * Cari surat menurut nama Latin (longgar), nomor, nama Arab, atau arti.
 * Hanya kelompok kecocokan terbaik yang dikembalikan: nama sama/diawali kata kunci; bila tidak ada,
 * nama yang memuat kata kunci; bila tidak ada juga, arti surat. Jadi "nas" → An-Nas, An-Nasr (bukan Yunus).
 */
export function searchSurahs(query: string): readonly Surah[] {
  const q = query.trim();
  if (!q) return SURAHS;
  if (/^\d{1,3}$/.test(q)) {
    const n = Number(q);
    const exact = SURAHS.filter((s) => s.number === n);
    return [...exact, ...SURAHS.filter((s) => s.number !== n && String(s.number).startsWith(q))];
  }
  if (/[\u0600-\u06FF]/.test(q)) {
    const k = arabicKey(q);
    return INDEX.filter((x) => x.arabic.includes(k)).map((x) => x.s);
  }
  const k = looseKey(q);
  const lower = q.toLowerCase();
  if (!k) return SURAHS;
  const scored: Array<[number, Surah]> = [];
  for (const x of INDEX) {
    let score = -1;
    if (x.latin === k) score = 0;
    else if (x.latin.startsWith(k)) score = 1;
    else if (x.latin.includes(k)) score = 2;
    else if (k.length > 3 && x.latin === k.replace(/[ai]$/, ""))
      score = 1; // "kahfi" → "Al-Kahf"
    else if (x.meaning.includes(lower)) score = 3;
    if (score >= 0) scored.push([score, x.s]);
  }
  const best = Math.min(...scored.map((x) => Math.max(1, x[0])));
  return scored
    .filter((x) => Math.max(1, x[0]) === best)
    .sort((a, b) => a[0] - b[0] || a[1].number - b[1].number)
    .map((x) => x[1]);
}
