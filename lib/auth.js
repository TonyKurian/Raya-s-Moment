// Tony-only access. Two ways in, either is enough:
//  1. Password: OWNER_PASSWORD is set, and his browser has the signed cookie from /tony/signin
//     (see session.js). This is the simple default.
//  2. Cloudflare Access (optional): an Access app protects /tony/*, and we verify the signed
//     token it adds (Cf-Access-Jwt-Assertion) against ACCESS_TEAM, ACCESS_AUD and OWNER_EMAIL.
//
// Local development: run with DEV_AUTH=1 and every request counts as the owner.
import { cookieOk } from "./session.js";

let certCache = { at: 0, keys: [] };

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function keys(team) {
  if (Date.now() - certCache.at < 3600_000 && certCache.keys.length) return certCache.keys;
  const res = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  const { keys: jwks = [] } = await res.json();
  const out = [];
  for (const jwk of jwks) {
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    out.push({ kid: jwk.kid, key });
  }
  certCache = { at: Date.now(), keys: out };
  return out;
}

export async function ownerEmail(request, env) {
  return (await checkOwner(request, env)).email;
}

// Same check, with a plain-English reason when it fails (shown on /tony/signin to help setup).
export async function checkOwner(request, env) {
  const no = (reason) => ({ email: null, reason });
  if (env.DEV_AUTH === "1") return { email: env.OWNER_EMAIL || "dev@localhost" };
  if (await cookieOk(request, env)) return { email: String(env.OWNER_EMAIL || "tony").split(",")[0].trim() || "tony" };
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return no(env.OWNER_PASSWORD ? "signed-out" : "no-password");
  const team = String(env.ACCESS_TEAM || "").trim().replace(/^https?:\/\//, "").replace(/\.cloudflareaccess\.com.*$/, "");
  const audWant = String(env.ACCESS_AUD || "").trim();
  if (!team || !audWant || !String(env.OWNER_EMAIL || "").trim()) return no("missing-settings");
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return no("bad-token");
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
  } catch { return no("bad-token"); }
  let k;
  try { k = (await keys(team)).find((x) => x.kid === header.kid); } catch { return no("wrong-team"); }
  if (!k) return no("wrong-team");
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", k.key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return no("bad-token");
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(audWant)) return no("wrong-aud");
  if (payload.exp && payload.exp * 1000 < Date.now()) return no("expired");
  const email = String(payload.email || "").toLowerCase();
  const allowed = String(env.OWNER_EMAIL).toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  return allowed.includes(email) ? { email } : { email: null, reason: "wrong-email", seen: email };
}
