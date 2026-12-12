/** Sumber tafsir (§4.7, §9.2, K1). Dipakai bersama oleh Worker dan SPA. */

export type TafsirSourceId = "mukhtashar" | "saadi" | "kemenag";

export interface TafsirSource {
  id: TafsirSourceId;
  /** Label pendek untuk pilihan sumber. */
  label: string;
  /** Nama kitab lengkap. */
  title: string;
  /** Penulis/penyusun. */
  author: string;
  /** Asal data yang dipakai aplikasi. */
  data: string;
}

/** Rilis spa5k/tafsir_api yang dipakai; dikunci agar data tidak berubah diam-diam. */
export const TAFSIR_API_VERSION = "v1.2.3";

export const TAFSIR_SOURCES: Record<TafsirSourceId, TafsirSource> = {
  mukhtashar: {
    id: "mukhtashar",
    label: "Al-Mukhtashar",
    title: "Tafsir Al-Mukhtashar",
    author: "Markaz Tafsir li ad-Dirasat al-Qur'aniyah, Riyadh",
    data: `QuranEnc, melalui spa5k/tafsir_api ${TAFSIR_API_VERSION}`,
  },
  saadi: {
    id: "saadi",
    label: "As-Sa'di",
    title: "Tafsir As-Sa'di (Taisir al-Karim ar-Rahman)",
    author: "Syaikh Abdurrahman bin Nashir as-Sa'di",
    data: `spa5k/tafsir_api ${TAFSIR_API_VERSION}`,
  },
  kemenag: {
    id: "kemenag",
    label: "Kemenag",
    title: "Tafsir Kemenag RI (Tahlili)",
    author: "Kementerian Agama Republik Indonesia",
    data: "equran.id",
  },
};

export const TAFSIR_SOURCE_IDS: TafsirSourceId[] = ["mukhtashar", "saadi", "kemenag"];
export const DEFAULT_TAFSIR: TafsirSourceId = "mukhtashar";

export function isTafsirSource(v: unknown): v is TafsirSourceId {
  return typeof v === "string" && (TAFSIR_SOURCE_IDS as string[]).includes(v);
}

/** Edisi spa5k/tafsir_api untuk sumber yang diambil dari sana. */
export const SPA5K_EDITIONS: Partial<Record<TafsirSourceId, string>> = {
  mukhtashar: "indonesian-mokhtasar",
  saadi: "id-tafsir-as-saadi",
};

export interface TafsirResponse {
  source: TafsirSourceId;
  surah: number;
  /** Ayat yang diminta. */
  ayat: number;
  /** Rentang ayat yang dibahas bersama dalam teks ini (from === to bila hanya satu ayat). */
  from: number;
  to: number;
  /** Kosong bila sumber tidak memuat tafsir untuk ayat ini. */
  text: string;
}

export interface TafsirPart {
  /** Teks yang ditampilkan untuk ayat ini. */
  text: string;
  /** Rentang ayat yang dicakup teks ini. */
  from: number;
  to: number;
  /** true bila teks ini potongan dari pembahasan kelompok yang lebih besar. */
  partial: boolean;
}

const MARKER = /^\((\d+)(?:\s*[-–]\s*(\d+))?\)\s/;

/**
 * Ambil bagian tafsir untuk satu ayat dari teks yang membahas ayat `from`–`to` sekaligus.
 * As-Sa'di menulis satu kelompok sebagai: kutipan terjemahan semua ayat, lalu paragraf berpenanda
 * "(198) …", "(199) …", "(200-202) …". Bagian sebuah penanda berlanjut sampai penanda berikutnya.
 * Bila ayat ini tidak punya penanda (atau teks tanpa penanda), seluruh teks dipakai.
 */
export function tafsirPart(text: string, from: number, to: number, ayat: number): TafsirPart {
  const whole: TafsirPart = { text, from, to, partial: false };
  if (to <= from) return whole;
  const paragraphs = text.split(/\n\s*\n/);
  const sections: Array<{ from: number; to: number; paras: string[] }> = [];
  let lastEnd = from - 1;
  for (const p of paragraphs) {
    const m = MARKER.exec(p.trim());
    const a = m ? Number(m[1]) : NaN;
    const b = m ? Number(m[2] ?? m[1]) : NaN;
    // Penanda sah: di dalam kelompok, berurutan naik, dan rentangnya wajar.
    if (m && a > lastEnd && a >= from && b <= to && b >= a) {
      sections.push({ from: a, to: b, paras: [p.trim()] });
      lastEnd = b;
    } else if (sections.length) {
      sections[sections.length - 1].paras.push(p.trim());
    }
  }
  const s = sections.find((x) => ayat >= x.from && ayat <= x.to);
  if (!s) return whole;
  return { text: s.paras.filter(Boolean).join("\n\n"), from: s.from, to: s.to, partial: true };
}
