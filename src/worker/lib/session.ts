import type { Context } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import type { AppEnv } from "../env";
import { SESSION_COOKIE, SESSION_TTL } from "./config";
import { randomToken, sha256Hex } from "./crypto";
import { parseDevice } from "./device";

export function setSessionCookie(c: Context<AppEnv>, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL / 1000),
  });
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
}

/** Buat sesi baru untuk perangkat ini; DB hanya menyimpan hash token (§3.4). */
export async function createSession(c: Context<AppEnv>, userId: string, now = Date.now()): Promise<void> {
  const token = randomToken();
  const id = await sha256Hex(token);
  const ua = c.req.header("user-agent") ?? null;
  const device = parseDevice(ua, {
    platform: c.req.header("sec-ch-ua-platform"),
    mobile: c.req.header("sec-ch-ua-mobile"),
  });
  const cf = (c.req.raw as Request & { cf?: { country?: string; city?: string } }).cf;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, user_agent, device_type, device_label, country, city)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, userId, now, now + SESSION_TTL, now, ua?.slice(0, 512) ?? null, device.type, device.label, cf?.country ?? null, cf?.city ?? null),
    c.env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(now, userId),
  ]);
  setSessionCookie(c, token);
}
