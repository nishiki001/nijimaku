// node test/learn-check.js   Checks the "learn from the video" step.
const load = require("./align-check.js"), assert = require("assert");
load().then(({ d, tok, A }) => {
  const rows = l => l.map(([j, e]) => ({ ja: A.chunkJapanese(j, tok, d), en: A.tokenizeEnglish(e) }));
  const find = (r, f, j, e) => f(r.ja.find(c => c.t === j), r.en.find(c => c.t === e));
  const same = rows([["景色が最高ですね", "The view is amazing"], ["景色が最高ですね", "The view is amazing"]]);
  assert.equal(find(same[0], A.learnPairs(same, d), "景色", "amazing"), 0);
  const name = rows([["ゴンベが来た", "Bartholomew came"], ["ゴンベは強い", "Bartholomew is strong"], ["ゴンベと木を切る", "Cut the tree with Bartholomew"]]);
  assert(find(name[0], A.learnPairs(name, d), "ゴンベ", "Bartholomew") > 0.6);
  console.log("ok");
});
