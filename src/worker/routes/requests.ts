import { Hono } from "hono";
import { formatHafalan, rangesOverlap, sameRange } from "../../shared/hafalan";
import type { CreateRequestResponse, RangeRef, UserRequest } from "../../shared/types";
import type { AppEnv } from "../env";
import { newRequestEmail, sendInBackground } from "../lib/email";
import { loadUserList } from "../lib/hafalan";
import { fail, readJson } from "../lib/http";
import { MAX_PENDING_REQUESTS, presentRequest, readRangeBody, REQUEST_COLUMNS, type RequestRow } from "../lib/requests";
import { requireAuth } from "../middleware/auth";

export const requests = new Hono<AppEnv>();
requests.use("*", requireAuth);

/** GET /api/requests — riwayat permintaan milik user, terbaru di atas (§4.8). */
requests.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT ${REQUEST_COLUMNS} FROM hafalan_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`)
    .bind(c.var.user!.id)
    .all<RequestRow>();
  return c.json({ requests: results.map(presentRequest) });
});

/**
 * POST /api/requests — {surah, ayatStart, ayatEnd, force?} → ajukan hafalan baru (§4.6).
 * Sama persis dengan item Master → langsung masuk (tanpa approval). Tumpang tindih dengan
 * daftar user → 409 `overlap` kecuali `force`.
 */
requests.post("/", async (c) => {
  const user = c.var.user!;
  if (user.role === "admin") return fail(c, 400, "use_admin_master", "Admin menambah hafalan langsung ke Master Hafalan.");
  const body = await readJson(c);
  const range = readRangeBody(body);
  if (typeof range === "string") return fail(c, 400, "invalid_range", range);
  const force = body?.force === true;
  const db = c.env.DB;

  const [list, master, pending] = await Promise.all([
    loadUserList(db, user),
    db
      .prepare("SELECT id FROM master_hafalan WHERE surah = ? AND ayat_start = ? AND ayat_end = ?")
      .bind(range.surah, range.ayatStart, range.ayatEnd)
      .first<{ id: string }>(),
    db.prepare("SELECT surah, ayat_start, ayat_end FROM hafalan_requests WHERE user_id = ? AND status = 'pending'").bind(user.id).all<RequestRow>(),
  ]);

  if (list.some((x) => sameRange(x, range))) return fail(c, 409, "already_in_list", "Sudah ada di daftarmu.");

  if (master) {
    // Diperlakukan sama seperti "Ambil item Master satuan" (§10.2).
    if (user.followsMaster) {
      await db.prepare("DELETE FROM user_master_items WHERE user_id = ? AND master_id = ? AND state = 'hidden'").bind(user.id, master.id).run();
    } else {
      await db
        .prepare(
          `INSERT INTO user_master_items (user_id, master_id, state, updated_at) VALUES (?, ?, 'added', ?)
           ON CONFLICT (user_id, master_id) DO UPDATE SET state = 'added', updated_at = excluded.updated_at`,
        )
        .bind(user.id, master.id, Date.now())
        .run();
    }
    const out: CreateRequestResponse = { result: "added_from_master" };
    return c.json(out);
  }

  const pendingRanges = pending.results.map((r) => ({ surah: r.surah, ayatStart: r.ayat_start, ayatEnd: r.ayat_end }));
  if (pendingRanges.some((r) => sameRange(r, range))) return fail(c, 409, "already_requested", "Permintaan ini sudah diajukan.");
  if (pendingRanges.length >= MAX_PENDING_REQUESTS)
    return fail(c, 409, "too_many_pending", `Maksimal ${MAX_PENDING_REQUESTS} permintaan menunggu. Tunggu keputusan admin atau batalkan salah satunya.`);

  const overlaps: RangeRef[] = list.filter((x) => rangesOverlap(x, range)).map(({ surah, ayatStart, ayatEnd }) => ({ surah, ayatStart, ayatEnd }));
  if (overlaps.length && !force)
    return fail(c, 409, "overlap", `Rentang ini tumpang tindih dengan ${overlaps.map(formatHafalan).join(", ")} di daftarmu.`, { overlaps });

  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare("INSERT INTO hafalan_requests (id, user_id, surah, ayat_start, ayat_end, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)")
    .bind(id, user.id, range.surah, range.ayatStart, range.ayatEnd, now)
    .run();
  const request: UserRequest = presentRequest({
    id,
    user_id: user.id,
    surah: range.surah,
    ayat_start: range.ayatStart,
    ayat_end: range.ayatEnd,
    status: "pending",
    reason: null,
    added_to_master: 0,
    created_at: now,
    decided_at: null,
  });

  const adminEmail = c.env.ADMIN_EMAIL?.trim();
  if (adminEmail) sendInBackground(c.env, c.executionCtx, newRequestEmail(adminEmail, c.env.APP_URL, user.name, formatHafalan(range), request.ayatCount));
  else console.warn("ADMIN_EMAIL belum diisi: notifikasi permintaan tidak dikirim.");

  const out: CreateRequestResponse = { result: "pending", request };
  return c.json(out, 201);
});

/** DELETE /api/requests/:id — batalkan permintaan yang masih menunggu (tanpa email). */
requests.delete("/:id", async (c) => {
  const res = await c.env.DB.prepare("UPDATE hafalan_requests SET status = 'cancelled', decided_at = ? WHERE id = ? AND user_id = ? AND status = 'pending'")
    .bind(Date.now(), c.req.param("id"), c.var.user!.id)
    .run();
  if (!res.meta.changes) return fail(c, 409, "not_pending", "Permintaan ini sudah tidak menunggu.");
  return c.json({ ok: true });
});

/** POST /api/requests/:id/dismiss — tutup card "Ditolak" di Beranda. */
requests.post("/:id/dismiss", async (c) => {
  const res = await c.env.DB.prepare(
    "UPDATE hafalan_requests SET dismissed_at = ? WHERE id = ? AND user_id = ? AND status = 'rejected' AND dismissed_at IS NULL",
  )
    .bind(Date.now(), c.req.param("id"), c.var.user!.id)
    .run();
  if (!res.meta.changes) return fail(c, 404, "not_found", "Permintaan tidak ditemukan.");
  return c.json({ ok: true });
});
