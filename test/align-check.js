// [MODEL_DIR=...] node test/align-check.js [sentence file]   Prints accuracy of the word matcher.
const fs = require("fs"), path = require("path"), ext = path.join(__dirname, "../extension");
const A = require(ext + "/lib/align.js");
module.exports = async () => {
  const d = new A.Dictionary(); d.load(fs.readFileSync(ext + "/data/extra.tsv", "utf8"), true); d.load(fs.readFileSync(ext + "/data/jmdict.tsv", "utf8"));
  const NodeLoader = require(process.env.KUROMOJI_NODE || "kuromoji");
  const tok = await new Promise((ok, no) => NodeLoader.builder({ dicPath: ext + "/vendor/kuromoji-dict" }).build((e, t) => e ? no(e) : ok(t)));
  return { d, tok, A };
};
if (require.main === module) module.exports().then(async ({ d, tok, A }) => {
  const ai = process.env.MODEL_DIR ? await require("./ai.js")(process.env.MODEL_DIR) : null, M = require(ext + "/lib/model.js");
  let hit = 0, want = 0, bad = 0;
  for (const [j, e, exp] of require(path.resolve(process.argv[2] || path.join(__dirname, "sentences.js")))) {
    const ja = A.chunkJapanese(j, tok, d), en = A.tokenizeEnglish(e), links = A.alignCue(ja, en, d, ai && M.scorer(ja, en, await ai(ja), await ai(en)));
    const got = links.map(l => [ja[l.ja].t, l.en.map(i => en[i].t)]);
    const miss = [];
    for (const pair of exp.split(", ")) {
      const [w, x] = pair.split("="), xs = x.split(" "); want++;
      const g = got.find(q => q[0].includes(w) || w.includes(q[0]) && q[0].length > 1 || q[0] === w);
      if (g && xs.some(y => g[1].includes(y))) hit++; else { miss.push(pair); if (g) bad++; }
    }
    console.log((miss.length ? "✗ " : "✓ ") + got.map(g => g[0] + "=" + g[1].join(" ")).join("  ") + (miss.length ? "   MISSED " + miss.join(", ") : ""));
  }
  console.log(`\n${hit}/${want} expected matches found; ${bad} of the misses were linked to a wrong word`);
});
