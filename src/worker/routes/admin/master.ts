import { Hono } from "hono";
import { ayatCount, compareRange, formatHafalan, rangesOverlap, sameRange } from "../../../shared/hafalan";
import type { AdminMasterItem } from "../../../shared/types";
import type { AppEnv } from "../../env";
import { MASTER_USERS_SQL } from "../../lib/hafalan";
import { fail, readJson } from "../../lib/http";
import { readRangeBody } from "../../lib/requests";

export const adminMaster = new Hono<AppEnv>();

type Row = { id: string; surah: number; ayat_start: number; ayat_end: number; created_at: number; users: number };

const present = (r: Row): AdminMasterItem => {
  const range = { surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end };
  return { id: r.id, ...range, ayatCount: ayatCount(range), users: r.users, createdAt: r.created_at };
};

/** GET /api/admin/master — daftar Master + jumlah pengguna per item (§5.2). */
adminMaster.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT m.*, ${MASTER_USERS_SQL} AS users FROM master_hafalan m`).all<Row>();
  return c.json({ items: results.map(present).sort(compareRange) });
});

/**
 * POST /api/admin/master — {surah, ayatStart, ayatEnd, force?} → tambah langsung ke Master (§4.6).
 * Sama persis → 409 `already_in_master`; tumpang tindih → 409 `overlap` kecuali `force`.
 */
adminMaster.post("/", async (c) => {
  const body = await readJson(c);
  const range = readRangeBody(body);
  if (typeof range === "string") return fail(c, 400, "invalid_range", range);
  const { results } = await c.env.DB.prepare("SELECT id, surah, ayat_start, ayat_end FROM master_hafalan WHERE surah = ?").bind(range.surah).all<Row>();
  const same = results.map((r) => ({ surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end }));
  if (same.some((m) => sameRange(m, range))) return fail(c, 409, "already_in_master", "Hafalan ini sudah ada di Master Hafalan.");
  const overlaps = same.filter((m) => rangesOverlap(m, range)).sort(compareRange);
  if (overlaps.length && body?.force !== true)
    return fail(c, 409, "overlap", `Rentang ini tumpang tindih dengan ${overlaps.map(formatHafalan).join(", ")} di Master.`, { overlaps });
  const id = crypto.randomUUID();
  const now = Date.now();
  await c.env.DB.prepare("INSERT INTO master_hafalan (id, surah, ayat_start, ayat_end, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, range.surah, range.ayatStart, range.ayatEnd, c.var.user!.id, now)
    .run();
  const row = await c.env.DB.prepare(`SELECT m.*, ${MASTER_USERS_SQL} AS users FROM master_hafalan m WHERE m.id = ?`).bind(id).first<Row>();
  return c.json({ item: present(row!) }, 201);
});

/** GET /api/admin/master/:id/impact — jumlah pengguna terdampak jika item dihapus (§5.1). */
adminMaster.get("/:id/impact", async (c) => {
  const row = await c.env.DB.prepare(`SELECT m.*, ${MASTER_USERS_SQL} AS users FROM master_hafalan m WHERE m.id = ?`).bind(c.req.param("id")).first<Row>();
  if (!row) return fail(c, 404, "not_found", "Item Master tidak ditemukan.");
  const item = present(row);
  return c.json({ item, users: item.users, title: formatHafalan(item) });
});

/** DELETE /api/admin/master/:id — hapus dari Master. Hafalan pribadi & progres tidak tersentuh. */
adminMaster.delete("/:id", async (c) => {
  const id = c.req.param("id");
  const [, del] = await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM user_master_items WHERE master_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM master_hafalan WHERE id = ?").bind(id),
  ]);
  if (!del!.meta.changes) return fail(c, 404, "not_found", "Item Master tidak ditemukan.");
  return c.json({ ok: true });
});
