/** Bentuk data API yang dipakai bersama oleh Worker dan SPA. */

export type HafalanSource = "master" | "pribadi";
export type HafalanStatus = "belum" | "proses" | "hafal";

export interface HafalanItem {
  surah: number;
  ayatStart: number;
  ayatEnd: number;
  ayatCount: number;
  memorized: number;
  status: HafalanStatus;
  source: HafalanSource;
  /** id item Master jika rentang ini juga ada di Master (dipakai admin untuk hapus). */
  masterId: string | null;
}

export interface RequestCard {
  id: string;
  surah: number;
  ayatStart: number;
  ayatEnd: number;
  ayatCount: number;
  status: "pending" | "rejected";
  reason: string | null;
  createdAt: number;
}

export interface HafalanSummary {
  ayat: number;
  memorized: number;
  hafal: number;
  proses: number;
  belum: number;
}

export interface HafalanListResponse {
  items: HafalanItem[];
  requests: RequestCard[];
  summary: HafalanSummary;
  master: { items: number; ayat: number };
  followsMaster: boolean;
}

export type MasterItemState = "in_list" | "available" | "hidden";

export interface MasterListItem {
  id: string;
  surah: number;
  ayatStart: number;
  ayatEnd: number;
  ayatCount: number;
  state: MasterItemState;
  /** true jika rentang yang sama juga ada sebagai hafalan pribadi user. */
  viaPribadi: boolean;
}

export interface MasterListResponse {
  items: MasterListItem[];
  followsMaster: boolean;
  totals: { items: number; ayat: number };
  /** Jumlah item yang akan lepas jika berhenti mengikuti (0 bila tidak mengikuti). */
  releaseCount: number;
}

export interface AdminMasterItem {
  id: string;
  surah: number;
  ayatStart: number;
  ayatEnd: number;
  ayatCount: number;
  users: number;
  createdAt: number;
}

/** Status hafalan dari jumlah ayat yang ditandai (§4.3). */
export function hafalanStatus(memorized: number, total: number): HafalanStatus {
  if (memorized <= 0) return "belum";
  if (memorized >= total) return "hafal";
  return "proses";
}

export interface Ayat {
  /** Nomor ayat dalam surat. */
  n: number;
  arab: string;
  latin: string;
  /** Terjemahan Kemenag (bahasa Indonesia). */
  id: string;
  /** URL audio murattal as-Sudais (equran `audio["03"]`). */
  audio: string;
}

export interface SurahText {
  surah: number;
  ayat: Ayat[];
}

export interface HafalanDetailResponse {
  item: HafalanItem;
  /** Nomor ayat (dalam rentang) yang sudah ditandai hafal. */
  memorizedAyat: number[];
  prev: { surah: number; ayatStart: number; ayatEnd: number } | null;
  next: { surah: number; ayatStart: number; ayatEnd: number } | null;
  /** Posisi dalam daftar user (1-based) dan jumlahnya. */
  position: number;
  total: number;
}
