/* Own thread, so translating never makes the subtitles stutter. */
"use strict";
importScripts("lib/translate.js");
let engine = null; const models = {};
onmessage = async ({ data: m }) => {
  try {
    if (m.type === "load") {
      engine = engine || fetch("vendor/bergamot/bergamot-translator-worker.wasm").then(r => r.arrayBuffer()).then(w => NijiTranslate.engine(w, () => importScripts("vendor/bergamot/bergamot-translator-worker.js")));
      models[m.pair] = (await engine).model(m.parts); postMessage({ id: m.id });
    } else { const [from, to] = m.pair.split("-"); postMessage({ id: m.id, texts: NijiTranslate.lines(models[m.pair], m.texts, from, to, m.game) }); }
  } catch (e) { postMessage({ id: m.id, error: String(e.message || e) }); }
};
