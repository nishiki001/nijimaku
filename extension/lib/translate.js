/* Built-in translator: Mozilla's Firefox translation models on the Bergamot engine.
 * Runs entirely on this computer. Shared by the worker and the tests. */
(function (root) {
"use strict";
const BASE = "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/";
const EN_JA = "en-ja/llmaat_finetune10M_qe8_f2_ApiGGQIwTKuF9i_k3n9Q2Q/exported/", JA_EN = "ja-en/cjk_retrain_base-memory_NLRJLD_pQFyrvgKtbie2nA/exported/";
/* [role, path, size, SHA-256] of the gzipped files; anything that doesn't match is refused */
const FILES = {
  "en-ja": [
    ["model", EN_JA + "model.enja.intgemm.alphas.bin.gz", 33052218, "99fc8fc120189930beadacb2eef4b049d0794ac6132d1266340e457c95730368"],
    ["lex", EN_JA + "lex.50.50.enja.s2t.bin.gz", 2341409, "7966382f7a9ba15993c67721526921d8901caa0f8add56eff04e4bb327d57c11"],
    ["vocab", EN_JA + "srcvocab.enja.spm.gz", 404352, "12d8ffc83fc0bb61494d95701f6a298bbad5c999a043d4a48a1c1bd61e092167"],
    ["vocab", EN_JA + "trgvocab.enja.spm.gz", 431278, "be7fec234b5fc94616276ee6cca69f3a8cbfa6762fdf278dfc6b11eaf669cc48"]
  ],
  "ja-en": [
    ["model", JA_EN + "model.jaen.intgemm.alphas.bin.gz", 32577435, "ae56ffbb5556d8e4240b2f208a7c7a2449a4b627ac9d673981ed29eaadaab79d"],
    ["lex", JA_EN + "lex.50.50.jaen.s2t.bin.gz", 4819610, "438152f5ccd982edb43e88ef51305e3ae7c7b66ee5c20a8fa425e9f1822f9b9b"],
    ["vocab", JA_EN + "vocab.jaen.spm.gz", 746616, "12d693f5055525d5cc1e133c8c1b8ed787c77b9bb797400d9a14382ac69c1236"]
  ]
};

/* Auto-captions are lower case, unpunctuated and full of "um"; the models expect tidy sentences. */
const NAMES = /\b(minecraft|creepers?|endermans?|endermen|skeletons?|nether|netherite|redstone|obsidian|elytra|hoppers?|enchantment|steve|alex|herobrine|withers?|blazes?|ghasts?|piglins?|ender dragon|ender pearls?|crafting table|pickaxes?|youtube|japan|japanese|english)\b/gi;
const GAME_WORDS = [[/\bmob farms?\b/gi, "monster farm"], [/\bmobs\b/gi, "monsters"], [/\bmob\b/gi, "monster"], [/\bchests\b/gi, "treasure chests"], [/\bchest\b/gi, "treasure chest"], [/\bdespawn(s|ed|ing)?\b/gi, (_, e) => ({ s: "disappears", ed: "disappeared", ing: "disappearing" })[e] || "disappear"],
  [/\b(leave|drop|hit|smash) (a |the |that )?like( button)?\b/gi, "press the like button"], [/\bsubscribe\b(?! to)/gi, "subscribe to the channel"]];
const GAME = /minecraft|creeper|redstone|nether\b|villager|ender|マイクラ|マインクラフト|クリーパー|レッドストーン|ネザー|村人/gi;
const SOUNDS = { music: "音楽", applause: "拍手", laughter: "笑い", "音楽": "Music", "拍手": "Applause", "笑い": "Laughter", "笑": "Laughter" };
const isGame = text => (text.match(GAME) || []).length >= 3;
function tidy(text, lang, game) {
  let t = text.replace(/\s+/g, " ").trim();
  if (lang === "ja") {
    t = t.replace(/(えーっと|えっと|えーと|あのー|えー(?=[、\s]))[、\s]*/g, "").replace(/ツルハシ/g, "つるはし");
    return t && !/[。！？!?」]$/.test(t) ? t + "。" : t;
  }
  t = t.replace(/\b(um+|uh+|erm)\b,?\s*/gi, "").replace(/\bi\b/g, "I").trim();
  if (game) { for (const [a, b] of GAME_WORDS) t = t.replace(a, b); t = t.replace(NAMES, w => w.replace(/\b[a-z]/g, c => c.toUpperCase())); }
  if (!t) return t;
  t = t[0].toUpperCase() + t.slice(1);
  return /[.!?…"]$/.test(t) ? t : t + ".";
}
const sound = text => { const m = text.trim().match(/^[\[(［（](.+?)[\])］）]$/); return m ? (SOUNDS[m[1].toLowerCase()] ? "[" + SOUNDS[m[1].toLowerCase()] + "]" : "") : null; };
const finish = (text, lang) => { const t = text.trim(); return lang === "en" ? t.replace(/^[a-z]/, c => c.toUpperCase()).replace(/\bi\b/g, "I") : t.replace(/。$/, ""); };

/* loadGlue() must run the Bergamot script with the global Module it is given. */
function engine(wasm, loadGlue) {
  const link = { int8_prepare_a: "int8PrepareAFallback", int8_prepare_b: "int8PrepareBFallback", int8_prepare_b_from_transposed: "int8PrepareBFromTransposedFallback", int8_prepare_b_from_quantized_transposed: "int8PrepareBFromQuantizedTransposedFallback",
    int8_prepare_bias: "int8PrepareBiasFallback", int8_multiply_and_add_bias: "int8MultiplyAndAddBiasFallback", int8_select_columns_of_b: "int8SelectColumnsOfBFallback" };
  return new Promise((ok, no) => {
    const M = root.Module = {
      onAbort: e => no(new Error("translator stopped: " + e)),
      instantiateWasm(info, accept) {
        WebAssembly.instantiate(wasm, { ...info, wasm_gemm: Object.fromEntries(Object.entries(link).map(([k, v]) => [k, (...a) => M.asm[v](...a)])) }).then(r => accept(r.instance), no); return {};
      },
      onRuntimeInitialized() {
        const service = new M.BlockingService({ cacheSize: 0 }), mem = (b, align) => { const m = new M.AlignedMemory(b.length, align); m.getByteArrayView().set(b); return m; };
        const config = ["beam-size: 1", "normalize: 1.0", "word-penalty: 0", "max-length-break: 128", "mini-batch-words: 1024", "workspace: 128", "max-length-factor: 2.0", "skip-cost: true", "cpu-threads: 0", "quiet: true", "quiet-translation: true", "gemm-precision: int8shiftAlphaAll", "alignment: soft", ""].join("\n");
        ok({
          model(parts) {
            const v = new M.AlignedMemoryList(); parts.filter(p => p[0] === "vocab").forEach(p => v.push_back(mem(p[1], 64)));
            const get = r => parts.find(p => p[0] === r)[1], m = new M.TranslationModel(config, mem(get("model"), 256), mem(get("lex"), 64), v, null);
            return texts => {
              const i = new M.VectorString(), o = new M.VectorResponseOptions(); texts.forEach(t => { i.push_back(t); o.push_back({ alignment: false, html: false, qualityScores: false }); });
              const r = service.translate(m, i, o), out = texts.map((_, k) => r.get(k).getTranslatedText()); i.delete(); o.delete(); r.delete(); return out;
            };
          }
        });
      }
    };
    loadGlue();
  });
}
/* Translate caption lines; sound notes like [Music] are looked up instead. */
function lines(run, texts, from, to, game) {
  const out = texts.map(sound), todo = texts.map((t, i) => [i, out[i] === null ? tidy(t, from, game) : ""]).filter(x => x[1]);
  if (todo.length) run(todo.map(x => x[1])).forEach((t, k) => { out[todo[k][0]] = finish(t, to); });
  return out.map(t => t || "");
}
const api = { BASE, FILES, isGame, tidy, engine, lines };
if (typeof module !== "undefined") module.exports = api; else root.NijiTranslate = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
