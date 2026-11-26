// Public API: anyone with the link can view, send hearts and send a letter for Tony to approve.
import { json, bad, body, clip, newId, allData } from "../../lib/util.js";

export async function onRequest({ request, env, params }) {
  const path = params.path || [];
  const method = request.method;

  if (method === "GET" && path[0] === "data") return json(await allData(env, false));

  if (method === "POST" && path[0] === "heart" && path[1]) {
    const { on } = await body(request);
    const q = on
      ? "UPDATE moments SET hearts = hearts + 1 WHERE id = ?"
      : "UPDATE moments SET hearts = MAX(hearts - 1, 0) WHERE id = ?";
    await env.DB.prepare(q).bind(path[1]).run();
    const r = await env.DB.prepare("SELECT hearts FROM moments WHERE id = ?").bind(path[1]).first();
    return r ? json({ hearts: r.hearts }) : bad("No such Moment", 404);
  }

  if (method === "POST" && path[0] === "letters") {
    const b = await body(request);
    const from = clip(b.from, 60), text = clip(b.body, 6000), age = Math.round(+b.openAge);
    if (!from || !text || !(age >= 1 && age <= 30)) return bad("Please add your name, the letter and an age from 1 to 30.");
    const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM letters WHERE approved = 0").first();
    if (pending.n >= 50) return bad("Too many letters are waiting for Tony right now. Please try again later.", 429);
    await env.DB.prepare("INSERT INTO letters (id, from_name, open_age, body, approved) VALUES (?, ?, ?, ?, 0)")
      .bind(newId(), from, age, text).run();
    return json({ ok: true, pending: true });
  }

  return bad("Not found", 404);
}
