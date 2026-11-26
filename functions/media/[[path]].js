// Serves photos, videos and voice notes from R2: /media/<id>/<orig|display|thumb>
// Supports range requests so videos can seek.
export async function onRequestGet({ request, env, params }) {
  const [id, variant = "display"] = params.path || [];
  if (!id || !/^[a-z0-9]+$/.test(id) || !["orig", "display", "thumb"].includes(variant)) {
    return new Response("Not found", { status: 404 });
  }
  let key = `media/${id}/${variant}`;
  let head = await env.MEDIA.head(key);
  if (!head && variant !== "orig") { key = `media/${id}/orig`; head = await env.MEDIA.head(key); }
  if (!head) return new Response("Not found", { status: 404 });

  const obj = await env.MEDIA.get(key, { range: request.headers, onlyIf: request.headers });
  const headers = new Headers();
  head.writeHttpMetadata(headers);
  headers.set("etag", head.httpEtag);
  headers.set("accept-ranges", "bytes");
  // Files never change in place (a replaced photo gets a new version number in the URL).
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("x-robots-tag", "noindex");
  if (!obj) return new Response(null, { status: 304, headers });
  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });

  if (obj.range && request.headers.has("range")) {
    const { offset = 0, length = head.size - offset } = obj.range;
    headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${head.size}`);
    headers.set("content-length", String(length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(head.size));
  return new Response(obj.body, { headers });
}
