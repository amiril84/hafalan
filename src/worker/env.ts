import type { D1Migration } from "cloudflare:test";

// Rahasia & binding yang tidak terdeteksi `wrangler types` (diisi di dashboard,
// tidak ditulis di repo). Opsional di tipe karena deploy awal belum tentu sudah
// mengisinya; kode yang membutuhkannya wajib memeriksa keberadaannya.
declare global {
  namespace Cloudflare {
    interface Env {
      ADMIN_EMAIL?: string;
      OTP_PEPPER?: string;
      /** Hanya di tes (vitest): daftar migrasi D1 yang diterapkan sebelum tes. */
      TEST_MIGRATIONS?: D1Migration[];
    }
  }
}

export type Bindings = Cloudflare.Env;

export type AppEnv = {
  Bindings: Bindings;
};

// Agar `exports.default` (cloudflare:workers) bertipe sesuai modul utama.
declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import("./index");
    }
  }
}
