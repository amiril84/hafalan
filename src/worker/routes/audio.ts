import { Hono } from "hono";
import { isQariId, QARIS } from "../../shared/qari";
import { getSurah } from "../../shared/surahs";
import type { AppEnv } from "../env";
import { fail } from "../lib/http";
import { requireAuth } from "../middleware/auth";

export const audio = new Hono<AppEnv>();
audio.use("*", requireAuth);

/** Sumber hulu; dipisah agar mudah di-mock di tes. */
export const audioSource = {
  fetch: (url: string) => fetch(url, { headers: { accept: "audio/mpeg,audio/*" } }),
};

/** File audio per ayat tidak pernah berubah: simpan lama di cache edge. */
const EDGE_TTL = 365 * 24 * 60 * 60;
const MAX_BYTES = 8 * 1024 * 1024;

function cacheKey(url: string) {
  return new Request(`https://cache.hafalanku.internal/audio/${encodeURIComponent(url)}`);
}

/** Ambil MP3 satu ayat: Cache API → hulu (lalu disimpan ke cache). */
async function getAudio(url: string, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<ArrayBuffer> {
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(cacheKey(url));
  if (hit) return hit.arrayBuffer();
  const res = await audioSource.fetch(url);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !/^audio\/|octet-stream/.test(type)) throw new Error(`HTTP ${res.status} ${type}`);
  const body = await res.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) throw new Error(`ukuran ${body.byteLength}`);
  ctx.waitUntil(
    cache.put(
      cacheKey(url),
      new Response(body.slice(0), { headers: { "content-type": "audio/mpeg", "cache-control": `public, max-age=${EDGE_TTL}` } }),
    ),
  );
  return body;
}

/** Range tunggal "bytes=a-b" / "bytes=a-" / "bytes=-n" → [start, end] inklusif, atau null bila tidak valid. */
export function parseRange(header: string, size: number): [number, number] | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start: number;
  let end: number;
  if (m[1] === "") {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  return start <= end && start < size ? [start, end] : null;
}

/**
 * GET /api/audio/:qari/:surah/:ayat — MP3 satu ayat (§6).
 * Diproksikan agar bisa di-cache di edge, diunduh lebih awal oleh pemutar (CORS same-origin),
 * dan mendukung Range (wajib untuk Safari/iOS).
 */
audio.get("/:qari/:surah/:ayat", async (c) => {
  const qari = c.req.param("qari");
  const s = Number(c.req.param("surah"));
  const a = Number(c.req.param("ayat"));
  if (!isQariId(qari)) return fail(c, 404, "unknown_qari", "Qari tidak dikenal.");
  const surah = Number.isInteger(s) ? getSurah(s) : undefined;
  if (!surah || !Number.isInteger(a) || a < 1 || a > surah.ayatCount) return fail(c, 400, "invalid_ayat", "Ayat tidak valid.");

  let body: ArrayBuffer;
  try {
    body = await getAudio(QARIS[qari].source(s, a), c.executionCtx);
  } catch (err) {
    console.error("audio: gagal mengambil", qari, s, a, (err as Error).message);
    return fail(c, 502, "audio_unavailable", "Audio gagal dimuat, coba lagi.");
  }

  const size = body.byteLength;
  const headers: Record<string, string> = {
    "content-type": "audio/mpeg",
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=2592000, immutable",
  };
  const range = c.req.header("range");
  if (range) {
    const r = parseRange(range, size);
    if (!r) return new Response(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
    const [start, end] = r;
    return new Response(body.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  return new Response(body, { headers: { ...headers, "content-length": String(size) } });
});
