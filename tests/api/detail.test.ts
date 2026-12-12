import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HafalanDetailResponse, HafalanListResponse, SurahText } from "../../src/shared/types";
import { cacheKey, quranSource } from "../../src/worker/lib/quran";
import { ADMIN_EMAIL, captureMail, client, env, login, registerUser, type Client } from "./helpers";

const M = (n: number) => `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

let mail: ReturnType<typeof captureMail>;
let admin: Client;

beforeEach(async () => {
  mail = captureMail();
  admin = await login(ADMIN_EMAIL, mail);
});

function fakeSurah(n: number, count: number): SurahText {
  return {
    surah: n,
    ayat: Array.from({ length: count }, (_, i) => ({
      n: i + 1,
      arab: `عربي ${i + 1}`,
      latin: `latin ${i + 1}`,
      id: `terjemahan ${i + 1}`,
      audio: `https://cdn.equran.id/audio-partial/Abdurrahman-as-Sudais/${String(n).padStart(3, "0")}${String(i + 1).padStart(3, "0")}.mp3`,
    })),
  };
}

describe("GET /api/quran/surah/:n (proxy + cache, §9.3)", () => {
  it("mengambil dari hulu sekali, lalu dari Cache API; mendukung from/to", async () => {
    const spy = vi.spyOn(quranSource, "fetchSurah").mockImplementation(async (n) => fakeSurah(n, 118));
    const u = await registerUser(admin, mail, "a@example.com");
    const r1 = await u.call<SurahText>("GET", "/quran/surah/23?from=1&to=3");
    expect(r1.status).toBe(200);
    expect(r1.body.ayat.map((a) => a.n)).toEqual([1, 2, 3]);
    expect(r1.body.ayat[0]).toMatchObject({ arab: "عربي 1", latin: "latin 1", id: "terjemahan 1" });
    expect(r1.res.headers.get("cache-control")).toContain("max-age=");
    const r2 = await u.call<SurahText>("GET", "/quran/surah/23");
    expect(r2.body.ayat).toHaveLength(118);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("salinan permanen di D1: setelah cache kosong & equran down, ayat tetap tersaji", async () => {
    const spy = vi.spyOn(quranSource, "fetchSurah").mockImplementation(async (n) => fakeSurah(n, 4));
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("GET", "/quran/surah/112")).status).toBe(200);
    const row = await env.DB.prepare("SELECT ayat_count, source FROM quran_surah WHERE surah = 112").first();
    expect(row).toEqual({ ayat_count: 4, source: "equran.id/api/v2" });

    // Cache edge kosong (kedaluwarsa/tergusur) dan equran sedang down
    await (caches as unknown as { default: Cache }).default.delete(cacheKey(112));
    spy.mockRejectedValue(new Error("down"));
    const r = await u.call<SurahText>("GET", "/quran/surah/112?from=2&to=3");
    expect(r.status).toBe(200);
    expect(r.body.ayat.map((a) => a.n)).toEqual([2, 3]);
    expect(spy).toHaveBeenCalledTimes(1); // hanya pengambilan pertama
    // Cache edge terisi lagi dari D1
    expect(await (caches as unknown as { default: Cache }).default.match(cacheKey(112))).toBeTruthy();
    spy.mockRestore();
  });

  it("data hulu yang tidak lengkap tidak disimpan permanen", async () => {
    const spy = vi.spyOn(quranSource, "fetchSurah").mockImplementation(async (n) => fakeSurah(n, 3)); // Al-Kautsar 3 ayat → lengkap
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("GET", "/quran/surah/108");
    spy.mockImplementation(async (n) => fakeSurah(n, 5)); // Al-'Asr seharusnya 3 ayat → tidak cocok
    await u.call("GET", "/quran/surah/103");
    const rows = await env.DB.prepare("SELECT surah FROM quran_surah WHERE surah IN (103, 108) ORDER BY surah").all();
    expect(rows.results).toEqual([{ surah: 108 }]);
    spy.mockRestore();
  });

  it("validasi & galat hulu → 502 dengan pesan jelas; wajib login", async () => {
    const spy = vi.spyOn(quranSource, "fetchSurah").mockRejectedValue(new Error("down"));
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("GET", "/quran/surah/0")).status).toBe(400);
    expect((await u.call("GET", "/quran/surah/115")).status).toBe(400);
    expect((await u.call("GET", "/quran/surah/1?from=5&to=8")).status).toBe(400);
    const r = await u.call<{ error: string }>("GET", "/quran/surah/77");
    expect(r.status).toBe(502);
    expect(r.body.error).toBe("quran_unavailable");
    expect((await client().call("GET", "/quran/surah/1")).status).toBe(401);
    spy.mockRestore();
  });
});

describe("Detail hafalan & progres (§4.4)", () => {
  it("detail: 403 jika tidak di daftar; prev/next mengikuti urutan Beranda", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await u.call("GET", "/hafalan/2/183-188")).status).toBe(403);
    expect((await u.call("GET", "/hafalan/2/x")).status).toBe(400);

    await u.call("PUT", "/master/follow");
    const first = await u.call<HafalanDetailResponse>("GET", "/hafalan/2/183-188");
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ prev: null, next: { surah: 2, ayatStart: 200, ayatEnd: 202 }, position: 1, total: 25, memorizedAyat: [] });
    expect(first.body.item).toMatchObject({ surah: 2, ayatStart: 183, ayatEnd: 188, status: "belum", source: "master" });

    const mid = await u.call<HafalanDetailResponse>("GET", "/hafalan/2/255");
    expect(mid.body.prev).toEqual({ surah: 2, ayatStart: 200, ayatEnd: 202 });
    expect(mid.body.next).toEqual({ surah: 2, ayatStart: 285, ayatEnd: 286 });

    const last = await u.call<HafalanDetailResponse>("GET", "/hafalan/71/5-12");
    expect(last.body.next).toBeNull();
    expect(last.body.position).toBe(25);
  });

  it("admin bisa membuka item Master", async () => {
    const r = await admin.call<HafalanDetailResponse>("GET", "/hafalan/2/255");
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(25);
  });

  it("tandai & batalkan hafal per ayat: status card ikut berubah; idempoten", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("POST", `/master/${M(2)}/add`); // Al-Baqarah 200–202

    expect((await u.call("PUT", "/progress/2/200")).status).toBe(200);
    expect((await u.call("PUT", "/progress/2/200")).status).toBe(200);
    let d = (await u.call<HafalanDetailResponse>("GET", "/hafalan/2/200-202")).body;
    expect(d.memorizedAyat).toEqual([200]);
    expect(d.item).toMatchObject({ memorized: 1, status: "proses" });

    await u.call("PUT", "/progress/2/201");
    await u.call("PUT", "/progress/2/202");
    const l = (await u.call<HafalanListResponse>("GET", "/hafalan")).body;
    expect(l.items[0]).toMatchObject({ memorized: 3, status: "hafal" });
    expect(l.summary).toMatchObject({ hafal: 1, memorized: 3 });

    expect((await u.call("DELETE", "/progress/2/201")).status).toBe(200);
    expect((await u.call("DELETE", "/progress/2/201")).status).toBe(200);
    d = (await u.call<HafalanDetailResponse>("GET", "/hafalan/2/200-202")).body;
    expect(d.memorizedAyat).toEqual([200, 202]);
    expect(d.item.status).toBe("proses");
  });

  it("progres hanya untuk ayat di daftar sendiri; validasi; CSRF; wajib login", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    await u.call("POST", `/master/${M(3)}/add`); // Al-Baqarah 255
    expect((await u.call("PUT", "/progress/2/256")).status).toBe(403);
    expect((await u.call("PUT", "/progress/1/1")).status).toBe(403);
    expect((await u.call("PUT", "/progress/2/287")).status).toBe(400);
    expect((await u.call("PUT", "/progress/0/1")).status).toBe(400);
    expect((await u.call("PUT", "/progress/2/255", undefined, { origin: "https://evil.example" })).status).toBe(403);
    expect((await client().call("PUT", "/progress/2/255")).status).toBe(401);
    expect((await u.call("PUT", "/progress/2/255")).status).toBe(200);
    const rows = await env.DB.prepare("SELECT surah, ayat FROM ayat_progress").all();
    expect(rows.results).toEqual([{ surah: 2, ayat: 255 }]);
  });
});
