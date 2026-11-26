// Every /tony/* request must come from Tony. Also serves the sign-in and sign-out pages.
import { checkOwner } from "../../lib/auth.js";
import { passwordOk, makeCookie, clearCookie } from "../../lib/session.js";
import { bad } from "../../lib/util.js";

const MAX_TRIES_PER_HOUR = 20;

function page(title, inner, status = 200, headers = {}) {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Raya’s Moments</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml"><meta name="theme-color" content="#fbe1ec">
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#fbe1ec;color:#3c2a35;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;box-sizing:border-box}
.card{background:#fffafc;width:min(420px,100%);padding:30px 26px 24px;box-shadow:0 34px 60px -26px rgba(90,40,65,.55);transform:rotate(-1deg)}
h1{font-family:"Young Serif",Georgia,serif;font-weight:400;font-size:30px;margin:0 0 6px}
h1 em{color:#ff6fae;font-style:normal}
p{line-height:1.55;margin:0 0 16px}
label{display:block;font-size:11.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#866a79;margin-bottom:6px}
input{width:100%;box-sizing:border-box;font:inherit;font-size:17px;padding:12px 14px;border:1px solid rgba(60,42,53,.18);border-radius:10px;background:#fff;color:#3c2a35}
input:focus{outline:2px dashed #d9468b;outline-offset:2px}
button{margin-top:16px;width:100%;border:0;cursor:pointer;font:inherit;font-weight:700;font-size:16px;padding:13px 18px;border-radius:999px;background:#ff6fae;color:#fff;box-shadow:0 4px 0 #d9468b;transition:transform 160ms cubic-bezier(.23,1,.32,1)}
button:active{transform:translateY(3px);box-shadow:0 1px 0 #d9468b}
.err{color:#b3261e;font-weight:600}
a{color:#d9468b}
small{display:block;margin-top:16px;color:#866a79;font-size:13.5px;line-height:1.5}
</style><body><main class="card">${inner}</main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...headers } });
}

function form(msg) {
  return page("Sign in", `<h1>Hello, <em>Tony</em></h1><p>Sign in to add and edit Moments.</p>
${msg ? `<p class="err" role="alert">${msg}</p>` : ""}
<form method="post" action="/tony/signin"><label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Sign in</button></form>
<small>This device stays signed in for six months. <a href="/">Back to the album</a></small>`, msg ? 401 : 200);
}

async function tooManyTries(env) {
  const k = "fails:" + new Date().toISOString().slice(0, 13);
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k = ?").bind(k).first();
  return (r ? +r.v : 0) >= MAX_TRIES_PER_HOUR;
}
async function countFailure(env) {
  const k = "fails:" + new Date().toISOString().slice(0, 13);
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1").bind(k).run();
}

export async function onRequest(context) {
  const { request, env } = context;
  const path = new URL(request.url).pathname.replace(/\/+$/, "");

  if (path === "/tony/signout") {
    return new Response(null, { status: 302, headers: { location: "/#home", "set-cookie": clearCookie() } });
  }

  if (path === "/tony/signin") {
    if (!env.OWNER_PASSWORD && env.DEV_AUTH !== "1") {
      // Not set up yet, unless Cloudflare Access is doing the sign-in.
      const r = await checkOwner(request, env);
      if (r.email) return Response.redirect(new URL("/#home", request.url).toString(), 302);
      return page("Almost there", `<h1>Almost <em>there</em></h1><p>Add your password in Cloudflare first:</p>
<p>Workers &amp; Pages → <b>raya-s-moment</b> → Settings → Variables and Secrets → <b>+ Add</b>. Type <b>Secret</b>, name <b>OWNER_PASSWORD</b>, and your password as the value. Save, then retry the latest deployment.</p>
<small><a href="/">Back to the album</a></small>`, 503);
    }
    if (request.method === "POST") {
      if (await tooManyTries(env)) return form("Too many wrong tries. Please wait an hour and try again.");
      const data = await request.formData().catch(() => null);
      const pw = data && data.get("password");
      if (await passwordOk(env, pw)) {
        return new Response(null, { status: 303, headers: { location: "/#home", "set-cookie": await makeCookie(env) } });
      }
      await countFailure(env);
      await new Promise((r) => setTimeout(r, 800));
      return form("That password didn’t match. Please try again.");
    }
    const r = await checkOwner(request, env);
    if (r.email) return Response.redirect(new URL("/#home", request.url).toString(), 302);
    return form("");
  }

  const r = await checkOwner(request, env);
  if (r.email) { context.data.email = r.email; return context.next(); }
  return bad("Only Tony can do that. Please sign in.", 401);
}
