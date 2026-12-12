import { Hono } from "hono";
import {
  DEFAULT_INVITE_DAYS, formatInviteCode, INVITE_ALPHABET, INVITE_CODE_LENGTH, INVITE_DAYS, inviteLink, inviteStatus,
  inviteWhatsappText,
} from "../../../shared/invite";
import type { AppEnv } from "../../env";
import { DAY } from "../../lib/config";
import { randomString } from "../../lib/crypto";
import { fail, readJson } from "../../lib/http";
import type { InviteRow } from "../../lib/invites";

export const adminInvites = new Hono<AppEnv>();

type InviteListRow = InviteRow & { used_by_name: string | null; used_by_email: string | null };

function present(appUrl: string, r: InviteListRow, now = Date.now()) {
  return {
    id: r.id,
    code: formatInviteCode(r.code),
    label: r.label,
    status: inviteStatus(r, now),
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    usedAt: r.used_at,
    usedBy: r.used_by ? { id: r.used_by, name: r.used_by_name, email: r.used_by_email } : null,
    revokedAt: r.revoked_at,
    link: inviteLink(appUrl, r.code),
    whatsappText: inviteWhatsappText(appUrl, r.code, r.expires_at),
  };
}

const LIST_SQL = `SELECT i.*, u.name AS used_by_name, u.email AS used_by_email
                    FROM invites i LEFT JOIN users u ON u.id = i.used_by`;

/** GET /api/admin/invites — daftar undangan, terbaru di atas (§5.4). */
adminInvites.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(`${LIST_SQL} ORDER BY i.created_at DESC LIMIT 500`).all<InviteListRow>();
  const now = Date.now();
  return c.json({ invites: results.map((r) => present(c.env.APP_URL, r, now)) });
});

/** POST /api/admin/invites — { label?, days? } → buat undangan (§3.1). */
adminInvites.post("/", async (c) => {
  const body = (await readJson(c)) ?? {};
  const label = typeof body.label === "string" ? body.label.trim().replace(/\s+/g, " ") : "";
  if (label.length > 60) return fail(c, 400, "invalid_label", "Label maksimal 60 karakter.");
  const days = body.days === undefined ? DEFAULT_INVITE_DAYS : Number(body.days);
  if (!(INVITE_DAYS as readonly number[]).includes(days)) return fail(c, 400, "invalid_days", "Masa berlaku harus 1, 3, 7, 14, atau 30 hari.");

  const now = Date.now();
  const id = crypto.randomUUID();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomString(INVITE_ALPHABET, INVITE_CODE_LENGTH);
    try {
      await c.env.DB.prepare(
        "INSERT INTO invites (id, code, label, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
        .bind(id, code, label || null, c.var.user!.id, now, now + days * DAY)
        .run();
      const row = await c.env.DB.prepare(`${LIST_SQL} WHERE i.id = ?`).bind(id).first<InviteListRow>();
      return c.json({ invite: present(c.env.APP_URL, row!, now) }, 201);
    } catch (err) {
      if (!String(err).includes("UNIQUE")) throw err; // kode bentrok → coba kode lain
    }
  }
  return fail(c, 500, "code_collision", "Gagal membuat kode unik. Coba lagi.");
});

/** POST /api/admin/invites/:id/revoke — cabut undangan yang masih aktif. */
adminInvites.post("/:id/revoke", async (c) => {
  const now = Date.now();
  const res = await c.env.DB.prepare(
    "UPDATE invites SET revoked_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?",
  )
    .bind(now, c.req.param("id"), now)
    .run();
  if (!res.meta.changes) return fail(c, 409, "not_active", "Undangan ini sudah tidak aktif.");
  const row = await c.env.DB.prepare(`${LIST_SQL} WHERE i.id = ?`).bind(c.req.param("id")).first<InviteListRow>();
  return c.json({ invite: present(c.env.APP_URL, row!, now) });
});
