import { defineConfig, devices } from "@playwright/test";

const PORT = 8788;
const ADMIN_EMAIL = "admin@example.com";

// Uji end-to-end terhadap build produksi yang disajikan `wrangler dev`
// (Worker + static assets + D1 lokal terpisah di .wrangler/e2e).
// Browser: Chromium (dengan emulasi viewport/touch iPhone untuk proyek mobile).
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    locale: "id-ID",
    permissions: ["clipboard-read", "clipboard-write"],
    // Service worker (PWA) diblokir agar page.route & alur data tetap deterministik;
    // tests/e2e/pwa.spec.ts mengizinkannya secara khusus.
    serviceWorkers: "block",
  },
  projects: [
    // Login admin sekali lewat UI; sesi dipakai ulang (batas OTP per email/IP tetap dihormati).
    { name: "setup", testMatch: /.*\.setup\.ts/, use: { ...devices["Desktop Chrome"] } },
    { name: "iphone", use: { ...devices["iPhone 15"], browserName: "chromium" }, dependencies: ["setup"] },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, dependencies: ["setup"] },
    // Tes yang mengubah Master Hafalan bersama (*.last.ts): setelah semua tes lain, satu per satu.
    {
      name: "desktop-last",
      testMatch: /.*\.last\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      dependencies: ["iphone", "desktop"],
    },
    { name: "iphone-last", testMatch: /.*\.last\.ts/, use: { ...devices["iPhone 15"], browserName: "chromium" }, dependencies: ["desktop-last"] },
  ],
  webServer: {
    // DB E2E selalu dimulai bersih. DEV_OUTBOX=1 → email OTP ditampung di /api/__dev/outbox (hanya localhost).
    command:
      `rm -rf .wrangler/e2e && npm run build && npx wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e && ` +
      `npx wrangler dev --port ${PORT} --local-upstream localhost:${PORT} --persist-to .wrangler/e2e ` +
      `--var DEV_OUTBOX:1 --var ADMIN_EMAIL:${ADMIN_EMAIL} --var OTP_PEPPER:e2e-pepper-not-secret`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
