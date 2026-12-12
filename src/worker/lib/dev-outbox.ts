import type { OutgoingEmail } from "./email";

/**
 * Outbox memori untuk pengembangan lokal & uji E2E (DEV_OUTBOX=1).
 * TIDAK aktif di produksi: dikunci oleh var DEV_OUTBOX dan host localhost.
 */
const outbox: Array<OutgoingEmail & { at: number }> = [];

export function devOutboxEnabled(env: Cloudflare.Env, url?: string): boolean {
  if (env.DEV_OUTBOX !== "1") return false;
  if (!url) return true;
  const host = new URL(url).hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export function pushOutbox(msg: OutgoingEmail) {
  outbox.push({ ...msg, at: Date.now() });
  if (outbox.length > 200) outbox.shift();
}

export function readOutbox(to?: string) {
  return to ? outbox.filter((m) => m.to.toLowerCase() === to.toLowerCase()) : [...outbox];
}
