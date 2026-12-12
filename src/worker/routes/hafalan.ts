import { Hono } from "hono";
import { formatHafalan, parseRangeSlug, validateRange } from "../../shared/hafalan";
import type { HafalanDetailResponse, HafalanListResponse, RequestCard } from "../../shared/types";
import type { AppEnv } from "../env";
import { loadProgress, loadUserList, rangeKey, summarize } from "../lib/hafalan";
import { fail } from "../lib/http";
import { requireAuth } from "../middleware/auth";

export const hafalan = new Hono<AppEnv>();
hafalan.use("*", requireAuth);

/** GET /api/hafalan — daftar hafalan user beserta progres + card permintaan menunggu/ditolak (§4.3). */
hafalan.get("/", async (c) => {
  const user = c.var.user!;
  const db = c.env.DB;
  const [items, reqs, master] = await Promise.all([
    loadUserList(db, user),
    user.role === "admin"
      ? Promise.resolve({ results: [] as Array<Record<string, unknown>> })
      : db
          .prepare(
            `SELECT id, surah, ayat_start, ayat_end, status, reason, created_at FROM hafalan_requests
              WHERE user_id = ? AND (status = 'pending' OR (status = 'rejected' AND dismissed_at IS NULL))`,
          )
          .bind(user.id)
          .all<Record<string, unknown>>(),
    db.prepare("SELECT COUNT(*) AS items, COALESCE(SUM(ayat_end - ayat_start + 1), 0) AS ayat FROM master_hafalan").first<{ items: number; ayat: number }>(),
  ]);
  const requests: RequestCard[] = reqs.results.map((r) => ({
    id: r.id as string,
    surah: r.surah as number,
    ayatStart: r.ayat_start as number,
    ayatEnd: r.ayat_end as number,
    ayatCount: (r.ayat_end as number) - (r.ayat_start as number) + 1,
    status: r.status as RequestCard["status"],
    reason: (r.reason as string | null) ?? null,
    createdAt: r.created_at as number,
  }));
  const body: HafalanListResponse = {
    items,
    requests,
    summary: summarize(items),
    master: { items: master?.items ?? 0, ayat: master?.ayat ?? 0 },
    followsMaster: user.followsMaster,
  };
  return c.json(body);
});

function parseRange(surahParam: string, rangeParam: string) {
  const parsed = parseRangeSlug(rangeParam);
  const range = parsed && { surah: Number(surahParam), ...parsed };
  return range && !validateRange(range) ? range : null;
}

/** GET /api/hafalan/:surah/:range — detail + ayat yang sudah ditandai + hafalan sebelum/sesudah (§4.4). */
hafalan.get("/:surah/:range", async (c) => {
  const user = c.var.user!;
  const range = parseRange(c.req.param("surah"), c.req.param("range"));
  if (!range) return fail(c, 400, "invalid_range", "Rentang hafalan tidak valid.");
  const [list, progress] = await Promise.all([loadUserList(c.env.DB, user), loadProgress(c.env.DB, user.id)]);
  const idx = list.findIndex((x) => rangeKey(x) === rangeKey(range));
  if (idx < 0) return fail(c, 403, "not_in_list", "Hafalan ini tidak ada di daftarmu.");
  const item = list[idx]!;
  const done = progress.get(item.surah) ?? new Set<number>();
  const memorizedAyat: number[] = [];
  for (let a = item.ayatStart; a <= item.ayatEnd; a++) if (done.has(a)) memorizedAyat.push(a);
  const pick = (i: number) => {
    const x = list[i];
    return x ? { surah: x.surah, ayatStart: x.ayatStart, ayatEnd: x.ayatEnd } : null;
  };
  const body: HafalanDetailResponse = { item, memorizedAyat, prev: pick(idx - 1), next: pick(idx + 1), position: idx + 1, total: list.length };
  return c.json(body);
});

/** DELETE /api/hafalan/:surah/:range — hapus dari daftar user (§4.3, §10.2). Progres tidak dihapus. */
hafalan.delete("/:surah/:range", async (c) => {
  const user = c.var.user!;
  if (user.role === "admin") return fail(c, 400, "use_master_delete", "Admin menghapus hafalan lewat Master Hafalan.");
  const range = parseRange(c.req.param("surah"), c.req.param("range"));
  if (!range) return fail(c, 400, "invalid_range", "Rentang hafalan tidak valid.");

  const list = await loadUserList(c.env.DB, user);
  const item = list.find((x) => rangeKey(x) === rangeKey(range));
  if (!item) return fail(c, 404, "not_in_list", "Hafalan ini tidak ada di daftarmu.");

  const db = c.env.DB;
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db.prepare("DELETE FROM user_hafalan WHERE user_id = ? AND surah = ? AND ayat_start = ? AND ayat_end = ?").bind(user.id, range.surah, range.ayatStart, range.ayatEnd),
  ];
  if (item.masterId) {
    stmts.push(
      user.followsMaster
        ? db
            .prepare(
              `INSERT INTO user_master_items (user_id, master_id, state, updated_at) VALUES (?, ?, 'hidden', ?)
               ON CONFLICT (user_id, master_id) DO UPDATE SET state = 'hidden', updated_at = excluded.updated_at`,
            )
            .bind(user.id, item.masterId, now)
        : db.prepare("DELETE FROM user_master_items WHERE user_id = ? AND master_id = ?").bind(user.id, item.masterId),
    );
  }
  await db.batch(stmts);
  return c.json({ ok: true, message: `${formatHafalan(range)} dihapus dari daftarmu.` });
});
