/* Raya's Moments: uploading photos, videos and voice notes.
   For every photo the phone makes a large, sharp copy (2560 px, for the album) and a thumbnail (for
   the Gallery). Opening a photo full size shows the untouched original. The original is always uploaded untouched. Big videos go up in 50 MB parts. */
(function () {
  "use strict";

  var SINGLE_MAX = 90 * 1024 * 1024; // above this, use multipart

  /* ---------- When was it taken? (JPEG EXIF DateTimeOriginal) ---------- */
  function exifDate(file) {
    if (!/jpe?g$/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return Promise.resolve(null);
    return file.slice(0, 256 * 1024).arrayBuffer().then(function (buf) {
      var v = new DataView(buf), off = 2;
      if (v.getUint16(0) !== 0xffd8) return null;
      while (off + 4 < v.byteLength) {
        var marker = v.getUint16(off), len = v.getUint16(off + 2);
        if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return readTiff(v, off + 10);
        if ((marker & 0xff00) !== 0xff00) break;
        off += 2 + len;
      }
      return null;
    }).catch(function () { return null; });
  }
  function readTiff(v, t) {
    var le = v.getUint16(t) === 0x4949;
    var u16 = function (o) { return v.getUint16(o, le); }, u32 = function (o) { return v.getUint32(o, le); };
    function find(ifd, tag) {
      if (ifd + 2 > v.byteLength) return null;
      var n = u16(ifd);
      for (var i = 0; i < n; i++) {
        var e = ifd + 2 + i * 12;
        if (e + 12 > v.byteLength) return null;
        if (u16(e) === tag) return e;
      }
      return null;
    }
    var ifd0 = t + u32(t + 4), p = find(ifd0, 0x8769), e = null;
    if (p) e = find(t + u32(p + 8), 0x9003);
    if (!e) e = find(ifd0, 0x0132);
    if (!e) return null;
    var at = t + u32(e + 8), s = "";
    for (var k = 0; k < 19 && at + k < v.byteLength; k++) s += String.fromCharCode(v.getUint8(at + k));
    var m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s);
    if (!m || m[1] === "0000") return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  }

  /* ---------- Small copies ---------- */
  function toJpeg(src, sw, sh, max, q) {
    var r = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * r), h = Math.round(sh * r);
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(src, 0, 0, w, h);
    return new Promise(function (res) { c.toBlob(res, "image/jpeg", q); });
  }
  function photoCopies(file) {
    if (!window.createImageBitmap) return Promise.resolve(null);
    return createImageBitmap(file, { imageOrientation: "from-image" }).then(function (bmp) {
      return Promise.all([toJpeg(bmp, bmp.width, bmp.height, 2560, 0.92), toJpeg(bmp, bmp.width, bmp.height, 640, 0.85)])
        .then(function (b) { var o = { display: b[0], thumb: b[1], w: bmp.width, h: bmp.height }; bmp.close && bmp.close(); return o; });
    }).catch(function () { return null; }); // e.g. HEIC on a browser that cannot read it: the original still goes up
  }
  function videoCopies(file) {
    return new Promise(function (res) {
      var v = document.createElement("video"), url = URL.createObjectURL(file), done = false;
      function finish(o) { if (done) return; done = true; URL.revokeObjectURL(url); res(o); }
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
      setTimeout(function () { finish(null); }, 15000);
      v.onerror = function () { finish(null); };
      v.onloadedmetadata = function () { v.currentTime = Math.min(1, (v.duration || 2) / 3); };
      v.onseeked = function () {
        var w = v.videoWidth, h = v.videoHeight, dur = v.duration;
        if (!w || !h) return finish({ dur: dur });
        Promise.all([toJpeg(v, w, h, 1920, 0.9), toJpeg(v, w, h, 640, 0.85)]).then(function (b) {
          finish({ display: b[0], thumb: b[1], w: w, h: h, dur: dur });
        }).catch(function () { finish({ dur: dur }); });
      };
    });
  }

  /* ---------- Sending ---------- */
  function put(url, blob, type, onp) {
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open("PUT", url);
      if (type) x.setRequestHeader("content-type", type);
      x.upload.onprogress = function (e) { if (onp && e.lengthComputable) onp(e.loaded); };
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) { try { res(JSON.parse(x.responseText)); } catch (e) { res({}); } }
        else rej(new Error(x.status === 401 ? "Signed out. Please sign in again." : "Upload failed (" + x.status + ")"));
      };
      x.onerror = function () { rej(new Error("Connection lost")); };
      x.send(blob);
    });
  }
  function post(url, data) {
    return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data || {}) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Failed"); return j; }); });
  }

  function kindOf(file) {
    if (/^video\//.test(file.type) || /\.(mov|mp4|m4v|webm)$/i.test(file.name)) return "video";
    if (/^audio\//.test(file.type)) return "audio";
    if (/^image\//.test(file.type) || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(file.name)) return "photo";
    return null;
  }

  // Upload one file. onp(fraction 0..1). Resolves with the new media item.
  function uploadFile(file, onp, opts) {
    opts = opts || {};
    var kind = opts.kind || kindOf(file);
    if (!kind) return Promise.reject(new Error("Not a photo or video"));
    var total = file.size, sent = 0;
    function prog(extra) { if (onp) onp(Math.min(0.99, (sent + (extra || 0)) / Math.max(1, total))); }
    prog(0);
    var copies = kind === "photo" ? photoCopies(file) : kind === "video" ? videoCopies(file) : Promise.resolve(opts.dur ? { dur: opts.dur } : null);
    return Promise.all([copies, kind === "photo" ? exifDate(file) : null]).then(function (r) {
      var c = r[0] || {}, taken = r[1] || (file.lastModified ? new Date(file.lastModified) : new Date());
      var meta = { kind: kind, mime: file.type || (kind === "video" ? "video/quicktime" : "image/heic"), name: file.name || kind,
        taken: taken.toISOString(), w: c.w, h: c.h, dur: c.dur, bytes: file.size };
      return post("/tony/api/media", meta).then(function (m) {
        var id = m.id, base = "/tony/api/media/" + id + "/", chain = Promise.resolve();
        if (c.thumb) chain = chain.then(function () { return put(base + "thumb", c.thumb, "image/jpeg"); });
        if (c.display) chain = chain.then(function () { return put(base + "display", c.display, "image/jpeg"); });
        chain = chain.then(function () {
          if (file.size <= SINGLE_MAX) return put(base + "orig", file, null, function (l) { prog(l); });
          var size = m.part || 50 * 1024 * 1024, parts = [];
          return post(base + "mpu").then(function (u) {
            var n = Math.ceil(file.size / size), seq = Promise.resolve();
            for (var i = 0; i < n; i++) (function (i) {
              seq = seq.then(function () {
                return put(base + "mpu/" + u.uploadId + "/" + (i + 1), file.slice(i * size, (i + 1) * size), null, function (l) { prog(l); })
                  .then(function (p) { parts.push(p); sent += Math.min(size, file.size - i * size); prog(0); });
              });
            })(i);
            return seq.then(function () { return post(base + "mpu/" + u.uploadId + "/complete", { parts: parts }); });
          });
        });
        return chain.then(function () {
          if (onp) onp(1);
          return { id: id, kind: kind, mime: meta.mime, taken: meta.taken, w: c.w || null, h: c.h || null, dur: c.dur || null,
            display: !!c.display, thumb: !!c.thumb, name: meta.name };
        });
      });
    });
  }

  // Run uploads a few at a time.
  function queue(files, worker, n) {
    var i = 0, out = [];
    function next() {
      if (i >= files.length) return Promise.resolve();
      var k = i++;
      return worker(files[k], k).then(function (v) { out[k] = v; }, function (e) { out[k] = { error: e }; }).then(next);
    }
    var runs = []; for (var j = 0; j < Math.min(n || 3, files.length); j++) runs.push(next());
    return Promise.all(runs).then(function () { return out; });
  }

  window.RayaUpload = { uploadFile: uploadFile, queue: queue, kindOf: kindOf, exifDate: exifDate };
})();
