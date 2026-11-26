// Tony-only access.
//
// Everything under /tony/* is protected by a Cloudflare Access application, which signs
// Tony in with a one-time code sent to his email. Access then adds a signed token
// (Cf-Access-Jwt-Assertion) to each request. We check that token here, so the API is safe
// even if the Access settings were ever changed by mistake.
//
// Local development: run with DEV_AUTH=1 and every request counts as the owner.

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
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return no("no-access");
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
