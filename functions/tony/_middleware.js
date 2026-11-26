// Every /tony/* request must come from Tony.
import { checkOwner } from "../../lib/auth.js";
import { bad } from "../../lib/util.js";

const HELP = {
  "no-access": "Cloudflare Access isn’t protecting this page yet, so there was no sign-in. In Cloudflare Zero Trust → Access → Applications, check the app covers raya-s-moment.pages.dev with the path “tony”, and that it is saved.",
  "missing-settings": "One of the three settings is missing. In the Pages project → Settings → Variables and Secrets, add OWNER_EMAIL, ACCESS_TEAM and ACCESS_AUD for Production, then retry the latest deployment.",
  "wrong-team": "ACCESS_TEAM doesn’t match your Zero Trust team name. Use just the name, e.g. “rayas” for rayas.cloudflareaccess.com (Zero Trust → Settings → Custom pages shows it).",
  "wrong-aud": "ACCESS_AUD doesn’t match. Copy the “Application Audience (AUD) Tag” from the Access application’s Overview again, paste it into ACCESS_AUD, then retry the latest deployment.",
  "wrong-email": "You signed in, but with an email that isn’t in OWNER_EMAIL.",
  "expired": "The sign-in expired. Please sign in again.",
  "bad-token": "The sign-in token couldn’t be read. Please sign in again.",
};

export async function onRequest(context) {
  const r = await checkOwner(context.request, context.env);
  if (r.email) { context.data.email = r.email; return context.next(); }
  if (new URL(context.request.url).pathname === "/tony/signin") {
    const msg = HELP[r.reason] + (r.seen ? " (Signed in as " + r.seen + ".)" : "");
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in</title>
<body style="font-family:system-ui,sans-serif;background:#fbe1ec;color:#3c2a35;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px">
<div style="background:#fff;max-width:520px;padding:28px;border-radius:8px;box-shadow:0 18px 38px -18px rgba(90,40,65,.45)">
<h1 style="font-family:Georgia,serif;font-weight:400;margin:0 0 12px">Sign-in isn’t finished yet</h1>
<p style="line-height:1.55">${msg}</p><p style="color:#866a79;font-size:14px">Code: ${r.reason}</p>
<p><a href="/" style="color:#d9468b">Back to the album</a></p></div></body>`;
    return new Response(html, { status: 401, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  return bad("Only Tony can do that. Please sign in.", 401);
}
