import { expect, type APIRequestContext, type Browser, type Page, type TestInfo } from "@playwright/test";

export const ADMIN_EMAIL = "admin@example.com";
export const ADMIN_STATE = "tests/e2e/.auth/admin.json";

/** Ambil OTP terakhir untuk email dari outbox pengembangan (/api/__dev/outbox). */
export async function latestOtp(request: APIRequestContext, email: string, after = 0): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(async () => {
      const res = await request.get(`/api/__dev/outbox?to=${encodeURIComponent(email)}`);
      const { messages } = (await res.json()) as { messages: Array<{ subject: string; at: number }> };
      const m = messages.filter((x) => x.at >= after).at(-1);
      code = m?.subject.match(/(\d{6})/)?.[1];
      return code;
    })
    .toBeTruthy();
  return code!;
}

/** Isi email di /masuk, lalu OTP dari outbox. */
export async function loginViaUi(page: Page, email: string) {
  const since = Date.now() - 1000;
  await page.goto("/masuk");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim Kode" }).click();
  await expect(page.getByText("Jika email terdaftar, kode telah dikirim.")).toBeVisible();
  const code = await latestOtp(page.request, email, since);
  await page.getByLabel("Kode", { exact: true }).fill(code); // terkirim otomatis saat 6 digit
}

/** Konteks browser baru dengan perangkat yang sama seperti proyek (iPhone/desktop). */
export async function deviceContext(browser: Browser, info: TestInfo, storageState?: string) {
  const u = info.project.use;
  return browser.newContext({
    baseURL: u.baseURL,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    locale: u.locale,
    permissions: u.permissions,
    storageState,
  });
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
