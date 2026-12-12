import type { Page } from "@playwright/test";
import { ADMIN_STATE, deviceContext, newUser, noHorizontalScroll } from "./helpers";
import { expect, test } from "./fixtures";

/**
 * Mengubah Master Hafalan (dipakai bersama semua tes), jadi dijalankan di proyek "*-last"
 * setelah semua tes lain selesai, satu proyek setelah yang lain (lihat playwright.config.ts).
 * Item yang dibuat dihapus lagi di akhir tes.
 */
const SURAH = { "iphone-last": { add: "Al-Fatihah", q: "fatihah", n: 1, req: [113, "Al-Falaq"] }, "desktop-last": { add: "Al-'Asr", q: "al asr", n: 103, req: [114, "An-Nas"] } } as const;

async function deleteFromMaster(admin: Page, title: RegExp) {
  await admin.goto("/admin/master");
  const item = admin.getByTestId("admin-master-item").filter({ hasText: title });
  await item.getByRole("button", { name: /Hapus/ }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog.getByTestId("impact")).toContainText(/\d+ pengguna/);
  await dialog.getByRole("button", { name: "Hapus" }).click();
  await expect(item).toHaveCount(0);
}

test("admin: Tambah ke Master (duplikat & tumpang tindih) + Setujui & tambahkan ke Master", async ({ browser }, info) => {
  const cfg = SURAH[info.project.name as keyof typeof SURAH];
  const actx = await deviceContext(browser, info, ADMIN_STATE);
  const admin = await actx.newPage();
  const follower = await newUser(browser, info, "Pengikut");
  await follower.page.goto("/beranda");
  await follower.page.getByRole("button", { name: "Ikuti semua" }).click();
  await expect(follower.page.getByTestId("hafalan-card")).toHaveCount(25);

  // Tambah satu surat ke Master lewat tab Master → form
  await admin.goto("/admin/master");
  await admin.getByRole("link", { name: "Tambah ke Master" }).click();
  await expect(admin.getByRole("heading", { name: "Tambah ke Master" })).toBeVisible();
  await admin.getByTestId("pick-surah").click();
  await admin.getByLabel("Cari surat").fill(cfg.q);
  await admin.getByRole("dialog").getByRole("button", { name: new RegExp(`^${cfg.n} ${cfg.add}`) }).click();
  await admin.getByRole("radio", { name: "Satu surat" }).click();
  await noHorizontalScroll(admin);
  await admin.getByRole("button", { name: "Tambahkan ke Master" }).click();
  await expect(admin).toHaveURL("/admin/master");
  const added = admin.getByTestId("admin-master-item").filter({ hasText: cfg.add });
  await expect(added).toHaveCount(1);
  await expect(added.getByTestId("user-count")).toContainText(/[1-9]\d* pengguna/); // pengikut langsung mendapat

  // Duplikat ditolak di form; tumpang tindih minta konfirmasi
  await admin.goto(`/ajukan?surah=${cfg.n}&dari=admin`);
  await admin.getByRole("radio", { name: "Satu surat" }).click();
  await expect(admin.getByTestId("form-check")).toHaveText("Hafalan ini sudah ada di Master Hafalan.");
  await expect(admin.getByRole("button", { name: "Tambahkan ke Master" })).toBeDisabled();
  await admin.getByRole("radio", { name: "Satu ayat" }).click();
  await admin.getByRole("button", { name: "Tambahkan ke Master" }).click();
  const warn = admin.getByRole("dialog", { name: "Rentang ini tumpang tindih" });
  await expect(warn).toContainText(cfg.add);
  await warn.getByRole("button", { name: "Batal" }).click();
  await expect(warn).toBeHidden();

  // Pengikut melihat item baru di Beranda
  await follower.page.reload();
  await expect(follower.page.getByTestId("hafalan-card")).toHaveCount(26);

  // Setujui & tambahkan ke Master
  const [reqSurah, reqName] = cfg.req;
  const asker = await newUser(browser, info, "Penanya");
  await asker.page.goto(`/ajukan?surah=${reqSurah}`);
  await asker.page.getByRole("radio", { name: "Satu surat" }).click();
  await asker.page.getByRole("button", { name: "Ajukan" }).click();
  await expect(asker.page.getByTestId("request-card")).toHaveCount(1);

  await admin.goto("/admin/permintaan");
  const req = admin.getByTestId("admin-request").filter({ hasText: asker.email });
  await expect(req).toContainText(reqName);
  await req.getByRole("button", { name: "Setujui & tambahkan ke Master" }).click();
  await expect(admin.getByText(new RegExp(`${reqName} .* disetujui & ditambahkan ke Master`))).toBeVisible();

  await asker.page.reload();
  const card = asker.page.getByTestId("hafalan-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Master");
  await follower.page.reload();
  await expect(follower.page.getByTestId("hafalan-card")).toHaveCount(27);

  // Bersihkan Master untuk proses berikutnya
  await deleteFromMaster(admin, new RegExp(`${cfg.add}Satu surat`));
  await deleteFromMaster(admin, new RegExp(`${reqName}Satu surat`));
  await expect(admin.getByTestId("admin-master-item")).toHaveCount(25);
  await actx.close();
  await follower.ctx.close();
  await asker.ctx.close();
});
