/* Raya's Moments: the album app.
   Everyone with the link sees the album. Tony signs in (Cloudflare Access) to upload and edit.
   Every title and every caption is written by Tony; the app never writes them for him. */
(function () {
  "use strict";

  /* ---------- Settings (change here) ---------- */
  var NAME = "Raya", DAD = "Tony";
  var BIRTH = new Date(2025, 9, 28); // 28 October 2025, 3.02 kg

  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ORD = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  var NTH = function (n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  var WORDS = ["Newborn", "One month", "Two months", "Three months", "Four months", "Five months", "Six months", "Seven months", "Eight months", "Nine months", "Ten months", "Eleven months"];

  var D = { moments: [], media: [], firsts: [], letters: [], owner: false };
  var byId = {};
  var today = new Date(); today.setHours(12, 0, 0, 0);

  /* ---------- Small helpers ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 3000); }
  function day(iso) { var p = String(iso).slice(0, 10).split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function isoDay(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function fmt(d) { return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); }
  function fmtLong(d) { return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function monthsOld(d) { var mo = (d.getFullYear() - BIRTH.getFullYear()) * 12 + d.getMonth() - BIRTH.getMonth(); if (d.getDate() < BIRTH.getDate()) mo--; return mo; }
  function birthday(n) { return new Date(BIRTH.getFullYear() + n, BIRTH.getMonth(), BIRTH.getDate(), 12); }
  function ageLong(d) {
    var mo = monthsOld(d);
    if (mo < 0) return "Before she was born";
    if (mo < 1) { var days = Math.round((d - BIRTH) / 864e5); return days <= 0 ? "Day one" : days + (days === 1 ? " day old" : " days old"); }
    var y = Math.floor(mo / 12), m = mo % 12, o = [];
    if (y) o.push(y + (y === 1 ? " year" : " years")); if (m) o.push(m + (m === 1 ? " month" : " months"));
    return o.join(", ");
  }
  function ageToday() {
    var mo = monthsOld(today), y = Math.floor(mo / 12), last = new Date(BIRTH.getFullYear() + y, BIRTH.getMonth(), BIRTH.getDate(), 12);
    var days = Math.round((today - last) / 864e5);
    if (mo < 12) return ageLong(today);
    return y + (y === 1 ? " year" : " years") + (days ? " and " + days + (days === 1 ? " day" : " days") : "");
  }
  function monthLabel(mo) { if (mo < 0) return "Before she was born"; if (mo < 12) return WORDS[mo]; var y = Math.floor(mo / 12), m = mo % 12; return y + (y === 1 ? " year" : " years") + (m ? ", " + m + (m === 1 ? " month" : " months") : ""); }
  function monthShort(mo) { return mo < 0 ? "Before" : mo === 0 ? "Newborn" : mo + " mo"; }
  function yearWord(y) { return "Year " + (ORD[y] || y); }
  // Which year's chapter a Moment belongs to. A birthday Moment closes the year it ends.
  function chapterOf(m) { var mo = monthsOld(day(m.date)); if (mo < 0) return 1; if (m.birthday && mo > 0 && mo % 12 === 0) return mo / 12; return Math.floor(mo / 12) + 1; }
  var currentYear = Math.max(1, Math.floor(monthsOld(today) / 12) + 1);

  function src(id, variant) { var m = byId[id]; if (!m) return ""; if (variant !== "orig" && m.kind === "photo" && !m.display && !m.thumb) variant = "orig"; return "/media/" + id + "/" + (variant || "display"); }
  function api(method, url, data) {
    return fetch(url, { method: method, headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined, credentials: "same-origin" })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401) throw new Error("You’ve been signed out. Please sign in again.");
          if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
          return j;
        });
      });
  }
  function fail(e) { toast(e && e.message ? e.message : "Something went wrong. Please try again."); }
  function sortedMoments() { return D.moments.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
  function cover(m) { for (var i = 0; i < m.media.length; i++) if (byId[m.media[i]]) return m.media[i]; return null; }
  function index() { byId = {}; D.media.forEach(function (m) { byId[m.id] = m; }); }
  function isOwner() { return root.dataset.as === "tony"; }

  /* ---------- Hearts ---------- */
  var hearted = store("raya-hearts") || {};
  var HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
  function heartBtn(m, mini) {
    var on = !!hearted[m.id];
    return '<button type="button" class="' + (mini ? "mini-heart" : "heart") + (on ? " on" : "") + '" data-h="' + m.id + '" aria-pressed="' + on + '" aria-label="Send a heart"' + '>' + HEART + '<em style="font-style:normal">' + m.hearts + '</em></button>';
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-h]"); if (!b) return;
    e.stopPropagation();
    var id = b.dataset.h, m = D.moments.find(function (x) { return x.id === id; }); if (!m) return;
    var on = !hearted[id];
    if (on) hearted[id] = 1; else delete hearted[id];
    store("raya-hearts", hearted);
    m.hearts = Math.max(0, m.hearts + (on ? 1 : -1));
    paintHearts(id);
    if (on && !reduce) burst(b);
    api("POST", "/api/heart/" + id, { on: on }).then(function (r) { m.hearts = r.hearts; paintHearts(id); }).catch(function () {});
  }, true);
  function paintHearts(id) {
    var m = D.moments.find(function (x) { return x.id === id; }); if (!m) return;
    document.querySelectorAll('[data-h="' + id + '"]').forEach(function (x) { var on = !!hearted[id]; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); x.querySelector("em").textContent = m.hearts; });
  }
  function burst(b) {
    for (var k = 0; k < 7; k++) {
      var p = document.createElement("span"); p.className = "p"; p.innerHTML = '<svg viewBox="0 0 24 24" width="9" height="9" fill="currentColor"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
      b.appendChild(p);
      var a = (k / 7) * Math.PI * 2 + Math.random() * .4, d = 22 + Math.random() * 14;
      p.animate([{ transform: "translate(-50%,-50%) scale(.6)", opacity: 1 }, { transform: "translate(" + (Math.cos(a) * d - 4) + "px," + (Math.sin(a) * d - 4) + "px) scale(1.1)", opacity: 0 }], { duration: 650, easing: "cubic-bezier(.23,1,.32,1)" }).onfinish = (function (x) { return function () { x.remove(); }; })(p);
    }
  }

  /* ---------- Voice notes ---------- */
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function voiceChip(id) {
    var v = byId[id]; if (!v) return "";
    var bars = ""; for (var k = 0; k < 22; k++) { var h = 6 + Math.round(Math.abs(Math.sin(k * 1.7)) * 14 + (k % 3) * 2); bars += '<s style="height:' + h + 'px"></s>'; }
    return '<button type="button" class="voice" data-voice="' + id + '" data-dur="' + (v.dur || 0) + '" aria-label="Play ' + DAD + '’s voice note, ' + mmss(v.dur) + '"><span class="pb"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg></span><span class="wave">' + bars + '<span class="over">' + bars + '</span></span><span class="t">' + mmss(v.dur) + '</span></button>';
  }
  var playing = null;
  var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>';
  document.addEventListener("click", function (e) {
    var v = e.target.closest(".voice[data-voice]"); if (!v) return;
    if (playing && playing.el === v) { stopVoice(); return; }
    stopVoice();
    var audio = new Audio("/media/" + v.dataset.voice + "/orig"), over = v.querySelector(".over"), t = v.querySelector(".t");
    v.classList.add("playing"); v.querySelector(".pb").innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
    audio.ontimeupdate = function () { var d = audio.duration || +v.dataset.dur || 1; over.style.clipPath = "inset(0 " + (100 - 100 * audio.currentTime / d) + "% 0 0)"; t.textContent = mmss(d - audio.currentTime); };
    audio.onended = stopVoice; audio.onerror = function () { stopVoice(); toast("That voice note couldn’t play."); };
    audio.play().catch(function () { stopVoice(); });
    playing = { el: v, audio: audio };
  });
  function stopVoice() {
    if (!playing) return; var v = playing.el; playing.audio.pause();
    v.classList.remove("playing"); v.querySelector(".t").textContent = mmss(+v.dataset.dur); v.querySelector(".over").style.clipPath = "";
    v.querySelector(".pb").innerHTML = PLAY; playing = null;
  }

  /* ---------- Nav pill ---------- */
  var pill = $("pill"), tabs = $("tabs");
  function movePill(v) {
    var a = tabs.querySelector('[data-nav="' + v + '"]');
    if (!a || a.classList.contains("add")) { pill.style.opacity = 0; return; }
    pill.style.opacity = 1; pill.style.width = a.offsetWidth + "px"; pill.style.transform = "translateX(" + a.offsetLeft + "px)";
  }

  /* ---------- Home ---------- */
  var slideT = null, slides = [], si = 0;
  function renderHome() {
    $("age-now").textContent = ageToday();
    var mo = monthsOld(today), next = Math.floor(mo / 12) + 1, bd = birthday(next), days = Math.round((bd - today) / 864e5);
    var isBday = today.getMonth() === BIRTH.getMonth() && today.getDate() === BIRTH.getDate() && mo > 0;
    $("cd").textContent = isBday ? "🎂" : days;
    $("cd-l").textContent = isBday ? "Happy " + NTH(mo / 12) + " birthday, " + NAME + "!" : (days === 1 ? "day" : "days") + " until her " + NTH(next) + " birthday.";
    $("cd-s").textContent = yearWord(currentYear) + " is under way in the album.";

    var list = sortedMoments().filter(cover);
    var show = $("show");
    show.querySelectorAll(".slide").forEach(function (s) { s.remove(); });
    clearInterval(slideT); slides = []; si = 0;
    // The print stack: newest Moments first, topped up with recent Gallery photos so there is always something to flip.
    var used = {}; D.moments.forEach(function (m) { m.media.forEach(function (x) { used[x] = 1; }); });
    var prints = list.slice(-8).reverse().map(function (m) { return { id: cover(m), title: m.title, tone: m.tone, m: m.id }; });
    galleryItems().filter(function (g) { return g.kind === "photo" && !used[g.id]; }).sort(function (a, b) { return a.taken < b.taken ? 1 : -1; })
      .slice(0, Math.max(0, 10 - prints.length)).forEach(function (g) { prints.push({ id: g.id, title: fmt(new Date(g.taken)), tone: true }); });
    show.classList.toggle("none", !prints.length);
    $("show").nextElementSibling.hidden = prints.length < 2;
    if (!prints.length) {
      var e = document.createElement("div"); e.className = "slide on";
      e.innerHTML = '<b>' + (D.owner ? "Your first Moment<br>goes here" : "The first Moments<br>are on their way") + '</b>';
      show.insertBefore(e, show.querySelector(".cap")); slides.push(e); $("s-cap").textContent = "";
    } else {
      prints.forEach(function (pr, k) {
        var s = document.createElement("div"); s.className = "slide" + (k === 0 ? " on" : "") + (pr.tone ? "" : " raw"); s.dataset.t = pr.title; if (pr.m) s.dataset.m = pr.m; s.style.setProperty("--ph", "url(" + src(pr.id, "thumb") + ")");
        s.innerHTML = '<img alt="' + esc(pr.title) + '" decoding="async" src="' + src(pr.id) + '"' + (k > 1 ? ' loading="lazy"' : "") + '>';
        show.insertBefore(s, show.querySelector(".cap")); slides.push(s);
      });
      slideCap();
      if (!reduce && slides.length > 1) slideT = setInterval(nextSlide, 6000);
    }

    // On this day: look back for Moments first, then any Gallery photo or video from this date.
    //  1. same day and month in an earlier year   2. same day of the month in an earlier month
    //  3. otherwise the nearest Moment or photo, so the card is never empty once there is something.
    var gal = galleryItems().filter(function (g) { return new Date(g.taken) < today; });
    var cands = list.map(function (m) { return { d: day(m.date), m: m }; })
      .concat(gal.map(function (g) { var t = new Date(g.taken); return { d: new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12), g: g }; }))
      .filter(function (c) { return c.d < today; });
    function calMonths(d) { return (today.getFullYear() - d.getFullYear()) * 12 + today.getMonth() - d.getMonth(); }
    function findMemory(test) { var hit = cands.filter(test); var ms = hit.filter(function (c) { return c.m; }); return (ms.length ? ms : hit).sort(function (a, b) { return a.d - b.d; })[0] || null; }
    var otd = findMemory(function (c) { return c.d.getDate() === today.getDate() && c.d.getMonth() === today.getMonth(); }), label;
    if (otd) { var yrs = today.getFullYear() - otd.d.getFullYear(); label = "On this day, " + (yrs === 1 ? "last year" : yrs + " years ago"); }
    if (!otd) { otd = findMemory(function (c) { return c.d.getDate() === today.getDate(); }); if (otd) { var n = calMonths(otd.d); label = "On this day, " + (n === 1 ? "last month" : n + " months ago"); } }
    if (!otd && cands.length) {
      // nearest by day of the year
      var doy = function (d) { return Math.floor((new Date(2001, d.getMonth(), d.getDate()) - new Date(2001, 0, 1)) / 864e5); }, t0 = doy(today);
      otd = cands.slice().sort(function (a, b) { var x = Math.abs(doy(a.d) - t0), y = Math.abs(doy(b.d) - t0); x = Math.min(x, 365 - x); y = Math.min(y, 365 - y); return x - y || (a.m ? -1 : 1); })[0];
      label = "Around this time, " + fmt(otd.d).replace(/^\d+ /, "");
    }
    var card = $("otd");
    card.hidden = !otd && !D.owner;
    if (otd && otd.m) {
      var mm = otd.m; $("otd-img").hidden = false; $("otd-img").src = src(cover(mm), "thumb"); $("otd-img").className = mm.tone ? "" : "raw";
      $("otd-k").textContent = label; $("otd-t").textContent = mm.title; card.onclick = function () { openMoment(mm.id, 0); };
    } else if (otd) {
      var g = otd.g; $("otd-img").hidden = false; $("otd-img").className = "raw"; $("otd-img").src = "/media/" + g.id + "/" + (g.thumb ? "thumb" : g.display ? "display" : "orig");
      $("otd-k").textContent = label; $("otd-t").textContent = (g.kind === "video" ? "A video from " : "A photo from ") + fmt(otd.d);
      card.onclick = function () { lastFocus = card; openGallery(g.id, true); };
    } else {
      $("otd-img").hidden = true; $("otd-k").textContent = "On this day";
      $("otd-t").textContent = "Your memories from today’s date will show here";
      card.onclick = function () { location.hash = "#gallery"; };
    }

    var latest = $("latest"); latest.innerHTML = "";
    var last = list.slice(-4).reverse();
    document.querySelector(".latest").hidden = !last.length;
    last.forEach(function (m) {
      var f = document.createElement("figure"); f.className = "print" + (m.tone ? "" : " raw"); f.tabIndex = 0; f.dataset.mo = m.id;
      f.innerHTML = '<img alt="' + esc(m.title) + '" loading="lazy" decoding="async" src="' + src(cover(m), "display") + '"><figcaption><span>' + esc(m.title) + '</span>' + heartBtn(m, true) + '</figcaption>';
      latest.appendChild(f);
    });
  }
  function slideCap() {
    var s = slides[si], c = $("s-cap");
    c.classList.add("swap"); setTimeout(function () { c.textContent = s && s.dataset.t || ""; c.classList.remove("swap"); }, 220);
  }
  function nextSlide() { if (slides.length < 2) return; slides[si].classList.remove("on"); si = (si + 1) % slides.length; slides[si].classList.add("on"); slideCap(); }
  $("show").addEventListener("click", function () { if (slides.length === 1 && slides[0].dataset.t) { toast("Add more photos or Moments and the prints will flip."); return; } if (slides.length > 1) { nextSlide(); clearInterval(slideT); if (!reduce) slideT = setInterval(nextSlide, 6000); } else if (D.owner && !D.moments.length) location.hash = "#add"; });
  $("show").addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("show").click(); } });

  // Screensaver: every Moment's featured print, full screen
  var saver = $("saver"), sv = [], svi = 0, svT, wake = null;
  function svGo() { if (!sv.length) return; sv.forEach(function (d) { d.classList.remove("on"); }); var d = sv[svi]; if (!d.style.backgroundImage) d.style.backgroundImage = "url(" + d.dataset.src + ")"; d.classList.add("on"); $("saver-c").textContent = d.dataset.t; svi = (svi + 1) % sv.length; var n = sv[svi]; if (n && !n.style.backgroundImage) n.style.backgroundImage = "url(" + n.dataset.src + ")"; }
  $("play").onclick = function () {
    sv.forEach(function (d) { d.remove(); }); sv = [];
    var list = sortedMoments().filter(cover);
    if (!list.length) { toast("The screensaver plays once there are Moments in the album."); return; }
    list.forEach(function (m) { var d = document.createElement("div"); d.className = "s" + (m.tone ? "" : " raw"); d.dataset.src = src(cover(m)); d.dataset.t = m.title; saver.insertBefore(d, saver.firstChild); sv.push(d); });
    sv.sort(function () { return Math.random() - .5; });
    saver.classList.add("on"); saver.setAttribute("aria-hidden", "false"); svi = 0; svGo(); svT = setInterval(svGo, 7000); $("saver-x").focus();
    try { saver.requestFullscreen && saver.requestFullscreen().catch(function () {}); } catch (e) {}
    try { navigator.wakeLock && navigator.wakeLock.request("screen").then(function (w) { wake = w; }).catch(function () {}); } catch (e) {}
  };
  function exitSaver() { clearInterval(svT); saver.classList.remove("on"); saver.setAttribute("aria-hidden", "true"); try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} try { wake && wake.release(); } catch (e) {} wake = null; }
  $("saver-x").onclick = exitSaver;
  saver.addEventListener("click", function (e) { if (e.target !== $("saver-x")) exitSaver(); });

  /* ---------- Moments timeline ---------- */
  var chapter = null, editing = null;
  var beads = $("beads"), spreads = $("spreads"), follow = null, seen = null;
  var STICKERS = [["flower", "daisy"], ["rainbow", "sprinkles"], ["unicorn", "star"], ["heart", "flower"], ["daisy", "rainbow"], ["star", "sprinkles"]];
  var TAPES = ["tape-sky", "tape-butter", "tape-mint", "tape-pink"];

  function chaptersWithMoments() { var s = {}; D.moments.forEach(function (m) { s[chapterOf(m)] = 1; }); return s; }
  function renderYears() {
    var years = $("years"), has = chaptersWithMoments(); years.innerHTML = "";
    if (chapter === null) { var ks = Object.keys(has).map(Number).sort(function (a, b) { return a - b; }); chapter = ks.length ? ks[ks.length - 1] : currentYear; }
    for (var y = 1; y <= currentYear + 1; y++) (function (y) {
      var b = document.createElement("button"); b.type = "button"; var lock = y > currentYear;
      b.className = "yr press" + (lock ? " lock" : "") + (y === chapter ? " on" : "");
      var start = birthday(y - 1), end = birthday(y);
      var sub = lock ? "Opens " + fmt(start) : y < currentYear ? start.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) + " to " + end.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : y === 1 ? "Born " + fmt(BIRTH) : "Started " + fmt(start);
      b.innerHTML = "<b>" + yearWord(y) + (lock ? '<span class="lk" aria-hidden="true">🔒</span>' : "") + "</b><span>" + sub + "</span>";
      b.setAttribute("aria-pressed", y === chapter);
      b.onclick = lock ? function () { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); toast(yearWord(y) + " opens on her " + NTH(y - 1) + " birthday."); }
        : function () { if (editing) cancelEdit(); chapter = y; renderYears(); renderSpreads(); };
      years.appendChild(b);
    })(y);
  }

  function renderSpreads() {
    beads.innerHTML = ""; spreads.innerHTML = "";
    if (follow) follow.disconnect(); if (seen) seen.disconnect();
    var list = sortedMoments().filter(function (m) { return chapterOf(m) === chapter; });
    document.querySelector(".string").hidden = !list.length;
    if (!list.length) {
      var e = document.createElement("div"); e.className = "empty";
      e.innerHTML = '<svg class="stk" aria-hidden="true"><use href="#st-unicorn"/></svg><h3>' + (chapter === currentYear ? yearWord(chapter) + " is waiting for its first Moment" : "No Moments in " + yearWord(chapter).toLowerCase() + " yet") + '</h3><p>' +
        (D.owner ? "Upload photos to the Gallery, pick a few, and write the Moment in your own words. Or start one straight away." : DAD + " is putting the album together. New Moments appear here as soon as he adds them.") + '</p>' +
        (D.owner ? '<p><a class="btn pri" href="#add">+ Add a Moment</a> <a class="btn" href="#gallery">Open the Gallery</a></p>' : "");
      spreads.appendChild(e);
    }
    list.forEach(function (m, i) {
      var mo = monthsOld(day(m.date)), closing = m.birthday && mo > 0 && mo % 12 === 0;
      var b = document.createElement("button"); b.type = "button"; b.className = "bead done" + (i === 0 ? " on" : "") + (closing || m.birthday ? " cakeb" : ""); b.dataset.i = m.id;
      b.innerHTML = '<i>' + (closing ? NTH(mo / 12) : mo <= 0 ? "B" : mo) + '</i><span>' + (closing ? "Birthday" : mo <= 0 ? (mo < 0 ? "Before" : "Born") : mo + " mo") + '</span>';
      b.setAttribute("aria-label", monthLabel(mo) + ": " + m.title);
      b.onclick = function () { var el = $("sp-" + m.id); el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); setBead(m.id); };
      beads.appendChild(b);
      spreads.appendChild(spread(m, i));
    });
    // Birthday block under a finished year
    var done = today >= birthday(chapter);
    $("bday").hidden = !done || !list.length;
    if (done) {
      $("bday-k").textContent = yearWord(chapter) + ", complete";
      $("bday-h").innerHTML = "Happy <em>" + NTH(chapter) + "</em> birthday, " + esc(NAME);
      $("bday-p").textContent = fmtLong(birthday(chapter)) + " closed the " + (chapter === 1 ? "first" : NTH(chapter)) + " chapter. Every birthday from here gets its own spread.";
    }
    if ("IntersectionObserver" in window) {
      seen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.querySelectorAll(".collage").forEach(function (c) { if (!reduce) c.classList.add("settle"); }); seen.unobserve(e.target); } }); }, { rootMargin: "0px 0px -15% 0px" });
      follow = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) setBead(e.target.id.slice(3)); }); }, { rootMargin: "-45% 0px -50% 0px" });
      spreads.querySelectorAll(".spread").forEach(function (s) { seen.observe(s); follow.observe(s); });
    }
  }
  function figure(m, id, k, feat, extra) {
    var med = byId[id], vid = med && med.kind === "video";
    return '<figure class="print' + (feat ? " feat" : "") + (m.tone ? "" : " raw") + '" tabindex="0" data-mo="' + m.id + '" data-k="' + k + '">' +
      (feat ? '<span class="star" aria-hidden="true">Moment of the month</span>' : "") +
      (vid ? '<span class="phl" style="left:auto;right:16px;top:auto;bottom:' + (feat ? 70 : 52) + 'px;background:var(--ink);color:#fff">▶ ' + (med.dur ? mmss(med.dur) : "Video") + '</span>' : "") +
      '<img loading="lazy" decoding="async" alt="' + esc(m.title) + '" src="' + src(id, "display") + '"><figcaption><span>' + (extra || "") + '</span></figcaption></figure>';
  }
  function spread(m, i) {
    var s = document.createElement("article"); s.className = "spread"; s.id = "sp-" + m.id;
    var d = day(m.date), mo = monthsOld(d), ids = m.media.filter(function (x) { return byId[x]; });
    var vids = ids.filter(function (x) { return byId[x].kind === "video"; }).length, pics = ids.length - vids;
    var count = [pics ? pics + (pics === 1 ? " photo" : " photos") : "", vids ? vids + (vids === 1 ? " video" : " videos") : ""].filter(Boolean).join(", ");
    var smalls = ids.slice(1, 3).map(function (x, k) { return figure(m, x, k + 1, false, k === 1 && ids.length > 3 ? "+" + (ids.length - 3) + " more" : ""); }).join("");
    s.innerHTML =
      '<div class="story"><span class="chip ms ' + TAPES[i % 4] + '">' + esc(m.birthday && mo > 0 && mo % 12 === 0 ? NTH(mo / 12) + " birthday" : monthLabel(mo)) + '</span>' +
      '<h3>' + esc(m.title) + '</h3><div class="when">' + fmt(d) + ' · ' + ageLong(d) + (count ? ' · ' + count : "") + (m.edited ? '<span class="edited">Edited</span>' : "") + '</div>' +
      (m.words ? '<p class="words">“' + esc(m.words) + '”</p><div class="by">' + DAD + '’s words</div>' : '<p class="words"></p>') +
      '<div class="tools">' + heartBtn(m) + (m.voice ? voiceChip(m.voice) : "") + (m.first ? '<span class="first-badge">★ ' + esc(m.first) + '</span>' : "") + '<button type="button" class="btn edit-btn tony-only press" data-edit="' + m.id + '">✎ Edit</button><button type="button" class="btn del-btn tony-only press" data-del="' + m.id + '" aria-label="Delete this Moment">🗑 Delete</button></div>' +
      '<div class="ebar"><button type="button" class="btn pri" data-esave>Save</button>' + (ids.length > 1 ? '<button type="button" class="btn" data-ecover>Swap cover photo</button>' : "") +
      '<button type="button" class="btn" data-ephotos>Change photos</button><input type="date" class="edate" data-edate aria-label="Date" min="' + isoDay(new Date(BIRTH.getFullYear() - 1, BIRTH.getMonth(), BIRTH.getDate())) + '">' +
      '<select data-efirst aria-label="Mark as a first"><option value="">Not a first</option></select>' +
      '<label class="chk"><input type="checkbox" data-ebday> Birthday</label><label class="chk"><input type="checkbox" data-etone> Album look</label>' +
      '<button type="button" class="btn" data-ecancel>Cancel</button><button type="button" class="btn danger" data-edel>Delete Moment</button></div></div>' +
      '<div class="collage">' + (ids.length ? figure(m, ids[0], 0, true) + '<div class="smalls">' + smalls + '</div>' : '<div class="empty" style="margin:0"><p>No photos in this Moment yet.</p></div>') + '</div>';
    var pair = STICKERS[i % STICKERS.length], even = i % 2 === 1;
    pair.forEach(function (sym, j) {
      var el = document.createElementNS("http://www.w3.org/2000/svg", "svg"); el.setAttribute("class", "stk"); el.setAttribute("aria-hidden", "true");
      el.innerHTML = '<use href="#st-' + sym + '"/>';
      var pos = j === 0 ? (even ? "right:14px;top:14px" : "left:14px;top:14px") : (even ? "left:14px;bottom:14px" : "right:14px;bottom:14px");
      el.setAttribute("style", pos + ";--r:" + (j ? 10 : -12) + "deg" + (sym === "rainbow" ? ";width:90px;height:60px" : ""));
      s.appendChild(el);
    });
    return s;
  }
  function setBead(id) {
    [].forEach.call(beads.children, function (b) { b.classList.toggle("on", b.dataset.i === id); });
    var on = beads.querySelector(".on"); if (on) { var p = on.parentNode.parentNode; p.scrollTo({ left: on.offsetLeft - p.clientWidth / 2, behavior: reduce ? "auto" : "smooth" }); }
  }
  document.addEventListener("pointerdown", function (e) { var t = e.target.closest && e.target.closest(".stk"); if (!t || reduce) return; t.classList.remove("wig"); void t.getBoundingClientRect(); t.classList.add("wig"); setTimeout(function () { t.classList.remove("wig"); }, 650); });
  $("confetti").onclick = function () {
    var box = $("bday"), cols = ["#ff6fae", "#fff0a8", "#c3e2f6", "#c9ecd9", "#ffd0e4"];
    if (reduce) { toast("Happy birthday, " + NAME + "!"); return; }
    for (var k = 0; k < 60; k++) {
      var c = document.createElement("i"); c.className = "conf"; c.style.left = (Math.random() * 100) + "%"; c.style.background = cols[k % 5]; box.appendChild(c);
      c.animate([{ transform: "translateY(0) rotate(0)" }, { transform: "translateY(" + (box.offsetHeight + 40) + "px) translateX(" + (Math.random() * 80 - 40) + "px) rotate(" + (Math.random() * 720) + "deg)" }], { duration: 1400 + Math.random() * 1200, delay: Math.random() * 300, easing: "cubic-bezier(.25,.46,.45,.94)", fill: "forwards" }).onfinish = (function (x) { return function () { x.remove(); }; })(c);
    }
  };

  /* ---------- Editing a Moment (Tony) ---------- */
  function firstNames() { var s = D.firsts.slice(); D.moments.forEach(function (m) { if (m.first && s.indexOf(m.first) < 0) s.push(m.first); }); return s; }
  function startEdit(id) {
    if (editing) cancelEdit();
    var sp = $("sp-" + id), m = D.moments.find(function (x) { return x.id === id; }); if (!sp || !m) return;
    editing = { id: id, media: m.media.slice() };
    sp.classList.add("editing");
    var h = sp.querySelector(".story h3"), w = sp.querySelector(".story .words");
    h.contentEditable = "true"; w.contentEditable = "true"; w.textContent = m.words; w.dataset.ph = "Write it in your words";
    var sel = sp.querySelector("[data-efirst]"); sel.length = 1;
    firstNames().forEach(function (n) { var o = document.createElement("option"); o.textContent = n; sel.appendChild(o); });
    sel.value = m.first || ""; sp.querySelector("[data-edate]").value = m.date;
    drawStrip(sp);
    sp.querySelector("[data-ebday]").checked = m.birthday; sp.querySelector("[data-etone]").checked = m.tone;
    h.focus();
    try { var r = document.createRange(); r.selectNodeContents(h); r.collapse(false); var s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
  }
  // Show the edited photo choice in the collage straight away
  function previewEdit(sp) {
    var ids = editing.media.filter(function (x) { return byId[x]; }), figs = sp.querySelectorAll(".collage .print");
    figs.forEach(function (f, k) { var id = ids[k], im = f.querySelector("img"); f.style.display = id ? "" : "none"; if (id && im) { im.src = src(id, "display"); f.dataset.k = k; } });
  }
  function drawStrip(sp) {
    var bar = sp.querySelector(".ebar"), st = bar.querySelector(".estrip");
    if (!st) { st = document.createElement("div"); st.className = "estrip"; bar.insertBefore(st, bar.firstChild); }
    var ids = editing.media.filter(function (x) { return byId[x]; });
    st.innerHTML = ids.map(function (id, k) {
      return '<button type="button" class="et' + (k === 0 ? " cov" : "") + '" data-eid="' + id + '" aria-label="' + (k === 0 ? "Cover photo" : "Make this the cover") + '"><img alt="" src="' + src(id, "thumb") + '">' + (k === 0 ? '<span class="cv">Cover</span>' : "") +
        '<span class="rmx" role="button" tabindex="0" data-erm="' + id + '" aria-label="Remove from this Moment">×</span></button>';
    }).join("") + '<span class="estrip-note">' + (ids.length ? "Tap × to take a photo out of this Moment (it stays in the Gallery). Tap a photo to make it the cover." : "No photos in this Moment. Use “Change photos” to pick some.") + '</span>';
  }
  function cancelEdit() { if (!editing) return; editing = null; renderSpreads(); }
  function saveEdit() {
    var id = editing.id, sp = $("sp-" + id), m = D.moments.find(function (x) { return x.id === id; });
    var title = sp.querySelector(".story h3").textContent.trim(), words = sp.querySelector(".story .words").textContent.trim().replace(/^“|”$/g, "");
    if (!title) { toast("Give the Moment a name first."); sp.querySelector(".story h3").focus(); return; }
    var patch = { title: title, words: words, date: sp.querySelector("[data-edate]").value || m.date, first: sp.querySelector("[data-efirst]").value || null,
      birthday: sp.querySelector("[data-ebday]").checked, tone: sp.querySelector("[data-etone]").checked, media: editing.media };
    sp.classList.add("busy");
    api("PATCH", "/tony/api/moments/" + id, patch).then(function (r) {
      Object.assign(m, r); editing = null;
      var c = chapterOf(m); if (c !== chapter) { chapter = c; renderYears(); }
      renderAll(); toast("Saved. Family see the new version straight away.");
      setTimeout(function () { var el = $("sp-" + id); if (el) el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }); }, 60);
    }).catch(function (e) { sp.classList.remove("busy"); fail(e); });
  }
  spreads.addEventListener("click", function (e) {
    var b;
    if ((b = e.target.closest("[data-edit]"))) { startEdit(b.dataset.edit); return; }
    if ((b = e.target.closest("[data-del]"))) { askDelete(b.dataset.del); return; }
    if (!editing) return;
    var sp = $("sp-" + editing.id);
    if (e.target.closest("[data-esave]")) saveEdit();
    else if (e.target.closest("[data-ecancel]")) cancelEdit();
    else if ((b = e.target.closest("[data-erm]"))) {
      var rid = b.dataset.erm; editing.media = editing.media.filter(function (x) { return x !== rid; }); drawStrip(sp); previewEdit(sp);
    }
    else if ((b = e.target.closest("[data-eid]"))) {
      var cid = b.dataset.eid; editing.media = [cid].concat(editing.media.filter(function (x) { return x !== cid; })); drawStrip(sp); previewEdit(sp);
    }
    else if (e.target.closest("[data-ecover]")) {
      var ids = editing.media.filter(function (x) { return byId[x]; }); if (ids.length < 2) return;
      editing.media = ids.slice(1).concat(ids[0]);
      var fi = sp.querySelector(".feat img"); fi.animate([{ opacity: 1, filter: "blur(0)" }, { opacity: .3, filter: "blur(4px)" }, { opacity: 1, filter: "blur(0)" }], { duration: 420, easing: "ease" });
      drawStrip(sp); previewEdit(sp);
    }
    else if (e.target.closest("[data-ephotos]")) { pickFor = { id: editing.id, media: editing.media.slice() }; startPick(); }
    else if (e.target.closest("[data-edel]")) askDelete(editing.id);
  });
  spreads.addEventListener("keydown", function (e) {
    if (!editing) return;
    if (e.key === "Enter" && e.target.matches(".story h3")) { e.preventDefault(); saveEdit(); }
    if (e.key === "Escape") { e.stopPropagation(); cancelEdit(); }
  }, true);

  /* ---------- Deleting a Moment (Tony) ---------- */
  var dm = $("dm"), dmId = null, dmFocus = null, dmGo = null;
  function ownMedia(id) {
    // This Moment's photos and videos that no other Moment uses (those get deleted with it if Tony ticks the box)
    var m = D.moments.find(function (x) { return x.id === id; }); if (!m) return [];
    var keep = {};
    D.moments.forEach(function (o) { if (o.id !== id) o.media.forEach(function (x) { keep[x] = 1; }); });
    D.letters.forEach(function (l) { (l.images || []).forEach(function (x) { keep[x] = 1; }); });
    return m.media.filter(function (x, k, a) { return byId[x] && !keep[x] && a.indexOf(x) === k; });
  }
  function askDelete(id) {
    var m = D.moments.find(function (x) { return x.id === id; }); if (!m) return;
    dmId = id; dmGo = goDelete; $("dm-h").innerHTML = "Delete this <em>Moment</em>?";
    var mine = ownMedia(id), shared = m.media.filter(function (x) { return byId[x]; }).length - mine.length;
    var v = mine.filter(function (x) { return byId[x].kind === "video"; }).length, p = mine.length - v;
    var what = [p ? p + (p === 1 ? " photo" : " photos") : "", v ? v + (v === 1 ? " video" : " videos") : ""].filter(Boolean).join(" and ");
    $("dm-p").innerHTML = "<b>“" + esc(m.title) + "”</b> from " + esc(fmt(day(m.date))) + " will be gone from the album for everyone. This can’t be undone.";
    $("dm-mwrap").hidden = !mine.length;
    $("dm-media").checked = true;
    $("dm-ml").textContent = "Also delete its " + what + " from the Gallery";
    $("dm-note").textContent = shared > 0 ? (shared === 1 ? "1 photo is also in another Moment, so it stays." : shared + " photos are also in other Moments, so they stay.") : (mine.length ? "Untick to keep the photos in the Gallery." : "");
    $("dm-note").hidden = !$("dm-note").textContent;
    $("dm-go").disabled = false; $("dm-go").textContent = "Delete Moment";
    openDelete();
  }
  function openDelete() {
    dmFocus = document.activeElement; dm.classList.add("open"); dm.setAttribute("aria-hidden", "false"); $("dm-no").focus();
  }
  function closeDelete() { dm.classList.remove("open"); dm.setAttribute("aria-hidden", "true"); dmId = null; if (dmFocus && dmFocus.isConnected) dmFocus.focus(); }
  $("dm-x").onclick = closeDelete; $("dm-no").onclick = closeDelete;
  dm.addEventListener("click", function (e) { if (e.target === dm) closeDelete(); });
  dm.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeDelete(); } });
  $("dm-go").onclick = function () { if (dmId && dmGo) dmGo.call(this, dmId); };
  function goDelete(id) {
    var withMedia = !$("dm-mwrap").hidden && $("dm-media").checked, gone = withMedia ? ownMedia(id) : [];
    var go = this; go.disabled = true; go.textContent = "Deleting…";
    api("DELETE", "/tony/api/moments/" + id + (withMedia ? "?media=1" : "")).then(function () {
      if (editing && editing.id === id) editing = null;
      var sp = $("sp-" + id); if (sp) sp.classList.add("gone");
      D.moments = D.moments.filter(function (x) { return x.id !== id; });
      if (gone.length) { D.media = D.media.filter(function (x) { return gone.indexOf(x.id) < 0; }); index(); }
      closeDelete();
      setTimeout(function () { renderAll(); toast(gone.length ? "Moment and its " + (gone.length === 1 ? "photo" : gone.length + " photos") + " deleted." : "Moment deleted. Its photos stay in the Gallery."); }, 300);
    }).catch(function (e) { go.disabled = false; go.textContent = "Delete Moment"; fail(e); });
  }
  // Tony removes a first from the list. A Moment marked with it keeps everything else.
  function askDeleteFirst(n) {
    var ms = D.moments.filter(function (m) { return m.first === n; });
    dmId = n; dmGo = goDeleteFirst; $("dm-h").innerHTML = "Delete this <em>first</em>?";
    $("dm-p").innerHTML = "<b>“" + esc(n) + "”</b> will come off Raya’s firsts for everyone." +
      (ms.length ? " It’s ticked on " + (ms.length === 1 ? "the Moment “" + esc(ms[0].title) + "”" : ms.length + " Moments") + ". " + (ms.length === 1 ? "That Moment stays" : "Those Moments stay") + " with all its photos, it just won’t be marked as a first." : "");
    $("dm-mwrap").hidden = true; $("dm-note").hidden = true;
    $("dm-go").disabled = false; $("dm-go").textContent = "Delete first";
    openDelete();
  }
  function goDeleteFirst(n) {
    var go = this; go.disabled = true; go.textContent = "Deleting…";
    api("DELETE", "/tony/api/firsts/" + encodeURIComponent(n)).then(function () {
      D.firsts = D.firsts.filter(function (f) { return f !== n; });
      D.moments.forEach(function (m) { if (m.first === n) m.first = null; });
      closeDelete(); renderAll(); ring(); toast("“" + n + "” removed from her firsts.");
    }).catch(function (e) { go.disabled = false; go.textContent = "Delete first"; fail(e); });
  }

  /* ---------- Lightbox ---------- */
  var lb = $("lb"), ctx = null, lastFocus;
  function lbOpen() { if (!lb.classList.contains("open")) { lastFocus = document.activeElement; lb.classList.add("open"); lb.setAttribute("aria-hidden", "false"); $("lb-x").focus(); } }
  function showMedia(id, toned) {
    var m = byId[id], box = $("lb-media"); box.className = "media";
    if (!m) { box.innerHTML = ""; return; }
    if (m.kind === "video") box.innerHTML = '<video controls playsinline preload="metadata" poster="' + (m.display ? "/media/" + id + "/display" : "") + '" src="/media/' + id + '/orig"' + (toned ? ' class="toned"' : "") + '></video>';
    else { box.innerHTML = '<img alt="" decoding="async" src="/media/' + id + '/orig" onerror="if(!this.dataset.f){this.dataset.f=1;this.src=\'' + src(id) + '\'}"' + (toned ? ' class="toned"' : "") + '>'; box.classList.add("fit"); }
  }
  function openMoment(id, k) {
    var m = D.moments.find(function (x) { return x.id === id; }); if (!m) return;
    var ids = m.media.filter(function (x) { return byId[x]; }); k = Math.max(0, Math.min(k || 0, ids.length - 1));
    ctx = { type: "m", id: id, k: k };
    showMedia(ids[k], m.tone);
    $("lb-cap").textContent = m.title + (ids.length > 1 ? "  ·  " + (k + 1) + " of " + ids.length : "");
    $("lb-w").className = "w"; $("lb-w").textContent = m.words ? "“" + m.words + "”" : "";
    $("lb-heart").innerHTML = heartBtn(m) + " " + (m.voice ? voiceChip(m.voice) : "");
    $("lb-tools").innerHTML = '<button type="button" class="btn edit-btn" id="lb-edit">✎ Edit this Moment</button>';
    $("lb-edit").onclick = function () { closeLB(); chapter = chapterOf(m); location.hash = "#moments"; setTimeout(function () { renderYears(); renderSpreads(); var sp = $("sp-" + id); if (sp) { sp.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); startEdit(id); } }, 120); };
    $("lb-prev").hidden = $("lb-next").hidden = false;
    lbOpen();
  }
  function openGallery(id, all) {
    var list = galleryList(), k = list.indexOf(id);
    if (k < 0 || all) { list = galleryItems().slice().sort(function (a, b) { return a.taken < b.taken ? 1 : -1; }).map(function (m) { return m.id; }); k = list.indexOf(id); }
    if (k < 0) return;
    ctx = { type: "g", id: id, list: list, k: k };
    var it = byId[id], d = new Date(it.taken), used = D.moments.filter(function (m) { return m.media.indexOf(id) >= 0; });
    showMedia(id, false);
    $("lb-cap").textContent = monthLabel(monthsOld(d)) + " · " + fmt(d);
    $("lb-w").className = "w"; $("lb-w").textContent = (it.kind === "video" && it.dur ? "Video, " + mmss(it.dur) + ". " : "") + (used.length ? "In “" + used[0].title + "”" + (used.length > 1 ? " and " + (used.length - 1) + " more" : "") + "." : "Not in a Moment yet.");
    $("lb-heart").innerHTML = used.length ? '<button type="button" class="btn" id="lb-open">Open the Moment</button>' : "";
    if ($("lb-open")) $("lb-open").onclick = function () { openMoment(used[0].id, used[0].media.indexOf(id)); };
    var opts = galleryGroups(true).map(function (g) { return '<option value="' + g.mo + '"' + (g.mo === monthsOld(d) ? " selected" : "") + '>' + esc(g.label) + '</option>'; }).join("");
    $("lb-tools").innerHTML = '<select id="lb-move" aria-label="Move to month">' + opts + '</select><label class="btn" for="lb-rep" style="cursor:pointer">Replace<input id="lb-rep" type="file" accept="image/*,video/*" hidden></label><a class="btn" href="/media/' + id + '/orig" download>Download original</a><button type="button" class="btn danger" id="lb-del">Delete</button>';
    $("lb-move").onchange = function () { moveMedia([id], +this.value); };
    $("lb-rep").onchange = function () { var f = this.files[0]; if (f) replaceMedia(id, f); };
    $("lb-del").onclick = function () { var b = this; if (!b.classList.contains("arm")) { b.classList.add("arm"); b.textContent = "Tap again to delete"; return; } deleteMedia([id]).then(closeLB); };
    $("lb-prev").hidden = $("lb-next").hidden = list.length < 2;
    lbOpen();
  }
  function closeLB() { stopVoice(); var v = lb.querySelector("video"); if (v) v.pause(); $("lb-media").innerHTML = ""; $("lb-tools").innerHTML = ""; lb.classList.remove("open"); lb.setAttribute("aria-hidden", "true"); ctx = null; if (lastFocus && lastFocus.isConnected) lastFocus.focus(); }
  function step(d) {
    if (!ctx) return;
    if (ctx.type === "g") { var n = (ctx.k + d + ctx.list.length) % ctx.list.length; openGallery(ctx.list[n]); return; }
    if (ctx.type === "l") { var pn = (ctx.l.images || []).length; if (pn > 1) readLetter(ctx.l, (ctx.k + d + pn) % pn); return; }
    if (ctx.type !== "m") return;
    var all = sortedMoments().filter(cover), i = all.findIndex(function (x) { return x.id === ctx.id; }), m = all[i];
    var len = m ? m.media.filter(function (x) { return byId[x]; }).length : 0, k = ctx.k + d;
    if (k >= len) { m = all[(i + 1) % all.length]; k = 0; }
    else if (k < 0) { m = all[(i - 1 + all.length) % all.length]; k = m.media.filter(function (x) { return byId[x]; }).length - 1; }
    openMoment(m.id, k);
  }
  $("lb-x").onclick = closeLB; $("lb-next").onclick = function () { step(1); }; $("lb-prev").onclick = function () { step(-1); };
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLB(); });
  document.addEventListener("click", function (e) { var f = e.target.closest("[data-mo]"); if (f && !e.target.closest("[data-h]") && !f.closest(".editing")) openMoment(f.dataset.mo, +(f.dataset.k || 0)); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { if (lb.classList.contains("open")) closeLB(); if (saver.classList.contains("on")) exitSaver(); if ($("wl").classList.contains("open")) closeWL(); }
    if (lb.classList.contains("open") && e.key === "ArrowRight" && !/INPUT|SELECT|VIDEO/.test(e.target.tagName)) step(1);
    if (lb.classList.contains("open") && e.key === "ArrowLeft" && !/INPUT|SELECT|VIDEO/.test(e.target.tagName)) step(-1);
    var f = e.target.closest && e.target.closest("[data-mo]"); if (f && e.key === "Enter") openMoment(f.dataset.mo, +(f.dataset.k || 0));
  });

  /* ---------- Firsts ---------- */
  function renderFirsts() {
    var grid = $("fgrid"), names = firstNames(), done = 0; grid.innerHTML = "";
    var byFirst = {}; sortedMoments().forEach(function (m) { if (m.first && !byFirst[m.first]) byFirst[m.first] = m; });
    names.forEach(function (n) {
      var m = byFirst[n], c = m && cover(m); if (m) done++;
      var b = document.createElement("button"); b.type = "button"; b.className = "first" + (m ? " done" : "");
      b.innerHTML = '<span class="tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><div class="ph2">' + (c ? '<img loading="lazy" alt=""' + (m.tone ? "" : ' class="raw"') + ' src="' + src(c, "display") + '">' : '<em>' + (m ? "★" : "not yet") + '</em>') + '</div><b>' + esc(n) + '</b><small>' + (m ? fmt(day(m.date)) + " · " + ageLong(day(m.date)) : D.owner ? "Mark a Moment with this to tick it" : DAD + " ticks this when it happens") + '</small>';
      b.setAttribute("aria-label", n + (m ? ", done " + fmt(day(m.date)) : ", not yet"));
      b.onclick = function () {
        if (m) { openMoment(m.id, 0); return; }
        if (D.owner) { tickFirst(n, b); return; }
        $("fnote").textContent = n + " is still to come."; toast(n + " is still to come. " + DAD + " ticks it when it happens.");
      };
      if (D.owner) {
        var x = document.createElement("span"); x.className = "fdel tony-only"; x.textContent = "🗑"; x.setAttribute("role", "button"); x.setAttribute("aria-label", "Delete " + n); x.title = "Delete this first"; x.tabIndex = 0;
        x.onclick = function (e) { e.stopPropagation(); askDeleteFirst(n); };
        x.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); askDeleteFirst(n); } };
        b.appendChild(x);
      }
      grid.appendChild(b);
    });
    ringN = done; ringOf = names.length;
  }
  // Tony taps a first that hasn't happened yet: link it to a Moment, or start a new one for it.
  function tickFirst(n, from) {
    ctx = { type: "f" }; lastFocus = from;
    $("lb-media").innerHTML = ""; $("lb-media").className = "media";
    $("lb-cap").textContent = "★ " + n;
    $("lb-w").className = "w";
    var free = sortedMoments().reverse().filter(function (x) { return !x.first; });
    $("lb-w").textContent = free.length ? "Did it happen? Tick it by linking the Moment it belongs to, or start a new Moment for it." : "Did it happen? Start a Moment for it and it’s ticked as soon as you save.";
    $("lb-heart").innerHTML = "";
    $("lb-tools").innerHTML = (free.length ? '<select id="lb-fm" aria-label="Which Moment">' + free.map(function (x) { return '<option value="' + x.id + '">' + esc(x.title) + ' · ' + fmt(day(x.date)) + '</option>'; }).join("") + '</select><button type="button" class="btn pri" id="lb-ft">✓ Tick it</button>' : "") +
      '<button type="button" class="btn' + (free.length ? "" : " pri") + '" id="lb-fn">+ New Moment for this first</button>';
    if ($("lb-ft")) $("lb-ft").onclick = function () {
      var id = $("lb-fm").value, mm = D.moments.find(function (x) { return x.id === id; }), btn = this; btn.disabled = true;
      api("PATCH", "/tony/api/moments/" + id, { first: n }).then(function (r) {
        Object.assign(mm, r); closeLB(); renderAll(); ring(); toast("★ " + n + " ticked, on " + fmt(day(mm.date)) + ".");
        if (!reduce) { var card = [].find.call($("fgrid").children, function (c) { return c.querySelector("b").textContent === n; }); if (card) card.animate([{ transform: "scale(.9)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 520, easing: "cubic-bezier(.34,1.45,.64,1)" }); }
      }).catch(function (e) { btn.disabled = false; fail(e); });
    };
    $("lb-fn").onclick = function () { closeLB(); location.hash = "#add"; setTimeout(function () { fs.value = n; upd(); bump(); t.focus(); }, 60); };
    $("lb-prev").hidden = $("lb-next").hidden = true;
    lbOpen();
  }
  var ringN = 0, ringOf = 0;
  function ring() {
    var c = 282.7, el = $("ring-n"), t0 = performance.now(); $("ring-of").textContent = "of " + ringOf;
    $("ring-fg").style.strokeDashoffset = c - c * (ringOf ? ringN / ringOf : 0);
    (function f(t) { var p = Math.min(1, (t - t0) / 800); el.textContent = Math.round(ringN * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0);
  }
  $("addfirst").addEventListener("submit", function (e) {
    e.preventDefault(); var n = $("af-name").value.trim(); if (!n) return;
    api("POST", "/tony/api/firsts", { name: n }).then(function () { if (D.firsts.indexOf(n) < 0) D.firsts.push(n); $("af-name").value = ""; renderFirsts(); renderAddFirsts(); ring(); toast("Added “" + n + "” to her firsts."); }).catch(fail);
  });

  /* ---------- Letters ---------- */
  function renderLetters() {
    var env = $("env"); env.innerHTML = "";
    var list = D.letters.filter(function (l) { return l.approved; });
    list.forEach(function (l) {
      var b = document.createElement("button"); b.type = "button"; b.className = "envelope";
      var imgs = l.images || [];
      var inner = imgs.length ? '<span class="letter ph"><img alt="" loading="lazy" src="/media/' + imgs[0] + '/thumb">' + (imgs.length > 1 ? '<span class="n">' + imgs.length + ' pages</span>' : "") + '</span>'
        : '<span class="letter">' + esc(l.open || D.owner ? ((l.body || "").slice(0, 60) + "…") : (l.peek || (l.photo ? "A letter in their own hand…" : ""))) + '</span>';
      b.innerHTML = inner + '<span class="flap"></span><span class="seal">' + esc(NAME[0]) + '</span><span class="to"><b>From ' + esc(l.from) + '</b><small>' + opensWord(l) + '</small></span>';
      b.setAttribute("aria-label", (l.photo ? "Photo letter" : "Letter") + " from " + l.from + ", " + (l.open ? "open" : "opens when she turns " + l.openAge));
      b.onclick = function () {
        if (l.open || D.owner) { readLetter(l); return; }
        var on = b.classList.toggle("peek"); if (on) toast("Sealed until " + NAME + " turns " + l.openAge + ". Only the first words peek out.");
      };
      env.appendChild(b);
    });
    var nb = document.createElement("button"); nb.type = "button"; nb.className = "envelope new"; nb.innerHTML = "<span>+ Write a letter</span>";
    nb.onclick = openWL; env.appendChild(nb);
    // Waiting for Tony
    var pend = $("pending"); pend.innerHTML = "";
    if (D.owner) D.letters.filter(function (l) { return !l.approved; }).forEach(function (l) {
      var r = document.createElement("div"); r.className = "pl";
      r.innerHTML = '<p><b>New letter from ' + esc(l.from) + '</b>, opens at ' + l.openAge + '. “' + esc(l.body.slice(0, 140)) + (l.body.length > 140 ? "…" : "") + '”</p><button class="btn pri" type="button">Add to the album</button><button class="btn" type="button">Read</button><button class="btn danger" type="button">Delete</button>';
      var bs = r.querySelectorAll("button");
      bs[0].onclick = function () { api("PATCH", "/tony/api/letters/" + l.id, { approved: true }).then(function () { l.approved = true; renderLetters(); toast("Sealed in the album."); }).catch(fail); };
      bs[1].onclick = function () { readLetter(l); };
      bs[2].onclick = function () { if (!bs[2].classList.contains("arm")) { bs[2].classList.add("arm"); bs[2].textContent = "Tap again"; return; } api("DELETE", "/tony/api/letters/" + l.id).then(function () { D.letters = D.letters.filter(function (x) { return x !== l; }); renderLetters(); }).catch(fail); };
      pend.appendChild(r);
    });
  }
  function opensWord(l) { return l.openAge === 0 ? "Open to read" : (l.open ? "Opened at " : "Opens at ") + l.openAge; }
  function readLetter(l, k) {
    var imgs = l.images || []; k = k || 0;
    ctx = { type: "l", l: l, k: k };
    $("lb-media").innerHTML = ""; $("lb-media").className = "media fit";
    if (imgs.length) $("lb-media").innerHTML = '<img alt="Letter from ' + esc(l.from) + (imgs.length > 1 ? ", page " + (k + 1) + " of " + imgs.length : "") + '" src="/media/' + imgs[k] + '/display">';
    $("lb-cap").textContent = "From " + l.from;
    $("lb-w").className = "lettertext"; $("lb-w").textContent = l.body || "";
    var when = l.openAge === 0 ? "" : l.open ? "Opened at " + l.openAge : "Opens when she turns " + l.openAge + (D.owner ? ". Only you can read it before then." : "");
    $("lb-heart").innerHTML = '<span class="by">' + when + (imgs.length > 1 ? (when ? " · " : "") + "Page " + (k + 1) + " of " + imgs.length : "") + (imgs.length ? (when || imgs.length > 1 ? " · " : "") + '<a class="lfull" href="/media/' + imgs[k] + '/orig" target="_blank" rel="noopener">Open full size</a>' : "") + '</span>';
    $("lb-tools").innerHTML = D.owner ? '<button type="button" class="btn danger" id="lb-ldel">Delete letter</button>' : "";
    $("lb-prev").hidden = $("lb-next").hidden = imgs.length < 2;
    if ($("lb-ldel")) $("lb-ldel").onclick = function () { var b = this; if (!b.classList.contains("arm")) { b.classList.add("arm"); b.textContent = "Tap again to delete"; return; } api("DELETE", "/tony/api/letters/" + l.id).then(function () { D.letters = D.letters.filter(function (x) { return x !== l; }); renderLetters(); closeLB(); }).catch(fail); };
    if (!lb.classList.contains("open")) lbOpen();
  }
  var wl = $("wl");
  (function () { var s = $("wl-age"); for (var a = 1; a <= 21; a++) { var o = document.createElement("option"); o.value = a; o.textContent = NTH(a) + " birthday" + (a === 18 ? " (18)" : ""); s.appendChild(o); } s.value = 18; })();
  var openNow = document.createElement("option"); openNow.value = 0; openNow.textContent = "Open now, family can read it";
  var wlFiles = [];
  function drawWLImgs() {
    var box = $("wl-prev");
    [].forEach.call(box.querySelectorAll("img"), function (i) { URL.revokeObjectURL(i.src); });
    box.innerHTML = "";
    wlFiles.forEach(function (f, k) {
      var s = document.createElement("span"), u = URL.createObjectURL(f);
      s.innerHTML = '<img alt="Page ' + (k + 1) + '" src="' + u + '"><button type="button" aria-label="Remove page ' + (k + 1) + '">×</button>';
      s.querySelector("button").onclick = function () { wlFiles.splice(k, 1); drawWLImgs(); };
      box.appendChild(s);
    });
    $("wl-pick").textContent = wlFiles.length ? "+ Add more" : "Choose photos";
    $("wl-or").hidden = !!wlFiles.length; $("wl-img").value = "";
  }
  function setWLImg() { wlFiles = []; drawWLImgs(); }
  $("wl-img").addEventListener("change", function () {
    var fs = [].filter.call(this.files, function (f) { return RayaUpload.kindOf(f) === "photo"; });
    $("wl-st").textContent = fs.length < this.files.length ? "Only photos can go in a letter." : "";
    wlFiles = wlFiles.concat(fs).slice(0, 30); drawWLImgs();
  });
  function openWL() {
    $("wl-st").textContent = ""; $("wl-sub").textContent = D.owner ? "It stays sealed until the birthday you choose." : "It stays sealed until the birthday you choose. " + DAD + " checks each letter before it goes in the album.";
    var age = Math.floor(monthsOld(today) / 12); if (D.owner && !openNow.parentNode) $("wl-age").insertBefore(openNow, $("wl-age").firstChild);
    if (!D.owner && openNow.parentNode) openNow.remove();
    [].forEach.call($("wl-age").options, function (o) { o.disabled = +o.value !== 0 && +o.value <= age; });
    if (+$("wl-age").value <= age && !(D.owner && +$("wl-age").value === 0)) $("wl-age").value = Math.max(age + 1, 18);
    lastFocus = document.activeElement; wl.classList.add("open"); wl.setAttribute("aria-hidden", "false"); $("wl-from").focus();
  }
  function closeWL() { wl.classList.remove("open"); wl.setAttribute("aria-hidden", "true"); if (lastFocus) lastFocus.focus(); }
  $("wl-x").onclick = closeWL; wl.addEventListener("click", function (e) { if (e.target === wl) closeWL(); });
  $("wl-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var data = { from: $("wl-from").value.trim(), openAge: +$("wl-age").value, body: $("wl-body").value.trim() };
    if (!data.from) { $("wl-st").textContent = "Who is it from?"; $("wl-from").focus(); return; }
    var files = D.owner ? wlFiles.slice() : [];
    if (!data.body && !files.length) { $("wl-st").textContent = D.owner ? "Write the letter or add photos of it." : "Write the letter first."; $("wl-body").focus(); return; }
    var go = $("wl-form").querySelector("button[type=submit]"), upIds = [], up = Promise.resolve(); go.disabled = true;
    files.forEach(function (file, k) {
      up = up.then(function () {
        return RayaUpload.uploadFile(file, function (p) { $("wl-st").textContent = "Uploading " + (files.length > 1 ? "photo " + (k + 1) + " of " + files.length : "the photo") + "… " + Math.round(p * 100) + "%"; })
          .then(function (m) { upIds.push(m.id); });
      });
    });
    up = up.then(function () { if (upIds.length) data.images = upIds; });
    up.then(function () { return api("POST", D.owner ? "/tony/api/letters" : "/api/letters", data); }).then(function () {
      go.disabled = false; $("wl-body").value = ""; setWLImg(null); closeWL();
      if (D.owner) { reload(); toast(data.openAge === 0 ? "Added to her letters. Family can read it now." : "Sealed until she turns " + data.openAge + "."); }
      else toast("Thank you. Your letter is sealed and waiting for " + DAD + " to add it.");
    }).catch(function (e) {
      go.disabled = false; $("wl-st").textContent = e.message;
      upIds.forEach(function (id) { api("DELETE", "/tony/api/media/" + id).catch(function () {}); }); // don't leave stray photos in the Gallery
    });
  });

  /* ---------- Photo book ---------- */
  var bookYear = null, leaves = [], bpage = 0;
  function renderBook() {
    var has = chaptersWithMoments(), ys = Object.keys(has).map(Number).sort(function (a, b) { return a - b; });
    if (bookYear === null || !has[bookYear]) bookYear = ys.length ? ys[0] : 1;
    var yp = $("bk-years"); yp.innerHTML = "";
    (ys.length ? ys : [1]).forEach(function (y) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = yearWord(y) + (y === currentYear ? ", in progress" : ""); b.setAttribute("aria-pressed", y === bookYear);
      b.onclick = function () { bookYear = y; bpage = 0; renderBook(); }; yp.appendChild(b);
    });
    $("bk-yr").textContent = yearWord(bookYear).toLowerCase();
    var book = $("bk"); book.innerHTML = ""; leaves = [];
    var list = sortedMoments().filter(function (m) { return chapterOf(m) === bookYear && cover(m); });
    var start = birthday(bookYear - 1), end = birthday(bookYear);
    var faces = ['<div class="face cover"><span class="lbl">' + yearWord(bookYear) + '</span><div><h3>' + esc(NAME) + '</h3><div class="h">' + (bookYear === 1 ? "the first year" : "the " + NTH(bookYear) + " year") + ", " + start.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) + " to " + end.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) + '</div></div><div class="h" style="font-size:22px">made by Dad</div></div>'];
    list.forEach(function (m) { faces.push('<div class="face"><div class="pp' + (m.tone ? "" : " raw") + '" style="background-image:url(' + src(cover(m)) + ')"></div><div class="pc">' + esc(m.title) + '</div><div class="pn">' + fmt(day(m.date)) + '</div></div>'); });
    if (!list.length) faces.push('<div class="face end"><div class="h">the pages fill<br>as Moments arrive</div></div>');
    faces.push('<div class="face end"><div class="h">' + (bookYear < currentYear ? "to be continued<br>in " + yearWord(bookYear + 1).toLowerCase() : "still being<br>written") + '</div></div>');
    for (var L = 0; L < faces.length; L += 2) {
      var leaf = document.createElement("div"); leaf.className = "leaf";
      leaf.innerHTML = faces[L] + (faces[L + 1] ? faces[L + 1].replace('class="face', 'class="face back') : '<div class="face back"></div>');
      leaves.push(leaf); book.appendChild(leaf);
    }
    layoutBook();
  }
  function layoutBook() {
    var book = $("bk");
    leaves.forEach(function (l, k) { var t = k < bpage; l.classList.toggle("turned", t); l.style.zIndex = t ? k : leaves.length - k; });
    book.classList.toggle("opened", bpage > 0 && bpage < leaves.length); book.classList.toggle("ended", bpage === leaves.length);
    $("bpg").textContent = bpage === 0 ? "Cover" : bpage === leaves.length ? "The end" : "Pages " + (bpage * 2 - 1) + "–" + (bpage * 2);
    $("bprev").disabled = bpage === 0; $("bnext").disabled = bpage === leaves.length;
  }
  $("bnext").onclick = function () { if (bpage < leaves.length) { bpage++; layoutBook(); } };
  $("bprev").onclick = function () { if (bpage > 0) { bpage--; layoutBook(); } };
  $("bk").addEventListener("click", function () { bpage = bpage < leaves.length ? bpage + 1 : 0; layoutBook(); });
  $("order").onclick = function () {
    var list = sortedMoments().filter(function (m) { return chapterOf(m) === bookYear && cover(m); });
    var pb = document.querySelector(".printbook") || document.body.appendChild(Object.assign(document.createElement("div"), { className: "printbook" }));
    pb.innerHTML = '<div class="pg"><div><h2 style="font-size:72px">' + esc(NAME) + '</h2><p style="font-size:30px">' + yearWord(bookYear) + ', made by Dad</p></div></div>' +
      list.map(function (m) { return '<div class="pg"><div><img class="' + (m.tone ? "toned" : "") + '" src="' + src(cover(m)) + '" alt=""><h2>' + esc(m.title) + '</h2><p style="font-size:22px">' + esc(m.words) + '</p><p>' + fmt(day(m.date)) + '</p></div></div>'; }).join("");
    var imgs = pb.querySelectorAll("img"), left = imgs.length;
    if (!left) return window.print();
    imgs.forEach(function (im) { if (im.complete) { if (!--left) window.print(); } else im.onload = im.onerror = function () { if (!--left) window.print(); }; });
    toast("Choose “Save as PDF” to keep a copy, or send it to a print shop.");
  };

  /* ---------- Gallery ---------- */
  var gmode = "all", gmonth = null, selecting = false, selected = [], pickFor = null;
  function galleryItems() { return D.media.filter(function (m) { return m.kind !== "audio"; }); }
  function galleryGroups(allMonths) {
    var g = {}; galleryItems().forEach(function (m) { var mo = monthsOld(new Date(m.taken)); (g[mo] = g[mo] || []).push(m); });
    if (allMonths) { for (var k = 0; k <= monthsOld(today); k++) g[k] = g[k] || []; }
    return Object.keys(g).map(Number).sort(function (a, b) { return b - a; }).map(function (mo) {
      return { mo: mo, label: monthLabel(mo), items: g[mo].sort(function (a, b) { return a.taken < b.taken ? 1 : -1; }) };
    });
  }
  function galleryList() { var out = []; galleryGroups().forEach(function (g) { if (gmonth !== null && g.mo !== gmonth) return; g.items.forEach(function (it) { if (gmode === "all" || (gmode === "v") === (it.kind === "video")) out.push(it.id); }); }); return out; }
  function renderGal() {
    var groups = galleryGroups(), html = "", items = galleryItems(), v = items.filter(function (m) { return m.kind === "video"; }).length;
    $("g-lede").textContent = items.length ? (items.length - v) + (items.length - v === 1 ? " photo" : " photos") + " and " + v + (v === 1 ? " video" : " videos") + ", sorted by month on their own." + (D.owner ? " Pick favourites from here to make a Moment." : "") : "Every photo and video in one place, sorted by month on their own.";
    var fil = $("gfil"); fil.innerHTML = "";
    [{ mo: null, label: "All" }].concat(groups.slice().reverse()).forEach(function (g) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = g.mo === null ? "All" : monthShort(g.mo); if (g.mo === gmonth) b.className = "on";
      b.onclick = function () { gmonth = g.mo; renderGal(); }; fil.appendChild(b);
    });
    groups.forEach(function (g) {
      if (gmonth !== null && g.mo !== gmonth) return;
      var its = g.items.filter(function (it) { return gmode === "all" || (gmode === "v" ? it.kind === "video" : it.kind !== "video"); });
      if (!its.length) return;
      html += '<div class="gmonth"><h3>' + esc(g.label) + '<span>' + its.length + (its.length === 1 ? " item" : " items") + '</span></h3><div class="ggrid">' +
        its.map(function (it) {
          var th = it.thumb || it.display ? '<img loading="lazy" alt="" src="/media/' + it.id + '/' + (it.thumb ? "thumb" : "display") + '">' : it.kind === "photo" ? '<img loading="lazy" alt="" src="/media/' + it.id + '/orig" onerror="this.remove()"><span class="nothumb">Photo</span>' : '<span class="nothumb">Video</span>';
          return '<button type="button" class="gi' + (selected.indexOf(it.id) >= 0 ? " sel" : "") + (it.fresh ? " new" : "") + '" data-g="' + it.id + '" aria-label="' + (it.kind === "video" ? "Video" : "Photo") + ' from ' + esc(g.label) + '">' + th + (it.kind === "video" ? '<span class="vd">▶ ' + (it.dur ? mmss(it.dur) : "") + '</span>' : '') + '<span class="ck" aria-hidden="true">✓</span></button>';
        }).join("") + '</div></div>';
    });
    if (!items.length) html = '<div class="empty"><svg class="stk" aria-hidden="true"><use href="#st-rainbow"/></svg><h3>' + (D.owner ? "Your Gallery is ready" : "Photos are on their way") + '</h3><p>' + (D.owner ? "Choose a whole album from your phone with the button above. They sort themselves into months by the date they were taken." : DAD + " is adding photos and videos. They appear here as soon as they are uploaded.") + '</p></div>';
    $("gal").innerHTML = html;
    $("gal").classList.toggle("selecting", selecting);
    $("gtype").textContent = gmode === "all" ? "Photos and videos" : gmode === "v" ? "Videos only" : "Photos only";
    var mv = $("selmove"); mv.length = 1; galleryGroups(true).forEach(function (g) { var o = document.createElement("option"); o.value = g.mo; o.textContent = g.label; mv.appendChild(o); });
  }
  $("gtype").onclick = function () { gmode = gmode === "all" ? "p" : gmode === "p" ? "v" : "all"; renderGal(); };
  function updSel() {
    $("selN").textContent = selected.length + " selected";
    $("selbar").classList.toggle("show", selecting);
    $("mkm").textContent = pickFor ? "Use for this Moment" : "Make a Moment";
    $("selmove").hidden = $("seldel").hidden = !!pickFor;
  }
  function startPick() { selecting = true; selected = pickFor ? pickFor.media.slice() : []; location.hash = "#gallery"; $("gsel").textContent = "Done"; renderGal(); updSel(); toast(pickFor ? "Tap photos to add or remove them, then press “Use for this Moment”." : "Tap the photos you want."); }
  function endPick() { selecting = false; selected = []; $("gsel").textContent = "Select"; renderGal(); updSel(); }
  $("gsel").onclick = function () { if (selecting) { var back = pickFor; pickFor = null; endPick(); if (back) location.hash = "#moments"; } else { pickFor = null; startPick(); } };
  $("selx").onclick = function () { var back = pickFor; pickFor = null; endPick(); if (back) { location.hash = "#moments"; } };
  $("selmove").onchange = function () { if (this.value === "") return; var mo = +this.value; moveMedia(selected.slice(), mo); this.value = ""; selected = []; updSel(); };
  $("seldel").onclick = function () {
    var d = this; if (!selected.length) return;
    if (!d.classList.contains("arm")) { d.classList.add("arm"); d.textContent = "Delete " + selected.length + "?"; setTimeout(function () { d.classList.remove("arm"); d.textContent = "Delete"; }, 3000); return; }
    d.classList.remove("arm"); d.textContent = "Delete"; deleteMedia(selected.slice()); selected = []; updSel();
  };
  $("mkm").onclick = function () {
    if (!selected.length) { toast("Tap a few photos first."); return; }
    if (pickFor) {
      var id = pickFor.id, media = selected.slice(); pickFor = null; endPick();
      api("PATCH", "/tony/api/moments/" + id, { media: media }).then(function (r) { var m = D.moments.find(function (x) { return x.id === id; }); Object.assign(m, r); renderAll(); location.hash = "#moments"; setTimeout(function () { var sp = $("sp-" + id); if (sp) sp.scrollIntoView({ block: "start" }); }, 80); toast("Photos updated."); }).catch(fail);
      return;
    }
    var ids = selected.slice(); endPick(); location.hash = "#add";
    ids.forEach(function (id) { addTray({ id: id }); });
    var dates = ids.map(function (id) { return byId[id] && byId[id].taken; }).filter(Boolean).sort();
    if (dates.length) { $("m-date").value = isoDay(new Date(dates[0])); upd(); }
    toast(ids.length + " picked. Now name the Moment and write it in your words.");
  };
  $("gal").addEventListener("click", function (e) {
    var b = e.target.closest(".gi"); if (!b) return; var id = b.dataset.g;
    if (selecting) { var k = selected.indexOf(id); if (k >= 0) selected.splice(k, 1); else selected.push(id); b.classList.toggle("sel"); updSel(); return; }
    lastFocus = b; openGallery(id);
  });
  function moveMedia(ids, mo) {
    var d = new Date(BIRTH.getFullYear(), BIRTH.getMonth() + mo, BIRTH.getDate() + 1, 12);
    Promise.all(ids.map(function (id) { return api("PATCH", "/tony/api/media/" + id, { taken: d.toISOString() }).then(function () { byId[id].taken = d.toISOString(); }); }))
      .then(function () { renderGal(); toast((ids.length === 1 ? "Moved" : ids.length + " moved") + " to " + monthLabel(mo).toLowerCase() + "."); if (ctx && ctx.type === "g") openGallery(ctx.id); }).catch(fail);
  }
  function deleteMedia(ids) {
    return Promise.all(ids.map(function (id) { return api("DELETE", "/tony/api/media/" + id); })).then(function () {
      D.media = D.media.filter(function (m) { return ids.indexOf(m.id) < 0; });
      D.moments.forEach(function (m) { m.media = m.media.filter(function (x) { return ids.indexOf(x) < 0; }); if (ids.indexOf(m.voice) >= 0) m.voice = null; });
      index(); renderAll(); toast(ids.length === 1 ? "Deleted from the Gallery." : ids.length + " deleted.");
    }).catch(fail);
  }
  function replaceMedia(id, file) {
    toast("Replacing…");
    RayaUpload.uploadFile(file).then(function (n) {
      return api("POST", "/tony/api/media/" + id + "/replace/" + n.id).then(function () {
        n.taken = byId[id].taken; D.media = D.media.filter(function (m) { return m.id !== id; }); D.media.push(n);
        D.moments.forEach(function (m) { m.media = m.media.map(function (x) { return x === id ? n.id : x; }); });
        index(); renderAll(); openGallery(n.id); toast("Replaced. Any Moment using it shows the new one.");
      });
    }).catch(fail);
  }

  // Bulk upload
  var uploading = 0;
  function bulkAdd(files) {
    var list = [].filter.call(files, function (f) { return RayaUpload.kindOf(f) === "photo" || RayaUpload.kindOf(f) === "video"; });
    if (!list.length) { toast("Those aren’t photos or videos."); return; }
    var q = $("queue"), sum = q.querySelector(".qsum") || q.insertBefore(Object.assign(document.createElement("div"), { className: "qsum" }), q.firstChild);
    var okN = 0, badN = 0, total = list.length; uploading += total;
    function status() { sum.textContent = (okN + badN < total ? "Uploading " + (okN + badN + 1) + " of " + total + ". Keep this page open." : "Done: " + okN + " added" + (badN ? ", " + badN + " didn’t upload (tap Retry)" : "") + "."); }
    status();
    var rows = list.map(function (f) {
      var row = document.createElement("div"); row.className = "qi";
      var url = f.size < 40e6 && f.type.indexOf("image") === 0 ? URL.createObjectURL(f) : "";
      row.innerHTML = (url ? '<img alt="" src="' + url + '">' : '<span style="width:40px;height:40px;border-radius:4px;background:var(--blush);display:grid;place-items:center;font-size:14px">' + (RayaUpload.kindOf(f) === "video" ? "▶" : "◻") + '</span>') + '<span class="nm"></span><span class="pg"><i></i></span><span class="ok">Waiting</span>';
      row.querySelector(".nm").textContent = f.name; q.appendChild(row); return row;
    });
    window.onbeforeunload = function () { return uploading ? "Uploads are still running." : undefined; };
    RayaUpload.queue(list, function (f, k) {
      var row = rows[k], bar = row.querySelector(".pg i"), ok = row.querySelector(".ok");
      function go() {
        ok.textContent = "0%"; ok.classList.remove("err");
        return RayaUpload.uploadFile(f, function (p) { bar.style.transform = "scaleX(" + p + ")"; ok.textContent = Math.round(p * 100) + "%"; }).then(function (m) {
          m.fresh = true; D.media.push(m); index(); okN++; uploading--; ok.textContent = "Added"; row.classList.add("done"); status(); renderGalSoon();
          setTimeout(function () { row.remove(); if (!q.querySelector(".qi")) sum.remove(); }, 2500);
        }, function (e) {
          badN++; status(); ok.classList.add("err"); ok.innerHTML = '<button type="button" class="btn" style="padding:4px 10px;font-size:12px">Retry</button>';
          row.title = e.message;
          ok.querySelector("button").onclick = function () { badN--; status(); go(); };
        });
      }
      return go();
    }, 3).then(function () { if (!uploading) window.onbeforeunload = null; renderAll(); });
  }
  var galT; function renderGalSoon() { clearTimeout(galT); galT = setTimeout(renderGal, 400); }
  var bulk = $("bulk"), gin = $("gfiles");
  gin.addEventListener("change", function () { bulkAdd(gin.files); gin.value = ""; });
  ["dragenter", "dragover"].forEach(function (ev) { bulk.addEventListener(ev, function (e) { e.preventDefault(); bulk.classList.add("drag"); }); });
  ["dragleave", "drop"].forEach(function (ev) { bulk.addEventListener(ev, function (e) { e.preventDefault(); bulk.classList.remove("drag"); }); });
  bulk.addEventListener("drop", function (e) { bulkAdd(e.dataTransfer.files); });

  /* ---------- Add a Moment ---------- */
  var t = $("m-title"), w = $("m-words"), d = $("m-date"), bd = $("m-bday"), fs = $("m-first"), pv = $("pv"), tray = $("tray");
  var picked = []; // { id } from the Gallery, or { file } chosen here
  d.max = isoDay(today); d.value = isoDay(today);
  function renderAddFirsts() { var v = fs.value; fs.length = 1; var done = {}; D.moments.forEach(function (m) { if (m.first) done[m.first] = 1; }); firstNames().filter(function (n) { return !done[n]; }).forEach(function (n) { var o = document.createElement("option"); o.textContent = n; fs.appendChild(o); }); fs.value = v; }
  function upd() {
    $("pv-t").textContent = t.value || "Name this Moment"; $("pv-t").style.opacity = t.value ? 1 : .4;
    $("pv-w").textContent = w.value;
    var dt = d.value ? day(d.value) : today, mo = monthsOld(dt);
    var y = bd.checked && mo > 0 && mo % 12 === 0 ? mo / 12 : Math.floor(Math.max(mo, 0) / 12) + 1;
    $("pv-age").textContent = ageLong(dt); $("pv-date").textContent = fmt(dt);
    $("m-auto").textContent = (bd.checked ? "a birthday spread, " : "") + "year " + (ORD[y] || y);
    var fb = $("pv-first"); fb.textContent = fs.value ? "★ " + fs.value : ""; fb.classList.toggle("on", !!fs.value);
  }
  [t, w, d, bd, fs].forEach(function (el) { el.addEventListener("input", upd); el.addEventListener("change", upd); });
  [fs, bd].forEach(function (el) { el.addEventListener("change", function () { if (!reduce) { pv.classList.remove("bump"); void pv.offsetWidth; pv.classList.add("bump"); } }); });
  function bump() { if (!reduce) { pv.classList.remove("bump"); void pv.offsetWidth; pv.classList.add("bump"); } }
  function addTray(p) {
    var html;
    if (p.file) { p.url = URL.createObjectURL(p.file); html = RayaUpload.kindOf(p.file) === "video" ? '<video src="' + p.url + '" muted playsinline autoplay loop></video>' : '<img alt="" src="' + p.url + '">'; }
    else { var m = byId[p.id]; if (!m) return; html = '<img alt="" src="' + src(p.id) + '">'; }
    picked.push(p);
    var b = document.createElement("button"); b.type = "button"; b.innerHTML = html; b.setAttribute("aria-label", "Use as the cover print"); p.el = b; p.html = html;
    var x = document.createElement("span"); x.className = "rmx"; x.setAttribute("role", "button"); x.tabIndex = 0; x.setAttribute("aria-label", "Remove this photo from the Moment"); x.textContent = "×";
    x.onclick = function (e) { e.stopPropagation(); removeTray(p); };
    x.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); removeTray(p); } };
    b.appendChild(x);
    b.onclick = function () {
      picked.splice(picked.indexOf(p), 1); picked.unshift(p); tray.insertBefore(b, tray.firstChild);
      tray.querySelectorAll("button").forEach(function (y) { y.classList.remove("on"); }); b.classList.add("on"); $("pv-img").innerHTML = html; bump();
    };
    tray.appendChild(b);
    if (picked.length === 1) { b.classList.add("on"); $("pv-img").innerHTML = html; bump(); }
  }
  function removeTray(p) { picked.splice(picked.indexOf(p), 1); p.el.remove(); if (p.url) URL.revokeObjectURL(p.url); if (picked[0]) picked[0].el.onclick(); else $("pv-img").innerHTML = "<span>Your photo appears here</span>"; }
  function addFiles(files) {
    var first = !picked.length;
    [].forEach.call(files, function (f) { var k = RayaUpload.kindOf(f); if (k === "photo" || k === "video") addTray({ file: f }); });
    if (first && picked[0] && picked[0].file) RayaUpload.exifDate(picked[0].file).then(function (dt) { dt = dt || (picked[0].file.lastModified ? new Date(picked[0].file.lastModified) : null); if (dt && dt <= new Date() && monthsOld(dt) > -12) { d.value = isoDay(dt); upd(); } });
  }
  var drop = document.querySelector(".drop"), inp = $("files");
  inp.addEventListener("change", function () { addFiles(inp.files); inp.value = ""; });
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("drag"); }); });
  drop.addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });
  $("tone").addEventListener("change", function () { pv.classList.toggle("toned", this.checked); });
  ["pointerdown", "keydown"].forEach(function (ev) { $("cmp").addEventListener(ev, function (e) { if (ev === "keydown" && e.key !== " " && e.key !== "Enter") return; pv.classList.add("orig"); }); });
  ["pointerup", "pointerleave", "keyup", "blur"].forEach(function (ev) { $("cmp").addEventListener(ev, function () { pv.classList.remove("orig"); }); });

  // Voice note
  var rec = $("rec"), recT, mr = null, chunks = [], voice = null, recStart = 0;
  rec.onclick = function () {
    if (mr && mr.state === "recording") { mr.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast("This browser can’t record voice notes."); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      chunks = []; mr = new MediaRecorder(stream); recStart = Date.now();
      mr.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (x) { x.stop(); }); clearInterval(recT); rec.classList.remove("on");
        var type = mr.mimeType || "audio/webm", dur = (Date.now() - recStart) / 1000;
        voice = { file: new File(chunks, "voice." + (type.indexOf("mp4") >= 0 ? "m4a" : "webm"), { type: type }), dur: dur };
        $("rec-msg").textContent = "Voice note saved, " + mmss(dur) + "."; $("rec-x").hidden = false;
      };
      mr.start(); rec.classList.add("on"); $("rec-x").hidden = true;
      var s = 0; $("rec-msg").textContent = "Recording 0:00. Tap to stop.";
      recT = setInterval(function () { s++; $("rec-msg").textContent = "Recording " + mmss(s) + ". Tap to stop."; if (s >= 60) mr.stop(); }, 1000);
    }).catch(function () { toast("Allow the microphone to record a voice note."); });
  };
  $("rec-x").onclick = function () { voice = null; $("rec-x").hidden = true; $("rec-msg").textContent = "Tap to record up to a minute"; };

  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var st = $("status");
    if (!picked.length) { st.textContent = "Choose at least one photo or video."; return; }
    if (!t.value.trim()) { st.textContent = "Give the Moment a name first."; t.focus(); return; }
    var go = $("m-go"); go.disabled = true; $("form").classList.add("busy");
    var files = picked.filter(function (p) { return p.file; }), done = 0;
    st.textContent = files.length ? "Uploading 0 of " + files.length + "…" : "Pasting it in…";
    var chain = RayaUpload.queue(files, function (p) {
      return RayaUpload.uploadFile(p.file).then(function (m) { p.id = m.id; D.media.push(m); done++; st.textContent = "Uploading " + done + " of " + files.length + "…"; });
    }, 3).then(function (r) {
      if (r.some(function (x) { return x && x.error; })) throw new Error("Some photos didn’t upload. Check your connection and press the button again.");
      if (voice) return RayaUpload.uploadFile(voice.file, null, { kind: "audio", dur: voice.dur }).then(function (m) { D.media.push(m); voice.id = m.id; });
    }).then(function () {
      index(); st.textContent = "Pasting it in…";
      return api("POST", "/tony/api/moments", { title: t.value, words: w.value, date: d.value || isoDay(today), media: picked.map(function (p) { return p.id; }), first: fs.value || null, birthday: bd.checked, voice: voice && voice.id, tone: $("tone").checked });
    }).then(function (m) {
      D.moments.push(m);
      if (!reduce) pv.animate([{ transform: "rotate(-2deg)" }, { transform: "rotate(-6deg) translateY(-14px) scale(1.03)" }, { transform: "rotate(-2deg)" }], { duration: 600, easing: "cubic-bezier(.34,1.45,.64,1)" });
      st.textContent = "“" + m.title + "” is in the album.";
      picked.forEach(function (p) { if (p.url) URL.revokeObjectURL(p.url); }); picked = []; tray.innerHTML = ""; voice = null; $("rec-x").hidden = true; $("rec-msg").textContent = "Tap to record up to a minute";
      t.value = ""; w.value = ""; fs.value = ""; bd.checked = false; d.value = isoDay(today); $("pv-img").innerHTML = "<span>Your photo appears here</span>"; upd();
      chapter = chapterOf(m); renderAll();
      setTimeout(function () { location.hash = "#moments"; setTimeout(function () { var sp = $("sp-" + m.id); if (sp) sp.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }); }, 120); }, 900);
    }).catch(function (e) { st.textContent = e.message; }).then(function () { go.disabled = false; $("form").classList.remove("busy"); });
  });

  /* ---------- Who is viewing ---------- */
  function setOwner(on) {
    D.owner = on; root.dataset.as = on ? "tony" : "family";
    if (!on && location.hash === "#add") location.hash = "#home";
  }

  /* ---------- Render everything ---------- */
  function renderAll() {
    index();
    renderHome(); renderYears(); if (!editing) renderSpreads(); renderGal(); renderFirsts(); renderLetters(); renderBook(); renderAddFirsts(); upd();
    if (root.dataset.route === "firsts") ring();
  }
  function load() {
    var forceFamily = /[?&]as=family\b/.test(location.search);
    var owner = forceFamily ? Promise.reject() : fetch("/tony/api/data", { credentials: "same-origin", redirect: "manual" }).then(function (r) { if (r.ok && /json/.test(r.headers.get("content-type") || "")) return r.json(); throw 0; });
    return owner.catch(function () { return fetch("/api/data").then(function (r) { if (!r.ok) throw new Error("The album couldn’t load. Check your connection."); return r.json(); }); })
      .then(function (data) { D = data; setOwner(!!data.owner); renderAll(); });
  }
  function reload() { return load().catch(fail); }

  /* ---------- Router ---------- */
  function route() {
    var v = (location.hash || "#home").slice(1);
    if (!document.querySelector('[data-view="' + v + '"]')) v = "home";
    if (v === "add" && !D.owner && root.dataset.ready) { location.hash = "#home"; toast("Only " + DAD + " can add Moments."); return; }
    document.querySelectorAll("[data-view]").forEach(function (el) { el.classList.toggle("is-active", el.dataset.view === v); });
    document.querySelectorAll("[data-nav]").forEach(function (el) { el.setAttribute("aria-current", el.dataset.nav === v ? "page" : "false"); });
    root.dataset.route = v; window.scrollTo(0, 0);
    requestAnimationFrame(function () { movePill(v); });
    stopVoice();
    if (v !== "gallery") $("selbar").classList.remove("show"); else updSel();
    if (v === "firsts") ring();
  }
  window.addEventListener("hashchange", route);
  window.addEventListener("resize", function () { movePill((location.hash || "#home").slice(1)); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { movePill((location.hash || "#home").slice(1)); });
  window.addEventListener("offline", function () { toast("You’re offline. The album will refresh when you’re back."); });
  window.addEventListener("online", reload);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && !uploading && !editing && !selecting) reload(); });

  route();
  load().then(function () { root.dataset.ready = 1; route(); }).catch(function (e) { root.dataset.ready = 1; fail(e); });

  /* ---------- Add to home screen ---------- */
  var standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var installEvt = null, ib = $("install");
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEvt = e; if (!standalone) ib.hidden = false; });
  if (ios && !standalone) ib.hidden = false;
  ib.onclick = function () {
    if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(function (c) { if (c.outcome === "accepted") ib.hidden = true; installEvt = null; }); return; }
    toast(ios ? "In Safari, tap the Share button, then “Add to Home Screen”." : "Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.");
  };
  window.addEventListener("appinstalled", function () { ib.hidden = true; toast("Raya’s Moments is on your home screen."); });

  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(function () {});
})();
