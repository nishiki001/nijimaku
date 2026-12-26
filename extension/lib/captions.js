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

/* Slowest believable speech, ms per character. Beyond this it's a pause, not a long word. */
const pace = lang => (lang === "ja" ? 190 : 85) * 1.6;
const spanEnd = (t0, t1, chars, lang) => Math.min(t1, t0 + pace(lang) * Math.max(lang === "ja" ? 2 : 4, chars));

const overlap = (a, b) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
function join(cues, sep) {
  if (cues.length === 1 && cues[0].exact === false) return cues[0];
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
  if (marks[0][0] > 0) marks.unshift([0, marks[0][1] - marks[0][0] * pace(lang) / 1.6]); // unmatched opening words: count back from the first known one
  // someone talking at normal speed doesn't stretch the last word to the end of a long cue
  const len = cue.text.length, last = marks[marks.length - 1];
  marks.push([len, Math.max(last[1] + 1, spanEnd(last[1], Math.max(cue.end, last[1] + 700), len - last[0], lang))]);
  const time = p => {
    let i = 0; while (i + 2 < marks.length && marks[i + 1][0] <= p) i++;
    const [p0, t0] = marks[i], [p1, t1] = marks[i + 1];
    return p1 > p0 ? t0 + (spanEnd(t0, t1, p1 - p0, lang) - t0) * Math.min(1, Math.max(0, (p - p0) / (p1 - p0))) : t0;
  };
  // a word ends where its own stretch of speech ends, not where the next mark begins
  const until = (p, q) => { let i = 0; while (i + 2 < marks.length && marks[i + 1][0] < q) i++; const [p0, t0] = marks[i], [p1, t1] = marks[i + 1]; return p1 > p0 ? t0 + (spanEnd(t0, t1, p1 - p0, lang) - t0) * Math.min(1, (q - p0) / (p1 - p0)) : t1; };
  return tokens.map((k, i) => { if (k.punct) return null; const a = time(at[i]); return [Math.round(a), Math.round(Math.max(a + 60, until(at[i], at[i] + k.t.length)))]; });
}

const pieces = (text, lang) => { const out = [], rx = lang === "ja" ? /[ぁ-ゖァ-ヶー一-龯々A-Za-z0-9]/g : /[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g; let m; while ((m = rx.exec(text))) out.push([m[0].toLowerCase().replace("’", "'"), m.index]); return out; };
/* flat list [text, ms] of everything in an auto-caption track */
function unitsOf(asr, lang) {
  const out = [];
  for (const c of asr) for (const [x, p] of pieces(c.text, lang)) {
    const m = c.marks || [[0, c.start]]; let i = 0; while (i + 1 < m.length && m[i + 1][0] <= p) i++;
    const n = m[i + 1] || [c.text.length, c.end];
    out.push([x, m[i][1] + (spanEnd(m[i][1], n[1], n[0] - m[i][0], lang) - m[i][1]) * Math.max(0, p - m[i][0]) / Math.max(1, n[0] - m[i][0])]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}
function borrow(cue, units, lang) {
  const a = pieces(cue.text, lang), b = units.filter(u => u[1] >= cue.start - 2500 && u[1] <= cue.end + 2500);
  if (a.length < 2 || !b.length || a.length * b.length > 40000) return null;
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i][0] === b[j][0] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  if (d[0][0] < Math.max(2, 0.35 * n)) return null;
  const marks = []; let i = 0, j = 0;
  while (i < n && j < m) if (a[i][0] === b[j][0] && d[i][j] === d[i + 1][j + 1] + 1) { marks.push([a[i][1], b[j][1]]); i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++;
  return steady(marks, lang);
}

/* A common word can match the wrong moment. Keep the largest run of matches that
 * fits one stretch of speech, dropping any that sit far from the rest. */
function steady(marks, lang) {
  const per = pace(lang) / 1.6, off = marks.map(([p, t]) => t - p * per).sort((a, b) => a - b), mid = off[off.length >> 1];
  const kept = marks.filter(([p, t]) => Math.abs(t - p * per - mid) < 2200);
  return kept.length > 1 ? kept : null;
}

/* Hand-made lines often appear a little before or after the voice. Show each
 * line for as long as its words are spoken, without running into its neighbours. */
function fitUnits(units) {
  units.forEach((u, i) => {
    const said = u.times.filter(Boolean); if (!said.length) return;
    const prev = units[i - 1], next = units[i + 1], first = said[0][0] - 150, end = said[said.length - 1][1];
    if (first < u.start) u.start = Math.max(first, prev ? prev.lastWord || prev.start : 0);
    u.lastWord = end; if (end > u.end) u.end = next ? Math.max(u.end, Math.min(end, next.times.find(Boolean)?.[0] ?? next.start)) : end;
  });
  for (let i = 1; i < units.length; i++) if (units[i].start < units[i - 1].lastWord) units[i].start = Math.min(units[i - 1].lastWord, Math.max(units[i].start, (units[i].times.find(Boolean) || [units[i].start])[0]));
  return units;
}

/* Hand-made English lines are often one sentence cut in two; put it back together before translating. */
function mergeLines(cues, lang) {
  if (lang !== "en" || cues.some(c => c.marks)) return cues;
  const out = [];
  for (const c of cues) {
    const p = out[out.length - 1];
    if (p && !/[.!?…"\])]$/.test(p.text) && /^[a-z]/.test(c.text) && c.start - p.end < 400 && c.end - p.start < 8000 && p.text.length + c.text.length < 100) out[out.length - 1] = join([p, c], " ");
    else out.push(c);
  }
  return out;
}

/* Auto-captions break lines wherever they run out of room. Regroup the words by
 * the speaker's own pauses, so each line is a phrase that makes sense to translate. */
function resegment(cues, lang) {
  if (!cues.some(c => c.marks)) return mergeLines(cues, lang);
  const words = [];
  for (const c of cues) {
    const m = (c.marks || [[0, c.start]]).slice(); if (m[0][0] > 0) m[0] = [0, m[0][1]];
    m.forEach(([p, t], i) => { const text = c.text.slice(p, m[i + 1] ? m[i + 1][0] : undefined).trim(); if (text) words.push({ text, t, stop: c.end, solo: /^[\[(［（].*[\])］）]$/.test(c.text) }); });
  }
  words.sort((a, b) => a.t - b.t);
  words.forEach((w, i) => { const n = words[i + 1]; w.end = spanEnd(w.t, n ? Math.max(n.t, w.t + 1) : Math.max(w.stop, w.t + 700), w.text.length, lang); w.gap = n ? n.t - w.end : Infinity; });
  const sep = lang === "ja" ? "" : " ", size = l => l.reduce((n, w) => n + w.text.length + sep.length, 0), limit = lang === "ja" ? 32 : 78, out = [];
  const START = /^(and|but|so|because|then|when|if|that|which|or|while)$/i, END = /(て|で|けど|から|ので|が|は|を|に|ね|よ|と|も|です|ます|た)$/;
  const cut = l => {
    if (size(l) <= limit && l[l.length - 1].t - l[0].t < 9000 || l.length < 4) return out.push(l);
    let best = 1, top = -1;
    for (let k = 1; k < l.length; k++) {
      const p = size(l.slice(0, k)) / size(l); if (p < 0.2 || p > 0.8) continue;
      const s = Math.min(1.5, (l[k].t - l[k - 1].t) / 1000) + (lang === "ja" ? END.test(l[k - 1].text) : START.test(l[k].text)) * 0.35 + /[,、]$/.test(l[k - 1].text) * 0.6 + 0.5 * (1 - Math.abs(p - 0.5) * 2);
      if (s > top) { top = s; best = k; }
    }
    cut(l.slice(0, best)); cut(l.slice(best));
  };
  let run = [];
  words.forEach((w, i) => { run.push(w); if (w.gap > 450 || /[.?!。？！]$/.test(w.text) || w.solo !== (words[i + 1] || {}).solo) { cut(run); run = []; } });
  if (run.length) cut(run);
  return out.map((l, i) => {
    let text = ""; const marks = l.map(w => { if (text) text += sep; const at = text.length; text += w.text; return [at, w.t]; }), end = l[l.length - 1].end, next = out[i + 1];
    return { start: l[0].t, end: Math.min(end + 500, next ? Math.max(next[0].t, l[0].t + 1) : Infinity), text, marks };
  });
}

/* tracks: [{lang, kind, url, name}] -> what to load */
function choose(tracks, preferHuman, voice) {
  const base = t => (t.lang || "").toLowerCase().split("-")[0], ok = l => l === "ja" || l === "en";
  const human = l => tracks.find(t => t.kind !== "asr" && base(t) === l), spoken = tracks.filter(t => t.kind === "asr");
  // dubbed videos have several voices, each with its own auto-captions: follow the voice being played
  let asr = voice ? spoken.find(t => base(t) === voice) : spoken[0], dub = false;
  if (!asr && voice && !human(voice) && spoken.length) { asr = spoken[0]; dub = base(asr) !== voice; }
  const lang = asr ? base(asr) : voice && human(voice) ? voice : human("ja") ? "ja" : "en";
  if (!ok(lang) || (!asr && !human(lang))) return null;
  const other = lang === "ja" ? "en" : "ja", own = human(lang) || asr;
  return { lang, other, own, asr: asr && own !== asr ? asr : null, otherHuman: preferHuman ? human(other) || null : null, dub };
}

const api = { parse, pairCues, timeTokens, unitsOf, fitUnits, resegment, choose };
if (typeof module !== "undefined") module.exports = api; else root.NijiCaptions = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
