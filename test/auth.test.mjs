// Checks the Cloudflare Access token check with a made-up signing key.
import { ownerEmail } from "../lib/auth.js";
const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
globalThis.fetch = async () => new Response(JSON.stringify({ keys: [jwk] }));
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
async function token(payload, key = kp.privateKey) {
  const h = b64({ alg: "RS256", kid: "k1" }), p = b64(payload);
  const sig = Buffer.from(await subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(h + "." + p))).toString("base64url");
  return h + "." + p + "." + sig;
}
const env = { ACCESS_TEAM: "t", ACCESS_AUD: "aud1", OWNER_EMAIL: "Tony@Example.com" };
const req = (t) => new Request("https://x/tony/api/me", { headers: t ? { "cf-access-jwt-assertion": t } : {} });
const exp = Math.floor(Date.now() / 1000) + 600;
const other = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign"]);
const cases = [
  ["good token", await token({ aud: ["aud1"], email: "tony@example.com", exp }), "tony@example.com"],
  ["no token", null, null],
  ["wrong email", await token({ aud: ["aud1"], email: "someone@else.com", exp }), null],
  ["wrong audience", await token({ aud: ["other"], email: "tony@example.com", exp }), null],
  ["expired", await token({ aud: ["aud1"], email: "tony@example.com", exp: 1000 }), null],
  ["forged signature", await token({ aud: ["aud1"], email: "tony@example.com", exp }, other.privateKey), null],
];
let bad = 0;
for (const [name, t, want] of cases) { const got = await ownerEmail(req(t), env); const ok = got === want; if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, got); }
const dev = await ownerEmail(req(null), { DEV_AUTH: "1", OWNER_EMAIL: "d@x" }); console.log(dev === "d@x" ? "ok  " : "FAIL", "dev mode");
process.exit(bad ? 1 : 0);
