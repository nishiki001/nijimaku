/* YouTube json3 captions -> timed cues, and pairing of two languages. Pure functions. */
(function (root) {
"use strict";
const tidy = s => s.replace(/[\u200b\ufeff]/g, "").replace(/\s*\n\s*/g, " ");

/* cue: {start, end, text, marks:[[charIndex, ms]]} ; marks exist only for auto captions */
function parse(json) {
  const cues = [];
  for (const ev of json.events || []) {
    if (!ev.segs || ev.aAppend) continue;
    let text = ""; const marks = [];
    for (const seg of ev.segs) {
      const t = tidy(seg.utf8 || ""); if (!t) continue;
      if (t.trim()) marks.push([text.length + t.length - t.trimStart().length, ev.tStartMs + (seg.tOffsetMs || 0)]);
      text += t;
    }
    const lead = text.length - text.trimStart().length;
    const trimmed = text.trim(); if (!trimmed) continue;
    cues.push({ start: ev.tStartMs, end: ev.tStartMs + (ev.dDurationMs || 3000), text: trimmed,
      marks: ev.segs.some(s => s.tOffsetMs) ? marks.map(([c, ms]) => [Math.max(0, c - lead), ms]) : null });
  }
  cues.sort((a, b) => a.start - b.start);
  // auto captions stay on screen while the next line starts; end them there instead
  for (let i = 0; i + 1 < cues.length; i++) if (cues[i].end > cues[i + 1].start && cues[i + 1].start > cues[i].start) cues[i].end = cues[i + 1].start;
  return cues;
}

const overlap = (a, b) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
function join(cues, sep) {
  let text = ""; const marks = [];
  for (const c of cues) {
    if (text) text += sep;
    if (c.marks) for (const [i, ms] of c.marks) marks.push([text.length + i, ms]); else marks.push([text.length, c.start]);
    text += c.text;
  }
  return { start: cues[0].start, end: cues[cues.length - 1].end, text, marks, exact: cues.every(c => c.marks) };
}

/* Two tracks rarely cut lines at the same moments, so lines that overlap are
 * shown as one unit (at most MAX ms, so units stay readable). */
const MAX = 12000;
function pairCues(src, tgt, srcLang) {
  if (!tgt || !tgt.length) return src.map(c => ({ start: c.start, end: c.end, src: join([c], ""), tgt: null }));
  const groups = src.map(c => ({ s: [c], t: [] })); let from = 0;
  for (const t of tgt) {
    while (from < src.length - 1 && src[from].end <= t.start) from++;
    let best = -1, most = 0;
    for (let i = from; i < src.length && src[i].start < t.end; i++) { const o = overlap(src[i], t); if (o > most) { most = o; best = i; } }
    if (best >= 0) groups[best].t.push(t);
  }
  const out = [];
  for (const g of groups) {
    const prev = out[out.length - 1], c = g.s[0];
    const covers = prev && prev.t.length && !g.t.length && overlap(prev.t[prev.t.length - 1], c) > 0.5 * (c.end - c.start);
    if (covers && c.end - prev.s[0].start <= MAX) prev.s.push(c); else out.push(g);
  }
    return out.map(g => { const s = join(g.s, " "); return { start: s.start, end: s.end, src: s, tgt: g.t.length ? join(g.t, " ") : null }; });
}

/* When a line will be said, per token. Best source first:
 * marks in the caption itself, then the auto-caption track of the same language, then word length. */
function timeTokens(tokens, cue, units, lang) {
  let pos = 0; const at = tokens.map(k => { const p = pos; pos += k.t.length; return p; });
  let marks = cue.marks;
  if (!cue.exact && units) marks = borrow(cue, units, lang) || marks;
  if (!marks || !marks.length) marks = [[0, cue.start]];
  marks = marks.slice().sort((a, b) => a[0] - b[0]);
  if (marks[0][0] > 0) marks.unshift([0, Math.min(cue.start, marks[0][1])]);
  // someone talking at normal speed doesn't stretch the last word to the end of a long cue
  const perChar = lang === "ja" ? 190 : 85, len = cue.text.length;
  marks.push([len, Math.max(marks[marks.length - 1][1] + 1, Math.min(cue.end, marks[marks.length - 1][1] + perChar * 1.6 * Math.max(4, len - marks[marks.length - 1][0])))]);
  const time = p => {
    let i = 0; while (i + 2 < marks.length && marks[i + 1][0] <= p) i++;
    const [p0, t0] = marks[i], [p1, t1] = marks[i + 1];
    return p1 > p0 ? t0 + (t1 - t0) * Math.min(1, Math.max(0, (p - p0) / (p1 - p0))) : t0;
  };
  return tokens.map((k, i) => (k.punct ? null : [Math.round(time(at[i])), Math.round(time(at[i] + k.t.length))]));
}

const pieces = (text, lang) => { const out = [], rx = lang === "ja" ? /[ぁ-ゖァ-ヶー一-龯々A-Za-z0-9]/g : /[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g; let m; while ((m = rx.exec(text))) out.push([m[0].toLowerCase().replace("’", "'"), m.index]); return out; };
/* flat list [text, ms] of everything in an auto-caption track */
function unitsOf(asr, lang) {
  const out = [];
  for (const c of asr) for (const [x, p] of pieces(c.text, lang)) {
    const m = c.marks || [[0, c.start]]; let i = 0; while (i + 1 < m.length && m[i + 1][0] <= p) i++;
    const n = m[i + 1] || [c.text.length, Math.min(c.end, m[i][1] + 600)];
    out.push([x, m[i][1] + (n[1] - m[i][1]) * Math.max(0, p - m[i][0]) / Math.max(1, n[0] - m[i][0])]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}
function borrow(cue, units, lang) {
  const a = pieces(cue.text, lang), b = units.filter(u => u[1] >= cue.start - 1200 && u[1] <= cue.end + 1200);
  if (a.length < 2 || !b.length || a.length * b.length > 40000) return null;
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i][0] === b[j][0] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  if (d[0][0] < 0.5 * n) return null;
  const marks = []; let i = 0, j = 0;
  while (i < n && j < m) if (a[i][0] === b[j][0] && d[i][j] === d[i + 1][j + 1] + 1) { marks.push([a[i][1], b[j][1]]); i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++;
  return marks;
}

/* tracks: [{lang, kind, url, name}] -> what to load */
function choose(tracks, preferHuman) {
  const is = l => t => (t.lang || "").toLowerCase().split("-")[0] === l, asr = tracks.find(t => t.kind === "asr");
  const human = l => tracks.find(t => t.kind !== "asr" && is(l)(t));
  let lang = asr && ["ja", "en"].find(l => is(l)(asr));
  if (!lang) lang = asr ? null : human("ja") ? "ja" : human("en") ? "en" : null;
  if (!lang) return null;
  const other = lang === "ja" ? "en" : "ja", own = human(lang) || asr;
  return { lang, other, own, asr: asr && own !== asr ? asr : null, otherHuman: preferHuman ? human(other) || null : null };
}

const api = { parse, pairCues, timeTokens, unitsOf, choose };
if (typeof module !== "undefined") module.exports = api; else root.NijiCaptions = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
