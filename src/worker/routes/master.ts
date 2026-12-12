import { Hono } from "hono";
import type { MasterListResponse } from "../../shared/types";
import type { AppEnv } from "../env";
import { loadMasterForUser } from "../lib/hafalan";
import { fail } from "../lib/http";
import { requireAuth } from "../middleware/auth";

export const master = new Hono<AppEnv>();
master.use("*", requireAuth);

/** GET /api/master — semua item Master + statusnya untuk user (§4.5). */
master.get("/", async (c) => {
  const user = c.var.user!;
  const [items, releaseCount] = await Promise.all([
    loadMasterForUser(c.env.DB, user),
    user.followsMaster && user.role !== "admin" ? countReleased(c.env.DB, user.id) : Promise.resolve(0),
  ]);
  const body: MasterListResponse = {
    items,
    followsMaster: user.followsMaster,
    totals: { items: items.length, ayat: items.reduce((n, x) => n + x.ayatCount, 0) },
    releaseCount,
  };
  return c.json(body);
});

/**
 * PUT /api/master/follow — Ikuti semua Master.
 * Catatan: baris 'added' (diambil satuan) sengaja DIPERTAHANKAN agar item itu tetap ada
 * bila user kelak berhenti mengikuti (§4.5: "Item yang sebelumnya diambil satuan tetap ada").
 */
master.put("/follow", async (c) => {
  const user = c.var.user!;
  if (user.role === "admin") return fail(c, 400, "admin_master", "Beranda admin sudah berisi semua Master.");
  await c.env.DB.prepare("UPDATE users SET follows_master = 1 WHERE id = ?").bind(user.id).run();
  return c.json({ ok: true, followsMaster: true });
});

/** DELETE /api/master/follow — Berhenti mengikuti; item yang diambil satuan tetap ada (§4.5). */
master.delete("/follow", async (c) => {
  const user = c.var.user!;
  if (user.role === "admin") return fail(c, 400, "admin_master", "Beranda admin sudah berisi semua Master.");
  const released = user.followsMaster ? await countReleased(c.env.DB, user.id) : 0;
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET follows_master = 0 WHERE id = ?").bind(user.id),
    c.env.DB.prepare("DELETE FROM user_master_items WHERE user_id = ? AND state = 'hidden'").bind(user.id),
  ]);
  return c.json({ ok: true, followsMaster: false, released });
});

/** POST /api/master/:id/add — ambil item Master satuan, atau tampilkan lagi yang disembunyikan. */
master.post("/:id/add", async (c) => {
  const user = c.var.user!;
  if (user.role === "admin") return fail(c, 400, "admin_master", "Beranda admin sudah berisi semua Master.");
  const id = c.req.param("id");
  const exists = await c.env.DB.prepare("SELECT id FROM master_hafalan WHERE id = ?").bind(id).first();
  if (!exists) return fail(c, 404, "not_found", "Item Master tidak ditemukan.");
  if (user.followsMaster) {
    await c.env.DB.prepare("DELETE FROM user_master_items WHERE user_id = ? AND master_id = ? AND state = 'hidden'").bind(user.id, id).run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO user_master_items (user_id, master_id, state, updated_at) VALUES (?, ?, 'added', ?)
       ON CONFLICT (user_id, master_id) DO UPDATE SET state = 'added', updated_at = excluded.updated_at`,
    )
      .bind(user.id, id, Date.now())
      .run();
  }
  return c.json({ ok: true });
});

/** Jumlah item Master yang akan lepas dari daftar bila user berhenti mengikuti. */
export async function countReleased(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM master_hafalan m
        WHERE NOT EXISTS (SELECT 1 FROM user_master_items x WHERE x.user_id = ?1 AND x.master_id = m.id)
          AND NOT EXISTS (SELECT 1 FROM user_hafalan h WHERE h.user_id = ?1 AND h.surah = m.surah AND h.ayat_start = m.ayat_start AND h.ayat_end = m.ayat_end)`,
    )
    .bind(userId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
