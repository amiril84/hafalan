import { Hono } from "hono";
import { formatInviteCode, isValidInviteCode, normalizeInviteCode } from "../../shared/invite";
import type { AppEnv } from "../env";
import { clientIp, fail } from "../lib/http";
import { checkInvite, INVITE_MESSAGES } from "../lib/invites";

export const invites = new Hono<AppEnv>();

/** GET /api/invites/:code — cek validitas kode undangan (publik, dibatasi frekuensinya). */
invites.get("/:code", async (c) => {
  try {
    const { success } = await c.env.RL_INVITE.limit({ key: `ip:${clientIp(c)}` });
    if (!success) return fail(c, 429, "rate_limited", "Terlalu banyak permintaan. Coba lagi sebentar lagi.");
  } catch {
    /* binding tidak tersedia */
  }
  const code = normalizeInviteCode(c.req.param("code"));
  if (!isValidInviteCode(code)) return c.json({ valid: false, reason: "not_found", message: INVITE_MESSAGES.not_found });
  const inv = await checkInvite(c.env.DB, code);
  if (!inv.ok) return c.json({ valid: false, reason: inv.reason, message: inv.message });
  return c.json({ valid: true, code: formatInviteCode(code), expiresAt: inv.invite.expires_at });
});
