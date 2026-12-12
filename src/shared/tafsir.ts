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
