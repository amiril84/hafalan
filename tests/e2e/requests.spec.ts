import type { Page } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_STATE, deviceContext, newUser, noHorizontalScroll } from "./helpers";
import { expect, test } from "./fixtures";

/** Email terakhir di outbox pengembangan untuk alamat & subjek tertentu. */
async function mailTo(page: Page, to: string, subject: string | RegExp) {
  let found: { subject: string; text: string } | undefined;
  await expect
    .poll(async () => {
      const res = await page.request.get(`/api/__dev/outbox?to=${encodeURIComponent(to)}`);
      const { messages } = (await res.json()) as { messages: Array<{ subject: string; text: string }> };
      found = messages.filter((m) => (typeof subject === "string" ? m.subject === subject : subject.test(m.subject))).at(-1);
      return !!found;
    })
    .toBe(true);
  return found!;
}

async function pickSurah(page: Page, query: string, name: string) {
  await page.getByTestId("pick-surah").click();
  const dialog = page.getByRole("dialog", { name: "Pilih surat" });
  await expect(dialog.getByLabel("Cari surat")).toBeFocused();
  await dialog.getByLabel("Cari surat").fill(query);
  await dialog.getByRole("button", { name: new RegExp(`^\\d+ ${name}`) }).first().click();
  await expect(dialog).toBeHidden();
}

test.describe("Tahap 7 — Permintaan hafalan", () => {
  test("ajukan (3 mode & validasi) → admin setujui / tolak → user melihat hasil & email", async ({ browser }, info) => {
    const name = `Aisyah ${info.project.name}`;
    const { ctx, page, email } = await newUser(browser, info, name);
    await page.goto("/beranda");

    // Dari Sambutan → form
    await page.getByRole("link", { name: "Ajukan hafalan" }).click();
    await expect(page).toHaveURL("/ajukan");
    await expect(page.getByRole("heading", { name: "Ajukan hafalan" })).toBeVisible();

    // Pencarian longgar + mode Satu surat
    await pickSurah(page, "al mulk", "Al-Mulk");
    await page.getByRole("radio", { name: "Satu surat" }).click();
    const preview = page.getByTestId("preview");
    await expect(preview).toContainText("Al-Mulk 1–30 · 30 ayat");
    await expect(preview.locator(".arabic")).toContainText(/\p{Script=Arabic}/u);
    await noHorizontalScroll(page);
    await page.getByRole("button", { name: "Ajukan" }).click();
    await expect(page.getByText("Permintaan dikirim ke admin")).toBeVisible();
    await expect(page).toHaveURL("/beranda");
    const reqCards = page.getByTestId("request-card");
    await expect(reqCards).toHaveCount(1);
    await expect(reqCards.first()).toContainText("Menunggu persetujuan admin");

    const adminMail = await mailTo(page, ADMIN_EMAIL, `Permintaan hafalan baru: Al-Mulk 1–30 dari ${name}`);
    expect(adminMail.text).toContain("/admin/permintaan");

    // Rentang dengan − / + dan batas otomatis; Satu ayat
    await page.goto("/ajukan");
    await pickSurah(page, "baqoroh", "Al-Baqarah");
    const dari = page.getByLabel("Dari", { exact: true });
    const sampai = page.getByLabel("Sampai", { exact: true });
    await expect(dari).toHaveAttribute("inputmode", "numeric");
    await dari.fill("284");
    await sampai.fill("999");
    await sampai.blur();
    await expect(sampai).toHaveValue("286"); // dibatasi jumlah ayat
    await expect(page.getByRole("button", { name: "Sampai tambah" })).toBeDisabled();
    await expect(preview).toContainText("Al-Baqarah 284–286 · 3 ayat");
    await page.getByRole("radio", { name: "Satu ayat" }).click();
    await page.getByLabel("Ayat", { exact: true }).fill("255");
    await expect(preview).toContainText("Al-Baqarah 255 · 1 ayat");

    // Sama persis dengan item Master → langsung ditambahkan
    await expect(page.getByTestId("form-check")).toHaveText("Hafalan ini ada di Master Hafalan dan bisa langsung ditambahkan.");
    await page.getByRole("button", { name: "Tambahkan sekarang" }).click();
    await expect(page).toHaveURL("/beranda");
    await expect(page.getByTestId("hafalan-card")).toHaveCount(1);

    // Sudah ada di daftar / sudah diajukan → tombol nonaktif
    await page.goto("/ajukan?surah=2");
    await page.getByRole("radio", { name: "Satu ayat" }).click();
    await page.getByLabel("Ayat", { exact: true }).fill("255");
    await expect(page.getByTestId("form-check")).toHaveText("Sudah ada di daftarmu.");
    await expect(page.getByRole("button", { name: "Ajukan" })).toBeDisabled();
    await pickSurah(page, "67", "Al-Mulk");
    await page.getByRole("radio", { name: "Satu surat" }).click();
    await expect(page.getByTestId("form-check")).toHaveText("Permintaan ini sudah diajukan.");

    // Tumpang tindih dengan daftar → peringatan → Tetap ajukan
    await pickSurah(page, "البقرة", "Al-Baqarah");
    await page.getByRole("radio", { name: "Rentang" }).click();
    await page.getByLabel("Dari", { exact: true }).fill("254");
    await page.getByLabel("Sampai", { exact: true }).fill("257");
    await expect(page.getByTestId("overlap-hint")).toContainText("Al-Baqarah 255");
    await page.getByRole("button", { name: "Ajukan" }).click();
    const warn = page.getByRole("dialog", { name: "Rentang ini tumpang tindih" });
    await expect(warn).toContainText("Al-Baqarah 254–257");
    await warn.getByRole("button", { name: "Tetap ajukan" }).click();
    await expect(page).toHaveURL("/beranda");
    await expect(reqCards).toHaveCount(2);

    // Satu permintaan lagi untuk ditolak, lalu batalkan satu dari card
    await page.goto("/ajukan");
    await pickSurah(page, "yasin", "Yasin");
    await page.getByRole("radio", { name: "Satu ayat" }).click();
    await page.getByRole("button", { name: "Ajukan" }).click();
    await expect(reqCards).toHaveCount(3);
    const baqarahReq = reqCards.filter({ hasText: "Al-Baqarah" });
    await baqarahReq.getByRole("button", { name: "Batalkan permintaan" }).click();
    const cancel = page.getByRole("dialog");
    await expect(cancel).toContainText("Batalkan permintaan Al-Baqarah 254–257?");
    await cancel.getByRole("button", { name: "Batalkan permintaan" }).click();
    await expect(reqCards).toHaveCount(2);

    // ── Admin meninjau
    const actx = await deviceContext(browser, info, ADMIN_STATE);
    const admin = await actx.newPage();
    await admin.goto("/beranda");
    await expect(admin.getByRole("link", { name: /Admin/ }).getByLabel(/permintaan menunggu/)).toBeVisible();
    await admin.getByRole("link", { name: /Admin/ }).click();
    await admin.getByRole("link", { name: /Permintaan/ }).click();
    await expect(admin).toHaveURL("/admin/permintaan");
    const mine = admin.getByTestId("admin-request").filter({ hasText: email });
    await expect(mine).toHaveCount(2);
    await expect(admin.getByTestId("admin-request").filter({ hasText: email }).filter({ hasText: "Al-Baqarah" })).toHaveCount(0); // dibatalkan
    await noHorizontalScroll(admin);

    const mulk = mine.filter({ hasText: "Al-Mulk" });
    await mulk.getByRole("button", { name: "Setujui", exact: true }).click();
    await expect(admin.getByText(`Al-Mulk 1–30 disetujui untuk ${name}.`)).toBeVisible();
    await expect(mine).toHaveCount(1);

    await mine.filter({ hasText: "Yasin" }).getByRole("button", { name: "Tolak" }).click();
    const rej = admin.getByRole("dialog");
    await expect(rej).toContainText("Tolak Yasin 1?");
    await rej.getByLabel(/Alasan/).fill("Fokus Al-Mulk dulu ya.");
    await expect(rej).toContainText("22/300");
    await rej.getByRole("button", { name: "Tolak" }).click();
    await expect(mine).toHaveCount(0);

    await admin.getByRole("button", { name: "Disetujui" }).click();
    await expect(admin.getByTestId("admin-request").filter({ hasText: email })).toHaveCount(1);
    await admin.getByRole("button", { name: "Semua" }).click();
    await expect(admin.getByTestId("admin-request").filter({ hasText: email })).toHaveCount(2);
    await actx.close();

    // ── User melihat hasilnya
    const approved = await mailTo(page, email, "Permintaan hafalanmu disetujui: Al-Mulk 1–30");
    expect(approved.text).toContain("/hafalan/67/1-30");
    const rejected = await mailTo(page, email, "Permintaan hafalanmu belum disetujui: Yasin 1");
    expect(rejected.text).toContain("Alasan: Fokus Al-Mulk dulu ya.");

    await page.goto("/beranda");
    const mulkCard = page.getByTestId("hafalan-card").filter({ hasText: "Al-Mulk" });
    await expect(mulkCard).toContainText("Satu surat · 30 ayat");
    await expect(mulkCard).toContainText("Pribadi");
    const rejCard = page.locator('[data-testid="request-card"][data-status="rejected"]');
    await expect(rejCard).toContainText("Alasan: Fokus Al-Mulk dulu ya.");
    await rejCard.getByRole("button", { name: "Tutup" }).click();
    await expect(page.getByTestId("request-card")).toHaveCount(0);

    // Permintaan saya (menu akun)
    await page.getByRole("button", { name: "Akun" }).click();
    await page.getByRole("link", { name: "Permintaan saya" }).click();
    await expect(page).toHaveURL("/permintaan");
    const hist = page.getByTestId("my-request");
    await expect(hist).toHaveCount(3); // yang langsung masuk dari Master tidak tercatat sebagai permintaan
    const byStatus = (s: string) => page.locator(`[data-testid="my-request"][data-status="${s}"]`);
    await expect(byStatus("approved")).toContainText("Al-Mulk");
    await expect(byStatus("approved")).toContainText("Disetujui");
    await expect(byStatus("rejected")).toContainText("Yasin");
    await expect(byStatus("rejected")).toContainText("Alasan: Fokus Al-Mulk dulu ya.");
    await expect(byStatus("cancelled")).toContainText("Al-Baqarah");
    await expect(byStatus("cancelled")).toContainText("Dibatalkan");
    await noHorizontalScroll(page);
    await byStatus("approved").getByRole("link", { name: "Buka hafalan" }).click();
    await expect(page).toHaveURL("/hafalan/67/1-30");
    await ctx.close();
  });
});
