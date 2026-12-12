import { readFileSync } from "node:fs";
import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "./fixtures";
import { newUser, noHorizontalScroll } from "./helpers";

const M = (n: number) => `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const TONE = readFileSync("tests/fixtures/audio/tone-a.mp3");

async function addMaster(page: Page, info: TestInfo, ...ids: string[]) {
  for (const id of ids) {
    const r = await page.request.post(`/api/master/${id}/add`, { headers: { Origin: String(info.project.use.baseURL) } });
    expect(r.status()).toBe(200);
  }
}

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test.describe("Tahap 6 — Tafsir", () => {
  test("buka dari Detail, tiga sumber (diingat), Tafsir saja, salin, navigasi ayat, putar", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await page.route("**/api/audio/**", (route) => route.fulfill({ status: 200, contentType: "audio/mpeg", body: TONE }));
    await addMaster(page, info, M(2)); // Al-Baqarah 200–202
    await page.goto("/hafalan/2/200-202");
    await page.getByRole("link", { name: "Tafsir ayat 201" }).click();
    await expect(page).toHaveURL("/hafalan/2/200-202/tafsir/201");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tafsir QS. Al-Baqarah [2]: 201");

    // Ayat + terjemahan + tafsir default Al-Mukhtashar (data asli lewat Worker lokal)
    const ayat = page.getByTestId("tafsir-ayat");
    await expect(ayat.locator('[lang="ar"]')).toHaveAttribute("dir", "rtl");
    await expect(ayat.getByTestId("terjemahan")).toContainText("201.");
    const sources = page.getByRole("radiogroup", { name: "Sumber tafsir" });
    await expect(sources.getByRole("radio", { name: "Al-Mukhtashar" })).toHaveAttribute("aria-checked", "true");
    const tafsir = page.getByTestId("tafsir");
    await expect(tafsir.getByRole("heading", { level: 2 })).toHaveText("Tafsir Al-Mukhtashar");
    await expect(page.getByTestId("tafsir-text")).not.toBeEmpty({ timeout: 20_000 });
    await expect(page.getByTestId("tafsir-source")).toContainText("Markaz Tafsir");
    await expect(page.getByTestId("tafsir-group")).toHaveCount(0);

    // As-Sa'di membahas 198–202 dalam satu kelompok: yang tampil hanya bagian "(200-202)" yang memuat ayat 201
    await sources.getByRole("radio", { name: "As-Sa'di" }).click();
    await expect(tafsir.getByRole("heading", { level: 2 })).toHaveText("Tafsir As-Sa'di (Taisir al-Karim ar-Rahman)");
    const note = page.getByTestId("tafsir-group");
    await expect(note).toContainText("Bagian ini menjelaskan ayat 200–202 sekaligus, dari pembahasan As-Sa'di untuk ayat 198–202.", { timeout: 20_000 });
    const text = page.getByTestId("tafsir-text");
    await expect(text).toHaveText(/^\(200-202\) /);
    await expect(text).not.toContainText("(198)");
    await expect(text).not.toContainText("(199)");
    // Pembahasan lengkap bisa dibuka (paragraf terjaga), lalu kembali ke bagian ayat ini
    await note.getByRole("button", { name: "Tampilkan pembahasan lengkap (ayat 198–202)" }).click();
    await expect(text).toContainText("(198)");
    await expect(text).toContainText("(199)");
    expect(await text.locator("p").count()).toBeGreaterThan(3);
    await note.getByRole("button", { name: "Tampilkan bagian ayat 200–202 saja" }).click();
    await expect(text).not.toContainText("(198)");

    await sources.getByRole("radio", { name: "Kemenag" }).click();
    await expect(page.getByTestId("tafsir-source")).toContainText("Kementerian Agama");
    await expect(page.getByTestId("tafsir-text")).not.toBeEmpty({ timeout: 20_000 });
    await page.reload();
    await expect(page.getByRole("radio", { name: "Kemenag" })).toHaveAttribute("aria-checked", "true");
    await noHorizontalScroll(page);

    // Tafsir saja
    await page.getByRole("button", { name: "Tafsir saja" }).click();
    await expect(page.getByTestId("tafsir-ayat")).toHaveCount(0);
    await page.getByRole("button", { name: "Tafsir saja" }).click();
    await expect(page.getByTestId("tafsir-ayat")).toBeVisible();

    // Salin
    await expect(page.getByTestId("tafsir-text")).not.toBeEmpty({ timeout: 20_000 });
    await page.getByRole("button", { name: "Salin Tafsir" }).click();
    await expect(page.getByText("Tersalin")).toBeVisible();
    const t1 = await clipboard(page);
    expect(t1.startsWith("Tafsir Kemenag RI (Tahlili) — QS. Al-Baqarah [2]: 201\n\n")).toBe(true);
    expect(t1).toContain("Sumber: Tafsir Kemenag RI (Tahlili), Kementerian Agama Republik Indonesia. Data: equran.id.");
    expect(t1.endsWith("— Disalin dari Hafalan Ku")).toBe(true);
    await page.getByRole("button", { name: "Salin Semua" }).click();
    const t2 = await clipboard(page);
    const { ayat: src } = (await (await page.request.get("/api/quran/surah/2?from=201&to=201")).json()) as { ayat: Array<{ arab: string; id: string }> };
    expect(t2.startsWith(`QS. Al-Baqarah [2]: 201\n\n${src[0].arab}\n\n"${src[0].id}"\n\nTafsir (Tafsir Kemenag RI (Tahlili)`)).toBe(true);
    expect(t2.endsWith("\n\n— Disalin dari Hafalan Ku")).toBe(true);

    // Putar ayat ini → mini-player
    await page.getByRole("button", { name: "Putar ayat 201" }).click();
    await expect(page.getByTestId("mini-player")).toBeVisible();
    await expect(page.getByTestId("mini-player")).toContainText("Al-Baqarah 201");

    // Navigasi ayat, terbatas pada rentang
    await page.getByRole("link", { name: "Ayat berikutnya: ayat 202" }).click();
    await expect(page).toHaveURL("/hafalan/2/200-202/tafsir/202");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tafsir QS. Al-Baqarah [2]: 202");
    await expect(page.getByRole("link", { name: "Ayat berikutnya (tidak ada)" })).toHaveAttribute("aria-disabled", "true");
    await page.goto("/hafalan/2/200-202/tafsir/200");
    await expect(page.getByRole("link", { name: "Ayat sebelumnya (tidak ada)" })).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("link", { name: "Kembali ke daftar ayat" }).click();
    await expect(page).toHaveURL("/hafalan/2/200-202#ayat-200");
    await expect(page.getByTestId("ayat")).toHaveCount(3);
    await ctx.close();
  });

  test("galat dan batas: tafsir gagal lalu coba lagi, ayat kosong di sumber, ayat di luar rentang, hafalan bukan milik user", async ({ browser }, info) => {
    const { ctx, page } = await newUser(browser, info);
    await addMaster(page, info, M(3)); // Al-Baqarah 255
    await page.addInitScript(() => localStorage.setItem("hafalanku:tafsir", "saadi"));

    let fail = true;
    await page.route("**/api/quran/tafsir/saadi/2/255", (route) =>
      fail
        ? route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "tafsir_unavailable", message: "Tafsir sedang tidak dapat dimuat. Coba lagi sebentar lagi." }) })
        : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ source: "saadi", surah: 2, ayat: 255, from: 255, to: 255, text: "" }) }),
    );
    await page.goto("/hafalan/2/255/tafsir/255");
    await expect(page.getByText("Tafsir sedang tidak dapat dimuat. Coba lagi sebentar lagi.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Salin Tafsir" })).toBeDisabled();
    // Ayat & terjemahan tetap tampil walau tafsir gagal
    await expect(page.getByTestId("tafsir-ayat").getByTestId("terjemahan")).toContainText("255.");
    fail = false;
    await page.getByRole("button", { name: "Coba lagi" }).click();
    await expect(page.getByTestId("tafsir-empty")).toContainText("tidak memuat penjelasan untuk ayat ini");
    await expect(page.getByRole("button", { name: "Salin Semua" })).toBeDisabled();
    // Satu ayat: kedua tombol navigasi nonaktif
    await expect(page.getByRole("link", { name: "Ayat sebelumnya (tidak ada)" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ayat berikutnya (tidak ada)" })).toBeVisible();

    await page.goto("/hafalan/2/255/tafsir/256");
    await expect(page.getByRole("heading", { name: "Ayat 256 tidak termasuk hafalan Al-Baqarah 255." })).toBeVisible();
    await page.goto("/hafalan/2/183-188/tafsir/184");
    await expect(page.getByRole("alert")).toContainText("Ke Beranda");
    await noHorizontalScroll(page);
    await ctx.close();
  });
});
