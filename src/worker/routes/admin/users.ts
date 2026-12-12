import { Hono } from "hono";
import { formatInviteCode } from "../../../shared/invite";
import type { AdminSession, AdminUserDetail, AdminUserSummary } from "../../../shared/types";
import type { AppEnv } from "../../env";
import { loadUserList, summarize } from "../../lib/hafalan";
import { fail, readJson } from "../../lib/http";
import { presentRequest, REQUEST_COLUMNS, type RequestRow } from "../../lib/requests";
import { toSessionUser, type UserRow } from "../../lib/users";

export const adminUsers = new Hono<AppEnv>();

type Row = UserRow & { invite_code: string | null; invite_label: string | null; last_device: string | null; pending: number };

const SELECT = `SELECT u.*, i.code AS invite_code, i.label AS invite_label,
    (SELECT s.device_label FROM sessions s WHERE s.user_id = u.id ORDER BY s.last_seen_at DESC LIMIT 1) AS last_device,
    (SELECT COUNT(*) FROM hafalan_requests r WHERE r.user_id = u.id AND r.status = 'pending') AS pending
  FROM users u LEFT JOIN invites i ON i.id = u.invite_id`;

async function summary(env: Cloudflare.Env, r: Row): Promise<AdminUserSummary> {
  const su = toSessionUser(env, r);
  const items = await loadUserList(env.DB, su);
  const s = summarize(items);
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    role: su.role,
    status: r.status,
    createdAt: r.created_at,
    invite: r.invite_code ? { code: formatInviteCode(r.invite_code), label: r.invite_label } : null,
    lastSeenAt: r.last_seen_at,
    lastDevice: r.last_device,
    followsMaster: su.followsMaster,
    progress: { memorized: s.memorized, ayat: s.ayat, hafal: s.hafal, items: items.length },
    pendingRequests: r.pending,
  };
}

/** GET /api/admin/users — daftar pengguna beserta ringkasan (§5.5). Admin di atas, lalu akses terakhir. */
adminUsers.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(`${SELECT} ORDER BY COALESCE(u.last_seen_at, u.created_at) DESC LIMIT 500`).all<Row>();
  const users = await Promise.all(results.map((r) => summary(c.env, r)));
  users.sort((a, b) => Number(b.role === "admin") - Number(a.role === "admin"));
  return c.json({ users });
});

/** GET /api/admin/users/:id — detail: sesi/perangkat, daftar hafalan, riwayat permintaan. */
adminUsers.get("/:id", async (c) => {
  const db = c.env.DB;
  const row = await db.prepare(`${SELECT} WHERE u.id = ?`).bind(c.req.param("id")).first<Row>();
  if (!row) return fail(c, 404, "not_found", "Pengguna tidak ditemukan.");
  const now = Date.now();
  const [user, items, sessions, reqs] = await Promise.all([
    summary(c.env, row),
    loadUserList(db, toSessionUser(c.env, row)),
    db
      .prepare(
        `SELECT id, device_label, device_type, country, city, created_at, last_seen_at, expires_at, revoked_at
           FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT 50`,
      )
      .bind(row.id)
      .all<{
        id: string;
        device_label: string | null;
        device_type: string | null;
        country: string | null;
        city: string | null;
        created_at: number;
        last_seen_at: number;
        expires_at: number;
        revoked_at: number | null;
      }>(),
    db.prepare(`SELECT ${REQUEST_COLUMNS} FROM hafalan_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`).bind(row.id).all<RequestRow>(),
  ]);
  const body: AdminUserDetail = {
    user,
    items,
    // Kunci tampilan saja: id sesi (hash token) tidak dikirim utuh.
    sessions: sessions.results.map(
      (s): AdminSession => ({
        key: s.id.slice(0, 12),
        deviceLabel: s.device_label,
        deviceType: s.device_type,
        country: s.country,
        city: s.city,
        createdAt: s.created_at,
        lastSeenAt: s.last_seen_at,
        active: s.revoked_at === null && s.expires_at > now,
      }),
    ),
    requests: reqs.results.map(presentRequest),
  };
  return c.json(body);
});

/** POST /api/admin/users/:id/status — {status: 'active'|'disabled'}. Admin tidak bisa dinonaktifkan. */
adminUsers.post("/:id/status", async (c) => {
  const body = (await readJson(c)) ?? {};
  const status = body.status;
  if (status !== "active" && status !== "disabled") return fail(c, 400, "invalid_status", "Status harus active atau disabled.");
  const row = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(c.req.param("id")).first<UserRow>();
  if (!row) return fail(c, 404, "not_found", "Pengguna tidak ditemukan.");
  if (toSessionUser(c.env, row).role === "admin") return fail(c, 400, "cannot_change_admin", "Akun admin tidak bisa dinonaktifkan.");
  await c.env.DB.prepare("UPDATE users SET status = ? WHERE id = ?").bind(status, row.id).run();
  return c.json({ ok: true, status });
});

/** POST /api/admin/users/:id/revoke-sessions — keluarkan dari semua perangkat. */
adminUsers.post("/:id/revoke-sessions", async (c) => {
  const id = c.req.param("id");
  if (id === c.var.user!.id) return fail(c, 400, "cannot_revoke_self", "Gunakan menu Keluar untuk akun Anda sendiri.");
  const exists = await c.env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(id).first();
  if (!exists) return fail(c, 404, "not_found", "Pengguna tidak ditemukan.");
  const res = await c.env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?")
    .bind(Date.now(), id, Date.now())
    .run();
  return c.json({ ok: true, revoked: res.meta.changes });
});
