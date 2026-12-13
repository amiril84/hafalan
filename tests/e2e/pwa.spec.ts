import { expect, test } from "./fixtures";
import { newUser } from "./helpers";

test.describe("Tahap 8 — PWA", () => {
  test("manifest, ikon, dan meta layar utama", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/icons/apple-touch-icon.png");
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes");

    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/manifest+json");
    const m = (await res.json()) as { name: string; display: string; start_url: string; icons: Array<{ src: string; sizes: string; purpose: string }> };
    expect(m).toMatchObject({ name: "Hafalan Ku", display: "standalone", start_url: "/beranda" });
    expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(m.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const src of [...m.icons.map((i) => i.src), "/icons/apple-touch-icon.png"]) {
      const r = await request.get(src);
      expect(r.status(), src).toBe(200);
      expect(r.headers()["content-type"]).toBe("image/png");
    }
    const sw = await request.get("/sw.js");
    expect(sw.status()).toBe(200);
    expect(sw.headers()["cache-control"]).toBe("no-cache");
  });

  test("offline: Beranda & teks ayat tetap terbuka dari cache; keluar menghapus data pribadi", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info, "Offline", { serviceWorkers: "allow" });
    const follow = await page.request.put("/api/master/follow", { headers: { Origin: String(info.project.use.baseURL) } });
    expect(follow.status()).toBe(200);

    await page.goto("/beranda");
    await expect(page.getByTestId("hafalan-card")).toHaveCount(25);
    // Tunggu service worker aktif & mengendalikan halaman, lalu muat ulang agar data ikut ter-cache.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
    });
    await page.reload();
    await expect(page.getByTestId("hafalan-card")).toHaveCount(25);
    await page.getByTestId("hafalan-card").first().click();
    await expect(page).toHaveURL("/hafalan/2/183-188");
    await expect(page.locator('[lang="ar"]').first()).toBeVisible();
    await page.goto("/beranda");
    await expect(page.getByTestId("hafalan-card")).toHaveCount(25);

    await ctx.setOffline(true);
    await page.reload();
    await expect(page.getByTestId("offline-banner")).toContainText("Sedang offline");
    await expect(page.getByTestId("hafalan-card")).toHaveCount(25);
    await page.getByTestId("hafalan-card").first().click();
    await expect(page).toHaveURL("/hafalan/2/183-188");
    await expect(page.locator('[lang="ar"]').first()).toHaveText(/[\u0600-\u06FF]{3,}/);
    await ctx.setOffline(false);
    await expect(page.getByTestId("offline-banner")).toBeHidden();

    expect(await page.evaluate(() => caches.has("hk-data-v1"))).toBe(true);
    await page.getByRole("button", { name: "Akun" }).click();
    await page.getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL("/masuk");
    expect(await page.evaluate(() => caches.has("hk-data-v1"))).toBe(false);
    // Teks Qur'an (bukan data pribadi) tetap tersimpan.
    expect(await page.evaluate(() => caches.has("hk-quran-v1"))).toBe(true);
    await ctx.close();
  });

  test("panduan pasang di iPhone tampil sekali sampai ditutup", async ({ browser }, info) => {
    test.skip(info.project.name !== "iphone", "khusus iPhone");
    const { ctx, page } = await newUser(browser, info, "Pasang");
    await page.request.put("/api/master/follow", { headers: { Origin: String(info.project.use.baseURL) } });
    await page.goto("/beranda");
    const hint = page.getByTestId("install-hint");
    await expect(hint).toContainText("Tambah ke Layar Utama");
    await hint.getByRole("button", { name: "Sembunyikan panduan pasang" }).click();
    await expect(hint).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("hafalan-card").first()).toBeVisible();
    await expect(hint).toBeHidden();
    await ctx.close();
  });
});
