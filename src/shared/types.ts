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

/* ───────────────────────── Permintaan & admin (Tahap 7) ───────────────────────── */

export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

/** Permintaan hafalan milik user (Permintaan saya, §4.8). */
export interface UserRequest {
  id: string;
  surah: number;
  ayatStart: number;
  ayatEnd: number;
  ayatCount: number;
  status: RequestStatus;
  reason: string | null;
  addedToMaster: boolean;
  createdAt: number;
  decidedAt: number | null;
}

/** Rentang singkat (untuk daftar tumpang tindih). */
export interface RangeRef {
  surah: number;
  ayatStart: number;
  ayatEnd: number;
}

/** Hasil POST /api/requests. */
export interface CreateRequestResponse {
  result: "pending" | "added_from_master";
  request?: UserRequest;
}

/** Permintaan di tab Admin → Permintaan (§5.3). */
export interface AdminRequest extends UserRequest {
  user: { id: string; name: string; email: string };
  /** Item Master yang beririsan dengan rentang ini. */
  overlapsMaster: RangeRef[];
  /** true jika rentangnya sama persis dengan item Master. */
  inMaster: boolean;
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  status: "active" | "disabled";
  createdAt: number;
  invite: { code: string; label: string | null } | null;
  lastSeenAt: number | null;
  lastDevice: string | null;
  followsMaster: boolean;
  /** x/y ayat dan hafalan selesai a/b (§5.5). */
  progress: { memorized: number; ayat: number; hafal: number; items: number };
  pendingRequests: number;
}

export interface AdminSession {
  key: string;
  deviceLabel: string | null;
  deviceType: string | null;
  country: string | null;
  city: string | null;
  createdAt: number;
  lastSeenAt: number;
  active: boolean;
}

export interface AdminUserDetail {
  user: AdminUserSummary;
  sessions: AdminSession[];
  items: HafalanItem[];
  requests: UserRequest[];
}
