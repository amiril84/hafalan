/** Qari yang tersedia (§6). Audio per ayat, diputar lewat proxy Worker /api/audio/:qari/:surah/:ayat. */
export type QariId = "sudais" | "shuraim";

export interface Qari {
  id: QariId;
  name: string;
  short: string;
  /** URL file MP3 per ayat di sumber aslinya. */
  source: (surah: number, ayat: number) => string;
}

const pad = (surah: number, ayat: number) => `${String(surah).padStart(3, "0")}${String(ayat).padStart(3, "0")}`;

export const QARIS: Record<QariId, Qari> = {
  sudais: {
    id: "sudais",
    name: "Syaikh Abdurrahman as-Sudais",
    short: "as-Sudais",
    // Sama dengan field audio["03"] di API equran.id v2.
    source: (s, a) => `https://cdn.equran.id/audio-partial/Abdurrahman-as-Sudais/${pad(s, a)}.mp3`,
  },
  shuraim: {
    id: "shuraim",
    name: "Syaikh Sa'ud asy-Syuraim",
    short: "asy-Syuraim",
    source: (s, a) => `https://everyayah.com/data/Saood_ash-Shuraym_128kbps/${pad(s, a)}.mp3`,
  },
};

export const QARI_IDS = Object.keys(QARIS) as QariId[];
export const DEFAULT_QARI: QariId = "sudais";

export function isQariId(v: unknown): v is QariId {
  return typeof v === "string" && v in QARIS;
}
