// Password sign-in for Tony.
// He sets OWNER_PASSWORD in the Cloudflare Pages settings. Signing in gives his browser a
// signed cookie that lasts 180 days. Changing the password signs every device out.

const COOKIE = "rm_owner";
const DAYS = 180;
const enc = new TextEncoder();

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode("raya-moments:" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function passwordOk(env, given) {
  const want = String(env.OWNER_PASSWORD || "");
  if (!want || typeof given !== "string") return false;
  // Compare hashes so the time taken says nothing about the password.
  const [a, b] = await Promise.all([hmac("cmp", given), hmac("cmp", want)]);
  return same(a, b);
}

export async function makeCookie(env) {
  const exp = Date.now() + DAYS * 864e5;
  const sig = await hmac(env.OWNER_PASSWORD, "owner." + exp);
  return `${COOKIE}=${exp}.${sig}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export async function cookieOk(request, env) {
  if (!env.OWNER_PASSWORD) return false;
  const m = /(?:^|;\s*)rm_owner=(\d+)\.([A-Za-z0-9_-]+)/.exec(request.headers.get("cookie") || "");
  if (!m || +m[1] < Date.now()) return false;
  return same(m[2], await hmac(env.OWNER_PASSWORD, "owner." + m[1]));
}
