import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const BASE = "https://hafalanku.masaril.dev";

describe("GET /api/health", () => {
  it("melaporkan worker & D1 sehat beserta jumlah Master hasil seeding", async () => {
    const res = await exports.default.fetch(`${BASE}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await res.json<{ ok: boolean; db: { ok: boolean }; master: { items: number; ayat: number } }>();
    expect(body.ok).toBe(true);
    expect(body.db.ok).toBe(true);
    expect(body.master).toEqual({ items: 25, ayat: 128 });
  });

  it("memasang header keamanan dan tanpa cache", async () => {
    const res = await exports.default.fetch(`${BASE}/api/health`);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("API tidak dikenal", () => {
  it("mengembalikan 404 JSON", async () => {
    const res = await exports.default.fetch(`${BASE}/api/tidak-ada`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "not_found" });
  });
});
