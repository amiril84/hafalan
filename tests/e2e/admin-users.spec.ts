import { ADMIN_STATE, deviceContext, newUser, noHorizontalScroll } from "./helpers";
import { expect, test } from "./fixtures";

test.describe("Tahap 7 — Admin: Pengguna", () => {
  test("daftar → detail (perangkat, hafalan, progres) → nonaktifkan / aktifkan → keluarkan dari semua perangkat", async ({ browser }, info) => {
    const name = `Hasan ${info.project.name} ${Date.now() % 1e5}`;
    const { ctx, page, email } = await newUser(browser, info, name);
    await page.goto("/beranda");
    await page.getByRole("button", { name: "Ikuti semua" }).click();
    await expect(page.getByTestId("hafalan-card")).toHaveCount(25);

    const actx = await deviceContext(browser, info, ADMIN_STATE);
    const admin = await actx.newPage();
    await admin.goto("/admin/pengguna");
    const mobile = !!info.project.use.isMobile;
    const list = admin.getByTestId(mobile ? "user-cards" : "user-table");
    await expect(list).toBeVisible();
    const row = mobile ? list.getByRole("listitem").filter({ hasText: email }) : list.getByRole("row").filter({ hasText: email });
    await expect(row).toContainText(name);
    await expect(row).toContainText("0/128 ayat");
    if (!mobile) {
      await expect(row).toContainText("Aktif");
      await expect(row).toContainText("Ya"); // mengikuti Master
      await expect(row).toContainText(/via [A-Z0-9]{4}-[A-Z0-9]{4}/);
    }
    await expect(row).toContainText(/baru saja|menit/);
    await noHorizontalScroll(admin);

    await row.getByRole("link").first().click();
    await expect(admin).toHaveURL(/\/admin\/pengguna\/[0-9a-f-]{36}$/);
    const detail = admin.getByTestId("user-detail");
    await expect(detail.getByRole("heading", { name })).toBeVisible();
    await expect(detail.getByTestId("user-progress")).toHaveText("0/128 ayat · hafalan selesai 0/25");
    await expect(detail.getByTestId("user-items").getByRole("listitem")).toHaveCount(25);
    await expect(detail.getByTestId("sessions").locator('[data-active="true"]')).toHaveCount(1);
    await noHorizontalScroll(admin);

    // Nonaktifkan → sesi user tidak berlaku
    await detail.getByRole("button", { name: "Nonaktifkan" }).click();
    let dialog = admin.getByRole("dialog");
    await expect(dialog).toContainText(`Nonaktifkan ${name}?`);
    await expect(dialog.getByRole("button", { name: "Batal" })).toBeFocused();
    await dialog.getByRole("button", { name: "Nonaktifkan" }).click();
    await expect(detail.getByRole("button", { name: "Aktifkan", exact: true })).toBeVisible();
    expect((await page.request.get("/api/me")).status()).toBe(401);

    // Aktifkan lagi → sesi yang sama berlaku kembali
    await detail.getByRole("button", { name: "Aktifkan", exact: true }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Aktifkan", exact: true }).click();
    await expect(detail.getByRole("button", { name: "Nonaktifkan" })).toBeVisible();
    expect((await page.request.get("/api/me")).status()).toBe(200);

    // Keluarkan dari semua perangkat
    await detail.getByRole("button", { name: "Keluarkan dari semua perangkat" }).click();
    dialog = admin.getByRole("dialog");
    await expect(dialog).toContainText("1 sesi aktif akan diakhiri");
    await dialog.getByRole("button", { name: "Keluarkan" }).click();
    await expect(admin.getByText(`${name} dikeluarkan dari 1 perangkat.`)).toBeVisible();
    await expect(detail.getByTestId("sessions").locator('[data-active="true"]')).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "Keluarkan dari semua perangkat" })).toBeDisabled();
    await page.reload();
    await expect(page).toHaveURL(/\/masuk/);

    // Kembali ke daftar
    await admin.getByRole("link", { name: "← Semua pengguna" }).click();
    await expect(admin).toHaveURL("/admin/pengguna");
    await actx.close();
    await ctx.close();
  });
});
