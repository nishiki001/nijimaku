// [MODEL_DIR=...] MT_DIR=... node test/topic-check.js   Does knowing the topic give better words?
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib"), ext = path.join(__dirname, "../extension/"), N = require(ext + "lib/translate.js"), T = require(ext + "lib/topics.js"), M = require(ext + "lib/model.js");
(async () => {
  const { d, tok, A } = await require("./align-check.js")(), ai = process.env.MODEL_DIR && await require("./ai.js")(process.env.MODEL_DIR);
  globalThis.self = globalThis; globalThis.importScripts = () => {}; globalThis.location = { href: "" };
  const v = ext + "vendor/bergamot/bergamot-translator-worker", e = await N.engine(fs.readFileSync(v + ".wasm"), () => vm.runInThisContext(fs.readFileSync(v + ".js", "utf8")));
  const run = e.model(N.FILES["en-ja"].map(([r, f]) => [r, zlib.gunzipSync(fs.readFileSync(path.join(process.env.MT_DIR, f)))]));
  const align = async (ja, en) => { const chunks = A.chunkJapanese(ja, tok, d), words = A.tokenizeEnglish(en); const near = ai && M.scorer(chunks, words, await ai(chunks), await ai(words)); return { chunks, words, links: A.alignCue(chunks, words, d, near) }; };
  const good = (t, [, yes, no]) => yes.test(t) && !(no && no.test(t));
  for (const set of ["tune", "held", "fresh"]) {
    let a = 0, b = 0, n = 0, topics = 0; const vids = require("./topic-videos.js")[set];
    for (const vid of vids) {
      const src = vid.lines.map(l => l[0]), found = T.detect(vid, src.join("\n")), p = T.plan(found, ""); if ((found[0] || null) === vid.topic) topics++; else console.log("  topic of", vid.title, "=", found);
      const plain = N.lines(run, src, "en", "ja"), smart = N.lines(run, src, "en", "ja", t => T.before(p, t, "en"));
      for (let i = 0; i < src.length; i++) {
        n++; if (good(plain[i], vid.lines[i])) a++;
        const out = await T.after(p, src[i], smart[i], "ja", align); if (good(out, vid.lines[i])) b++; else console.log("  ✗", src[i], "=>", out, "  (before:", plain[i] + ")");
      }
    }
    console.log(`${set}: right word without topic ${a}/${n}, with topic ${b}/${n}; topic found ${topics}/${vids.length}`);
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
