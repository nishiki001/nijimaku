/* Overlay: asks page.js for captions, background.js for word matches, and
 * follows the video clock. */
(() => {
"use strict";
const C = NijiCaptions;
let S = { ...NIJI_DEFAULTS }, box = null, video = null, current = null, run = 0, units = [], shown = -1, waiting = {}, note = "", noteUntil = 0, askedInfo = null;
const send = m => window.postMessage({ tag: "nijimaku", from: "content", ...m }, location.origin);
const sleep = ms => new Promise(r => setTimeout(r, ms));

window.addEventListener("message", e => {
  const m = e.data; if (e.source !== window || !m || m.tag !== "nijimaku" || m.from !== "page") return;
  if (m.type === "info" && askedInfo) { askedInfo(m.info); askedInfo = null; }
  if (m.type === "voice") { if (facts && m.voice && m.voice !== facts.voice && current) begin(); }
  if (m.type === "loaded" && waiting[m.key]) { const [ok, no] = waiting[m.key]; delete waiting[m.key]; m.error ? no(new Error(m.error)) : ok(m.json); }
});
const getInfo = () => new Promise(r => { askedInfo = r; send({ type: "info" }); setTimeout(() => { if (askedInfo === r) { askedInfo = null; r(null); } }, 1000); });
const load = (id, track, translate) => new Promise((ok, no) => { const key = Math.random().toString(36).slice(2); waiting[key] = [ok, no]; send({ type: "load", key, id, track, translate }); });

function say(t, ms) { note = t; noteUntil = t ? Date.now() + (ms || 6000) : 0; const n = box && box.querySelector(".nj-note"); if (n) { n.textContent = t; n.hidden = !t; } }

function mount() {
  const p = document.getElementById("movie_player"); if (!p) return false;
  video = p.querySelector("video"); if (!video) return false;
  if (!box || !box.isConnected) {
    box = document.createElement("div"); box.id = "nijimaku";
    const lines = document.createElement("div"); lines.className = "nj-box"; lines.hidden = true;
    const n = document.createElement("div"); n.className = "nj-note"; n.hidden = true;
    const tip = document.createElement("div"); tip.className = "nj-tip"; tip.hidden = true;
    box.append(n, tip, lines); p.append(box); shown = -1;
    new ResizeObserver(() => box.style.setProperty("--nj-h", p.clientHeight + "px")).observe(p);
    lines.addEventListener("mouseover", hover); lines.addEventListener("mouseleave", () => { tip.hidden = true; if (heldPause) { heldPause = false; video.play(); } });
    style();
  }
  return true;
}
function style() { if (box) { nijiStyle(box, S); box.style.setProperty("--nj-bottom", String(S.bottom / 100)); } document.documentElement.classList.toggle("nijimaku-on", active() && units.length > 0); }

/* Subtitles follow YouTube's own CC button (and its C key). */
let cc = true;
const ccOn = () => { const b = document.querySelector("#movie_player .ytp-subtitles-button"); return !b || b.getAttribute("aria-pressed") === "true"; };
const active = () => S.enabled && (cc || !S.followCC);
function watchCC() {
  const now = ccOn(); if (now === cc) return; cc = now; if (!S.followCC) return;
  if (!cc) { shown = -2; if (box) { box.querySelector(".nj-box").hidden = true; box.querySelector(".nj-tip").hidden = true; } say(""); style(); }
  else if (units.length) { shown = -2; style(); } else begin();
}

let heldPause = false;
function hover(e) {
  const w = e.target.closest && e.target.closest(".nj-w"), tip = box.querySelector(".nj-tip"), u = units[shown];
  if (S.pauseOnHover && !video.paused) { heldPause = true; video.pause(); }
  if (!w || !u) { tip.hidden = true; return; }
  let k = null;
  if (w.closest(".nj-ja")) k = u.ja[w.dataset.i]; else if (w.dataset.g !== undefined) k = u.ja.find(x => String(x.g) === w.dataset.g);
  if (!k || !k.d) { tip.hidden = true; return; }
  tip.textContent = ""; const b = document.createElement("b"); b.textContent = k.d.w + (k.d.r && k.d.r !== k.d.w ? "  " + k.d.r : ""); tip.append(b);
  k.d.g.forEach((g, i) => { const d = document.createElement("div"); d.textContent = (k.d.g.length > 1 ? i + 1 + ". " : "") + g; tip.append(d); });
  tip.hidden = false;
}

let refusedUntil = 0, builtinDown = 0, facts = null;
async function begin() {
  const me = ++run; units = []; shown = -1; current = null; if (box) box.querySelector(".nj-box").hidden = true; say(""); style();
  cc = ccOn(); if (!active() || location.pathname !== "/watch") return;
  const want = new URLSearchParams(location.search).get("v"); current = want;
  let info = null;
  for (let i = 0; i < 40 && me === run; i++) { if (mount()) { info = await getInfo(); if (info && info.id === want) break; }
    cc = ccOn(); if (!active()) return; info = null; await sleep(400); }
  if (me !== run || !info) return;
  if (info.live) return say("Nijimaku: livestreams don't have captions to match yet.");
  if (!info.tracks.length) return say("Nijimaku: this video has no captions.");
  cc = ccOn(); if (!active()) return;
  const pick = C.choose(info.tracks, S.preferHuman, info.voice);
  if (!pick) return say("Nijimaku: this video isn't in Japanese or English.");
  try {
    say("Nijimaku: loading subtitles…", 60000);
    const own = C.parse(await load(info.id, pick.own)); if (me !== run) return;
    if (!own.length) return say("Nijimaku: the caption file was empty.");
    let other = null, asr = null, how = "human";
    if (pick.asr) try { asr = C.unitsOf(C.parse(await load(info.id, pick.asr)), pick.lang); } catch (e) { /* timing falls back to word length */ }
    if (pick.otherHuman) other = await load(info.id, pick.otherHuman).then(C.parse).catch(() => null);
    if (!other && (S.translator === "youtube" || Date.now() < builtinDown) && Date.now() > refusedUntil) {
      how = "youtube"; other = await Promise.race([load(info.id, pick.own, pick.other).then(C.parse).catch(() => null), sleep(4000).then(() => null)]);
      if (!other) refusedUntil = Date.now() + 20 * 60000; // YouTube limits these; don't keep asking
    }
    if (me !== run) return;
    if (!other || !other.length) { how = "built-in"; other = null; }
    facts = { v: info.id, title: info.meta.title, category: info.meta.category, voice: info.voice, tracks: info.tracks.map(t => t.lang + (t.kind ? "/" + t.kind : "")), source: pick.own.lang + "/" + (pick.own.kind || "human"), translation: how, dub: pick.dub, wordTimes: own.some(c => c.marks) ? "own" : asr ? "auto-captions, " + asr.length + " words" : "estimated", raw: own, meta: info.meta };
    await build(me, pick, other ? own : C.resegment(own, pick.lang), other, asr); if (me !== run) return;
    say(pick.dub ? "Nijimaku: you're hearing a dubbed voice, so words can't be timed to it. Pick the original under the gear, Audio track." : "", 9000);
  } catch (e) { if (me === run) { console.warn("Nijimaku:", e); say("Nijimaku: couldn't load captions (" + e.message + "). Try turning on CC, then reload.", 9000); } }
}
async function build(me, pick, own, other, asr) {
  const pairs = C.pairCues(own, other, pick.lang);
  say("Nijimaku: matching words…", 60000);
  const reply = await browser.runtime.sendMessage({ type: "align", meta: facts.meta, words: S.words, from: other ? undefined : pick.lang, to: pick.other, ai: S.ai, cues: pairs.map(p => ({ [pick.lang]: p.src.text, [pick.other]: p.tgt ? p.tgt.text : "" })) });
  if (me !== run || !reply) return;
  const words = reply.rows; facts.topics = reply.topics;
  units = C.fitUnits(pairs.map((p, i) => ({ start: p.start, end: p.end, lang: pick.lang, other: pick.other, ja: words[i].ja, en: words[i].en, times: C.timeTokens(words[i][pick.lang], p.src, asr, pick.lang) })));
  shown = -2; style();
  if (!other) fill(me, reply.job);
  if (S.ai) improve(me, reply.job);
}
/* next few rows to work on: from the playhead on, then whatever is left before it */
function upcoming(rows, mine, n) {
  const now = video.currentTime * 1000, next = [...rows].sort((a, b) => a - b); let k = next.findIndex(i => mine[i].end > now); if (k < 0) k = 0; return next.slice(k, k + n);
}
/* Translate on this computer, staying ahead of the video. */
async function fill(me, job) {
  const mine = units, todo = new Set(mine.map((_, i) => i)); let told = false, tries = 0;
  while (me === run && units === mine && todo.size) {
    if (!active()) { await sleep(500); continue; }
    const r = await browser.runtime.sendMessage({ type: "translate", job, rows: upcoming(todo, mine, 3) }).catch(e => ({ state: "error", error: e.message }));
    if (me !== run || units !== mine || !r || r.state === "gone") return;
    if (r.state === "error" && Date.now() > builtinDown && Date.now() > refusedUntil) { builtinDown = Date.now() + 10 * 60000; return begin(); } // YouTube's is better than none
    if (r.state === "error") { if (tries++ > 2) return; say("Nijimaku: the built-in translator isn't available (" + r.error + "). Trying again in a minute.", 9000); await sleep(61000); continue; }
    if (r.state !== "ready") { if (r.state === "downloading" && !told) { told = true; say("Nijimaku: downloading the built-in translator (about 38 MB, only once)…", 60000); } await sleep(700); continue; }
    if (told) { told = false; say(""); }
    for (const x of r.rows) { todo.delete(x.i); const u = mine[x.i]; u.ja = x.ja; u.en = x.en; u.ai = x.ai; u.filled = true; if (x.i === shown) shown = -2; }
  }
}
/* Ask for AI matches a few lines at a time, starting where the video is now.
 * A line already on screen keeps its colours. */
async function improve(me, job) {
  const mine = units, todo = new Set(mine.map((_, i) => i)); let told = false;
  while (me === run && units === mine && todo.size && S.ai) {
    if (!active()) { await sleep(500); continue; }
    for (const i of todo) if (mine[i].ai) todo.delete(i);
    const ready = [...todo].filter(i => i !== shown && (mine[i].ja.length && mine[i].en.length || mine[i].filled)); // the rest are on screen or still being translated
    if (!ready.length) { await sleep(700); continue; }
    const r = await browser.runtime.sendMessage({ type: "refine", job, rows: upcoming(ready, mine, 4) }).catch(() => null);
    if (!r || r.state === "gone" || r.state === "error") return;
    if (r.state !== "ready") {
      if (r.state === "downloading" && !told) { told = true; say("Nijimaku: downloading better word matching (135 MB, only once). Subtitles already work.", 8000); }
      await sleep(1500); continue;
    }
    if (me !== run || units !== mine) return;
    for (const [i, links] of r.rows) {
      if (i === shown) continue; // came on screen meanwhile: improve it once it has gone
      todo.delete(i); if (!links) continue;
      const u = mine[i]; u.ja.forEach(x => { delete x.g; }); u.en.forEach(x => { delete x.g; }); u.ai = true;
      links.forEach((l, g) => { u.ja[l.ja].g = g; l.en.forEach(e => { u.en[e].g = g; }); });
    }
  }
}

function draw(i) {
  const lines = box.querySelector(".nj-box"), u = units[i]; shown = i; box.querySelector(".nj-tip").hidden = true;
  lines.textContent = ""; lines.hidden = !u; if (!u) return;
  const first = S.order === "auto" ? u.lang : S.order;
  for (const l of [first, first === "ja" ? "en" : "ja"]) if (u[l].length) lines.append(nijiLine(u[l], l, S.palette));
}
function find(t) {
  let lo = 0, hi = units.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (units[m].start <= t) { r = m; lo = m + 1; } else hi = m - 1; }
  if (r < 0) return -1;
  return t < units[r].end + 350 ? r : -1;
}
const LEAD = 80; // light up slightly early: a late highlight feels wrong, an early one does not
let spoken = "", ccCheck = 0;
function tick() {
  requestAnimationFrame(tick);
  if (note && Date.now() > noteUntil) say("");
  if (Date.now() - ccCheck > 200) { ccCheck = Date.now(); watchCC(); }
  if (!box || !video || !active() || !units.length) return;
  const t = video.currentTime * 1000 + LEAD - S.offset, i = find(t);
  if (i !== shown) { draw(i); spoken = ""; }
  if (i < 0) return;
  const u = units[i]; let w = -1;
  u.times.forEach((x, k) => { if (x && x[0] <= t && t < x[1] + 120) w = k; });
  const key = i + ":" + w; if (key === spoken) return; spoken = key;
  const lines = box.querySelector(".nj-box");
  if (w < 0) return nijiSpread(lines, [], S.grow);
  const g = u[u.lang][w].g;
  nijiSpread(lines, lines.querySelectorAll(g === undefined ? `.nj-${u.lang} [data-i="${w}"]` : `[data-g="${g}"]`), S.grow);
}

browser.storage.local.get("settings").then(r => { S = nijiLoad(r.settings); begin(); tick(); });
let wordsTimer; // wait until typing stops
browser.storage.onChanged.addListener(ch => {
  if (!ch.settings) return;
  const old = S; S = nijiLoad(ch.settings.newValue);
  if (old.enabled !== S.enabled || old.preferHuman !== S.preferHuman || old.ai !== S.ai || old.followCC !== S.followCC || old.translator !== S.translator) begin(); else if (old.words !== S.words) { clearTimeout(wordsTimer); wordsTimer = setTimeout(begin, 1500); } else { style(); shown = -2; }
});
/* Text a user can paste into a bug report: this video's timing around the current moment. No account details. */
browser.runtime.onMessage.addListener(m => {
  if (m.type !== "report") return undefined;
  if (!facts || !video) return Promise.resolve(null);
  const now = Math.round(video.currentTime * 1000), near = x => x.end > now - 12000 && x.start < now + 6000, { raw, meta, ...f } = facts;
  return Promise.resolve(JSON.stringify({ nijimaku: browser.runtime.getManifest().version, ...f, now, speed: video.playbackRate, offset: S.offset, note,
    captions: raw.filter(near).map(c => [c.start, c.end, c.text, c.marks]), shown: units.filter(near).map(u => [Math.round(u.start), Math.round(u.end), u[u.lang].map((k, i) => (u.times[i] ? k.t + "@" + u.times[i].join("-") : k.t)).join(" "), u[u.other].map(k => k.t).join("")]) }, null, 1));
});
document.addEventListener("yt-navigate-finish", () => { if (new URLSearchParams(location.search).get("v") !== current || location.pathname !== "/watch") begin(); });
document.addEventListener("keydown", e => {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  const nudge = { Comma: -100, Period: 100 }[e.code];
  if (nudge && active() && units.length) {
    e.preventDefault(); const offset = Math.max(-3000, Math.min(3000, S.offset + nudge)); browser.storage.local.set({ settings: { ...S, offset } });
    return say("Highlight timing: " + (offset ? Math.abs(offset) / 1000 + " s " + (offset < 0 ? "earlier" : "later") : "normal"), 2000);
  }
  if (e.code !== "KeyJ") return;
  e.preventDefault(); browser.storage.local.set({ settings: { ...S, enabled: !S.enabled } });
}, true);
})();
