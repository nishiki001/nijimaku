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
console.log("timing ok");
