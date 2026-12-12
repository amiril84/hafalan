import { beforeEach, describe, expect, it } from "vitest";
import type { AdminMasterItem, HafalanListResponse, MasterListResponse } from "../../src/shared/types";
import { ADMIN_EMAIL, captureMail, client, env, login, registerUser, type Client } from "./helpers";

const M = (n: number) => `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

let mail: ReturnType<typeof captureMail>;
let admin: Client;

async function list(cl: Client) {
  const r = await cl.call<HafalanListResponse>("GET", "/hafalan");
  expect(r.status).toBe(200);
  return r.body;
}
async function masterList(cl: Client) {
  const r = await cl.call<MasterListResponse>("GET", "/master");
  expect(r.status).toBe(200);
  return r.body;
}
async function userId(email: string) {
  return (await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>())!.id;
}
async function mark(uid: string, surah: number, ...ayat: number[]) {
  await env.DB.batch(ayat.map((a) => env.DB.prepare("INSERT OR IGNORE INTO ayat_progress VALUES (?, ?, ?, ?)").bind(uid, surah, a, Date.now())));
}

beforeEach(async () => {
  mail = captureMail();
  admin = await login(ADMIN_EMAIL, mail);
});

describe("Daftar hafalan user (§10.1)", () => {
  it("user baru: daftar kosong, ringkasan Master 25 hafalan · 128 ayat", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const l = await list(u);
    expect(l.items).toEqual([]);
    expect(l.requests).toEqual([]);
    expect(l.followsMaster).toBe(false);
    expect(l.master).toEqual({ items: 25, ayat: 128 });
    expect(l.summary).toEqual({ ayat: 0, memorized: 0, hafal: 0, proses: 0, belum: 0 });
  });

  it("Ikuti semua → 25 card terurut surat lalu ayat; /me ikut berubah", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("PUT", "/master/follow")).status).toBe(200);
    const l = await list(u);
    expect(l.items).toHaveLength(25);
    expect(l.followsMaster).toBe(true);
    expect(l.items.every((x) => x.source === "master" && x.status === "belum")).toBe(true);
    const order = l.items.map((x) => x.surah * 1000 + x.ayatStart);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(l.items[0]).toMatchObject({ surah: 2, ayatStart: 183, ayatEnd: 188, ayatCount: 6, masterId: M(1) });
    expect(l.summary.ayat).toBe(128);
    expect((await u.call<{ followsMaster: boolean }>("GET", "/me")).body.followsMaster).toBe(true);
  });

  it("item Master yang ditambahkan kemudian otomatis muncul di pengikut", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("PUT", "/master/follow");
    await env.DB.prepare("INSERT INTO master_hafalan VALUES ('m-new', 1, 1, 7, NULL, 1)").run();
    const l = await list(u);
    expect(l.items).toHaveLength(26);
    expect(l.items[0]).toMatchObject({ surah: 1, ayatStart: 1, ayatEnd: 7 });
  });

  it("pengikut menghapus card → tersembunyi hanya untuknya → Tampilkan lagi dari halaman Master", async () => {
    const a = await registerUser(admin, mail, "a@example.com");
    const b = await registerUser(admin, mail, "b@example.com");
    await a.call("PUT", "/master/follow");
    await b.call("PUT", "/master/follow");

    const del = await a.call("DELETE", "/hafalan/2/255");
    expect(del.status).toBe(200);
    expect((await list(a)).items).toHaveLength(24);
    expect((await list(b)).items).toHaveLength(25);

    const m = await masterList(a);
    expect(m.items.find((x) => x.id === M(3))?.state).toBe("hidden");
    expect(m.releaseCount).toBe(24);

    expect((await a.call("POST", `/master/${M(3)}/add`)).status).toBe(200);
    expect((await list(a)).items).toHaveLength(25);
    expect((await masterList(a)).items.find((x) => x.id === M(3))?.state).toBe("in_list");
  });

  it("tanpa mengikuti: ambil item satuan, lalu hapus melepasnya", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("POST", `/master/${M(1)}/add`)).status).toBe(200);
    expect((await u.call("POST", `/master/${M(1)}/add`)).status).toBe(200); // idempoten
    let l = await list(u);
    expect(l.items.map((x) => x.masterId)).toEqual([M(1)]);
    const m = await masterList(u);
    expect(m.items.filter((x) => x.state === "in_list").map((x) => x.id)).toEqual([M(1)]);
    expect(m.items.filter((x) => x.state === "available")).toHaveLength(24);

    expect((await u.call("DELETE", "/hafalan/2/183-188")).status).toBe(200);
    l = await list(u);
    expect(l.items).toEqual([]);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM user_master_items").first("n")).toBe(0);
  });

  it("berhenti mengikuti: item Master lepas, item yang diambil satuan tetap ada", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("POST", `/master/${M(5)}/add`);
    await u.call("PUT", "/master/follow");
    await u.call("DELETE", "/hafalan/2/255"); // sembunyikan satu
    expect((await masterList(u)).releaseCount).toBe(23); // 25 − 1 tersembunyi − 1 diambil satuan

    const r = await u.call<{ released: number }>("DELETE", "/master/follow");
    expect(r.status).toBe(200);
    expect(r.body.released).toBe(23);
    const l = await list(u);
    expect(l.followsMaster).toBe(false);
    expect(l.items.map((x) => x.masterId)).toEqual([M(5)]);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM user_master_items WHERE state = 'hidden'").first("n")).toBe(0);
  });

  it("menghapus item yang diambil satuan saat mengikuti → tersembunyi, tidak muncul kembali", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("POST", `/master/${M(5)}/add`);
    await u.call("PUT", "/master/follow");
    await u.call("DELETE", "/hafalan/3/130-136");
    expect((await list(u)).items.some((x) => x.masterId === M(5))).toBe(false);
    await u.call("DELETE", "/master/follow");
    expect((await list(u)).items).toEqual([]);
  });

  it("status & progres per ayat: belum / proses / hafal; ringkasan Beranda", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("PUT", "/master/follow");
    const uid = await userId("a@example.com");
    await mark(uid, 2, 183, 184, 185, 186, 187, 188); // hafal 6/6
    await mark(uid, 2, 200); // proses 1/3
    await mark(uid, 1, 1); // di luar daftar: tidak dihitung
    const l = await list(u);
    expect(l.items.find((x) => x.ayatStart === 183)).toMatchObject({ memorized: 6, status: "hafal" });
    expect(l.items.find((x) => x.ayatStart === 200)).toMatchObject({ memorized: 1, status: "proses" });
    expect(l.summary).toEqual({ ayat: 128, memorized: 7, hafal: 1, proses: 1, belum: 23 });
  });

  it("progres user A tidak memengaruhi user B; progres tetap ada setelah hapus lalu tambah lagi", async () => {
    const a = await registerUser(admin, mail, "a@example.com");
    const b = await registerUser(admin, mail, "b@example.com");
    await a.call("POST", `/master/${M(2)}/add`);
    await b.call("POST", `/master/${M(2)}/add`);
    await mark(await userId("a@example.com"), 2, 200, 201);

    expect((await list(a)).items[0]).toMatchObject({ memorized: 2, status: "proses" });
    expect((await list(b)).items[0]).toMatchObject({ memorized: 0, status: "belum" });

    await a.call("DELETE", "/hafalan/2/200-202");
    expect((await list(a)).items).toEqual([]);
    await a.call("POST", `/master/${M(2)}/add`);
    expect((await list(a)).items[0]).toMatchObject({ memorized: 2, status: "proses" });
  });

  it("hafalan pribadi dengan rentang sama dengan Master tampil sekali sebagai Pribadi; hapus melepas keduanya", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const uid = await userId("a@example.com");
    await u.call("PUT", "/master/follow");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO user_hafalan (id, user_id, surah, ayat_start, ayat_end, created_at) VALUES ('p1', ?, 2, 255, 255, 1)").bind(uid),
      env.DB.prepare("INSERT INTO user_hafalan (id, user_id, surah, ayat_start, ayat_end, created_at) VALUES ('p2', ?, 36, 1, 12, 1)").bind(uid),
    ]);
    let l = await list(u);
    expect(l.items).toHaveLength(26);
    expect(l.items.find((x) => x.ayatStart === 255)).toMatchObject({ source: "pribadi", masterId: M(3) });
    expect(l.items.find((x) => x.surah === 36)).toMatchObject({ source: "pribadi", masterId: null });

    expect((await u.call("DELETE", "/hafalan/2/255")).status).toBe(200);
    l = await list(u);
    expect(l.items.some((x) => x.ayatStart === 255)).toBe(false);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM user_hafalan WHERE id = 'p1'").first("n")).toBe(0);

    expect((await u.call("DELETE", "/hafalan/36/1-12")).status).toBe(200);
    expect((await list(u)).items).toHaveLength(24);
  });

  it("card permintaan: menunggu & ditolak (belum ditutup) ikut dikirim", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    const uid = await userId("a@example.com");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO hafalan_requests (id, user_id, surah, ayat_start, ayat_end, status, created_at) VALUES ('r1', ?, 18, 1, 10, 'pending', 1)").bind(uid),
      env.DB.prepare("INSERT INTO hafalan_requests (id, user_id, surah, ayat_start, ayat_end, status, reason, created_at) VALUES ('r2', ?, 36, 1, 5, 'rejected', 'Terlalu panjang', 2)").bind(uid),
      env.DB.prepare("INSERT INTO hafalan_requests (id, user_id, surah, ayat_start, ayat_end, status, created_at, dismissed_at) VALUES ('r3', ?, 36, 6, 9, 'rejected', 3, 4)").bind(uid),
      env.DB.prepare("INSERT INTO hafalan_requests (id, user_id, surah, ayat_start, ayat_end, status, created_at) VALUES ('r4', ?, 36, 6, 9, 'cancelled', 3)").bind(uid),
    ]);
    const l = await list(u);
    expect(l.requests.map((r) => [r.id, r.status, r.reason, r.ayatCount])).toEqual([
      ["r1", "pending", null, 10],
      ["r2", "rejected", "Terlalu panjang", 5],
    ]);
  });

  it("validasi hapus: rentang tidak valid 400, tidak ada di daftar 404, butuh login 401", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("DELETE", "/hafalan/2/abc")).status).toBe(400);
    expect((await u.call("DELETE", "/hafalan/2/300")).status).toBe(400);
    expect((await u.call("DELETE", "/hafalan/2/183-188")).status).toBe(404);
    expect((await u.call("POST", "/master/tidak-ada/add")).status).toBe(404);
    expect((await client().call("GET", "/hafalan")).status).toBe(401);
    expect((await client().call("GET", "/master")).status).toBe(401);
  });
});

describe("Admin & Master (§5.1–5.2)", () => {
  it("Beranda admin = semua Master dengan progres admin sendiri", async () => {
    await mark(await userId(ADMIN_EMAIL), 2, 255);
    const l = await list(admin);
    expect(l.items).toHaveLength(25);
    expect(l.items.find((x) => x.ayatStart === 255)).toMatchObject({ status: "hafal", source: "master" });
    expect((await admin.call("PUT", "/master/follow")).status).toBe(400);
    expect((await admin.call("DELETE", "/hafalan/2/255")).status).toBe(400);
  });

  it("jumlah pengguna per item & dampak hapus; hafalan pribadi rentang sama tidak terhapus", async () => {
    const a = await registerUser(admin, mail, "a@example.com"); // mengikuti
    const b = await registerUser(admin, mail, "b@example.com"); // mengikuti, menyembunyikan 255
    const c = await registerUser(admin, mail, "c@example.com"); // ambil satuan 255 + pribadi 255
    await registerUser(admin, mail, "d@example.com"); // tidak punya
    await a.call("PUT", "/master/follow");
    await b.call("PUT", "/master/follow");
    await b.call("DELETE", "/hafalan/2/255");
    await c.call("POST", `/master/${M(3)}/add`);
    await env.DB.prepare("INSERT INTO user_hafalan (id, user_id, surah, ayat_start, ayat_end, created_at) VALUES ('pc', ?, 2, 255, 255, 1)")
      .bind(await userId("c@example.com"))
      .run();

    const items = (await admin.call<{ items: AdminMasterItem[] }>("GET", "/admin/master")).body.items;
    expect(items).toHaveLength(25);
    expect(items.find((x) => x.id === M(3))?.users).toBe(2); // a + c
    expect(items.find((x) => x.id === M(1))?.users).toBe(2); // a + b

    const imp = await admin.call<{ users: number; title: string }>("GET", `/admin/master/${M(3)}/impact`);
    expect(imp.body).toMatchObject({ users: 2, title: "Al-Baqarah 255" });

    expect((await admin.call("DELETE", `/admin/master/${M(3)}`)).status).toBe(200);
    expect((await admin.call("DELETE", `/admin/master/${M(3)}`)).status).toBe(404);
    expect((await list(a)).items.some((x) => x.ayatStart === 255)).toBe(false);
    expect((await list(c)).items.find((x) => x.ayatStart === 255)).toMatchObject({ source: "pribadi", masterId: null });
    expect((await list(admin)).items).toHaveLength(24);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM user_master_items WHERE master_id = ?").bind(M(3)).first("n")).toBe(0);
  });

  it("user biasa ditolak di /admin/master (403)", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("GET", "/admin/master")).status).toBe(403);
    expect((await u.call("DELETE", `/admin/master/${M(1)}`)).status).toBe(403);
  });
});
