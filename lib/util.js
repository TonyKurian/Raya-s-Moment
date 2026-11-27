// Shared helpers for the Pages Functions.

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export const bad = (msg, status = 400) => json({ error: msg }, status);

export const newId = () => {
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").slice(0, 16);
};

export const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function body(request) {
  try { return await request.json(); } catch { return {}; }
}

// Raya's birthday. Used to keep letters sealed until she reaches their age.
export const BIRTH = "2025-10-28";

export function ageYears(today = new Date()) {
  const [y, m, d] = BIRTH.split("-").map(Number);
  let a = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d)) a--;
  return a;
}

const KINDS = new Set(["photo", "video", "audio"]);
export const okKind = (k) => KINDS.has(k);

// Rows -> plain objects for the app.
export function momentOut(r) {
  return {
    id: r.id, title: r.title, words: r.words, date: r.date, media: JSON.parse(r.media || "[]"),
    first: r.first_name || null, birthday: !!r.birthday, voice: r.voice_id || null,
    tone: !!r.tone, hearts: r.hearts, edited: !!r.edited,
  };
}
export function mediaOut(r) {
  return {
    id: r.id, kind: r.kind, mime: r.mime, taken: r.taken_at, w: r.width, h: r.height,
    dur: r.duration, display: !!r.has_display, thumb: !!r.has_thumb, name: r.name,
  };
}

// A letter's photos: image_id holds one media id, or a JSON array of them for a letter with several pages.
export function letterImageIds(v) {
  if (!v) return [];
  if (v[0] !== "[") return [v];
  try { return JSON.parse(v).filter((x) => typeof x === "string"); } catch { return []; }
}

// Everything the app needs in one go. Owner sees pending and sealed letters in full.
export async function allData(env, owner) {
  const [mo, me, fi, le] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM moments ORDER BY date, created_at"),
    env.DB.prepare("SELECT * FROM media WHERE ready = 1 ORDER BY taken_at"),
    env.DB.prepare("SELECT name FROM firsts ORDER BY sort, name"),
    env.DB.prepare("SELECT * FROM letters ORDER BY open_age, created_at"),
  ]);
  const age = ageYears();
  // Photos that belong to a letter stay out of the Gallery, and stay sealed with their letter.
  const letterImages = new Set(le.results.flatMap((l) => letterImageIds(l.image_id)));
  const letters = le.results
    .filter((l) => owner || l.approved)
    .map((l) => {
      const open = age >= l.open_age;
      const peek = l.body.trim() ? l.body.split(/\s+/).slice(0, 6).join(" ") + "…" : "";
      return {
        id: l.id, from: l.from_name, openAge: l.open_age, open, approved: !!l.approved,
        body: owner || open ? l.body : null, peek,
        photo: !!l.image_id, images: owner || open ? letterImageIds(l.image_id) : [],
      };
    });
  return {
    moments: mo.results.map(momentOut),
    media: me.results.filter((r) => !letterImages.has(r.id)).map(mediaOut),
    firsts: fi.results.map((r) => r.name),
    letters,
    owner: !!owner,
  };
}
