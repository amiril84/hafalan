import { beforeEach, describe, expect, it } from "vitest";
import type {
  AdminMasterItem, AdminRequest, AdminUserDetail, AdminUserSummary, CreateRequestResponse, HafalanListResponse, UserRequest,
} from "../../src/shared/types";
import { ADMIN_EMAIL, captureMail, client, env, login, registerUser, type Client } from "./helpers";

const M1 = "5eed0000-0000-4000-8000-000000000001"; // Al-Baqarah 183–188

let mail: ReturnType<typeof captureMail>;
let admin: Client;

beforeEach(async () => {
  mail = captureMail();
  admin = await login(ADMIN_EMAIL, mail);
});

const ask = (cl: Client, surah: number, ayatStart: number, ayatEnd: number, force?: boolean) =>
  cl.call<CreateRequestResponse & { error?: string; message?: string; overlaps?: unknown[] }>("POST", "/requests", { surah, ayatStart, ayatEnd, force });
const list = async (cl: Client) => (await cl.call<HafalanListResponse>("GET", "/hafalan")).body;
const pendingFor = async () => (await admin.call<{ requests: AdminRequest[]; counts: Record<string, number> }>("GET", "/admin/requests")).body;

describe("Ajukan hafalan (§4.6)", () => {
  it("permintaan baru → 201 pending, card Menunggu, email ke admin, badge admin bertambah", async () => {
    const u = await registerUser(admin, mail, "a@example.com", "Aisyah");
    const before = mail.sent.length;
    const r = await ask(u, 67, 1, 30);
    expect(r.status).toBe(201);
    expect(r.body.result).toBe("pending");
    expect(r.body.request).toMatchObject({ surah: 67, ayatStart: 1, ayatEnd: 30, ayatCount: 30, status: "pending" });

    const l = await list(u);
    expect(l.requests).toEqual([expect.objectContaining({ surah: 67, status: "pending" })]);

    const sent = mail.sent.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(ADMIN_EMAIL);
    expect(sent[0]!.subject).toBe("Permintaan hafalan baru: Al-Mulk 1–30 dari Aisyah");
    expect(sent[0]!.text).toContain("/admin/permintaan");
    expect(sent[0]!.html).toContain("Aisyah");

    expect((await admin.call<{ pendingRequests: number }>("GET", "/me")).body.pendingRequests).toBe(1);
    const mine = await u.call<{ requests: UserRequest[] }>("GET", "/requests");
    expect(mine.body.requests).toHaveLength(1);
  });

  it("sama dengan item Master → langsung masuk tanpa approval & tanpa email", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const before = mail.sent.length;
    const r = await ask(u, 2, 183, 188);
    expect(r.status).toBe(200);
    expect(r.body.result).toBe("added_from_master");
    const l = await list(u);
    expect(l.items).toEqual([expect.objectContaining({ surah: 2, ayatStart: 183, source: "master", masterId: M1 })]);
    expect(l.requests).toEqual([]);
    expect(mail.sent.length).toBe(before);
  });

  it("pengikut Master yang menyembunyikan item: mengajukan rentang yang sama menampilkannya lagi", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("PUT", "/master/follow");
    await u.call("DELETE", "/hafalan/2/183-188");
    expect((await list(u)).items).toHaveLength(24);
    expect((await ask(u, 2, 183, 188)).body.result).toBe("added_from_master");
    expect((await list(u)).items).toHaveLength(25);
  });

  it("validasi: sudah di daftar, sudah diajukan, rentang tidak valid, admin, maks. 10 menunggu", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("POST", `/master/${M1}/add`);
    expect((await ask(u, 2, 183, 188)).body).toMatchObject({ error: "already_in_list", message: "Sudah ada di daftarmu." });

    expect((await ask(u, 67, 1, 30)).status).toBe(201);
    expect((await ask(u, 67, 1, 30)).body).toMatchObject({ error: "already_requested", message: "Permintaan ini sudah diajukan." });

    for (const body of [{ surah: 115, ayatStart: 1, ayatEnd: 1 }, { surah: 1, ayatStart: 5, ayatEnd: 3 }, { surah: 1, ayatStart: 1, ayatEnd: 8 }, {}]) {
      const r = await u.call<{ error: string }>("POST", "/requests", body);
      expect(r.status).toBe(400);
      expect(r.body.error).toBe("invalid_range");
    }
    expect((await ask(admin, 67, 1, 30)).body.error).toBe("use_admin_master");

    for (let s = 80; s < 89; s++) expect((await ask(u, s, 1, 1)).status).toBe(201); // total 10 menunggu
    const r = await ask(u, 90, 1, 1);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("too_many_pending");
  });

  it("tumpang tindih dengan daftar → 409 overlap, lalu force → 201", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("POST", `/master/${M1}/add`);
    const r = await ask(u, 2, 185, 190);
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: "overlap", overlaps: [{ surah: 2, ayatStart: 183, ayatEnd: 188 }] });
    expect(r.body.message).toContain("Al-Baqarah 183–188");
    expect((await ask(u, 2, 185, 190, true)).status).toBe(201);
  });

  it("batalkan permintaan menunggu (tanpa email) & tutup card Ditolak", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const id = (await ask(u, 67, 1, 30)).body.request!.id;
    const before = mail.sent.length;
    expect((await u.call("DELETE", `/requests/${id}`)).status).toBe(200);
    expect(mail.sent.length).toBe(before);
    expect((await u.call("DELETE", `/requests/${id}`)).status).toBe(409);
    expect((await list(u)).requests).toEqual([]);
    expect((await pendingFor()).requests).toEqual([]);

    const id2 = (await ask(u, 78, 1, 40)).body.request!.id;
    const other = await registerUser(admin, mail, "b@example.com");
    expect((await other.call("DELETE", `/requests/${id2}`)).status).toBe(409); // bukan miliknya
    await admin.call("POST", `/admin/requests/${id2}/reject`, { reason: "Fokus Juz 30 dulu." });
    expect((await list(u)).requests).toEqual([expect.objectContaining({ status: "rejected", reason: "Fokus Juz 30 dulu." })]);
    expect((await u.call("POST", `/requests/${id2}/dismiss`)).status).toBe(200);
    expect((await list(u)).requests).toEqual([]);
    const hist = (await u.call<{ requests: UserRequest[] }>("GET", "/requests")).body.requests;
    expect(hist.map((x) => x.status)).toEqual(["rejected", "cancelled"]);
  });
});

describe("Admin → Permintaan (§5.3)", () => {
  it("Setujui → hafalan pribadi user + email berisi tautan Detail", async () => {
    const u = await registerUser(admin, mail, "a@example.com", "Aisyah");
    const id = (await ask(u, 67, 1, 30)).body.request!.id;
    const p = await pendingFor();
    expect(p.counts.pending).toBe(1);
    expect(p.requests[0]).toMatchObject({ id, user: { name: "Aisyah", email: "a@example.com" }, overlapsMaster: [], inMaster: false });

    const before = mail.sent.length;
    const r = await admin.call<{ request: AdminRequest }>("POST", `/admin/requests/${id}/approve`, { addToMaster: false });
    expect(r.status).toBe(200);
    expect(r.body.request.status).toBe("approved");
    const l = await list(u);
    expect(l.items).toEqual([expect.objectContaining({ surah: 67, ayatStart: 1, ayatEnd: 30, source: "pribadi" })]);
    expect(l.requests).toEqual([]);
    const sent = mail.sent.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "a@example.com", subject: "Permintaan hafalanmu disetujui: Al-Mulk 1–30" });
    expect(sent[0]!.text).toContain("https://hafalanku.masaril.dev/hafalan/67/1-30");

    expect((await admin.call("POST", `/admin/requests/${id}/approve`, {})).status).toBe(409);
    expect((await admin.call("POST", `/admin/requests/${id}/reject`, {})).status).toBe(409);
    expect((await pendingFor()).requests).toEqual([]);
    const approved = await admin.call<{ requests: AdminRequest[] }>("GET", "/admin/requests?status=approved");
    expect(approved.body.requests.map((x) => x.id)).toEqual([id]);
  });

  it("Setujui & tambahkan ke Master → item Master baru, pengikut ikut mendapat, user tak mengikuti tetap dapat", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const follower = await registerUser(admin, mail, "f@example.com");
    await follower.call("PUT", "/master/follow");
    const id = (await ask(u, 112, 1, 4)).body.request!.id;
    const r = await admin.call("POST", `/admin/requests/${id}/approve`, { addToMaster: true });
    expect(r.status).toBe(200);

    const masters = (await admin.call<{ items: AdminMasterItem[] }>("GET", "/admin/master")).body.items;
    const added = masters.find((m) => m.surah === 112)!;
    expect(added).toMatchObject({ ayatStart: 1, ayatEnd: 4, users: 2 });
    expect((await list(u)).items).toEqual([expect.objectContaining({ surah: 112, source: "master", masterId: added.id })]);
    expect((await list(follower)).items.some((x) => x.surah === 112)).toBe(true);
    expect(mail.sent.at(-1)!.text).toContain("juga ditambahkan ke Master");
  });

  it("Tolak dengan alasan → email berisi alasan; alasan > 300 karakter ditolak", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const id = (await ask(u, 67, 1, 30)).body.request!.id;
    expect((await admin.call("POST", `/admin/requests/${id}/reject`, { reason: "x".repeat(301) })).status).toBe(400);
    const before = mail.sent.length;
    expect((await admin.call("POST", `/admin/requests/${id}/reject`, { reason: "  Fokus   Juz 30 dulu. " })).status).toBe(200);
    const sent = mail.sent.slice(before);
    expect(sent[0]).toMatchObject({ to: "a@example.com", subject: "Permintaan hafalanmu belum disetujui: Al-Mulk 1–30" });
    expect(sent[0]!.text).toContain("Alasan: Fokus Juz 30 dulu.");
    const rej = await admin.call<{ requests: AdminRequest[] }>("GET", "/admin/requests?status=rejected");
    expect(rej.body.requests[0]!.reason).toBe("Fokus Juz 30 dulu.");
  });

  it("info tumpang tindih dengan Master; filter tidak dikenal → 400; non-admin → 403", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await ask(u, 2, 180, 186);
    const p = await pendingFor();
    expect(p.requests[0]!.overlapsMaster).toEqual([{ surah: 2, ayatStart: 183, ayatEnd: 188 }]);
    expect((await admin.call("GET", "/admin/requests?status=x")).status).toBe(400);
    expect((await u.call("GET", "/admin/requests")).status).toBe(403);
    expect((await u.call("POST", "/admin/master", { surah: 1, ayatStart: 1, ayatEnd: 7 })).status).toBe(403);
  });

  it("kegagalan kirim email tidak menggagalkan aksi", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    mail.spy.mockImplementation(async () => {
      throw new Error("Email Service down");
    });
    const r = await ask(u, 67, 1, 30);
    expect(r.status).toBe(201);
    expect((await admin.call("POST", `/admin/requests/${r.body.request!.id}/approve`, {})).status).toBe(200);
  });
});

describe("Admin → Tambah ke Master (§4.6)", () => {
  it("tambah, duplikat ditolak, tumpang tindih perlu force; pengikut langsung mendapat", async () => {
    const f = await registerUser(admin, mail, "f@example.com");
    await f.call("PUT", "/master/follow");
    const add = (s: number, a: number, b: number, force?: boolean) =>
      admin.call<{ item: AdminMasterItem; error?: string }>("POST", "/admin/master", { surah: s, ayatStart: a, ayatEnd: b, force });
    const r = await add(1, 1, 7);
    expect(r.status).toBe(201);
    expect(r.body.item).toMatchObject({ surah: 1, ayatStart: 1, ayatEnd: 7, ayatCount: 7, users: 1 });
    expect((await add(1, 1, 7)).body.error).toBe("already_in_master");
    const o = await add(2, 186, 190);
    expect(o.status).toBe(409);
    expect(o.body.error).toBe("overlap");
    expect((await add(2, 186, 190, true)).status).toBe(201);
    expect((await add(1, 0, 7)).status).toBe(400);
    expect((await list(f)).items.some((x) => x.surah === 1)).toBe(true);
  });
});

describe("Admin → Pengguna (§5.5)", () => {
  it("daftar & detail: progres, perangkat, permintaan, Master", async () => {
    const u = await registerUser(admin, mail, "a@example.com", "Aisyah");
    await u.call("PUT", "/master/follow");
    await u.call("PUT", "/progress/2/183");
    await ask(u, 67, 1, 30);
    const r = await admin.call<{ users: AdminUserSummary[] }>("GET", "/admin/users");
    expect(r.status).toBe(200);
    expect(r.body.users.map((x) => x.role)).toEqual(["admin", "user"]);
    const a = r.body.users[1]!;
    expect(a).toMatchObject({ name: "Aisyah", email: "a@example.com", status: "active", followsMaster: true, pendingRequests: 1 });
    expect(a.progress).toEqual({ memorized: 1, ayat: 128, hafal: 0, items: 25 });
    expect(a.invite?.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const d = await admin.call<AdminUserDetail>("GET", `/admin/users/${a.id}`);
    expect(d.body.items).toHaveLength(25);
    expect(d.body.requests).toEqual([expect.objectContaining({ surah: 67, status: "pending" })]);
    expect(d.body.sessions).toHaveLength(1);
    expect(d.body.sessions[0]!.active).toBe(true);
    expect(JSON.stringify(d.body.sessions)).not.toMatch(/[0-9a-f]{64}/);
    expect((await admin.call("GET", "/admin/users/nope")).status).toBe(404);
  });

  it("nonaktifkan → sesi user ditolak & login ditolak; aktifkan lagi; admin tidak bisa dinonaktifkan", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const id = (await env.DB.prepare("SELECT id FROM users WHERE email = 'a@example.com'").first<{ id: string }>())!.id;
    const adminId = (await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(ADMIN_EMAIL).first<{ id: string }>())!.id;
    expect((await admin.call("POST", `/admin/users/${id}/status`, { status: "disabled" })).status).toBe(200);
    expect((await u.call("GET", "/me")).status).toBe(401);
    expect((await admin.call("POST", `/admin/users/${id}/status`, { status: "active" })).status).toBe(200);
    expect((await u.call("GET", "/me")).status).toBe(200);
    expect((await admin.call<{ error: string }>("POST", `/admin/users/${adminId}/status`, { status: "disabled" })).body.error).toBe("cannot_change_admin");
    expect((await admin.call("POST", `/admin/users/${id}/status`, { status: "x" })).status).toBe(400);
  });

  it("keluarkan dari semua perangkat", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await env.DB.prepare("DELETE FROM otp_codes").run(); // lewati jeda kirim ulang OTP
    const u2 = await login("a@example.com", mail);
    const id = (await env.DB.prepare("SELECT id FROM users WHERE email = 'a@example.com'").first<{ id: string }>())!.id;
    const r = await admin.call<{ revoked: number }>("POST", `/admin/users/${id}/revoke-sessions`);
    expect(r.body.revoked).toBe(2);
    expect((await u.call("GET", "/me")).status).toBe(401);
    expect((await u2.call("GET", "/me")).status).toBe(401);
    const d = await admin.call<AdminUserDetail>("GET", `/admin/users/${id}`);
    expect(d.body.sessions.every((s) => !s.active)).toBe(true);
    const adminId = (await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(ADMIN_EMAIL).first<{ id: string }>())!.id;
    expect((await admin.call("POST", `/admin/users/${adminId}/revoke-sessions`)).status).toBe(400);
    expect((await client().call("GET", "/admin/users")).status).toBe(401);
  });
});
