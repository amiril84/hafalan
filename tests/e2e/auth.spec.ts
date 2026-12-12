import { expect, test } from "@playwright/test";
import { ADMIN_STATE, deviceContext, latestOtp, noHorizontalScroll } from "./helpers";

test.describe("Tahap 2 — Auth", () => {
  test("halaman yang wajib login mengarah ke /masuk dengan next", async ({ page }) => {
    await page.goto("/admin/undangan");
    await expect(page).toHaveURL("/masuk?next=%2Fadmin%2Fundangan");
    await expect(page.getByRole("heading", { name: "Masuk" })).toBeVisible();
  });

  test("landing: tombol Masuk dan tautan Daftar", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Punya kode undangan? Daftar" }).click();
    await expect(page).toHaveURL("/daftar");
    await page.goto("/");
    await page.getByRole("link", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL("/masuk");
  });

  test("login: email tidak dikenal mendapat pesan yang sama", async ({ page }) => {
    await page.goto("/masuk");
    await page.getByLabel("Email").fill(`tidak-ada-${test.info().project.name}@example.com`);
    await page.getByRole("button", { name: "Kirim Kode" }).click();
    await expect(page.getByText("Jika email terdaftar, kode telah dikirim.")).toBeVisible();
    await expect(page.getByLabel("Kode", { exact: true })).toBeVisible();
  });

  test("daftar: kode tidak valid menampilkan pesan yang jelas", async ({ page }) => {
    await page.goto("/undangan/ZZZZ-ZZZZ");
    await expect(page.getByText(/tidak ditemukan/i)).toBeVisible();
    await expect(page.getByText(/hubungi admin/i).first()).toBeVisible();
  });

  test("admin membuat undangan → user mendaftar lewat link → akses & logout", async ({ browser }, info) => {
    // ── Admin: buat undangan
    const adminCtx = await deviceContext(browser, info, ADMIN_STATE);
    const admin = await adminCtx.newPage();
    await admin.goto("/beranda");
    await admin.getByRole("link", { name: "Admin" }).click();
    await expect(admin).toHaveURL("/admin/master");
    await admin.getByRole("link", { name: "Undangan" }).click();
    await admin.getByRole("button", { name: "Buat Undangan" }).click();
    const dialog = admin.getByRole("dialog");
    const label = `Uji ${info.project.name}`;
    await dialog.getByLabel("Label (opsional)").fill(label);
    await dialog.getByText("14 hari").click();
    await dialog.getByRole("button", { name: "Buat Undangan" }).click();
    const code = (await dialog.getByTestId("created-code").textContent())!.trim();
    expect(code).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
    const link = (await dialog.getByTestId("created-link").textContent())!.trim();
    expect(link).toBe(`https://hafalanku.masaril.dev/undangan/${code}`);

    await dialog.getByRole("button", { name: "Salin pesan WhatsApp" }).click();
    const wa = await admin.evaluate(() => navigator.clipboard.readText());
    expect(wa).toContain("Anda diundang bergabung di *Hafalan Ku*");
    expect(wa).toContain(`Kode undangan: *${code}*`);
    await dialog.getByRole("button", { name: "Selesai" }).click();

    const item = admin.locator(`[data-testid="invite-item"][data-code="${code}"]`);
    await expect(item).toContainText("Aktif");
    await expect(item).toContainText(label);
    await noHorizontalScroll(admin);

    // ── User baru: buka link undangan, isi nama & email, OTP
    const email = `santri-${info.project.name}-${Date.now()}@example.com`;
    const userCtx = await deviceContext(browser, info);
    const user = await userCtx.newPage();
    await user.goto(`/undangan/${code}`);
    await expect(user.getByText(`Kode ${code} valid`)).toBeVisible();
    await user.getByLabel("Nama").fill("Fulan");
    await user.getByLabel("Email").fill(email);
    const since = Date.now() - 1000;
    await user.getByRole("button", { name: "Kirim Kode" }).click();
    const otp = await latestOtp(user.request, email, since);
    await user.getByLabel("Kode", { exact: true }).fill(otp);
    await expect(user).toHaveURL("/beranda");
    await expect(user.getByTestId("greeting")).toHaveText("Fulan");

    // User biasa tidak melihat tombol Admin dan /admin diarahkan ke Beranda
    await expect(user.getByRole("link", { name: "Admin" })).toHaveCount(0);
    await user.goto("/admin/undangan");
    await expect(user).toHaveURL("/beranda");
    expect((await user.request.get("/api/admin/invites")).status()).toBe(403);
    await noHorizontalScroll(user);

    // Admin: undangan kini Terpakai oleh Fulan
    await admin.reload();
    await expect(item).toContainText("Terpakai");
    await expect(item).toContainText("Fulan");

    // Link yang sama tidak bisa dipakai lagi
    const otherCtx = await deviceContext(browser, info);
    const other = await otherCtx.newPage();
    await other.goto(`/undangan/${code}`);
    await expect(other.getByText(/sudah dipakai/i)).toBeVisible();

    // Menu akun: nama/email, lalu Keluar
    await user.getByRole("button", { name: "Akun" }).click();
    await expect(user.getByTestId("account-name")).toHaveText("Fulan");
    await expect(user.getByText(email)).toBeVisible();
    await user.getByRole("button", { name: "Keluar" }).click();
    await expect(user).toHaveURL("/masuk");
    await user.goto("/beranda");
    await expect(user).toHaveURL("/masuk?next=%2Fberanda");

    await Promise.all([adminCtx.close(), userCtx.close(), otherCtx.close()]);
  });

  test("admin mencabut undangan dan tema bisa diganti", async ({ browser }, info) => {
    const ctx = await deviceContext(browser, info, ADMIN_STATE);
    const page = await ctx.newPage();
    await page.goto("/admin/undangan");
    await page.getByRole("button", { name: "Buat Undangan" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Buat Undangan" }).click();
    const code = (await dialog.getByTestId("created-code").textContent())!.trim();
    await dialog.getByRole("button", { name: "Selesai" }).click();

    const item = page.locator(`[data-testid="invite-item"][data-code="${code}"]`);
    await item.getByRole("button", { name: "Cabut" }).click();
    const confirm = page.getByRole("dialog");
    await expect(confirm.getByRole("button", { name: "Batal" })).toBeFocused();
    await confirm.getByRole("button", { name: "Cabut" }).click();
    await expect(item).toContainText("Dicabut");

    const res = await page.request.get(`/api/invites/${code}`);
    expect(await res.json()).toMatchObject({ valid: false, reason: "revoked" });

    // Tema gelap dari menu akun
    await page.getByRole("button", { name: "Akun" }).click();
    await page.getByRole("radio", { name: "Gelap" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("radio", { name: "Terang" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await ctx.close();
  });
});
