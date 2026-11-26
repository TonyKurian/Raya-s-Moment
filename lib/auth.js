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
  if (env.DEV_AUTH === "1") return env.OWNER_EMAIL || "dev@localhost";
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token || !env.ACCESS_TEAM || !env.ACCESS_AUD || !env.OWNER_EMAIL) return null;
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
  } catch { return null; }
  const k = (await keys(env.ACCESS_TEAM)).find((x) => x.kid === header.kid);
  if (!k) return null;
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", k.key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (payload.exp && payload.exp * 1000 < Date.now()) return null;
  const email = String(payload.email || "").toLowerCase();
  const allowed = env.OWNER_EMAIL.toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  return allowed.includes(email) ? email : null;
}
