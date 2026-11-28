// Tony's API: upload, edit and delete. The middleware in /tony has already checked it is him.
import { json, bad, body, clip, newId, isDate, okKind, allData, momentOut, letterImageIds } from "../../../lib/util.js";

const VARIANTS = ["orig", "display", "thumb"];
const PART = 50 * 1024 * 1024; // multipart chunk the app uses for big videos

async function deleteMedia(env, id) {
  await env.MEDIA.delete(VARIANTS.map((v) => `media/${id}/${v}`));
  await env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id).run();
  // Take it out of any Moment that used it. Moments keep their words even if a photo goes.
  const rows = await env.DB.prepare("SELECT id, media, voice_id FROM moments WHERE media LIKE ? OR voice_id = ?")
    .bind(`%"${id}"%`, id).all();
  for (const r of rows.results) {
    const list = JSON.parse(r.media).filter((x) => x !== id);
    await env.DB.prepare("UPDATE moments SET media = ?, voice_id = ? WHERE id = ?")
      .bind(JSON.stringify(list), r.voice_id === id ? null : r.voice_id, r.id).run();
  }
}

function momentFields(b, partial) {
  const f = {};
  if (!partial || "title" in b) { f.title = clip(b.title, 80); if (!f.title) return "Give the Moment a name."; }
  if (!partial || "words" in b) f.words = clip(b.words, 4000);
  if (!partial || "date" in b) { if (!isDate(b.date)) return "Choose a date."; f.date = b.date; }
  if (!partial || "media" in b) {
    if (!Array.isArray(b.media)) return "Pick at least one photo or video.";
    f.media = JSON.stringify(b.media.filter((x) => typeof x === "string").slice(0, 40));
  }
  if (!partial || "first" in b) f.first_name = clip(b.first || "", 60) || null;
  if (!partial || "birthday" in b) f.birthday = b.birthday ? 1 : 0;
  if (!partial || "voice" in b) f.voice_id = typeof b.voice === "string" ? b.voice : null;
  if (!partial || "tone" in b) f.tone = b.tone === false ? 0 : 1;
  return f;
}

export async function onRequest({ request, env, params, data }) {
  const p = params.path || [];
  const m = request.method;
  const [a, id, sub, x, y] = p;

  if (m === "GET" && a === "me") return json({ email: data.email });
  if (m === "GET" && a === "data") return json(await allData(env, true));

  /* ---------- Media ---------- */
  if (a === "media") {
    // Register a new file before uploading its bytes.
    if (m === "POST" && !id) {
      const b = await body(request);
      if (!okKind(b.kind)) return bad("Only photos, videos and voice notes.");
      const taken = typeof b.taken === "string" && !isNaN(Date.parse(b.taken)) ? new Date(b.taken).toISOString() : new Date().toISOString();
      const mid = newId();
      await env.DB.prepare(
        "INSERT INTO media (id, kind, mime, name, taken_at, width, height, duration, bytes) VALUES (?,?,?,?,?,?,?,?,?)"
      ).bind(mid, b.kind, clip(b.mime, 100) || "application/octet-stream", clip(b.name, 200), taken,
        b.w | 0 || null, b.h | 0 || null, +b.dur || null, b.bytes | 0 || null).run();
      return json({ id: mid, part: PART });
    }
    const row = id && (await env.DB.prepare("SELECT * FROM media WHERE id = ?").bind(id).first());
    if (!row) return bad("That file is gone.", 404);

    // Upload one variant in a single request (photos, small videos, thumbnails).
    if (m === "PUT" && VARIANTS.includes(sub)) {
      const type = sub === "orig" ? row.mime : request.headers.get("content-type") || "image/jpeg";
      await env.MEDIA.put(`media/${id}/${sub}`, request.body, { httpMetadata: { contentType: type } });
      const col = { orig: "ready", display: "has_display", thumb: "has_thumb" }[sub];
      await env.DB.prepare(`UPDATE media SET ${col} = 1 WHERE id = ?`).bind(id).run();
      return json({ ok: true });
    }

    // Big videos: multipart upload in 50 MB parts.
    if (sub === "mpu") {
      const key = `media/${id}/orig`;
      if (m === "POST" && !x) {
        const up = await env.MEDIA.createMultipartUpload(key, { httpMetadata: { contentType: row.mime } });
        return json({ uploadId: up.uploadId });
      }
      const up = env.MEDIA.resumeMultipartUpload(key, x);
      if (m === "PUT" && y) {
        const part = await up.uploadPart(+y, request.body);
        return json({ partNumber: part.partNumber, etag: part.etag });
      }
      if (m === "POST" && y === "complete") {
        const { parts } = await body(request);
        await up.complete(parts);
        await env.DB.prepare("UPDATE media SET ready = 1 WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }
      if (m === "DELETE") { await up.abort(); return json({ ok: true }); }
    }

    // Move to another month (changes the date it files under).
    if (m === "PATCH") {
      const b = await body(request);
      if (typeof b.taken !== "string" || isNaN(Date.parse(b.taken))) return bad("Choose a date.");
      await env.DB.prepare("UPDATE media SET taken_at = ? WHERE id = ?").bind(new Date(b.taken).toISOString(), id).run();
      return json({ ok: true });
    }

    // Replace: point every Moment at the new file, then remove the old one.
    if (m === "POST" && sub === "replace" && x) {
      const rows = await env.DB.prepare("SELECT id, media FROM moments WHERE media LIKE ?").bind(`%"${id}"%`).all();
      for (const r of rows.results) {
        const list = JSON.parse(r.media).map((v) => (v === id ? x : v));
        await env.DB.prepare("UPDATE moments SET media = ? WHERE id = ?").bind(JSON.stringify(list), r.id).run();
      }
      await env.DB.prepare("UPDATE media SET taken_at = ? WHERE id = ?").bind(row.taken_at, x).run();
      await deleteMedia(env, id);
      return json({ ok: true });
    }

    if (m === "DELETE") { await deleteMedia(env, id); return json({ ok: true }); }
  }

  /* ---------- Moments ---------- */
  if (a === "moments") {
    if (m === "POST" && !id) {
      const f = momentFields(await body(request), false);
      if (typeof f === "string") return bad(f);
      const mid = newId();
      await env.DB.prepare(
        "INSERT INTO moments (id, title, words, date, media, first_name, birthday, voice_id, tone) VALUES (?,?,?,?,?,?,?,?,?)"
      ).bind(mid, f.title, f.words, f.date, f.media, f.first_name, f.birthday, f.voice_id, f.tone).run();
      const r = await env.DB.prepare("SELECT * FROM moments WHERE id = ?").bind(mid).first();
      return json(momentOut(r));
    }
    if (m === "PATCH" && id) {
      const f = momentFields(await body(request), true);
      if (typeof f === "string") return bad(f);
      const keys = Object.keys(f);
      if (!keys.length) return bad("Nothing to change.");
      const set = keys.map((k) => `${k} = ?`).join(", ");
      await env.DB.prepare(`UPDATE moments SET ${set}, edited = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`)
        .bind(...keys.map((k) => f[k]), id).run();
      const r = await env.DB.prepare("SELECT * FROM moments WHERE id = ?").bind(id).first();
      return r ? json(momentOut(r)) : bad("That Moment is gone.", 404);
    }
    if (m === "DELETE" && id) {
      // ?media=1 also deletes the Moment's photos and videos, except any another Moment or a letter still uses.
      // Without it the photos stay in the Gallery. A voice note recorded for this Moment always goes with it.
      const r = await env.DB.prepare("SELECT media, voice_id FROM moments WHERE id = ?").bind(id).first();
      if (!r) return json({ ok: true, removed: 0 });
      await env.DB.prepare("DELETE FROM moments WHERE id = ?").bind(id).run();
      if (r.voice_id) await deleteMedia(env, r.voice_id);
      let removed = 0;
      if (new URL(request.url).searchParams.get("media") === "1") {
        let list = [];
        try { list = JSON.parse(r.media || "[]"); } catch { list = []; }
        for (const mid of new Set(list)) {
          if (typeof mid !== "string" || !mid) continue;
          const pat = `%"${mid}"%`;
          const inMoment = await env.DB.prepare("SELECT 1 FROM moments WHERE media LIKE ? LIMIT 1").bind(pat).first();
          const inLetter = await env.DB.prepare("SELECT 1 FROM letters WHERE image_id = ? OR image_id LIKE ? LIMIT 1").bind(mid, pat).first();
          if (inMoment || inLetter) continue;
          await deleteMedia(env, mid); removed++;
        }
      }
      return json({ ok: true, removed });
    }
  }

  /* ---------- Firsts ---------- */
  if (a === "firsts") {
    if (m === "POST") {
      const name = clip((await body(request)).name, 60);
      if (!name) return bad("Name the first.");
      await env.DB.prepare("INSERT OR IGNORE INTO firsts (name, sort) VALUES (?, (SELECT COALESCE(MAX(sort),0)+1 FROM firsts))").bind(name).run();
      return json({ ok: true });
    }
    if (m === "DELETE" && id) {
      // Take it off the list. Any Moment marked with it stays, it just isn't a first any more.
      const name = decodeURIComponent(id);
      await env.DB.prepare("DELETE FROM firsts WHERE name = ?").bind(name).run();
      await env.DB.prepare("UPDATE moments SET first_name = NULL WHERE first_name = ?").bind(name).run();
      return json({ ok: true });
    }
  }

  /* ---------- Letters ---------- */
  if (a === "letters") {
    if (m === "POST" && !id) {
      const b = await body(request);
      // Tony can choose 0 = open now, so the family can read it straight away.
      const from = clip(b.from, 60), text = clip(b.body, 6000), age = Math.round(+b.openAge);
      // One photo or several (pages of a handwritten letter).
      const ids = (Array.isArray(b.images) ? b.images : typeof b.image === "string" ? [b.image] : [])
        .filter((x) => typeof x === "string" && x).slice(0, 30);
      for (const pid of ids) {
        const row = await env.DB.prepare("SELECT kind FROM media WHERE id = ? AND ready = 1").bind(pid).first();
        if (!row || row.kind !== "photo") return bad("A photo did not finish uploading. Please try again.");
      }
      const image = !ids.length ? null : ids.length === 1 ? ids[0] : JSON.stringify(ids);
      if (!from || !(text || image) || !(age >= 0 && age <= 30)) return bad("Add who it is from, the letter or a photo of it, and when it opens.");
      await env.DB.prepare("INSERT INTO letters (id, from_name, open_age, body, approved, image_id) VALUES (?, ?, ?, ?, 1, ?)")
        .bind(newId(), from, age, text, image).run();
      return json({ ok: true });
    }
    if (m === "PATCH" && id) {
      const b = await body(request);
      const f = {};
      if ("approved" in b) f.approved = b.approved ? 1 : 0;
      if ("from" in b) f.from_name = clip(b.from, 60);
      if ("body" in b) f.body = clip(b.body, 6000);
      if ("openAge" in b && Number.isFinite(+b.openAge)) f.open_age = Math.min(30, Math.max(0, Math.round(+b.openAge)));
      const keys = Object.keys(f);
      if (!keys.length) return bad("Nothing to change.");
      await env.DB.prepare(`UPDATE letters SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...keys.map((k) => f[k]), id).run();
      return json({ ok: true });
    }
    if (m === "DELETE" && id) {
      const r = await env.DB.prepare("SELECT image_id FROM letters WHERE id = ?").bind(id).first();
      await env.DB.prepare("DELETE FROM letters WHERE id = ?").bind(id).run();
      for (const pid of letterImageIds(r && r.image_id)) await deleteMedia(env, pid);
      return json({ ok: true });
    }
  }

  return bad("Not found", 404);
}
