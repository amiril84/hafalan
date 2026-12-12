import { Hono } from "hono";
import type { AppEnv } from "./env";
import { health } from "./routes/health";

export const app = new Hono<AppEnv>().basePath("/api");

// Header keamanan untuk semua respons API (§13.7). Header untuk static assets
// diatur di public/_headers.
app.use("*", async (c, next) => {
  await next();
  const h = c.res.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (!h.has("Cache-Control")) h.set("Cache-Control", "no-store");
});

app.route("/health", health);

app.notFound((c) => c.json({ error: "not_found", message: "Endpoint tidak ditemukan." }, 404));

app.onError((err, c) => {
  console.error("Unhandled error", err);
  return c.json({ error: "internal_error", message: "Terjadi kesalahan pada server." }, 500);
});
