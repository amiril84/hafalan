import { Hono } from "hono";
import type { AppEnv } from "./env";
import { devOutboxEnabled, readOutbox } from "./lib/dev-outbox";
import { checkOrigin, loadSession, requireAdmin } from "./middleware/auth";
import { adminInvites } from "./routes/admin/invites";
import { adminMaster } from "./routes/admin/master";
import { adminRequests } from "./routes/admin/requests";
import { adminUsers } from "./routes/admin/users";
import { audio } from "./routes/audio";
import { auth } from "./routes/auth";
import { hafalan } from "./routes/hafalan";
import { health } from "./routes/health";
import { invites } from "./routes/invites";
import { master } from "./routes/master";
import { me } from "./routes/me";
import { progress } from "./routes/progress";
import { quran } from "./routes/quran";
import { requests } from "./routes/requests";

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

app.use("*", checkOrigin);
app.use("*", loadSession);

app.route("/health", health);
app.route("/auth", auth);
app.route("/invites", invites);
app.route("/me", me);
app.route("/hafalan", hafalan);
app.route("/master", master);
app.route("/progress", progress);
app.route("/quran", quran);
app.route("/audio", audio);
app.route("/requests", requests);

const admin = new Hono<AppEnv>();
admin.use("*", requireAdmin);
admin.route("/invites", adminInvites);
admin.route("/master", adminMaster);
admin.route("/requests", adminRequests);
admin.route("/users", adminUsers);
app.route("/admin", admin);

// Khusus pengembangan lokal/E2E: lihat email yang "terkirim" (lihat lib/dev-outbox.ts).
app.get("/__dev/outbox", (c) => {
  if (!devOutboxEnabled(c.env, c.req.url)) return c.json({ error: "not_found", message: "Endpoint tidak ditemukan." }, 404);
  return c.json({ messages: readOutbox(c.req.query("to")) });
});

app.notFound((c) => c.json({ error: "not_found", message: "Endpoint tidak ditemukan." }, 404));

app.onError((err, c) => {
  console.error("Unhandled error", err);
  return c.json({ error: "internal_error", message: "Terjadi kesalahan pada server." }, 500);
});
