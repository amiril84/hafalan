import { Hono } from "hono";
import type { AppEnv } from "../env";

export const health = new Hono<AppEnv>();

/**
 * Health-check: memastikan Worker hidup dan D1 terhubung serta sudah dimigrasi
 * (jumlah item Master Hafalan dari seeding §12).
 */
health.get("/", async (c) => {
  const startedAt = Date.now();
  try {
    const row = await c.env.DB.prepare(
      "SELECT COUNT(*) AS items, COALESCE(SUM(ayat_end - ayat_start + 1), 0) AS ayat FROM master_hafalan",
    ).first<{ items: number; ayat: number }>();
    return c.json({
      ok: true,
      service: "hafalanku",
      time: startedAt,
      db: { ok: true, latencyMs: Date.now() - startedAt },
      master: { items: row?.items ?? 0, ayat: row?.ayat ?? 0 },
    });
  } catch (err) {
    console.error("health: D1 error", err);
    return c.json({ ok: false, service: "hafalanku", time: startedAt, db: { ok: false } }, 503);
  }
});
