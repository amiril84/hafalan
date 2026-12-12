import type { BrowserContext, Page, TestInfo } from "@playwright/test";
import { expect, test } from "./fixtures";
import { newUser } from "./helpers";

const M = (n: number) => `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

/** WAV senyap pendek sebagai pengganti MP3 CDN, agar tes cepat dan deterministik. */
function silentWav(seconds = 0.25, rate = 8000): Buffer {
  const samples = Math.round(seconds * rate);
  const data = samples * 2;
  const b = Buffer.alloc(44 + data);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + data, 4);
  b.write("WAVE", 8);
  b.write("fmt ", 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // mono
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(data, 40);
  return b;
}

async function stubAudio(ctx: BrowserContext) {
  const wav = silentWav();
  const hits: string[] = [];
  await ctx.route("https://cdn.equran.id/**", (route) => {
    hits.push(new URL(route.request().url()).pathname.split("/").pop()!);
    return route.fulfill({ status: 200, contentType: "audio/wav", body: wav });
  });
  return hits;
}

async function addMaster(page: Page, info: TestInfo, id: string) {
  const r = await page.request.post(`/api/master/${id}/add`, { headers: { Origin: String(info.project.use.baseURL) } });
  expect(r.status()).toBe(200);
}

/** Catat urutan "ayat:ulangan" dan status dari atribut mini-player. */
async function recordPlayer(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __log: string[] };
    w.__log = [];
    const push = (el: Element) => {
      const v = `${el.getAttribute("data-ayat")}:${el.getAttribute("data-rep")}:${el.getAttribute("data-status")}`;
      if (w.__log.at(-1) !== v) w.__log.push(v);
    };
    new MutationObserver((ms) => {
      for (const m of ms) {
        const el = m.target instanceof Element ? m.target.closest('[data-testid="mini-player"]') ?? (m.target as Element).querySelector?.('[data-testid="mini-player"]') : null;
        if (el) push(el);
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-ayat", "data-rep", "data-status"] });
  });
}

async function playedSequence(page: Page): Promise<string[]> {
  const log = await page.evaluate(() => (window as unknown as { __log: string[] }).__log);
  // Ambil pasangan ayat:ulangan yang benar-benar sempat diputar.
  const out: string[] = [];
  for (const v of log) {
    const [n, rep, status] = v.split(":");
    if (status !== "playing") continue;
    const k = `${n}:${rep}`;
    if (out.at(-1) !== k) out.push(k);
  }
  return out;
}

test.describe("Tahap 5 — Audio", () => {
  test("Putar Semua dengan pengulangan 3× memutar tiap ayat 3 kali lalu berhenti di ayat terakhir", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    const hits = await stubAudio(ctx);
    await addMaster(page, info, M(2)); // Al-Baqarah 200–202
    await page.goto("/hafalan/2/200-202");
    await expect(page.getByTestId("ayat")).toHaveCount(3);

    // Putar satu ayat → mini-player muncul; ubah pengulangan ke 3× (tersimpan di perangkat)
    await page.getByRole("button", { name: "Putar ayat 201" }).click();
    const mp = page.getByTestId("mini-player");
    await expect(mp).toBeVisible();
    await expect(page.getByTestId("player-info")).toHaveText("Al-Baqarah 201");
    await expect(page.locator('[data-ayat="201"][data-testid="ayat"]')).toHaveAttribute("data-playing", "true");
    await expect(mp).toHaveAttribute("data-status", "finished");
    await page.getByTestId("repeat").click();
    await page.getByTestId("repeat").click();
    await expect(page.getByTestId("repeat")).toHaveText("3×");
    expect(await page.evaluate(() => localStorage.getItem("hafalanku:repeat"))).toBe("3");

    await recordPlayer(page);
    await page.getByRole("button", { name: "Putar Semua", exact: true }).click();
    await expect(mp).toContainText("ayat 1/3");
    await expect(mp).toHaveAttribute("data-status", "finished", { timeout: 15_000 });
    await expect(mp).toHaveAttribute("data-ayat", "202");
    await expect(mp).toContainText("ulangan 3/3");
    expect(await playedSequence(page)).toEqual(["200:1", "200:2", "200:3", "201:1", "201:2", "201:3", "202:1", "202:2", "202:3"]);
    await expect(page.locator('[data-testid="ayat"][data-playing="true"]')).toHaveAttribute("data-ayat", "202");
    expect(hits).toContain("002200.mp3");

    // Media Session terisi (lock screen / Control Center)
    const meta = await page.evaluate(() => ({ title: navigator.mediaSession.metadata?.title, artist: navigator.mediaSession.metadata?.artist }));
    expect(meta).toEqual({ title: "Al-Baqarah · Ayat 202 (3/3)", artist: "Syaikh Abdurrahman as-Sudais" });

    // Berhenti → player hilang, highlight hilang
    await page.getByRole("button", { name: "Berhenti" }).click();
    await expect(mp).toBeHidden();
    await expect(page.locator('[data-testid="ayat"][data-playing="true"]')).toHaveCount(0);
    await ctx.close();
  });

  test("audio tetap jalan saat pindah halaman; galat muat tidak membuat pemutar macet", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await stubAudio(ctx);
    // Ayat 201 gagal dimuat
    await ctx.route("**/002201.mp3", (route) => route.abort("failed"));
    await addMaster(page, info, M(2));
    await page.goto("/hafalan/2/200-202");
    await page.evaluate(() => localStorage.setItem("hafalanku:repeat", "1"));

    // Pindah ke Beranda lewat navigasi SPA: player tetap ada
    await page.getByRole("button", { name: "Putar ayat 200" }).click();
    const mp = page.getByTestId("mini-player");
    await expect(mp).toBeVisible();
    await page.getByRole("link", { name: "Hafalan Ku — Beranda" }).click();
    await expect(page).toHaveURL("/beranda");
    await expect(mp).toBeVisible();
    await expect(page.getByTestId("player-info")).toHaveText("Al-Baqarah 200");

    // ⏭ ke ayat 201 (gagal) → pesan galat, tombol Coba lagi; ⏭ tetap bisa ke 202
    await page.getByRole("button", { name: "Ayat berikutnya" }).click();
    await expect(mp).toContainText("Audio gagal dimuat, coba lagi");
    await expect(mp).toHaveAttribute("data-status", "error");
    await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible();
    await page.getByRole("button", { name: "Ayat berikutnya" }).click();
    await expect(page.getByTestId("player-info")).toHaveText("Al-Baqarah 202");
    await expect(mp).toHaveAttribute("data-status", "finished");
    await expect(page.getByRole("button", { name: "Ayat berikutnya" })).toBeDisabled();

    // Tautan info membawa kembali ke Detail Hafalan dengan ayat tersorot
    await page.getByTestId("player-info").click();
    await expect(page).toHaveURL("/hafalan/2/200-202#ayat-202");
    await expect(page.locator('[data-testid="ayat"][data-playing="true"]')).toHaveAttribute("data-ayat", "202");

    // FAB tidak tertutup player di ponsel
    if (info.project.name === "iphone") {
      await page.getByRole("link", { name: "Hafalan Ku — Beranda" }).click();
      const fab = await page.getByRole("button", { name: "Tambah hafalan" }).boundingBox();
      const bar = await mp.boundingBox();
      expect(fab!.y + fab!.height).toBeLessThanOrEqual(bar!.y);
    }

    // Keluar menghentikan audio
    await page.getByRole("button", { name: "Akun" }).click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL("/masuk");
    await expect(mp).toBeHidden();
    await ctx.close();
  });
});
