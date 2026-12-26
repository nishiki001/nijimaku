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
async function modelFile([name, size, sha], base, ai) {
  const saved = await dbGet(sha).catch(() => null); if (saved) return saved;
  ai.state = "downloading";
  const r = await fetch(base + name, { credentials: "omit" }); if (!r.ok) throw new Error("download error " + r.status);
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
    const wp = NijiModel.wordPiece(JSON.parse(new TextDecoder().decode(await modelFile(tokFile, NijiModel.MODEL.base, ai))).model.vocab), bytes = await modelFile(onnx, NijiModel.MODEL.base, ai);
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

/* ---------- built-in translator, one direction at a time as needed ---------- */
const mt = {}; let worker = null, calls = 0; const pending = new Map();
function ask(m, transfer) {
  if (!worker) {
    worker = new Worker("translate-worker.js");
    worker.onmessage = ({ data: d }) => { const [ok, no] = pending.get(d.id); pending.delete(d.id); d.error ? no(new Error(d.error)) : ok(d.texts); };
    worker.onerror = e => { for (const [, no] of pending.values()) no(new Error(e.message || "translator failed")); pending.clear(); };
  }
  return new Promise((ok, no) => { const id = ++calls; pending.set(id, [ok, no]); worker.postMessage({ ...m, id }, transfer || []); });
}
const gunzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
async function startMT(pair) {
  const s = mt[pair] || (mt[pair] = { state: "off", progress: 0, error: "", retryAt: 0 });
  if (s.state !== "off" && !(s.state === "error" && Date.now() > s.retryAt)) return s;
  s.state = "loading"; s.error = "";
  (async () => {
    const parts = []; for (const [role, ...file] of NijiTranslate.FILES[pair]) parts.push([role, await gunzip(await modelFile(file, NijiTranslate.BASE, s))]);
    s.state = "loading"; await ask({ type: "load", pair, parts }, parts.map(p => p[1].buffer)); s.state = "ready";
  })().catch(e => { console.warn("Nijimaku translator:", e); s.state = "error"; s.error = String(e.message || e); s.retryAt = Date.now() + 60000; });
  return s;
}
async function translate({ job: id, rows }) {
  const j = jobs.get(id); if (!j) return { state: "gone" };
  const s = await startMT(j.from + "-" + j.to); if (s.state !== "ready") return { state: s.state, error: s.error };
  const { dict, tok } = await start(), out = [], T = NijiTopics, source = rows.map(i => j.rows[i][j.from].map(k => k.t).join(""));
  const texts = await ask({ type: "translate", pair: j.from + "-" + j.to, texts: source.map(t => T.before(j.plan, t, j.from)) });
  const align = async (jt, et) => {
    const chunks = NijiAlign.chunkJapanese(jt, tok, dict), words = NijiAlign.tokenizeEnglish(et), near = j.ai && ai.state === "ready" ? NijiModel.scorer(chunks, words, await ai.run(chunks), await ai.run(words)) : null;
    return { chunks, words, links: NijiAlign.alignCue(chunks, words, dict, near) };
  };
  for (let n = 0; n < texts.length; n++) if (texts[n]) texts[n] = await T.after(j.plan, source[n], texts[n], j.to, align);
  for (let n = 0; n < rows.length; n++) {
    const r = j.rows[rows[n]]; r[j.to] = !texts[n] ? [] : j.to === "ja" ? NijiAlign.chunkJapanese(texts[n], tok, dict) : NijiAlign.tokenizeEnglish(texts[n]);
    let near = null; if (j.ai && ai.state === "ready" && texts[n]) near = NijiModel.scorer(r.ja, r.en, await ai.run(r.ja), await ai.run(r.en));
    out.push({ i: rows[n], ai: !!near, ...pack(r, NijiAlign.alignCue(r.ja, r.en, dict, near), dict) });
  }
  return { state: "ready", rows: out };
}
/* what the page needs to draw a line; g numbers the matched groups */
function pack({ ja, en }, links, dict) {
  const J = ja.map(k => (k.punct ? { t: k.t, punct: true } : { t: k.t, ruby: k.ruby, d: NijiAlign.define(k, dict) || undefined })), E = en.map(k => (k.punct ? { t: k.t, punct: true } : { t: k.t }));
  links.forEach((l, g) => { J[l.ja].g = g; l.en.forEach(e => { E[e].g = g; }); });
  return { ja: J, en: E };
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
  if (msg.type === "translate") return translate(msg);
  if (msg.type === "ai-status") return Promise.resolve({ state: ai.state, progress: ai.progress, error: ai.error, topics: jobs.has(lastJob) ? NijiTopics.names(jobs.get(lastJob).plan.topics) : null, mt: Object.values(mt).map(s => ({ state: s.state, progress: s.progress, error: s.error })) });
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
      out.push(pack(rows[i], A.alignCue(rows[i].ja, rows[i].en, dict, learned), dict));
      if (i % 40 === 39) await breathe();
    }
    if (msg.from && msg.ai) startAI();
    const topics = NijiTopics.detect(msg.meta, msg.cues.map(c => (msg.from ? c[msg.from] : c.ja || c.en) || "").join("\n"));
    jobs.set(++lastJob, { rows, learned, from: msg.from, to: msg.to, ai: msg.ai, plan: NijiTopics.plan(topics, msg.words) }); while (jobs.size > 4) jobs.delete(jobs.keys().next().value);
    return { job: lastJob, rows: out, topics };
  })();
});
