import { createMiddleware } from "hono/factory";
import { getCookie } from "hono/cookie";
import type { AppEnv } from "../env";
import { SESSION_COOKIE, SESSION_TOUCH_INTERVAL, SESSION_TTL } from "../lib/config";
import { sha256Hex } from "../lib/crypto";
import { fail } from "../lib/http";
import { setSessionCookie } from "../lib/session";
import { toSessionUser, type UserRow } from "../lib/users";

/** Muat sesi dari cookie (jika ada) ke c.var.user; perpanjang sesi secara sliding. */
export const loadSession = createMiddleware<AppEnv>(async (c, next) => {
  c.set("user", null);
  c.set("sessionId", null);
  const token = getCookie(c, SESSION_COOKIE);
  if (token && token.length >= 32 && token.length <= 64) {
    const now = Date.now();
    const id = await sha256Hex(token);
    const row = await c.env.DB.prepare(
      `SELECT s.last_seen_at AS s_last_seen, u.id, u.email, u.name, u.follows_master
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.status = 'active'`,
    )
      .bind(id, now)
      .first<Pick<UserRow, "id" | "email" | "name" | "follows_master"> & { s_last_seen: number }>();
    if (row) {
      c.set("user", toSessionUser(c.env, row));
      c.set("sessionId", id);
      // Perbarui akses terakhir & masa sesi paling sering tiap 5 menit.
      if (now - row.s_last_seen >= SESSION_TOUCH_INTERVAL) {
        await c.env.DB.batch([
          c.env.DB.prepare("UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?").bind(now, now + SESSION_TTL, id),
          c.env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(now, row.id),
        ]);
        setSessionCookie(c, token);
      }
    }
  }
  await next();
});

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.var.user) return fail(c, 401, "unauthorized", "Silakan masuk terlebih dahulu.");
  await next();
});

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.var.user) return fail(c, 401, "unauthorized", "Silakan masuk terlebih dahulu.");
  if (c.var.user.role !== "admin") return fail(c, 403, "forbidden", "Halaman ini khusus admin.");
  await next();
});

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Perlindungan CSRF: permintaan yang mengubah data wajib ber-Origin sama (§11). */
export const checkOrigin = createMiddleware<AppEnv>(async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method)) {
    const origin = c.req.header("origin");
    const self = new URL(c.req.url).origin;
    const allowed = origin === self || (!!c.env.APP_URL && origin === new URL(c.env.APP_URL).origin);
    if (!allowed) return fail(c, 403, "bad_origin", "Permintaan ditolak (origin tidak valid).");
  }
  await next();
});
