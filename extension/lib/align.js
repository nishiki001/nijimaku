/* Word matching between Japanese and English, fully offline.
 * 1. kuromoji splits Japanese; pieces are merged into learner-sized words.
 * 2. JMdict glosses, katakana sound-alikes and numbers score word pairs.
 * 3. Pairs that keep appearing together across the video fill the gaps. */
(function (root) {
"use strict";

const IRREGULAR = {};
("be am is are was were been being|have has had having|do does did done doing|go goes went gone|get got gotten|make made|" +
 "take took taken|come came|see saw seen|know knew known|think thought|say said|tell told|give gave given|find found|" +
 "eat ate eaten|drink drank drunk|buy bought|bring brought|build built|break broke broken|fall fell fallen|feel felt|" +
 "fight fought|fly flew flown|forget forgot forgotten|grow grew grown|hear heard|hide hid hidden|hold held|keep kept|" +
 "leave left|lose lost|meet met|pay paid|run ran|sell sold|send sent|show showed shown|sit sat|sleep slept|speak spoke spoken|" +
 "stand stood|steal stole stolen|swim swam swum|teach taught|throw threw thrown|understand understood|wake woke woken|" +
 "wear wore worn|win won|write wrote written|begin began begun|choose chose chosen|draw drew drawn|drive drove driven|" +
 "become became|catch caught|dig dug|ride rode ridden|rise rose risen|sing sang sung|shoot shot|spend spent|stick stuck|" +
 "mean meant|die died dying|lie lying lay|tie tying|man men|woman women|child children|person people|foot feet|tooth teeth|mouse mice|" +
 "good better best|bad worse worst|wolf wolves|leaf leaves|knife knives|this these|that those|" +
 "i me my mine myself|you your yours yourself|he him his himself|she her hers herself|we us our ours ourselves|" +
 "they them their theirs themselves|it its itself|can could|will would|a an"
).split("|").forEach(l => { const w = l.split(" "); w.forEach(x => { IRREGULAR[x] = w[0]; }); });

const CONTRACT = { "n't": "not", "'m": "be", "'re": "be", "'ll": "will", "'ve": "have" };
const STOP = new Set(("a the to of in on at by for with from as and or but if so be do have will can not it that this there " +
  "i you he she we they what who which when where how why than then just very up out into about oh well is etc let some any really sth something someone one's one").split(" "));
const AUX = new Set(("be do have will can may might must should shall not to been gonna wanna gotta let cannot never").split(" "));

function stem(raw) {
  let w = raw.toLowerCase().replace(/’/g, "'");
  if (/^(can't|cannot|won't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|couldn't|wouldn't|shouldn't|ain't)$/.test(w)) return "not";
  w = w.replace(/('s|')$/, "");
  const m = w.match(/^(.+?)('m|'re|'ll|'ve|'d)$/); if (m) w = m[1];
  if (Object.prototype.hasOwnProperty.call(IRREGULAR, w)) return IRREGULAR[w];
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 4 && /(ss|sh|ch|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && /[^su]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ied")) w = w.slice(0, -3) + "y";
  else if (w.length > 4 && w.endsWith("ed") && /[aeiouy]/.test(w.slice(0, -2))) w = undouble(w.slice(0, -2));
  else if (w.length > 5 && w.endsWith("ing") && /[aeiouy]/.test(w.slice(0, -3))) w = undouble(w.slice(0, -3));
  if (w.length > 5 && w.endsWith("ly")) w = w.slice(0, -2);
  if (Object.prototype.hasOwnProperty.call(IRREGULAR, w)) return IRREGULAR[w];
  if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
  if (w.length > 3 && w.endsWith("y")) w = w.slice(0, -1) + "i";
  return w;
}
function undouble(w) { return /([bdgmnprt])\1$/.test(w) ? w.slice(0, -1) : w; }

/* ---------- dictionary ---------- */
class Dictionary {
  constructor() { this.entries = []; this.kanji = new Map(); this.kana = new Map(); this.cache = new Map(); }
  load(tsv, boost) {
    for (const line of tsv.split("\n")) {
      if (!line) continue;
      const [k, r, common, uk, senses] = line.split("\t");
      const id = this.entries.length;
      this.entries.push({ k, r, common: !!common, uk: !!uk || !k, senses, boost: !!boost });
      if (k) for (const f of k.split("|")) push(this.kanji, f, id);
      for (const f of r.split("|")) push(this.kana, f, id);
    }
  }
  has(form) { return this.kanji.has(form) || (/^[ァ-ヶー]{2,}$/.test(form) && this.kana.has(form)); }
  lookup(form, reading) {
    const key = form + "\t" + (reading || "");
    if (this.cache.has(key)) return this.cache.get(key);
    const viaKanji = this.kanji.get(form) || [];
    const viaKana = this.kana.get(form) || [];
    const kanaForm = !viaKanji.length;
    const rank = id => {
      const e = this.entries[id];
      return (e.boost ? 8 : 0) + (e.common ? 2 : 0) + (kanaForm && e.uk ? 3 : 0) + (reading && e.r.split("|").some(x => toHira(x) === reading) ? 2 : 0);
    };
    const out = [...new Set(viaKanji.concat(kanaForm ? viaKana : []))].sort((a, b) => rank(b) - rank(a) || a - b).slice(0, 6).map(id => this.parsed(id));
    this.cache.set(key, out);
    return out;
  }
  parsed(id) {
    const e = this.entries[id];
    if (!e.glosses) {
      e.glosses = [];
      e.senses.split("/").forEach((s, si) => s.split(";").forEach(g => {
        const words = (g.replace(/\([^)]*\)/g, " ").match(/[A-Za-z0-9]+(?:'[a-z]+)?/g) || []).map(stem);
        if (words[0] === "to" && words.length > 1) words.shift();
        if (!words.length || words.length > 6) return;
        const content = words.filter(w => !STOP.has(w));
        e.glosses.push({ si, words, content });
      }));
    }
    return e;
  }
}
function push(map, k, v) { const a = map.get(k); if (a) a.push(v); else map.set(k, [v]); }
function toHira(s) { return (s || "").replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)); }

/* ---------- Japanese ---------- */
const FUNC = {
  "です": ["be"], "だ": ["be"], "も": ["too", "also"], "だけ": ["only", "just"], "しか": ["only"], "から": ["from", "becaus", "sinc"],
  "まで": ["until", "till"], "ので": ["becaus", "so", "sinc"], "と": ["and", "with"], "や": ["and"], "けど": ["but", "though", "although"], "が": ["but"],
  "でも": ["but", "however", "even"], "か": ["or"], "より": ["than"], "くらい": ["about"], "ぐらい": ["about"], "ながら": ["whil"], "たら": ["if", "when"], "なら": ["if"], "の": ["of"]
};
const PRON = {
  "私": "i", "僕": "i", "俺": "i", "わたし": "i", "ぼく": "i", "おれ": "i", "自分": "i", "あなた": "you", "君": "you", "お前": "you", "彼": "he", "彼女": "she",
  "私たち": "we", "僕たち": "we", "俺たち": "we", "我々": "we", "彼ら": "they", "みんな": "everyon", "皆さん": "everyon", "これ": "this", "この": "this", "それ": "that it", "その": "that it",
  "あれ": "that", "あの": "that", "ここ": "her here", "そこ": "there", "あそこ": "there", "こっち": "here", "何": "what", "なに": "what", "誰": "who", "どこ": "where", "いつ": "when", "なぜ": "why", "なんで": "why",
  "どう": "how", "どうやって": "how", "どれ": "which", "どの": "which", "はい": "yes", "いいえ": "no", "ない": "no not", "ある": "be have", "いる": "be", "する": "do", "そして": "and", "しかし": "but however", "だから": "so", "じゃあ": "so well then", "もし": "if"
};
const HAS_KANJI = /[一-龯々〆]/, KATA = /^[ァ-ヶー・]+$/, JA_WORD = /[ぁ-ゖァ-ヶー一-龯々〆A-Za-z0-9０-９Ａ-Ｚａ-ｚ]/;
const KANJI_NUM = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "百": 100, "千": 1000 };
const EN_NUM = {}; "zero one two three four five six seven eight nine ten eleven twelve".split(" ").forEach((w, i) => { EN_NUM[w] = i; EN_NUM[stem(w)] = i; });
EN_NUM.hundred = EN_NUM.hundr = 100; EN_NUM.thousand = 1000;

function chunkJapanese(text, tokenizer, dict) {
  const raw = tokenizer.tokenize(text), out = [];
  const base = t => (t.basic_form && t.basic_form !== "*" ? t.basic_form : t.surface_form);
  const content = t => /^(名詞|動詞|形容詞|副詞|接頭詞|連体詞|感動詞|接続詞|フィラー)$/.test(t.pos);
  const joiner = t => t.pos === "助動詞" || (t.pos === "助詞" && t.pos_detail_1 === "接続助詞" && /^(て|で|ちゃ|ば|たり)$/.test(t.surface_form)) ||
    (t.pos === "動詞" && /非自立|接尾/.test(t.pos_detail_1));
  let i = 0;
  while (i < raw.length) {
    const t = raw[i];
    if (!JA_WORD.test(t.surface_form)) { out.push({ t: t.surface_form, punct: true }); i++; continue; }
    if (!content(t)) { // particle or stray auxiliary
      let s = t.surface_form, j = i + 1;
      if (t.pos === "助動詞") while (j < raw.length && raw[j].pos === "助動詞") s += raw[j++].surface_form;
      out.push({ t: s, base: base(t), func: true, ruby: [[s]] }); i = j; continue;
    }
    // longest dictionary compound: 気に入る, 作業台, エンダードラゴン
    let end = i + 1, form = base(t);
    for (let k = Math.min(raw.length, i + 6); k > i + 1; k--) {
      const last = raw[k - 1];
      if (!content(last)) continue;
      const part = raw.slice(i, k); if (part.some(x => !JA_WORD.test(x.surface_form))) continue;
      const head = part.slice(0, -1).map(x => x.surface_form).join("");
      const hit = [head + base(last), head + last.surface_form].find(f => dict.has(f) || PRON[f]);
      if (hit) { end = k; form = hit; break; }
    }
    // an unknown katakana run is still one word
    if (end === i + 1 && KATA.test(t.surface_form) && !dict.has(t.surface_form)) while (end < raw.length && KATA.test(raw[end].surface_form)) form += raw[end++].surface_form;
    let last = raw[end - 1], verb = last.pos === "動詞" || last.pos === "形容詞";
    if (last.pos === "名詞" && end < raw.length && base(raw[end]) === "する" && raw[end].pos === "動詞") { verb = true; end++; }
    if (last.pos === "名詞" && last.pos_detail_1 === "数" && end === i + 1) { // 十二, 100
      while (end < raw.length && raw[end].pos_detail_1 === "数") form += raw[end++].surface_form;
    }
    if (verb) while (end < raw.length && joiner(raw[end]) && !/^(です|でしょ|でしょう|だろ|だろう|だ)$/.test(raw[end].surface_form)) end++;
    const part = raw.slice(i, end);
    out.push({
      t: part.map(x => x.surface_form).join(""), base: form, verb,
      reading: toHira(t.surface_form === form || end - i === 1 && form === t.surface_form ? part.map(x => x.reading || "").join("") : ""),
      alt: base(t) !== form ? base(t) : null, ruby: part.flatMap(rubyFor)
    });
    i = end;
  }
  return out;
}

/* [["食","た"],["べる"]] - furigana only above the kanji */
function rubyFor(tok) {
  const s = tok.surface_form, r = tok.reading ? toHira(tok.reading) : "";
  if (!r || !HAS_KANJI.test(s)) return [[s]];
  const runs = s.match(/[一-龯々〆ヶ]+|[^一-龯々〆ヶ]+/g);
  const rx = new RegExp("^" + runs.map(x => HAS_KANJI.test(x) ? "(.+?)" : "(" + toHira(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")").join("") + "$");
  const m = r.match(rx);
  if (!m) return [[s, r]];
  return runs.map((x, i) => HAS_KANJI.test(x) ? [x, m[i + 1]] : [x]);
}

/* ---------- English ---------- */
function tokenizeEnglish(text) {
  return (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*|[^\p{L}\p{N}]+/gu) || []).map(t => {
    if (!/[\p{L}\p{N}]/u.test(t)) return { t, punct: true };
    const s = stem(t); return { t, s, stop: STOP.has(s) };
  });
}

/* ---------- katakana sound-alikes ---------- */
const ROMA = {}; ("アa イi ウu エe オo カka キki クku ケke コko サsa シshi スsu セse ソso タta チchi ツtsu テte トto ナna ニni ヌnu ネne ノno ハha ヒhi フfu ヘhe ホho マma ミmi ムmu メme モmo ヤya ユyu ヨyo ラra リri ルru レre ロro ワwa ヲo ンn " +
  "ガga ギgi グgu ゲge ゴgo ザza ジji ズzu ゼze ゾzo ダda ヂji ヅzu デde ドdo バba ビbi ブbu ベbe ボbo パpa ピpi プpu ペpe ポpo ヴbu ァa ィi ゥu ェe ォo ャa ュu ョo").split(" ").forEach(x => { ROMA[x[0]] = x.slice(1); });
const jaSkeleton = s => [...s.replace(/[ッー・]/g, "")].map(c => ROMA[c] || "").join("").replace(/ch|ts/g, "t").replace(/sh/g, "s").replace(/j|z/g, "s").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");
const enSkeleton = s => s.toLowerCase().replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/th|sh/g, "s").replace(/ch|tch/g, "t").replace(/ck|q/g, "k").replace(/x/g, "ks").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k")
  .replace(/r(?![aeiouy])/g, "").replace(/l/g, "r").replace(/v/g, "b").replace(/[jz]/g, "s").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");
function soundScore(kata, en) {
  if (en.length < 3) return 0;
  return Math.max(soundRatio(kata, en), /ch/i.test(en) ? soundRatio(kata, en.replace(/ch/gi, "k")) : 0);
}
function soundRatio(kata, en) {
  const a = jaSkeleton(kata), b = enSkeleton(en);
  if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return 0;
  const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]);
  const r = 2 * d[a.length][b.length] / (a.length + b.length);
  return r >= 0.8 ? 0.75 * r : 0;
}

/* ---------- scoring ---------- */
function numberOf(s) {
  s = s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (/^\d+$/.test(s)) return +s;
  if (!/^[一二三四五六七八九十百千]+$/.test(s)) return null;
  let total = 0, cur = 0;
  for (const c of s) { const n = KANJI_NUM[c]; if (n >= 10) { total += (cur || 1) * n; cur = 0; } else cur = n; }
  return total + cur;
}

function candidates(ja, en, dict, assoc) {
  const out = [], idx = new Map(), words = [];
  en.forEach((w, i) => { if (!w.punct) { push(idx, w.s, i); words.push(i); } });
  const nJa = ja.length, nEn = en.length;
  ja.forEach((c, j) => {
    if (c.punct) return;
    const near = e => 0.08 * (1 - Math.abs(j / nJa - e / nEn));
    const best = new Map();
    const add = (es, score) => { const k = es.join(); if (!best.has(k) || best.get(k).score < score) best.set(k, { j, es, score }); };
    if (c.func) {
      for (const w of FUNC[c.base] || FUNC[c.t] || []) for (const e of idx.get(w) || []) add([e], 0.36 + near(e));
      for (const m of best.values()) out.push(m); return;
    }
    for (const w of (PRON[c.base] || PRON[c.t] || "").split(" ")) if (w) for (const e of idx.get(w) || []) add([e], 0.85 + near(e));
    const n = numberOf(c.base) ?? numberOf(c.t);
    if (n !== null) for (const e of words) if (EN_NUM[en[e].s] === n || EN_NUM[en[e].t.toLowerCase()] === n || en[e].t === String(n)) add([e], 1.1 + near(e));
    if (/^[A-Za-zＡ-Ｚａ-ｚ]+$/.test(c.t)) for (const e of idx.get(stem(c.t.normalize("NFKC"))) || []) add([e], 1.2 + near(e));

    const forms = [[c.base, c.reading, 1]]; if (c.alt) forms.push([c.alt, "", 0.75]);
    for (const [form, reading, w] of forms) dict.lookup(form, reading).forEach((entry, rank) => {
      for (const g of entry.glosses) {
        const b = w * (1 - Math.min(0.4, 0.06 * g.si) - 0.07 * rank);
        const need = g.content.length ? g.content : g.words;
        const weak = g.content.length ? 1 : 0.6;
        if (need.length === 1) { for (const e of idx.get(need[0]) || []) add([e], b * weak * (g.words.length > 2 ? 0.85 : 1) + near(e)); continue; }
        for (const e0 of idx.get(need[0]) || []) {
          const es = [e0];
          for (const x of need.slice(1)) { const e = (idx.get(x) || []).find(k => Math.abs(k - e0) <= 2 * need.length + 2 && !es.includes(k)); if (e !== undefined) es.push(e); }
          if (es.length === need.length) add(es.sort((p, q) => p - q), b * weak * 1.12 + near(e0));
        }
        if (g.content.length) for (const x of need) for (const e of idx.get(x) || []) add([e], b * 0.8 / need.length + near(e));
      }
    });
    if (KATA.test(c.base)) for (const e of words) { const s = soundScore(c.base, en[e].t); if (s) add([e], s + near(e)); }
    if (assoc) for (const e of words) { const s = assoc(c, en[e]); if (s) add([e], s + near(e)); }
    for (const m of best.values()) if (m.score >= 0.36) out.push(m);
  });
  return out;
}

function match(ja, en, cands) {
  const usedJ = new Set(), usedE = new Set(), links = [];
  cands.sort((a, b) => b.score - a.score);
  for (const m of cands) {
    if (usedJ.has(m.j) || m.es.some(e => usedE.has(e))) continue;
    usedJ.add(m.j); m.es.forEach(e => usedE.add(e)); links.push({ j: m.j, es: m.es.slice(), score: m.score });
  }
  return { links, usedJ, usedE };
}

function alignCue(ja, en, dict, assoc) {
  const { links, usedJ, usedE } = match(ja, en, candidates(ja, en, dict, assoc));
  // exactly one real word left on each side: they almost always belong together
  const leftJ = ja.map((c, i) => i).filter(i => !ja[i].punct && !ja[i].func && !usedJ.has(i));
  const leftE = en.map((c, i) => i).filter(i => !en[i].punct && !en[i].stop && !usedE.has(i));
  if (leftJ.length === 1 && leftE.length === 1 && links.length) { links.push({ j: leftJ[0], es: [leftE[0]], score: 0.3 }); usedE.add(leftE[0]); }
  // 食べなかった = "didn't eat": give the verb its helper words
  for (const l of links) if (ja[l.j].verb) {
    let e = Math.min(...l.es) - 1;
    while (e >= 0) {
      if (en[e].punct) { if (/^\s+$/.test(en[e].t)) { e--; continue; } break; }
      const plain = !/['’](m|re|ll|ve|s|d)$/i.test(en[e].t);
      if (!AUX.has(en[e].s) || usedE.has(e) || !plain) break;
      l.es.push(e); usedE.add(e); e--;
    }
  }
  links.sort((a, b) => a.j - b.j);
  return links.map(l => ({ ja: l.j, en: l.es.sort((a, b) => a - b) }));
}

/* Learn names and jargon from the video itself: words left over by the
 * dictionary that keep turning up in the same lines get paired (Dice score). */
function learnPairs(cues, dict) {
  const pair = new Map(), cj = new Map(), ce = new Map();
  const inc = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  const seen = new Set(), partners = new Map();
  for (const { ja, en } of cues) {
    const line = ja.map(c => c.t).join("") + "\t" + en.map(c => c.t).join("").toLowerCase();
    if (seen.has(line)) continue; seen.add(line); // a repeated catchphrase proves nothing new
    const { usedJ, usedE } = match(ja, en, candidates(ja, en, dict, null));
    const js = new Set(ja.filter((c, i) => !c.punct && !c.func && !usedJ.has(i)).map(c => c.base));
    const es = new Set(en.filter((c, i) => !c.punct && !c.stop && !usedE.has(i)).map(c => c.s));
    js.forEach(j => inc(cj, j)); es.forEach(e => inc(ce, e));
    js.forEach(j => es.forEach(e => inc(pair, j + "\t" + e)));
  }
  for (const [k, n] of pair) if (n > 1) { const [j, e] = k.split("\t"); push(partners, "j" + j, n); push(partners, "e" + e, n); }
  const clear = (k, n) => partners.get(k).filter(x => x >= n).length === 1; // no rival seen just as often
  return (c, w) => {
    if (w.stop) return 0;
    const n = pair.get(c.base + "\t" + w.s) || 0; if (n < 2 || !clear("j" + c.base, n) || !clear("e" + w.s, n)) return 0;
    const dice = 2 * n / (cj.get(c.base) + ce.get(w.s));
    return dice >= 0.5 ? 0.3 + 0.4 * dice : 0;
  };
}

function define(chunk, dict) {
  if (chunk.punct || chunk.func) return null;
  const e = dict.lookup(chunk.base, chunk.reading)[0] || (chunk.alt && dict.lookup(chunk.alt, "")[0]);
  if (!e) return null;
  return { w: chunk.base, r: e.r.split("|")[0], g: e.senses.split("/").slice(0, 3).map(s => s.split(";").slice(0, 3).join(", ")) };
}

const api = { Dictionary, chunkJapanese, tokenizeEnglish, alignCue, learnPairs, define, stem, soundScore, toHira };
if (typeof module !== "undefined") module.exports = api; else root.NijiAlign = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
