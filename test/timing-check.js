// node test/timing-check.js   Checks word timing on tricky speech.
const C = require("../extension/lib/captions.js"), assert = require("assert");
const near = (a, b, tol, what) => assert(Math.abs(a - b) <= tol, `${what}: ${a}, expected about ${b}`);
const toks = (s, rx) => s.match(rx).map(t => ({ t, punct: !/[\p{L}\p{N}]/u.test(t) })), en = s => toks(s, /[\w']+|[^\w']+/g);
const seg = (start, dur, l) => ({ tStartMs: start, dDurationMs: dur, segs: l.map(([w, at]) => ({ utf8: w, tOffsetMs: at })) });

// a 4 second pause inside a line: words before it must not be stretched across it
let cue = C.parse({ events: [seg(1000, 8000, [["見つけました", 0], ["ダイヤ", 5000]])] })[0], t = C.timeTokens([{ t: "見つけ" }, { t: "ました" }, { t: "ダイヤ" }], cue, null, "ja");
assert(t[1][0] < 2200, "second word late: " + t[1][0]); near(t[2][0], 6000, 1, "word after the pause"); assert(t[1][1] < 3500, "word held through the pause");

// hand-made line shown 1.8 s before it is spoken: follow the voice
const asr = C.unitsOf(C.parse({ events: [seg(4800, 3000, [["so", 0], [" let's", 300], [" build", 600], [" a", 900], [" huge", 1000], [" castle", 1500]])] }), "en");
cue = C.pairCues(C.parse({ events: [{ tStartMs: 3000, dDurationMs: 3000, segs: [{ utf8: "Let's build a huge castle!" }] }] }), null, "en")[0];
let w = en(cue.src.text); t = C.timeTokens(w, cue.src, asr, "en"); near(t[w.findIndex(x => x.t === "castle")][0], 6300, 60, "castle");
let u = C.fitUnits([{ start: cue.start, end: cue.end, times: t }]); assert(u[0].end >= 6400, "line vanished before its last word");

// the same word said again much later must not drag the line there
const twice = C.unitsOf(C.parse({ events: [seg(1000, 2000, [["open", 0], [" the", 300], [" door", 500]]), seg(5200, 900, [["now", 0]])] }), "en");
cue = C.pairCues(C.parse({ events: [{ tStartMs: 1000, dDurationMs: 2500, segs: [{ utf8: "open the door now" }] }] }), null, "en")[0];
t = C.timeTokens(en(cue.src.text), cue.src, twice, "en"); assert(t[6][0] < 2600, "dragged to a far match: " + t[6][0]);

// units stay in order and never overlap the next line's first word
u = C.fitUnits([{ start: 1000, end: 2000, times: [[1200, 2600]] }, { start: 2000, end: 3000, times: [[2700, 2900]] }]);
assert(u[0].end >= 2600 && u[1].start >= 2600 && u[1].start <= 2700, JSON.stringify(u));
// auto-captions cut mid-phrase are regrouped at pauses, keeping every word's time
const raw = C.parse({ events: [seg(0, 4000, [["so", 0], [" today", 200], [" we're", 500], [" going", 700], [" to", 900], [" build", 1000]]), seg(1300, 5000, [["a", 0], [" castle", 100], [" and", 2200], [" then", 2400], [" we", 2600], [" fight", 2800]])] });
const re = C.resegment(raw, "en"); assert.deepEqual(re.map(c => c.text), ["so today we're going to build a castle", "and then we fight"]);
near(re[1].marks[1][1], 3700, 1, "then"); assert(re[0].end <= re[1].start);
const long = C.resegment(C.parse({ events: [seg(0, 20000, Array.from({ length: 60 }, (_, i) => [(i ? " " : "") + "word" + i, i * 300]))] }), "en");
assert(long.length > 3 && long.every(c => c.text.length <= 80) && long.map(c => c.text).join(" ").split(" ").length === 60);
assert.deepEqual(C.resegment(C.parse({ events: [{ tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: "I want to build" }] }, { tStartMs: 2000, dDurationMs: 2000, segs: [{ utf8: "a big castle." }] }, { tStartMs: 4000, dDurationMs: 1000, segs: [{ utf8: "Okay." }] }] }), "en").map(c => c.text), ["I want to build a big castle.", "Okay."]);

// follow the voice being played
const T = (lang, kind) => ({ lang, kind: kind || "" }), c = (l, v) => { const r = C.choose(l, true, v); return r && [r.lang, r.own.kind || "human", r.dub]; };
assert.deepEqual(c([T("ja", "asr"), T("en", "asr")], "en"), ["en", "asr", false]);
assert.deepEqual(c([T("ja", "asr"), T("en", "asr")], "ja"), ["ja", "asr", false]);
assert.deepEqual(c([T("en", "asr")], "ja"), ["en", "asr", true]);
assert.deepEqual(c([T("en", "asr"), T("ja")], "ja"), ["ja", "human", false]);
assert.deepEqual(c([T("en", "asr"), T("en"), T("ja")], ""), ["en", "human", false]);
assert.deepEqual(c([T("ja")], ""), ["ja", "human", false]); assert.equal(c([T("ko", "asr"), T("en")], ""), null); assert.equal(c([], ""), null);
console.log("timing ok");
