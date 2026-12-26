/* Uses a small multilingual AI model (distiluse, 135 MB, runs in the browser)
 * to judge which words mean the same in their sentence. */
(function (root) {
"use strict";
const MODEL = {
  base: "https://huggingface.co/Xenova/distiluse-base-multilingual-cased-v2/resolve/cad454171d918d9873a2701ba245054b6c1760dd/",
  files: [ // pinned version, checked against these SHA-256 sums after download
    ["tokenizer.json", 2919362, "bf1b59b7b11c95f194f51708d918eea378e09d05f84c0e1656dc5180e8117088"],
    ["onnx/model_quantized.onnx", 135317281, "1724c10ba3b33b58afb6ce73bbf3e0528921bd4d4e1bf5a569b6d73f234e72bf"]
  ]
};
const SHARP = 0.07, MIN = 0.3, MIN_STOP = 0.7, WEIGHT = 0.9;

/* BERT word pieces (cased): split at punctuation and kanji, then longest match first. */
function wordPiece(vocab) {
  const get = x => (Object.prototype.hasOwnProperty.call(vocab, x) ? vocab[x] : undefined);
  const encode = text => {
    const out = [], clean = text.replace(/[\u0000-\u0008\u000e-\u001f\u007f\ufffd\p{Cf}]/gu, "").replace(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2fa1f}]|[!-/:-@[-`{-~]|\p{P}/gu, " $& ");
    for (const w of clean.split(/\s+/)) {
      if (!w) continue;
      const c = [...w], ids = []; let i = 0;
      while (i < c.length) {
        let j = c.length, id;
        for (; j > i; j--) if ((id = get((i ? "##" : "") + c.slice(i, j).join(""))) !== undefined) break;
        if (id === undefined) break;
        ids.push(id); i = j;
      }
      if (i < c.length || c.length > 100) out.push(vocab["[UNK]"]); else out.push(...ids);
    }
    return out;
  };
  return { encode, special: [vocab["[CLS]"], vocab["[SEP]"]] };
}

/* One unit vector per word: the average of its pieces. run(ids) -> [flat hidden states, width] */
async function embed(tokens, encode, special, run) {
  const ids = [special[0]], at = [];
  for (const k of tokens) {
    const e = k.t.trim() ? encode(k.t.trim()) : [];
    at.push(k.punct || !e.length ? null : [ids.length, ids.length + e.length]); ids.push(...e);
  }
  if (ids.length > 500) return tokens.map(() => null);
  ids.push(special[1]);
  const [h, D] = await run(ids);
  return at.map(r => {
    if (!r) return null;
    const v = new Float32Array(D);
    for (let i = r[0]; i < r[1]; i++) for (let k = 0; k < D; k++) v[k] += h[i * D + k];
    const z = Math.hypot(...v) || 1; return v.map(x => x / z);
  });
}
function soft(row) {
  const m = Math.max(...row), e = row.map(x => (x === -Infinity ? 0 : Math.exp((x - m) / SHARP))), s = e.reduce((a, b) => a + b, 0) || 1;
  return e.map(x => x / s);
}
/* A pair scores high only when each word is the other's clear favourite. */
function scorer(ja, en, a, b) {
  const sim = a.map(x => b.map(y => { if (!x || !y) return -Infinity; let s = 0; for (let k = 0; k < x.length; k++) s += x[k] * y[k]; return s; }));
  const R = sim.map(soft), C = en.map((_, e) => soft(sim.map(r => r[e])));
  return (c, w) => { const j = ja.indexOf(c), e = en.indexOf(w), p = Math.sqrt(R[j][e] * C[e][j]); return p >= (w.stop ? MIN_STOP : MIN) ? WEIGHT * p : 0; };
}
const api = { MODEL, wordPiece, embed, scorer };
if (typeof module !== "undefined") module.exports = api; else root.NijiModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
