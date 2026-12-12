import { readFileSync } from "node:fs";
import type { BrowserContext, Page, TestInfo } from "@playwright/test";
import { expect, test } from "./fixtures";
import { newUser } from "./helpers";

const M = (n: number) => `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

/** MP3 nada pendek buatan ffmpeg (tests/fixtures/audio) sebagai pengganti audio qari. */
const TONES = ["tone-a.mp3", "tone-b.mp3", "tone-c.mp3"].map((f) => readFileSync(`tests/fixtures/audio/${f}`));

async function stubAudio(ctx: BrowserContext) {
  const hits: string[] = [];
  await ctx.route("**/api/audio/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/audio/", "");
    hits.push(path);
    const ayat = Number(path.split("/").pop());
    return route.fulfill({ status: 200, contentType: "audio/mpeg", body: TONES[ayat % 3] });
  });
  return hits;
}

async function addMaster(page: Page, info: TestInfo, id: string) {
  const r = await page.request.post(`/api/master/${id}/add`, { headers: { Origin: String(info.project.use.baseURL) } });
  expect(r.status()).toBe(200);
}

/** Catat urutan "ayat:ulangan:status" dari atribut mini-player. */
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
        const el = m.target instanceof Element ? (m.target.closest('[data-testid="mini-player"]') ?? m.target.querySelector?.('[data-testid="mini-player"]')) : null;
        if (el) push(el);
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-ayat", "data-rep", "data-status"] });
  });
}

async function playedSequence(page: Page): Promise<string[]> {
  const log = await page.evaluate(() => (window as unknown as { __log: string[] }).__log);
  const out: string[] = [];
  for (const v of log) {
    const [n, rep, status] = v.split(":");
    if (status !== "playing") continue;
    const k = `${n}:${rep}`;
    if (out.at(-1) !== k) out.push(k);
  }
  return out;
}

/** Catat src setiap pemanggilan play() pada elemen audio. */
async function hookPlay(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __srcs: string[] };
    w.__srcs = [];
    const orig = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.__srcs.push(this.src);
      return orig.call(this);
    };
  });
}

/** Daftar src yang diputar (urutan pemanggilan play()). */
async function playedSrcs(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __srcs: string[] }).__srcs);
}

test.describe("Tahap 5 — Audio", () => {
  test("Putar Semua: seluruh rentang digabung jadi satu audio dan diulang sebanyak putaran", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    const hits = await stubAudio(ctx);
    await hookPlay(page);
    await addMaster(page, info, M(2)); // Al-Baqarah 200–202
    await page.goto("/hafalan/2/200-202");
    await expect(page.getByTestId("ayat")).toHaveCount(3);

    // Pengulangan Putar Semua diatur sebelum memutar (default 1×), tersimpan di perangkat
    const rounds = page.getByTestId("repeat-toolbar");
    await expect(rounds).toContainText("1×");
    await rounds.click();
    await expect(rounds).toContainText("2×");
    expect(await page.evaluate(() => localStorage.getItem("hafalanku:repeat"))).toBe("2");

    await recordPlayer(page);
    await page.getByRole("button", { name: "Putar Semua", exact: true }).click();
    const mp = page.getByTestId("mini-player");
    await expect(mp).toBeVisible();
    await expect(mp).toHaveAttribute("data-status", "finished", { timeout: 15_000 });
    await expect(mp).toHaveAttribute("data-ayat", "202");
    await expect(mp).toContainText("putaran 2/2");
    // Seluruh rentang diputar dulu, baru diulang (bukan per ayat)
    expect(await playedSequence(page)).toEqual(["200:1", "201:1", "202:1", "200:2", "201:2", "202:2"]);
    // Satu file MP3 gabungan untuk seluruh rentang (+ hening pembuka untuk iOS), dipakai di kedua putaran;
    // tidak ada file per ayat yang diputar langsung.
    const srcs = await playedSrcs(page);
    expect(srcs.every((u) => u.startsWith("blob:"))).toBe(true);
    const distinct = [...new Set(srcs)];
    expect(distinct).toHaveLength(2);
    const combined = distinct[1];
    expect(srcs.filter((u) => u === combined).length).toBe(2); // putaran 1 & 2
    expect(hits.filter((h) => h.startsWith("sudais/2/")).sort()).toEqual(["sudais/2/200", "sudais/2/201", "sudais/2/202"]);
    await expect(page.locator('[data-testid="ayat"][data-playing="true"]')).toHaveAttribute("data-ayat", "202");

    // Media Session terisi (lock screen / Control Center)
    const meta = await page.evaluate(() => ({ title: navigator.mediaSession.metadata?.title, artist: navigator.mediaSession.metadata?.artist }));
    expect(meta).toEqual({ title: "Al-Baqarah · Ayat 202 (2/2)", artist: "Syaikh Abdurrahman as-Sudais" });

    // Putar Semua lagi: audio gabungan dipakai ulang (tanpa unduh ulang)
    const before = hits.length;
    await page.getByRole("button", { name: "Putar Semua", exact: true }).click();
    await expect(mp).toHaveAttribute("data-status", "playing");
    expect(hits.length).toBe(before);

    // Berhenti → player hilang, highlight hilang
    await page.getByRole("button", { name: "Berhenti" }).click();
    await expect(mp).toBeHidden();
    await expect(page.locator('[data-testid="ayat"][data-playing="true"]')).toHaveCount(0);
    await ctx.close();
  });

  test("pengulangan per ayat diatur di sebelah tombol Putar ayat itu", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await stubAudio(ctx);
    await addMaster(page, info, M(2));
    await page.goto("/hafalan/2/200-202");
    const row = (n: number) => page.locator(`[data-testid="ayat"][data-ayat="${n}"]`);
    await expect(row(201).getByTestId("repeat-ayat")).toHaveText("1×");
    await row(201).getByTestId("repeat-ayat").click();
    await row(201).getByTestId("repeat-ayat").click();
    await expect(row(201).getByTestId("repeat-ayat")).toHaveText("3×");
    await expect(row(200).getByTestId("repeat-ayat")).toHaveText("1×");
    await expect(page.getByTestId("repeat-toolbar")).toContainText("1×"); // putaran tidak ikut berubah

    await recordPlayer(page);
    await row(201).getByRole("button", { name: "Putar ayat 201" }).click();
    const mp = page.getByTestId("mini-player");
    await expect(mp).toHaveAttribute("data-status", "finished", { timeout: 10_000 });
    await expect(mp).toContainText("ulangan 3/3");
    expect(await playedSequence(page)).toEqual(["201:1", "201:2", "201:3"]);
    await expect(page.getByTestId("repeat")).toHaveText("3×");

    // Tersimpan di perangkat
    await page.reload();
    await expect(row(201).getByTestId("repeat-ayat")).toHaveText("3×");
    await ctx.close();
  });

  test("pilih qari asy-Syuraim dari menu akun: audio diambil dari qari itu dan tampil di player", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    const hits = await stubAudio(ctx);
    await addMaster(page, info, M(2));
    await page.goto("/hafalan/2/200-202");
    await page.getByRole("button", { name: "Akun" }).click();
    const qari = page.getByRole("radiogroup", { name: "Qari" });
    await expect(qari.getByRole("radio", { name: "as-Sudais" })).toHaveAttribute("aria-checked", "true");
    await qari.getByRole("radio", { name: "asy-Syuraim" }).click();
    await expect(qari.getByRole("radio", { name: "asy-Syuraim" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Putar ayat 202" }).click();
    const mp = page.getByTestId("mini-player");
    await expect(mp).toContainText("asy-Syuraim");
    await expect(mp).toHaveAttribute("data-status", "finished");
    expect(hits).toContain("shuraim/2/202");
    expect(hits.some((h) => h.startsWith("sudais/"))).toBe(false);
    const artist = await page.evaluate(() => navigator.mediaSession.metadata?.artist);
    expect(artist).toBe("Syaikh Sa'ud asy-Syuraim");
    // Tersimpan di perangkat; di ponsel juga ada di panel Settings
    await page.reload();
    if (info.project.name === "iphone") {
      await page.getByRole("button", { name: "Settings" }).click();
      await expect(page.getByRole("dialog", { name: "Settings" }).getByRole("radio", { name: "asy-Syuraim" })).toHaveAttribute("aria-checked", "true");
    } else {
      await page.getByRole("button", { name: "Akun" }).click();
      await expect(page.getByRole("radio", { name: "asy-Syuraim" })).toHaveAttribute("aria-checked", "true");
    }
    await ctx.close();
  });

  test("audio tetap jalan saat pindah halaman; galat muat tidak membuat pemutar macet", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await stubAudio(ctx);
    // Ayat 201 gagal dimuat
    await ctx.route("**/api/audio/*/2/201", (route) => route.abort("failed"));
    await addMaster(page, info, M(2));
    await page.goto("/hafalan/2/200-202");

    // Putar Semua berhenti dengan pesan galat di ayat yang gagal
    await page.getByRole("button", { name: "Putar Semua", exact: true }).click();
    const mp = page.getByTestId("mini-player");
    await expect(mp).toContainText("Audio gagal dimuat, coba lagi", { timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible();

    // Pindah ke Beranda lewat navigasi SPA: player tetap ada
    await page.getByRole("button", { name: "Putar ayat 200" }).click();
    await expect(page.getByTestId("player-info")).toHaveText("Al-Baqarah 200");
    await page.getByRole("link", { name: "Hafalan Ku — Beranda" }).click();
    await expect(page).toHaveURL("/beranda");
    await expect(mp).toBeVisible();
    await expect(page.getByTestId("player-info")).toHaveText("Al-Baqarah 200");

    // ⏭ ke ayat 201 (gagal) → pesan galat, tombol Coba lagi; ⏭ tetap bisa ke 202
    await page.getByRole("button", { name: "Ayat berikutnya" }).click();
    await expect(mp).toContainText("Audio gagal dimuat, coba lagi");
    await expect(mp).toHaveAttribute("data-status", "error");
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
