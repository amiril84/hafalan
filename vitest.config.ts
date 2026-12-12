import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // Migrasi D1 dibaca di Node lalu diterapkan di dalam runtime Workers
  // (tests/api/setup.ts) sehingga setiap tes memakai skema & seed yang sama
  // dengan produksi.
  const migrations = await readD1Migrations("./migrations");

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            ADMIN_EMAIL: "admin@example.com",
            OTP_PEPPER: "test-pepper-not-secret",
          },
        },
      }),
    ],
    test: {
      include: ["tests/api/**/*.test.ts"],
      setupFiles: ["./tests/api/setup.ts"],
    },
  };
});
