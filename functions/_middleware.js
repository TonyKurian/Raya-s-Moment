// Runs before every function: makes sure the database tables exist.
import { ensureSchema } from "../lib/schema.js";

export async function onRequest(context) {
  if (!context.env.DB || !context.env.MEDIA) {
    return new Response("Raya’s Moments isn’t connected to its storage yet. In Cloudflare, add the DB (D1) and MEDIA (R2) bindings to this Pages project, then redeploy.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  await ensureSchema(context.env);
  return context.next();
}
