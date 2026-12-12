import { ayatCount, validateRange, type AyatRange } from "../../shared/hafalan";
import type { RequestStatus, UserRequest } from "../../shared/types";

export interface RequestRow {
  id: string;
  user_id: string;
  surah: number;
  ayat_start: number;
  ayat_end: number;
  status: RequestStatus;
  reason: string | null;
  added_to_master: number;
  created_at: number;
  decided_at: number | null;
}

/** Batas permintaan yang masih menunggu per user (§4.6). */
export const MAX_PENDING_REQUESTS = 10;
/** Panjang maksimal alasan penolakan (§5.3). */
export const REJECT_REASON_MAX = 300;

export function presentRequest(r: RequestRow): UserRequest {
  const range = { surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end };
  return {
    id: r.id,
    ...range,
    ayatCount: ayatCount(range),
    status: r.status,
    reason: r.reason,
    addedToMaster: r.added_to_master === 1,
    createdAt: r.created_at,
    decidedAt: r.decided_at,
  };
}

/** Baca {surah, ayatStart, ayatEnd} dari body. Mengembalikan rentang atau pesan galat. */
export function readRangeBody(body: Record<string, unknown> | null): AyatRange | string {
  if (!body) return "Data tidak valid.";
  const range = { surah: Number(body.surah), ayatStart: Number(body.ayatStart), ayatEnd: Number(body.ayatEnd) };
  return validateRange(range) ?? range;
}

export const REQUEST_COLUMNS = "id, user_id, surah, ayat_start, ayat_end, status, reason, added_to_master, created_at, decided_at";
