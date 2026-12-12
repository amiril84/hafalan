import { beforeEach, describe, expect, it, vi } from "vitest";
import { tafsirPart, type TafsirResponse } from "../../src/shared/tafsir";
import { groupRows, spa5kGroup, tafsirCacheKey, tafsirSource } from "../../src/worker/lib/tafsir";
import { ADMIN_EMAIL, captureMail, client, env, login, registerUser, type Client } from "./helpers";

// Cache API bertahan antar-tes dalam satu file: tiap tes memakai ayat yang berbeda.
let mail: ReturnType<typeof captureMail>;
let user: Client;

beforeEach(async () => {
  mail = captureMail();
  const admin = await login(ADMIN_EMAIL, mail);
  user = await registerUser(admin, mail, "a@example.com");
});

const edgeCache = () => (caches as unknown as { default: Cache }).default;

describe("indeks kelompok ayat & pengelompokan", () => {
  it("As-Sa'di membahas Al-Baqarah 1–5 sekaligus; Al-Mukhtashar per ayat kecuali kelompok di sumber", () => {
    expect(spa5kGroup("saadi", 2, 3)).toEqual({ from: 1, to: 5 });
    expect(spa5kGroup("saadi", 2, 255)).toEqual({ from: 255, to: 255 });
    expect(spa5kGroup("mukhtashar", 2, 4)).toEqual({ from: 3, to: 4 });
    expect(spa5kGroup("mukhtashar", 2, 255)).toEqual({ from: 255, to: 255 });
  });

  it("groupRows menggabung ayat berurutan dengan teks sama saja", () => {
    const g = groupRows([
      { ayat: 3, text: "B" },
      { ayat: 1, text: "A" },
      { ayat: 2, text: "B" },
      { ayat: 4, text: "C" },
      { ayat: 5, text: "B" },
    ]);
    expect(g.map(({ from, to, text }) => [from, to, text])).toEqual([
      [1, 1, "A"],
      [2, 3, "B"],
      [4, 4, "C"],
      [5, 5, "B"],
    ]);
  });
});

describe("GET /api/quran/tafsir/:source/:surah/:ayat (§4.7, §9.2)", () => {
  it("Al-Mukhtashar: ambil per ayat dari spa5k sekali, lalu dari cache; tersimpan permanen di D1", async () => {
    const spy = vi.spyOn(tafsirSource, "fetchSpa5k").mockImplementation(async (ed, s, a) => `Tafsir ${ed} ${s}:${a}\n\nParagraf dua.`);
    const r1 = await user.call<TafsirResponse>("GET", "/quran/tafsir/mukhtashar/2/255");
    expect(r1.status).toBe(200);
    expect(r1.body).toEqual({ source: "mukhtashar", surah: 2, ayat: 255, from: 255, to: 255, text: "Tafsir indonesian-mokhtasar 2:255\n\nParagraf dua." });
    expect(r1.res.headers.get("cache-control")).toContain("max-age=");
    await user.call("GET", "/quran/tafsir/mukhtashar/2/255");
    expect(spy).toHaveBeenCalledTimes(1);
    const row = await env.DB.prepare("SELECT ayat_from, ayat_to FROM quran_tafsir WHERE source = 'mukhtashar' AND surah = 2").first();
    expect(row).toEqual({ ayat_from: 255, ayat_to: 255 });
    spy.mockRestore();
  });

  it("As-Sa'di: ayat dalam kelompok memakai file ayat pertama; ayat lain di kelompok itu dari D1", async () => {
    const spy = vi.spyOn(tafsirSource, "fetchSpa5k").mockImplementation(async (_ed, s, a) => `Tafsir As-Sa'di mulai ${s}:${a}`);
    const r = await user.call<TafsirResponse>("GET", "/quran/tafsir/saadi/2/3");
    expect(r.body).toMatchObject({ ayat: 3, from: 1, to: 5, text: "Tafsir As-Sa'di mulai 2:1" });
    expect(spy).toHaveBeenCalledWith("id-tafsir-as-saadi", 2, 1);
    const r2 = await user.call<TafsirResponse>("GET", "/quran/tafsir/saadi/2/5");
    expect(r2.body).toMatchObject({ ayat: 5, from: 1, to: 5, text: "Tafsir As-Sa'di mulai 2:1" });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("Kemenag: satu surat diambil sekali dan disimpan per kelompok; data tidak lengkap tidak disimpan", async () => {
    const spy = vi.spyOn(tafsirSource, "fetchKemenag").mockImplementation(async () => [
      { ayat: 1, teks: "Kautsar satu" },
      { ayat: 2, teks: "Kautsar dua-tiga" },
      { ayat: 3, teks: "Kautsar dua-tiga" },
    ]);
    const r = await user.call<TafsirResponse>("GET", "/quran/tafsir/kemenag/108/3");
    expect(r.body).toMatchObject({ source: "kemenag", ayat: 3, from: 2, to: 3, text: "Kautsar dua-tiga" });
    const r1 = await user.call<TafsirResponse>("GET", "/quran/tafsir/kemenag/108/1");
    expect(r1.body).toMatchObject({ from: 1, to: 1, text: "Kautsar satu" });
    expect(spy).toHaveBeenCalledTimes(1);
    const rows = await env.DB.prepare("SELECT ayat_from, ayat_to FROM quran_tafsir WHERE source = 'kemenag' AND surah = 108 ORDER BY ayat_from").all();
    expect(rows.results).toEqual([
      { ayat_from: 1, ayat_to: 1 },
      { ayat_from: 2, ayat_to: 3 },
    ]);

    // Al-'Asr (3 ayat) hanya terkirim 2 ayat → tetap dijawab, tapi tidak disimpan permanen
    spy.mockImplementation(async () => [
      { ayat: 1, teks: "Asr satu" },
      { ayat: 2, teks: "Asr dua" },
    ]);
    expect((await user.call<TafsirResponse>("GET", "/quran/tafsir/kemenag/103/2")).body.text).toBe("Asr dua");
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM quran_tafsir WHERE surah = 103").first("n")).toBe(0);
    spy.mockRestore();
  });

  it("salinan permanen: setelah cache edge kosong dan sumber down, tafsir tetap tersaji dari D1", async () => {
    const spy = vi.spyOn(tafsirSource, "fetchSpa5k").mockImplementation(async () => "Tafsir Al-Ikhlas 1");
    expect((await user.call("GET", "/quran/tafsir/mukhtashar/112/1")).status).toBe(200);
    await edgeCache().delete(tafsirCacheKey("mukhtashar", 112, 1));
    spy.mockRejectedValue(new Error("down"));
    const r = await user.call<TafsirResponse>("GET", "/quran/tafsir/mukhtashar/112/1");
    expect(r.status).toBe(200);
    expect(r.body.text).toBe("Tafsir Al-Ikhlas 1");
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("ayat yang memang kosong di sumber (As-Sa'di 72:11) dijawab dengan teks kosong tanpa memanggil hulu", async () => {
    const spy = vi.spyOn(tafsirSource, "fetchSpa5k");
    const r = await user.call<TafsirResponse>("GET", "/quran/tafsir/saadi/72/11");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ayat: 11, from: 11, to: 11, text: "" });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("validasi, galat hulu → 502 dengan pesan jelas, wajib login", async () => {
    const spy = vi.spyOn(tafsirSource, "fetchSpa5k").mockRejectedValue(new Error("down"));
    const kem = vi.spyOn(tafsirSource, "fetchKemenag").mockRejectedValue(new Error("down"));
    expect((await user.call<{ error: string }>("GET", "/quran/tafsir/ibnkatsir/2/1")).body.error).toBe("invalid_tafsir_source");
    expect((await user.call("GET", "/quran/tafsir/saadi/0/1")).status).toBe(400);
    expect((await user.call<{ error: string }>("GET", "/quran/tafsir/saadi/112/5")).body.error).toBe("invalid_ayat");
    const r = await user.call<{ error: string; message: string }>("GET", "/quran/tafsir/saadi/114/2");
    expect(r.status).toBe(502);
    expect(r.body.error).toBe("tafsir_unavailable");
    expect((await user.call("GET", "/quran/tafsir/kemenag/114/2")).status).toBe(502);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM quran_tafsir").first("n")).toBe(0);
    expect((await client().call("GET", "/quran/tafsir/saadi/1/1")).status).toBe(401);
    spy.mockRestore();
    kem.mockRestore();
  });
});

describe("tafsirPart: bagian per ayat dari pembahasan kelompok (As-Sa'di)", () => {
  const group = [
    '"Tidak ada dosa bagimu … (Al-Baqarah: 198-202)."',
    "(198) Ketika Allah memerintahkan untuk bertakwa …",
    "Lanjutan pembahasan ayat 198.",
    "(199) ﴾ ثُمَّ أَفِيضُواْ ﴿ Kemudian bertolaklah kamu …",
    "(200-202) Kemudian Allah mengabarkan keadaan para makhluk … (1) bukan penanda karena di tengah.",
  ].join("\n\n");

  it("mengambil bagian ayat itu saja, termasuk paragraf lanjutannya", () => {
    expect(tafsirPart(group, 198, 202, 198)).toEqual({
      text: "(198) Ketika Allah memerintahkan untuk bertakwa …\n\nLanjutan pembahasan ayat 198.",
      from: 198,
      to: 198,
      partial: true,
    });
    expect(tafsirPart(group, 198, 202, 199).text).toMatch(/^\(199\) ﴾/);
  });

  it("penanda rentang (200-202) dipakai bersama oleh ayat-ayat di dalamnya", () => {
    const p = tafsirPart(group, 198, 202, 201);
    expect(p).toMatchObject({ from: 200, to: 202, partial: true });
    expect(p.text.startsWith("(200-202)")).toBe(true);
  });

  it("ayat tanpa penanda, atau teks tanpa penanda sama sekali → teks utuh kelompok", () => {
    const fatihah = ['"Dengan menyebut nama Allah … (Al-Fatihah: 1-7)."', "Makkiyah", "(1) Basmalah …", "(2) Al-hamdu …", "(4) Maliki yaumid-din …"].join("\n\n");
    expect(tafsirPart(fatihah, 1, 7, 3)).toEqual({ text: fatihah, from: 1, to: 7, partial: false });
    expect(tafsirPart(fatihah, 1, 7, 2).text).toBe("(2) Al-hamdu …");
    expect(tafsirPart("Tanpa penanda.", 89, 90, 90)).toEqual({ text: "Tanpa penanda.", from: 89, to: 90, partial: false });
    // Satu ayat: tidak dipotong
    expect(tafsirPart("Kutipan\n\n(255) Penjelasan", 255, 255, 255).text).toBe("Kutipan\n\n(255) Penjelasan");
  });

  it("penanda di luar kelompok atau mundur diabaikan", () => {
    const t = ["Kutipan", "(5) Bagian lima", "(3) bukan penanda (mundur)", "(9) di luar kelompok", "(6) Bagian enam"].join("\n\n");
    expect(tafsirPart(t, 5, 7, 5).text).toBe("(5) Bagian lima\n\n(3) bukan penanda (mundur)\n\n(9) di luar kelompok");
    expect(tafsirPart(t, 5, 7, 6).text).toBe("(6) Bagian enam");
    expect(tafsirPart(t, 5, 7, 7).partial).toBe(false);
  });
});
