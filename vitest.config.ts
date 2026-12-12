import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // Migrasi D1 dibaca di Node lalu diterapkan di dalam runtime Workers
  // (tests/api/setup.ts) sehingga setiap tes memakai skema & seed yang sama
  // dengan produksi.
  const migrations = await readD1Migrations("./migrations");
  // File MP3 uji (dibuat dengan ffmpeg, lihat tests/fixtures/audio/README.md) dikirim sebagai base64.
  const dir = "./tests/fixtures/audio";
  const audio = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".mp3")).map((f) => [f, readFileSync(`${dir}/${f}`).toString("base64")]));

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            TEST_AUDIO: audio,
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
