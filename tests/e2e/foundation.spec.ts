import { expect, test } from "@playwright/test";

test.describe("Tahap 1 — Fondasi", () => {
  test("halaman awal bertema Tema A tampil dan terhubung ke API", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Hafalan Ku");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Menghafal ayat-ayat pilihan Al-Qur'an");

    // Teks Arab memakai lang/dir yang benar (§13.4)
    const arabic = page.locator('p[lang="ar"]');
    await expect(arabic).toHaveAttribute("dir", "rtl");
    await expect(arabic).toContainText("يَسَّرْنَا");

    // Health-check API: Master hasil seeding
    const health = page.getByTestId("health");
    await expect(health).toHaveAttribute("data-state", "ok");
    await expect(health).toContainText("25 hafalan · 128 ayat");

    // Header memakai warna primary Tema A
    const headerBg = await page.locator("header").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(headerBg).toBe("rgb(15, 61, 46)");

    // Tidak ada scroll horizontal (§13.1)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("font mushaf LPMQ termuat untuk teks Arab", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => document.fonts.status === "loaded");
    const loaded = await page.evaluate(() => document.fonts.check('28px "LPMQ Isep Misbah"', "يَسَّرْنَا"));
    expect(loaded).toBe(true);
  });

  test("rute tak dikenal menampilkan halaman 404 SPA", async ({ page }) => {
    await page.goto("/tidak-ada-halaman-ini");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await page.getByRole("link", { name: "Kembali ke awal" }).click();
    await expect(page).toHaveURL("/");
  });

  test("API health-check dan header keamanan", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, master: { items: 25, ayat: 128 } });
    const page = await request.get("/");
    expect(page.headers()["content-security-policy"]).toContain("default-src 'self'");
    expect(page.headers()["x-content-type-options"]).toBe("nosniff");
  });
});
