// MT_DIR=... node test/translate-check.js   Runs the built-in translator in Node. MT_DIR mirrors the paths in lib/translate.js.
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib"), assert = require("assert"), N = require("../extension/lib/translate.js"), T = require("../extension/lib/topics.js");
const v = path.join(__dirname, "../extension/vendor/bergamot/bergamot-translator-worker");
(async () => {
  globalThis.self = globalThis; globalThis.importScripts = () => {}; globalThis.location = { href: "" };
  const e = await N.engine(fs.readFileSync(v + ".wasm"), () => vm.runInThisContext(fs.readFileSync(v + ".js", "utf8")));
  const run = p => e.model(N.FILES[p].map(([role, f]) => [role, zlib.gunzipSync(fs.readFileSync(path.join(process.env.MT_DIR, f)))]));
  const show = (a, b) => a.forEach((x, i) => console.log(x + "\n    " + b[i]));
  const plan = T.plan(["game"], "");
  let l = ["hey guys what's up welcome back to another minecraft video", "um oh my god there's a creeper right behind me", "put the hopper under the chest", "make sure to leave a like and subscribe", "we went to the nether and i died", "[Music]", "this mob farm is really good"];
  let r = N.lines(run("en-ja"), l, "en", "ja", t => T.before(plan, t, "en")); show(l, r);
  assert(/クリーパー/.test(r[1]) && /ホッパー/.test(r[2]) && /いいね/.test(r[3]) && /ネザー/.test(r[4]) && r[5] === "[音楽]" && /モンスター/.test(r[6]));
  l = ["えーっと今日は巨大な城を建築していきます", "ずっと欲しかったアイテムがやっと手に入った", "ツルハシが壊れた", "[音楽]"]; r = N.lines(run("ja-en"), l, "ja", "en", t => T.before(plan, t, "ja")); show(l, r);
  assert(/castle/.test(r[0]) && /finally/.test(r[1]) && r[3] === "[Music]"); console.log("translator ok"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
