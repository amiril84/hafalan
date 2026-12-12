import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "./fixtures";
import { newUser, noHorizontalScroll } from "./helpers";

const M = (n: number) => `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

async function addMaster(page: Page, info: TestInfo, ...ids: string[]) {
  for (const id of ids) {
    const r = await page.request.post(`/api/master/${id}/add`, { headers: { Origin: String(info.project.use.baseURL) } });
    expect(r.status()).toBe(200);
  }
}

/** Buka panel Tampilan (ponsel) bila kontrol tidak tampil langsung. */
async function viewControl(page: Page, name: string) {
  await openSheetIfMobile(page);
  return page.getByRole("button", { name, exact: true }).last();
}

async function openSheetIfMobile(page: Page) {
  const sheetBtn = page.getByRole("button", { name: "Tampilan" });
  if ((await sheetBtn.isVisible()) && !(await page.getByRole("dialog").isVisible())) await sheetBtn.click();
}

test.describe("Tahap 4 — Detail & progres", () => {
  test("buka detail dari Beranda, tandai hafal, status ikut berubah, navigasi antar-hafalan", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await addMaster(page, info, M(2), M(3)); // Al-Baqarah 200–202, 255
    await page.goto("/beranda");
    await page.getByRole("link", { name: /Al-Baqarah 200–202/ }).click();
    await expect(page).toHaveURL("/hafalan/2/200-202");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Al-Baqarah");
    await expect(page.getByText("Ayat 200–202", { exact: true })).toBeVisible();
    await expect(page.getByText("Madaniyah")).toBeVisible();
    const rows = page.getByTestId("ayat");
    await expect(rows).toHaveCount(3);
    const arab = rows.first().locator('[lang="ar"]');
    await expect(arab).toHaveAttribute("dir", "rtl");
    await expect(arab).not.toBeEmpty();
    await expect(rows.first().getByTestId("terjemahan")).toContainText("200.");
    const progress = page.getByTestId("detail-progress");
    await expect(progress).toContainText("0/3");
    await expect(progress).toContainText("Belum");
    await noHorizontalScroll(page);

    // Tandai ayat 200 → Proses 1/3, tersimpan di server
    await page.getByRole("button", { name: "Tandai ayat 200 sudah hafal" }).click();
    await expect(progress).toContainText("1/3");
    await expect(progress).toContainText("Proses");
    await expect(page.getByRole("button", { name: "Batalkan tanda hafal ayat 200" })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.getByTestId("detail-progress")).toContainText("1/3");

    // Semua ayat → Sudah hafal; batalkan satu → kembali Proses
    await page.getByRole("button", { name: "Tandai ayat 201 sudah hafal" }).click();
    await page.getByRole("button", { name: "Tandai ayat 202 sudah hafal" }).click();
    await expect(progress).toContainText("3/3");
    await expect(progress).toContainText("Sudah hafal");

    // Beranda ikut berubah
    await page.getByRole("link", { name: "Beranda" }).first().click();
    const card = page.getByTestId("hafalan-card").filter({ hasText: "Ayat 200–202" });
    await expect(card).toHaveAttribute("data-status", "hafal");
    await expect(card).toContainText("3/3");
    await expect(page.getByTestId("summary")).toContainText("3 dari 4 ayat");

    // Navigasi berikutnya / sebelumnya mengikuti urutan Beranda
    await card.getByRole("link").click();
    await page.getByRole("link", { name: /Hafalan berikutnya/ }).click();
    await expect(page).toHaveURL("/hafalan/2/255");
    await expect(page.getByTestId("ayat")).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Hafalan berikutnya/ })).toHaveCount(0);
    await page.getByRole("link", { name: /Hafalan sebelumnya/ }).click();
    await expect(page).toHaveURL("/hafalan/2/200-202");
    await expect(page.getByTestId("detail-progress")).toContainText("3/3");
    await ctx.close();
  });

  test("pengaturan tampilan: Latin, terjemahan, ukuran huruf (tersimpan), Mode Murajaah", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await addMaster(page, info, M(24)); // Al-Munafiqun 9–11
    await page.goto("/hafalan/63/9-11");
    const rows = page.getByTestId("ayat");
    await expect(rows).toHaveCount(3);
    await expect(rows.first().getByTestId("terjemahan")).toBeVisible();

    // Latin tampil, terjemahan disembunyikan
    await (await viewControl(page, "Latin")).click();
    await (await viewControl(page, "Terjemahan")).click();
    await page.keyboard.press("Escape");
    await expect(rows.first().locator("p.italic")).toBeVisible();
    await expect(page.getByTestId("terjemahan")).toHaveCount(0);

    // Ukuran XL
    await openSheetIfMobile(page);
    await page.getByRole("radio", { name: "Ukuran XL" }).last().click();
    await page.keyboard.press("Escape");
    await expect(rows.first().locator('[lang="ar"]')).toHaveCSS("font-size", "40px");

    // Tersimpan di perangkat
    await page.reload();
    await expect(page.getByTestId("ayat").first().locator("p.italic")).toBeVisible();
    await expect(page.getByTestId("terjemahan")).toHaveCount(0);
    await expect(page.getByTestId("ayat").first().locator('[lang="ar"]')).toHaveCSS("font-size", "40px");

    // Mode Murajaah: teks diburamkan, ketuk untuk menampilkan, Tampilkan semua
    await (await viewControl(page, "Mode Murajaah")).click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".murajaah-hidden")).toHaveCount(3);
    await page.getByRole("button", { name: "Tampilkan ayat 10" }).click();
    await expect(page.locator(".murajaah-hidden")).toHaveCount(2);
    await page.getByRole("button", { name: "Tampilkan semua" }).click();
    await expect(page.locator(".murajaah-hidden")).toHaveCount(0);
    await noHorizontalScroll(page);
    await ctx.close();
  });

  test("hafalan yang tidak ada di daftar ditolak dengan pesan jelas", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await page.goto("/hafalan/2/183-188");
    await expect(page.getByRole("alert")).toContainText("Hafalan ini tidak ada di daftarmu.");
    await page.goto("/hafalan/2/999");
    await expect(page.getByRole("alert")).toContainText("tidak valid");
    await ctx.close();
  });
});
