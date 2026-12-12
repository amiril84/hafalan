import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Dijalankan sebelum setiap file tes. applyD1Migrations idempoten.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS ?? []);
