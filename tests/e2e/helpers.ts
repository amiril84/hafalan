import { expect, type APIRequestContext, type Browser, type BrowserContext, type BrowserContextOptions, type Page, type TestInfo } from "@playwright/test";
import { nextIp } from "./fixtures";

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
export async function deviceContext(browser: Browser, info: TestInfo, storageState?: string, extra: BrowserContextOptions = {}) {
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
    serviceWorkers: u.serviceWorkers,
    extraHTTPHeaders: { "cf-connecting-ip": nextIp() },
    ...extra,
  });
}

const origin = (info: TestInfo) => ({ Origin: String(info.project.use.baseURL) });

/** Buat undangan lewat API dengan sesi admin; kembalikan kodenya. */
export async function createInviteViaApi(browser: Browser, info: TestInfo): Promise<string> {
  const ctx = await deviceContext(browser, info, ADMIN_STATE);
  const res = await ctx.request.post("/api/admin/invites", { data: {}, headers: origin(info) });
  expect(res.status()).toBe(201);
  const { invite } = (await res.json()) as { invite: { code: string } };
  await ctx.close();
  return invite.code;
}

/** Daftarkan user baru lewat API (undangan → OTP dari outbox) dan kembalikan konteks bersesi. */
export async function newUser(
  browser: Browser,
  info: TestInfo,
  name = "Fulan",
  extra: BrowserContextOptions = {},
): Promise<{ ctx: BrowserContext; page: Page; email: string }> {
  const code = await createInviteViaApi(browser, info);
  const ctx = await deviceContext(browser, info, undefined, extra);
  const email = `u-${info.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const since = Date.now() - 1000;
  const r = await ctx.request.post("/api/auth/register/request", { data: { code, name, email }, headers: origin(info) });
  expect(r.status(), await r.text()).toBe(200);
  const otp = await latestOtp(ctx.request, email, since);
  const v = await ctx.request.post("/api/auth/verify", { data: { email, otp }, headers: origin(info) });
  expect(v.status()).toBe(200);
  return { ctx, page: await ctx.newPage(), email };
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
