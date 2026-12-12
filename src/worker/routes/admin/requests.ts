import { Hono } from "hono";
import { formatHafalan, rangeSlug, rangesOverlap, sameRange } from "../../../shared/hafalan";
import type { AdminRequest } from "../../../shared/types";
import type { AppEnv } from "../../env";
import { approvedEmail, rejectedEmail, sendInBackground } from "../../lib/email";
import { fail, readJson } from "../../lib/http";
import { presentRequest, REJECT_REASON_MAX, type RequestRow } from "../../lib/requests";

export const adminRequests = new Hono<AppEnv>();

type Row = RequestRow & { name: string; email: string; follows_master: number };
type MasterRow = { id: string; surah: number; ayat_start: number; ayat_end: number };

const SELECT = `SELECT r.id, r.user_id, r.surah, r.ayat_start, r.ayat_end, r.status, r.reason, r.added_to_master, r.created_at, r.decided_at,
                       u.name, u.email, u.follows_master
                  FROM hafalan_requests r JOIN users u ON u.id = r.user_id`;

const FILTERS: Record<string, string> = {
  pending: "r.status = 'pending'",
  approved: "r.status = 'approved'",
  rejected: "r.status = 'rejected'",
  // "Semua" tidak memuat permintaan yang dibatalkan user (§5.3).
  all: "r.status <> 'cancelled'",
};

function present(r: Row, master: MasterRow[]): AdminRequest {
  const base = presentRequest(r);
  const ms = master.map((m) => ({ surah: m.surah, ayatStart: m.ayat_start, ayatEnd: m.ayat_end }));
  return {
    ...base,
    user: { id: r.user_id, name: r.name, email: r.email },
    overlapsMaster: ms.filter((m) => rangesOverlap(m, base)),
    inMaster: ms.some((m) => sameRange(m, base)),
  };
}

/** GET /api/admin/requests?status=pending|approved|rejected|all (§5.3). */
adminRequests.get("/", async (c) => {
  const status = c.req.query("status") ?? "pending";
  const where = FILTERS[status];
  if (!where) return fail(c, 400, "invalid_status", "Filter status tidak dikenal.");
  const order = status === "pending" ? "r.created_at ASC" : "COALESCE(r.decided_at, r.created_at) DESC";
  const [rows, master, counts] = await Promise.all([
    c.env.DB.prepare(`${SELECT} WHERE ${where} ORDER BY ${order} LIMIT 500`).all<Row>(),
    c.env.DB.prepare("SELECT id, surah, ayat_start, ayat_end FROM master_hafalan").all<MasterRow>(),
    c.env.DB.prepare("SELECT status, COUNT(*) AS n FROM hafalan_requests GROUP BY status").all<{ status: string; n: number }>(),
  ]);
  const count = (s: string) => counts.results.find((x) => x.status === s)?.n ?? 0;
  return c.json({
    requests: rows.results.map((r) => present(r, master.results)),
    counts: { pending: count("pending"), approved: count("approved"), rejected: count("rejected") },
  });
});

async function loadPending(c: { env: Cloudflare.Env }, id: string) {
  return c.env.DB.prepare(`${SELECT} WHERE r.id = ?`).bind(id).first<Row>();
}

/**
 * POST /api/admin/requests/:id/approve — {addToMaster} (§5.3, §10.2).
 * - false: hafalan pribadi user.
 * - true: masuk Master (atau pakai item yang sudah ada) dan pastikan muncul di daftar user.
 */
adminRequests.post("/:id/approve", async (c) => {
  const body = (await readJson(c)) ?? {};
  const addToMaster = body.addToMaster === true;
  const r = await loadPending(c, c.req.param("id"));
  if (!r) return fail(c, 404, "not_found", "Permintaan tidak ditemukan.");
  if (r.status !== "pending") return fail(c, 409, "not_pending", "Permintaan ini sudah diputuskan atau dibatalkan.");

  const db = c.env.DB;
  const admin = c.var.user!;
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare("UPDATE hafalan_requests SET status = 'approved', added_to_master = ?, decided_at = ?, decided_by = ? WHERE id = ? AND status = 'pending'")
      .bind(addToMaster ? 1 : 0, now, admin.id, r.id),
  ];
  if (addToMaster) {
    const existing = await db
      .prepare("SELECT id FROM master_hafalan WHERE surah = ? AND ayat_start = ? AND ayat_end = ?")
      .bind(r.surah, r.ayat_start, r.ayat_end)
      .first<{ id: string }>();
    const masterId = existing?.id ?? crypto.randomUUID();
    if (!existing)
      stmts.push(
        db
          .prepare("INSERT INTO master_hafalan (id, surah, ayat_start, ayat_end, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
          .bind(masterId, r.surah, r.ayat_start, r.ayat_end, admin.id, now),
      );
    stmts.push(
      r.follows_master === 1
        ? db.prepare("DELETE FROM user_master_items WHERE user_id = ? AND master_id = ? AND state = 'hidden'").bind(r.user_id, masterId)
        : db
            .prepare(
              `INSERT INTO user_master_items (user_id, master_id, state, updated_at) VALUES (?, ?, 'added', ?)
               ON CONFLICT (user_id, master_id) DO UPDATE SET state = 'added', updated_at = excluded.updated_at`,
            )
            .bind(r.user_id, masterId, now),
    );
  } else {
    stmts.push(
      db
        .prepare("INSERT OR IGNORE INTO user_hafalan (id, user_id, surah, ayat_start, ayat_end, request_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), r.user_id, r.surah, r.ayat_start, r.ayat_end, r.id, now),
    );
  }
  await db.batch(stmts);

  const range = { surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end };
  const link = `${c.env.APP_URL}/hafalan/${r.surah}/${rangeSlug(range)}`;
  sendInBackground(c.env, c.executionCtx, approvedEmail(r.email, r.name, formatHafalan(range), link, addToMaster));
  return c.json({ ok: true, request: present({ ...r, status: "approved", added_to_master: addToMaster ? 1 : 0, decided_at: now }, []) });
});

/** POST /api/admin/requests/:id/reject — {reason?} maks. 300 karakter (§5.3). */
adminRequests.post("/:id/reject", async (c) => {
  const body = (await readJson(c)) ?? {};
  const reason = typeof body.reason === "string" ? body.reason.trim().replace(/\s+/g, " ") : "";
  if (reason.length > REJECT_REASON_MAX) return fail(c, 400, "invalid_reason", `Alasan maksimal ${REJECT_REASON_MAX} karakter.`);
  const r = await loadPending(c, c.req.param("id"));
  if (!r) return fail(c, 404, "not_found", "Permintaan tidak ditemukan.");
  if (r.status !== "pending") return fail(c, 409, "not_pending", "Permintaan ini sudah diputuskan atau dibatalkan.");

  const now = Date.now();
  const res = await c.env.DB.prepare(
    "UPDATE hafalan_requests SET status = 'rejected', reason = ?, decided_at = ?, decided_by = ? WHERE id = ? AND status = 'pending'",
  )
    .bind(reason || null, now, c.var.user!.id, r.id)
    .run();
  if (!res.meta.changes) return fail(c, 409, "not_pending", "Permintaan ini sudah diputuskan atau dibatalkan.");

  const range = { surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end };
  sendInBackground(c.env, c.executionCtx, rejectedEmail(r.email, r.name, formatHafalan(range), reason || null, `${c.env.APP_URL}/beranda`));
  return c.json({ ok: true, request: present({ ...r, status: "rejected", reason: reason || null, decided_at: now }, []) });
});
