import type { D1Migration } from "cloudflare:test";

// Rahasia & binding yang tidak terdeteksi `wrangler types` (diisi di dashboard,
// tidak ditulis di repo). Opsional di tipe karena deploy awal belum tentu sudah
// mengisinya; kode yang membutuhkannya wajib memeriksa keberadaannya.
declare global {
  namespace Cloudflare {
    interface Env {
      ADMIN_EMAIL?: string;
      OTP_PEPPER?: string;
      /** Hanya pengembangan/E2E lokal: "1" = email disimpan di outbox memori, tidak dikirim. */
      DEV_OUTBOX?: string;
      /** Hanya di tes (vitest): daftar migrasi D1 yang diterapkan sebelum tes. */
      TEST_MIGRATIONS?: D1Migration[];
    }
  }
}

export type Bindings = Cloudflare.Env;

export type Role = "admin" | "user";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  followsMaster: boolean;
}

export type AppEnv = {
  Bindings: Bindings;
  Variables: {
    user: SessionUser | null;
    sessionId: string | null;
  };
};

// Agar `exports.default` (cloudflare:workers) bertipe sesuai modul utama.
declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import("./index");
    }
  }
}
