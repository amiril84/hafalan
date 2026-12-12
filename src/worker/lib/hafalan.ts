import { ayatCount, compareRange, type AyatRange } from "../../shared/hafalan";
import { hafalanStatus, type HafalanItem, type HafalanSummary, type MasterListItem } from "../../shared/types";
import type { SessionUser } from "../env";

export interface RangeRow {
  id: string;
  surah: number;
  ayat_start: number;
  ayat_end: number;
}

export const rangeKey = (r: AyatRange) => `${r.surah}:${r.ayatStart}:${r.ayatEnd}`;
const toRange = (r: RangeRow): AyatRange => ({ surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end });

/** Set ayat yang sudah ditandai hafal, per surat. */
export async function loadProgress(db: D1Database, userId: string): Promise<Map<number, Set<number>>> {
  const { results } = await db.prepare("SELECT surah, ayat FROM ayat_progress WHERE user_id = ?").bind(userId).all<{ surah: number; ayat: number }>();
  const map = new Map<number, Set<number>>();
  for (const r of results) {
    let s = map.get(r.surah);
    if (!s) map.set(r.surah, (s = new Set()));
    s.add(r.ayat);
  }
  return map;
}

export function countMemorized(progress: Map<number, Set<number>>, r: AyatRange): number {
  const s = progress.get(r.surah);
  if (!s) return 0;
  let n = 0;
  for (let a = r.ayatStart; a <= r.ayatEnd; a++) if (s.has(a)) n++;
  return n;
}

const ALL_MASTER = "SELECT id, surah, ayat_start, ayat_end FROM master_hafalan";

/** Item Master yang ada di daftar user: mengikuti Master (kecuali 'hidden') atau diambil satuan ('added'). */
const USER_MASTER = `SELECT m.id, m.surah, m.ayat_start, m.ayat_end FROM master_hafalan m
  LEFT JOIN user_master_items x ON x.master_id = m.id AND x.user_id = ?1
  WHERE (?2 = 1 AND (x.state IS NULL OR x.state <> 'hidden')) OR x.state = 'added'`;

const USER_PRIBADI = "SELECT id, surah, ayat_start, ayat_end FROM user_hafalan WHERE user_id = ?";

/**
 * Daftar hafalan user (§10.1): gabungan Master (diikuti/satuan) + pribadi, dedupe per rentang
 * dengan sumber "Pribadi" diutamakan, terurut surat lalu ayat. Admin = semua Master.
 */
export async function loadUserList(db: D1Database, user: SessionUser): Promise<HafalanItem[]> {
  const isAdmin = user.role === "admin";
  const [masterRes, pribadiRes, allMaster, progress] = await Promise.all([
    isAdmin ? db.prepare(ALL_MASTER).all<RangeRow>() : db.prepare(USER_MASTER).bind(user.id, user.followsMaster ? 1 : 0).all<RangeRow>(),
    isAdmin ? Promise.resolve({ results: [] as RangeRow[] }) : db.prepare(USER_PRIBADI).bind(user.id).all<RangeRow>(),
    isAdmin ? Promise.resolve(null) : db.prepare(ALL_MASTER).all<RangeRow>(),
    loadProgress(db, user.id),
  ]);

  const masterIdByKey = new Map<string, string>();
  for (const m of (allMaster ?? masterRes).results) masterIdByKey.set(rangeKey(toRange(m)), m.id);

  const byKey = new Map<string, HafalanItem>();
  const add = (row: RangeRow, source: HafalanItem["source"]) => {
    const r = toRange(row);
    const key = rangeKey(r);
    if (byKey.get(key)?.source === "pribadi") return;
    const total = ayatCount(r);
    const memorized = countMemorized(progress, r);
    byKey.set(key, {
      ...r,
      ayatCount: total,
      memorized,
      status: hafalanStatus(memorized, total),
      source,
      masterId: masterIdByKey.get(key) ?? null,
    });
  };
  for (const row of masterRes.results) add(row, "master");
  for (const row of pribadiRes.results) add(row, "pribadi");
  return [...byKey.values()].sort(compareRange);
}

export function summarize(items: HafalanItem[]): HafalanSummary {
  const s: HafalanSummary = { ayat: 0, memorized: 0, hafal: 0, proses: 0, belum: 0 };
  for (const it of items) {
    s.ayat += it.ayatCount;
    s.memorized += it.memorized;
    s[it.status]++;
  }
  return s;
}

/** Status setiap item Master untuk user (§4.5). */
export async function loadMasterForUser(db: D1Database, user: SessionUser): Promise<MasterListItem[]> {
  const [all, states, pribadi] = await Promise.all([
    db.prepare(`${ALL_MASTER}`).all<RangeRow>(),
    db.prepare("SELECT master_id, state FROM user_master_items WHERE user_id = ?").bind(user.id).all<{ master_id: string; state: string }>(),
    db.prepare(USER_PRIBADI).bind(user.id).all<RangeRow>(),
  ]);
  const stateById = new Map(states.results.map((s) => [s.master_id, s.state]));
  const pribadiKeys = new Set(pribadi.results.map((p) => rangeKey(toRange(p))));
  const isAdmin = user.role === "admin";
  return all.results
    .map((m): MasterListItem => {
      const r = toRange(m);
      const st = stateById.get(m.id);
      const viaPribadi = pribadiKeys.has(rangeKey(r));
      let state: MasterListItem["state"];
      if (isAdmin) state = "in_list";
      else if (user.followsMaster) state = st === "hidden" ? (viaPribadi ? "in_list" : "hidden") : "in_list";
      else state = st === "added" || viaPribadi ? "in_list" : "available";
      return { id: m.id, ...r, ayatCount: ayatCount(r), state, viaPribadi };
    })
    .sort(compareRange);
}

/** Jumlah pengguna (selain admin) yang memiliki item Master di daftarnya (§5.1). */
export const MASTER_USERS_SQL = `(SELECT COUNT(*) FROM users u WHERE u.role = 'user' AND (
    (u.follows_master = 1 AND NOT EXISTS (SELECT 1 FROM user_master_items x WHERE x.user_id = u.id AND x.master_id = m.id AND x.state = 'hidden'))
    OR EXISTS (SELECT 1 FROM user_master_items x WHERE x.user_id = u.id AND x.master_id = m.id AND x.state = 'added')))`;
