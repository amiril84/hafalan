import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireAuth } from "../middleware/auth";

export const me = new Hono<AppEnv>();

/** GET /api/me — profil, peran, followsMaster, dan jumlah permintaan menunggu (admin). */
me.get("/", requireAuth, async (c) => {
  const user = c.var.user!;
  let pendingRequests = 0;
  if (user.role === "admin") {
    const row = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM hafalan_requests WHERE status = 'pending'").first<{ n: number }>();
    pendingRequests = row?.n ?? 0;
  }
  return c.json({ ...user, pendingRequests });
});
