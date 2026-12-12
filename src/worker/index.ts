import { app } from "./app";
import { cleanupExpired } from "./db/cleanup";

export default {
  fetch: app.fetch,

  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      cleanupExpired(env.DB).then((r) => console.log("cleanup", JSON.stringify(r))),
    );
  },
} satisfies ExportedHandler<Cloudflare.Env>;
