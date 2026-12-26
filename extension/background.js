/* Holds the dictionary (loaded once, on first use) and matches words. */
"use strict";
const text = p => fetch(browser.runtime.getURL(p)).then(r => r.text());
let engine = null;
function start() {
  if (!engine) {
    engine = (async () => {
      const dict = new NijiAlign.Dictionary();
      const [extra, main, tok] = await Promise.all([text("data/extra.tsv"), text("data/jmdict.tsv"),
        new Promise((ok, no) => kuromoji.builder({ dicPath: "/vendor/kuromoji-dict" }).build((e, t) => (e ? no(e) : ok(t))))]);
      dict.load(extra, true); dict.load(main);
      return { dict, tok };
    })();
    engine.catch(() => { engine = null; });
  }
  return engine;
}

/* ---------- optional AI model: downloaded once, kept in IndexedDB ---------- */
const ai = { state: "off", progress: 0, error: "", run: null };
const db = () => new Promise((ok, no) => { const r = indexedDB.open("nijimaku", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const dbGet = async k => { const d = await db(); return new Promise((ok, no) => { const r = d.transaction("files").objectStore("files").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
const dbPut = async (k, v) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("files", "readwrite"); t.objectStore("files").put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); };
async function modelFile([name, size, sha]) {
  const saved = await dbGet(sha).catch(() => null); if (saved) return saved;
  ai.state = "downloading";
  const r = await fetch(NijiModel.MODEL.base + name, { credentials: "omit" }); if (!r.ok) throw new Error("download error " + r.status);
  const buf = new Uint8Array(size), rd = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > size) throw new Error("unexpected file size"); buf.set(value, n); n += value.length; if (size > 1e7) ai.progress = Math.round(100 * n / size); }
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(x => x.toString(16).padStart(2, "0")).join("");
  if (hash !== sha) throw new Error("download was damaged");
  await dbPut(sha, buf).catch(() => {}); // full disk: still works for this session
  return buf;
}
let retryAt = 0;
async function startAI() {
  if (ai.state !== "off" && !(ai.state === "error" && Date.now() > retryAt)) return;
  ai.state = "loading"; ai.error = "";
  try {
    const [tokFile, onnx] = NijiModel.MODEL.files;
    const wp = NijiModel.wordPiece(JSON.parse(new TextDecoder().decode(await modelFile(tokFile))).model.vocab), bytes = await modelFile(onnx);
    ai.state = "loading"; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = browser.runtime.getURL("vendor/onnxruntime/");
    const net = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    const run = async ids => {
      const t = f => new ort.Tensor("int64", BigInt64Array.from(ids, f), [1, ids.length]);
      const h = (await net.run({ input_ids: t(x => BigInt(x)), attention_mask: t(() => 1n) })).last_hidden_state;
      return [h.data, h.dims[2]];
    };
    ai.run = tokens => NijiModel.embed(tokens, wp.encode, wp.special, run); ai.state = "ready";
  } catch (e) { console.warn("Nijimaku model:", e); ai.state = "error"; ai.error = String(e.message || e); retryAt = Date.now() + 5 * 60000; }
}

let lastJob = 0; const jobs = new Map(); // recent videos, so better matches can be worked out near the playhead
async function refine({ job: id, rows }) {
  startAI(); const j = jobs.get(id);
  if (!j || ai.state !== "ready") return { state: j ? ai.state : "gone" };
  const { dict } = await start(), out = [];
  for (const i of rows) {
    const { ja, en } = j.rows[i]; let links = null;
    if (ja.length && en.length) {
      const near = NijiModel.scorer(ja, en, await ai.run(ja), await ai.run(en));
      links = NijiAlign.alignCue(ja, en, dict, (c, w) => Math.max(j.learned(c, w), near(c, w)));
    }
    out.push([i, links]);
  }
  return { state: "ready", rows: out };
}

browser.runtime.onMessage.addListener(msg => {
  if (msg.type === "refine") return refine(msg);
  if (msg.type === "ai-status") return Promise.resolve({ state: ai.state, progress: ai.progress, error: ai.error });
  if (msg.type !== "align") return undefined;
  return (async () => {
    const { dict, tok } = await start(), A = NijiAlign, breathe = () => new Promise(r => setTimeout(r, 0));
    const rows = [];
    for (let i = 0; i < msg.cues.length; i++) {
      const c = msg.cues[i];
      rows.push({ ja: c.ja ? A.chunkJapanese(c.ja, tok, dict) : [], en: c.en ? A.tokenizeEnglish(c.en) : [] });
      if (i % 40 === 39) await breathe();
    }
    const learned = A.learnPairs(rows, dict), out = [];
    for (let i = 0; i < rows.length; i++) {
      const { ja, en } = rows[i];
      const J = ja.map(k => (k.punct ? { t: k.t, punct: true } : { t: k.t, ruby: k.ruby, d: A.define(k, dict) || undefined }));
      const E = en.map(k => (k.punct ? { t: k.t, punct: true } : { t: k.t }));
      A.alignCue(ja, en, dict, learned).forEach((l, g) => { J[l.ja].g = g; l.en.forEach(e => { E[e].g = g; }); });
      out.push({ ja: J, en: E });
      if (i % 40 === 39) await breathe();
    }
    jobs.set(++lastJob, { rows, learned }); while (jobs.size > 4) jobs.delete(jobs.keys().next().value);
    return { job: lastJob, rows: out };
  })();
});
