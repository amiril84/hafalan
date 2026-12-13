import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { ADMIN_STATE, deviceContext, newUser } from "./helpers";

/** Audit aksesibilitas otomatis (§13.6): WCAG 2.1 A/AA, termasuk kontras, di tema terang & gelap. */
async function audit(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(" ") + " — " + n.failureSummary?.split("\n")[1]?.trim()).join("\n  ")}`,
  );
  expect(summary, `${label}\n${summary.join("\n")}`).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`Tahap 8 — Aksesibilitas (${theme === "light" ? "terang" : "gelap"})`, () => {
    test("halaman publik", async ({ browser }, info) => {
      const ctx = await deviceContext(browser, info);
      await ctx.addInitScript((t) => localStorage.setItem("hafalanku:theme", t), theme);
      const page = await ctx.newPage();
      for (const path of ["/", "/masuk", "/daftar"]) {
        await page.goto(path);
        await audit(page, path);
      }
      await ctx.close();
    });

    test("halaman pengguna", async ({ browser }, info) => {
      const { ctx, page } = await newUser(browser, info, "Aksesibel");
      await ctx.addInitScript((t) => localStorage.setItem("hafalanku:theme", t), theme);
      const headers = { Origin: String(info.project.use.baseURL) };
      await page.request.put("/api/master/follow", { headers });
      await page.request.put("/api/progress/2/183", { headers });
      expect((await page.request.post("/api/requests", { data: { surah: 36, ayatStart: 1, ayatEnd: 12 }, headers })).status()).toBe(201);

      await page.goto("/beranda");
      await expect(page.getByTestId("hafalan-card").first()).toBeVisible();
      await audit(page, "/beranda");
      await page.getByRole("searchbox", { name: "Cari nama surat" }).fill("xyzwv");
      await audit(page, "/beranda (pencarian kosong)");
      for (const [path, ready] of [
        ["/master", "Master Hafalan"],
        ["/ajukan?surah=2", "Ajukan hafalan"],
        ["/permintaan", "Permintaan saya"],
      ] as const) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: ready })).toBeVisible();
        await audit(page, path);
      }
      await page.goto("/hafalan/2/183-188");
      await expect(page.locator('[lang="ar"]').first()).toBeVisible();
      await audit(page, "detail");
      await page.goto("/hafalan/2/183-188/tafsir/183");
      await expect(page.getByText("Tafsir Al-Mukhtashar").first()).toBeVisible();
      await audit(page, "tafsir");
      await ctx.close();
    });

    test("halaman admin", async ({ browser }, info) => {
      const ctx = await deviceContext(browser, info, ADMIN_STATE);
      await ctx.addInitScript((t) => localStorage.setItem("hafalanku:theme", t), theme);
      const page = await ctx.newPage();
      for (const tab of ["master", "permintaan", "undangan", "pengguna"]) {
        await page.goto(`/admin/${tab}`);
        await expect(page.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
        await audit(page, `/admin/${tab}`);
      }
      await page.goto("/admin/pengguna");
      await page.locator('a[href^="/admin/pengguna/"]:visible').first().click();
      await expect(page.getByTestId("user-detail")).toBeVisible();
      await audit(page, "detail pengguna");
      await ctx.close();
    });
  });
}

test("fokus keyboard terlihat dan urutan Tab masuk akal", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard: desktop");
  await page.goto("/masuk");
  await page.getByRole("link", { name: "Hafalan Ku" }).focus(); // mulai dari logo di header
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email")).toBeFocused();
  // Input memakai border + ring sebagai penanda fokus.
  const ring = await page.getByLabel("Email").evaluate((el) => getComputedStyle(el).boxShadow);
  expect(ring).not.toBe("none");
  await page.keyboard.press("Tab");
  const btn = page.getByRole("button", { name: "Kirim Kode" });
  await expect(btn).toBeFocused();
  expect(await btn.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
});
