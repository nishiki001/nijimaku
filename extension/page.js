/* Runs inside YouTube's own page. Learns the caption address the player uses
 * (it carries a token YouTube requires) and downloads captions for content.js. */
(() => {
"use strict";
const TAG = "nijimaku", seen = {}; // video id -> parameters from the player's own request
const send = m => window.postMessage({ tag: TAG, from: "page", ...m }, location.origin);

function note(u) {
  try {
    const url = new URL(u, location.href);
    if (!url.pathname.endsWith("/api/timedtext") || url.searchParams.get("nj")) return;
    const v = url.searchParams.get("v"); if (!v) return;
    if (!seen[v] || url.searchParams.get("pot")) seen[v] = url.searchParams;
  } catch (e) { /* not a URL we care about */ }
}
const open = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url) { note(url); return open.apply(this, arguments); };
const realFetch = window.fetch;
window.fetch = function (input) { note(input && input.url ? input.url : input); return realFetch.apply(this, arguments); };

const player = () => document.getElementById("movie_player");
const response = () => { try { return player().getPlayerResponse() || null; } catch (e) { return null; } };

/* Language of the voice being played, "" if the video has only one. */
function voice() {
  try { const all = player().getAvailableAudioTracks(); if (!all || all.length < 2) return ""; return String(player().getAudioTrack().getLanguageInfo().getId()).toLowerCase().split(/[.-]/)[0].replace("und", ""); } catch (e) { return ""; }
}
let lastVoice = "";
setInterval(() => { const v = voice(); if (v !== lastVoice) { lastVoice = v; send({ type: "voice", voice: v }); } }, 1500);

/* What the video says about itself; only used on this computer, to work out the topic. */
function about(r) {
  const d = r.videoDetails, m = r.microformat && r.microformat.playerMicroformatRenderer;
  return { title: String(d.title || ""), tags: (d.keywords || []).slice(0, 40).map(String), about: String(d.shortDescription || "").slice(0, 600), category: String((m && m.category) || "") };
}
function info() {
  const r = response(), id = r && r.videoDetails && r.videoDetails.videoId; if (!id) return null;
  const list = r.captions && r.captions.playerCaptionsTracklistRenderer;
  return { id, live: !!r.videoDetails.isLive, voice: voice(), meta: about(r), tracks: ((list && list.captionTracks) || []).map(t => ({ lang: t.languageCode, kind: t.kind || "", url: t.baseUrl })) };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Turning captions on makes the player ask for them, which reveals the token. */
async function token(id, lang) {
  if (seen[id] && seen[id].get("pot")) return seen[id];
  const p = player();
  const b = p && p.querySelector(".ytp-subtitles-button"), off = b && b.getAttribute("aria-pressed") !== "true";
  if (!off) try { if (p.loadModule) p.loadModule("captions"); if (p.setOption) p.setOption("captions", "track", { languageCode: lang }); } catch (e) { /* keep going without it */ }
  for (let i = 0; i < 20 && !(seen[id] && seen[id].get("pot")); i++) await sleep(150);
  return seen[id] || null;
}
async function load(id, track, translate) {
  const extra = await token(id, track.lang), url = new URL(track.url, location.href);
  if (url.origin !== location.origin || !url.pathname.endsWith("/api/timedtext")) throw new Error("unexpected caption address");
  if (extra) for (const k of ["pot", "potc", "c", "cver", "cplayer", "cbr", "cbrver", "cos", "cosver", "cplatform", "xorb", "xobt", "xovt"]) if (extra.get(k)) url.searchParams.set(k, extra.get(k));
  url.searchParams.set("fmt", "json3"); url.searchParams.set("nj", "1");
  if (translate) url.searchParams.set("tlang", translate);
  let why = "";
  for (const wait of translate ? [0] : [0, 1500, 4000, 9000]) { // refused translations stay refused
    if (wait) await sleep(wait);
    const r = await realFetch.call(window, url.href, { credentials: "same-origin" });
    if (r.ok) { const t = await r.text(); if (t) return JSON.parse(t); why = "empty reply"; } else why = "error " + r.status;
  }
  throw new Error(why);
}
window.addEventListener("message", async e => {
  const m = e.data; if (e.source !== window || !m || m.tag !== TAG || m.from !== "content") return;
  if (m.type === "info") send({ type: "info", info: info() });
  if (m.type === "load") {
    try { send({ type: "loaded", key: m.key, json: await load(m.id, m.track, m.translate) }); }
    catch (err) { send({ type: "loaded", key: m.key, error: String(err.message || err) }); }
  }
});
})();
