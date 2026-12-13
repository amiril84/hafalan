import { devices, type BrowserContextOptions } from "@playwright/test";
import { expect, test } from "./fixtures";
import { nextIp } from "./fixtures";
import { ADMIN_STATE, newUser } from "./helpers";

/** Uji lintas perangkat (§13.1): semua halaman tanpa scroll horizontal di ponsel kecil, iPad, dan laptop. */
const DEVICES: Record<string, BrowserContextOptions> = {
  "iPhone SE (375)": { ...devices["iPhone SE"] },
  "iPhone 15 Pro Max (430)": { ...devices["iPhone 15 Pro Max"] },
  "iPad portrait": { ...devices["iPad (gen 7)"] },
  "iPad landscape": { ...devices["iPad (gen 7) landscape"] },
  "Laptop 1280": { viewport: { width: 1280, height: 800 } },
};

test.describe("Tahap 8 — Lintas perangkat", () => {
  test("semua halaman tanpa scroll horizontal dan kontrol utama terlihat", async ({ browser }, info) => {
    test.skip(info.project.name !== "desktop", "dijalankan sekali (proyek desktop) untuk semua perangkat");
    test.setTimeout(180_000);
    const { ctx: setup, page: up } = await newUser(browser, info, "Lintas Perangkat");
    const headers = { Origin: String(info.project.use.baseURL) };
    await up.request.put("/api/master/follow", { headers });
    expect((await up.request.post("/api/requests", { data: { surah: 36, ayatStart: 1, ayatEnd: 12 }, headers })).status()).toBe(201);
    const userState = await setup.storageState();
    await setup.close();

    const pages: Array<[string, "user" | "admin" | null, string, string]> = [
      ["landing", null, "/", "Menghafal ayat-ayat pilihan"],
      ["masuk", null, "/masuk", "Masuk"],
      ["beranda", "user", "/beranda", "Lanjutkan hafalanmu hari ini"],
      ["master", "user", "/master", "Master Hafalan"],
      ["ajukan", "user", "/ajukan?surah=2", "Ajukan hafalan"],
      ["permintaan", "user", "/permintaan", "Permintaan saya"],
      ["detail", "user", "/hafalan/2/183-188", "Al-Baqarah"],
      ["tafsir", "user", "/hafalan/2/183-188/tafsir/185", "Tafsir QS. Al-Baqarah [2]: 185"],
      ["admin master", "admin", "/admin/master", "Admin"],
      ["admin permintaan", "admin", "/admin/permintaan", "Admin"],
      ["admin undangan", "admin", "/admin/undangan", "Admin"],
      ["admin pengguna", "admin", "/admin/pengguna", "Admin"],
    ];

    for (const [device, opts] of Object.entries(DEVICES)) {
      for (const who of ["user", "admin", null] as const) {
        const ctx = await browser.newContext({
          ...opts,
          baseURL: info.project.use.baseURL,
          locale: "id-ID",
          serviceWorkers: "block",
          storageState: who === "user" ? userState : who === "admin" ? ADMIN_STATE : undefined,
          extraHTTPHeaders: { "cf-connecting-ip": nextIp() },
        });
        const page = await ctx.newPage();
        for (const [name, owner, path, heading] of pages.filter((p) => p[1] === who)) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 }).first(), `${device} · ${name}`).toContainText(heading);
          await page.waitForLoadState("networkidle");
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(overflow, `${device} · ${name}: scroll horizontal ${overflow}px`).toBeLessThanOrEqual(0);
          if (owner) {
            // Top bar selalu muat: menu akun terlihat & bisa diketuk (≥ 44 px).
            const account = page.getByRole("button", { name: "Akun" });
            await expect(account, `${device} · ${name}`).toBeInViewport();
            const box = await account.boundingBox();
            expect(Math.min(box!.width, box!.height), `${device} · ${name}: area sentuh Akun`).toBeGreaterThanOrEqual(44);
          }
        }
        await ctx.close();
      }
    }
  });
});
