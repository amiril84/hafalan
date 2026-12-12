import { ADMIN_STATE, deviceContext, newUser, noHorizontalScroll } from "./helpers";
import { expect, test } from "./fixtures";

test.describe("Tahap 3 — Daftar hafalan", () => {
  test("Sambutan → Ikuti semua → hapus card → tampilkan lagi → berhenti mengikuti", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info, "Aisyah");
    await page.goto("/beranda");

    const welcome = page.getByTestId("welcome");
    await expect(welcome).toBeVisible();
    await expect(page.getByText("Mari mulai menyusun hafalanmu.")).toBeVisible();
    await expect(welcome).toContainText("25 hafalan · 128 ayat");
    await noHorizontalScroll(page);

    await page.getByRole("button", { name: "Ikuti semua" }).click();
    const cards = page.getByTestId("hafalan-card");
    await expect(cards).toHaveCount(25);
    await expect(cards.first()).toContainText("Al-Baqarah");
    await expect(cards.first()).toContainText("Ayat 183–188 · 6 ayat");
    await expect(cards.first()).toContainText("Master");
    await expect(cards.first()).toContainText("0/6");
    await expect(cards.last()).toContainText("Nuh");
    await expect(page.getByTestId("summary")).toContainText("0 dari 128 ayat");
    await expect(page.getByTestId("count-belum")).toHaveText("25");
    await noHorizontalScroll(page);

    // Cari nama surat (ejaan longgar), digabung dengan filter status, tetap ada setelah kembali dari Detail
    const search = page.getByRole("searchbox", { name: "Cari nama surat" });
    await search.fill("al baqoroh");
    await expect(cards).toHaveCount(4); // 4 hafalan Al-Baqarah di Master
    await expect(page.getByTestId("hafalan-list")).not.toContainText("Ali 'Imran");
    await expect(page).toHaveURL(/q=al\+baqoroh/);
    await page.getByRole("button", { name: "Proses" }).click();
    await expect(page.getByText('Tidak ada hafalan untuk "al baqoroh" dengan status ini.')).toBeVisible();
    await page.getByRole("button", { name: "Semua" }).click();
    await expect(cards).toHaveCount(4); // 4 hafalan Al-Baqarah di Master
    await cards.first().getByRole("link").first().click();
    await expect(page).toHaveURL("/hafalan/2/183-188");
    await page.goBack();
    await expect(search).toHaveValue("al baqoroh");
    await expect(cards).toHaveCount(4); // 4 hafalan Al-Baqarah di Master
    await search.fill("nuh");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Nuh");
    await search.fill("xyzwv");
    await expect(cards).toHaveCount(0);
    await page.getByRole("button", { name: "Hapus pencarian" }).last().click();
    await expect(search).toHaveValue("");
    await expect(cards).toHaveCount(25);

    // Hapus satu card (disembunyikan hanya untuk user ini)
    await page.getByRole("button", { name: "Menu Al-Baqarah 255" }).click();
    await page.getByRole("button", { name: "Hapus dari daftarku" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Hapus Al-Baqarah 255 dari daftar hafalanmu?");
    await expect(dialog).toContainText("Progres ayat tetap tersimpan.");
    await expect(dialog.getByRole("button", { name: "Batal" })).toBeFocused();
    await dialog.getByRole("button", { name: "Hapus" }).click();
    await expect(cards).toHaveCount(24);
    await expect(page.getByTestId("hafalan-list")).not.toContainText("Ayat 255 ·");

    // Tampilkan lagi dari halaman Master (lewat menu akun)
    await page.getByRole("button", { name: "Akun" }).click();
    await page.getByRole("link", { name: "Master Hafalan" }).click();
    await expect(page).toHaveURL("/master");
    await expect(page.getByRole("switch", { name: "Ikuti semua Master" })).toHaveAttribute("aria-checked", "true");
    const hidden = page.locator('[data-testid="master-item"][data-state="hidden"]');
    await expect(hidden).toHaveCount(1);
    await hidden.getByRole("button", { name: "Tampilkan lagi Al-Baqarah 255" }).click();
    await expect(hidden).toHaveCount(0);
    await expect(page.locator('[data-testid="master-item"][data-state="in_list"]')).toHaveCount(25);
    await noHorizontalScroll(page);

    // Berhenti mengikuti → konfirmasi → daftar kosong lagi → Sambutan
    await page.getByRole("switch", { name: "Ikuti semua Master" }).click();
    const confirm = page.getByRole("dialog");
    await expect(confirm).toContainText("Berhenti mengikuti Master?");
    await expect(confirm).toContainText("25 hafalan Master akan dilepas dari daftarmu");
    await confirm.getByRole("button", { name: "Berhenti mengikuti" }).click();
    await expect(page.getByRole("switch", { name: "Ikuti semua Master" })).toHaveAttribute("aria-checked", "false");
    await expect(page.locator('[data-testid="master-item"][data-state="available"]')).toHaveCount(25);
    await page.goto("/beranda");
    await expect(page.getByTestId("welcome")).toBeVisible();
    await ctx.close();
  });

  test("pilih sebagian dari Master, filter status, dan menu Tambah hafalan", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await page.goto("/beranda");
    await page.getByRole("link", { name: "Lihat & pilih sebagian" }).click();
    await expect(page).toHaveURL("/master");
    await expect(page.getByText("25 hafalan · 128 ayat pilihan dari admin")).toBeVisible();

    await page.getByRole("button", { name: "Tambah Ali 'Imran 130–136" }).click();
    await page.getByRole("button", { name: "Tambah Al-Baqarah 183–188" }).click();
    await expect(page.locator('[data-testid="master-item"][data-state="in_list"]')).toHaveCount(2);

    await page.getByRole("link", { name: "Beranda" }).first().click();
    const cards = page.getByTestId("hafalan-card");
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText("Al-Baqarah"); // urut surat
    await expect(cards.nth(1)).toContainText("Ali 'Imran");
    await expect(page.getByTestId("summary")).toContainText("0 dari 13 ayat");

    await page.getByRole("button", { name: "Sudah hafal" }).click();
    await expect(page).toHaveURL("/beranda?status=hafal");
    await expect(cards).toHaveCount(0);
    await expect(page.getByText("Tidak ada hafalan dengan status ini.")).toBeVisible();
    await page.getByRole("button", { name: "Belum", exact: true }).click();
    await expect(cards).toHaveCount(2);

    // Tombol Tambah hafalan (FAB di ponsel, tombol di desktop) → bottom sheet dua pilihan
    await page.getByRole("button", { name: "Tambah hafalan" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: /Ajukan hafalan baru/ })).toBeVisible();
    await sheet.getByRole("button", { name: /Dari Master Hafalan/ }).click();
    await expect(page).toHaveURL("/master");
    await noHorizontalScroll(page);
    await ctx.close();
  });

  test("admin: Beranda = Master tanpa Sambutan; tab Master menampilkan pengguna & dampak hapus", async ({ browser }, info) => {
    const ctx = await deviceContext(browser, info, ADMIN_STATE);
    const page = await ctx.newPage();
    await page.goto("/beranda");
    await expect(page.getByTestId("welcome")).toHaveCount(0);
    await expect(page.getByTestId("hafalan-card")).toHaveCount(25);
    await expect(page.getByRole("heading", { name: /Master Hafalan/ })).toBeVisible();

    // /master untuk admin diarahkan ke Beranda
    await page.goto("/master");
    await expect(page).toHaveURL("/beranda");

    await page.goto("/admin/master");
    const items = page.getByTestId("admin-master-item");
    await expect(items).toHaveCount(25);
    await expect(items.first().getByTestId("user-count")).toContainText(/\d+ pengguna/);

    await items.first().getByRole("button", { name: /Hapus/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText('Hapus "Al-Baqarah 183–188" dari Master Hafalan?');
    await expect(dialog.getByTestId("impact")).toContainText(/Hafalan ini akan hilang dari \d+ pengguna yang mengikuti Master/);
    await expect(dialog.getByRole("button", { name: "Batal" })).toBeFocused();
    await dialog.getByRole("button", { name: "Batal" }).click(); // tidak benar-benar menghapus (tes lain memakai Master)
    await expect(items).toHaveCount(25);
    await noHorizontalScroll(page);
    await ctx.close();
  });
});
