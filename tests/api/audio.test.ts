import { exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { audioSource, parseRange } from "../../src/worker/routes/audio";
import { ADMIN_EMAIL, BASE, captureMail, login, registerUser, type Client } from "./helpers";

let mail: ReturnType<typeof captureMail>;
let admin: Client;

beforeEach(async () => {
  mail = captureMail();
  admin = await login(ADMIN_EMAIL, mail);
});

const MP3 = new Uint8Array(Array.from({ length: 1000 }, (_, i) => i % 256));

function get(u: Client | null, path: string, headers: Record<string, string> = {}) {
  return exports.default.fetch(`${BASE}/api${path}`, {
    headers: { "cf-connecting-ip": u?.ip ?? "203.0.113.9", ...(u?.cookie ? { cookie: u.cookie } : {}), ...headers },
  });
}

describe("GET /api/audio/:qari/:surah/:ayat (proxy audio, §6)", () => {
  it("memproksikan MP3 dari sumber tiap qari dan menyimpannya di cache edge", async () => {
    const spy = vi.spyOn(audioSource, "fetch").mockImplementation(async () => new Response(MP3, { headers: { "content-type": "audio/mpeg" } }));
    const u = await registerUser(admin, mail, "a@example.com");

    const r1 = await get(u, "/audio/sudais/93/1");
    expect(r1.status).toBe(200);
    expect(r1.headers.get("content-type")).toBe("audio/mpeg");
    expect(r1.headers.get("accept-ranges")).toBe("bytes");
    expect(r1.headers.get("content-length")).toBe("1000");
    expect(new Uint8Array(await r1.arrayBuffer())).toEqual(MP3);
    expect(spy).toHaveBeenLastCalledWith("https://cdn.equran.id/audio-partial/Abdurrahman-as-Sudais/093001.mp3");

    const r2 = await get(u, "/audio/shuraim/93/11");
    expect(r2.status).toBe(200);
    await r2.arrayBuffer();
    expect(spy).toHaveBeenLastCalledWith("https://everyayah.com/data/Saood_ash-Shuraym_128kbps/093011.mp3");

    // Kedua kalinya dari cache, tanpa ke hulu
    const before = spy.mock.calls.length;
    const r3 = await get(u, "/audio/sudais/93/1");
    expect(new Uint8Array(await r3.arrayBuffer())).toEqual(MP3);
    expect(spy.mock.calls.length).toBe(before);
    spy.mockRestore();
  });

  it("mendukung Range (wajib untuk Safari/iOS)", async () => {
    const spy = vi.spyOn(audioSource, "fetch").mockImplementation(async () => new Response(MP3, { headers: { "content-type": "audio/mpeg" } }));
    const u = await registerUser(admin, mail, "a@example.com");
    const r = await get(u, "/audio/sudais/94/1", { range: "bytes=0-1" });
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe("bytes 0-1/1000");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(MP3.slice(0, 2));
    const tail = await get(u, "/audio/sudais/94/1", { range: "bytes=990-" });
    expect(tail.headers.get("content-range")).toBe("bytes 990-999/1000");
    expect((await tail.arrayBuffer()).byteLength).toBe(10);
    const bad = await get(u, "/audio/sudais/94/1", { range: "bytes=5000-" });
    expect(bad.status).toBe(416);
    await bad.arrayBuffer();
    spy.mockRestore();

    expect(parseRange("bytes=-100", 1000)).toEqual([900, 999]);
    expect(parseRange("bytes=10-5", 1000)).toBeNull();
    expect(parseRange("items=0-1", 1000)).toBeNull();
  });

  it("validasi, wajib login, dan galat hulu → 502 tanpa disimpan", async () => {
    const u = await registerUser(admin, mail, "a@example.com");
    expect((await get(null, "/audio/sudais/1/1")).status).toBe(401);
    expect((await get(u, "/audio/mishari/1/1")).status).toBe(404);
    expect((await get(u, "/audio/sudais/115/1")).status).toBe(400);
    expect((await get(u, "/audio/sudais/1/8")).status).toBe(400);

    const spy = vi.spyOn(audioSource, "fetch").mockImplementationOnce(async () => new Response("not found", { status: 404, headers: { "content-type": "text/html" } }));
    const r = await get(u, "/audio/shuraim/95/1");
    expect(r.status).toBe(502);
    expect(((await r.json()) as { message: string }).message).toBe("Audio gagal dimuat, coba lagi.");

    // Bukan audio (mis. halaman galat 200) juga ditolak
    spy.mockImplementationOnce(async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }));
    expect((await get(u, "/audio/shuraim/95/2")).status).toBe(502);

    // Setelah hulu pulih, permintaan berikutnya berhasil (galat tidak di-cache)
    spy.mockImplementationOnce(async () => new Response(MP3, { headers: { "content-type": "audio/mpeg" } }));
    const ok = await get(u, "/audio/shuraim/95/1");
    expect(ok.status).toBe(200);
    await ok.arrayBuffer();
    spy.mockRestore();
  });
});
