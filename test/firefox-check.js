// End-to-end check in real Firefox against a stand-in for YouTube's page and caption format.
// FIREFOX=... GECKODRIVER=... OUT=dir node test/firefox-check.js   (needs selenium-webdriver, zip)
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), { execSync } = require("child_process");
const { Builder, By } = require("selenium-webdriver"), ff = require("selenium-webdriver/firefox");
const ext = path.join(__dirname, "../extension"), out = process.env.OUT || os.tmpdir();
const line = (start, dur, words, step) => ({ tStartMs: start, dDurationMs: dur, segs: words.map((w, i) => ({ utf8: w, ...(i ? { tOffsetMs: i * step } : {}) })) });
const plain = (s, d, t) => ({ tStartMs: s, dDurationMs: d, segs: [{ utf8: t }] });
const jaAsr = { events: [{ tStartMs: 0, dDurationMs: 30000, id: 1 }, line(1000, 6000, ["この", "回路", "は", "とても", "簡単", "です"], 500), { tStartMs: 4990, dDurationMs: 100, aAppend: 1, segs: [{ utf8: "\n" }] }, line(5000, 5000, ["クリーパー", "が", "後ろ", "に", "いる"], 500), line(10000, 4000, ["私は", "朝ごはんを", "食べなかった"], 900)] };
const jaTo = { events: [plain(1000, 4000, "This circuit is very simple"), plain(5000, 5000, "There is a creeper behind you"), plain(10000, 4000, "I didn't eat breakfast")] };
const enHuman = { events: [plain(1000, 2500, "Let's build a big castle"), plain(3500, 2500, "near the river today."), plain(7000, 4000, "The zombie broke\nmy door!")] };
const enAsr = { events: [line(1000, 5000, ["let's", " build", " a", " big", " castle"], 300), line(3500, 3000, ["near", " the", " river", " today"], 700), line(7000, 4000, ["the", " zombie", " broke", " my", " door"], 400)] };
const jaHuman = { events: [plain(1000, 5000, "今日は川の近くに大きな城を建てよう"), plain(7100, 3900, "ゾンビがドアを壊した")] };
const evil = { events: [plain(1000, 9000, "<img src=x onerror=window.hacked=1> <b>circuit</b>")] };
const videos = {
  autoja: { tracks: [["ja", "asr", jaAsr]], tl: { en: jaTo } },
  human: { tracks: [["en", "", enHuman], ["en", "asr", enAsr], ["ja", "", jaHuman]], tl: {} },
  refused: { tracks: [["ja", "asr", jaAsr]], tl: {} },
  evil: { tracks: [["en", "", evil]], tl: { ja: { events: [plain(1000, 9000, "<i>回路</i>")] } } },
  loose: { tracks: [["ja", "asr", { events: [line(1000, 3000, ["景色", "が", "最高", "です", "ね"], 500), line(8000, 4000, ["景色", "が", "最高", "です", "ね"], 500), line(13000, 4000, ["暗く", "なる", "前に", "急いで", "戻らない", "と"], 500)] }]], tl: { en: { events: [plain(1000, 3000, "The view is amazing"), plain(8000, 4000, "The view is amazing"), plain(13000, 4000, "I need to hurry back before it gets dark")] } } },
  refuseden: { tracks: [["en", "asr", { events: [line(1000, 2000, ["today", " i", " built", " a"], 300), line(2200, 3000, ["huge", " castle"], 400), line(6000, 4000, ["the", " zombie", " broke", " the", " door"], 400)] }]], tl: {} },
  dubbed: { tracks: [["ja", "asr", jaAsr], ["en", "asr", enAsr]], tl: { ja: { events: [plain(1000, 2500, "大きな城を建てよう"), plain(3500, 3000, "今日は川の近く"), plain(7000, 4000, "ゾンビがドアを壊した")] }, en: jaTo } },
  topic: { title: "I beat the hardest boss in this RPG", category: "Gaming", tracks: [["en", "asr", { events: [line(1000, 3000, ["my", " boss", " opened", " the", " chest"], 400), line(6000, 3000, ["the", " zombie", " is", " sleeping"], 400)] }]], tl: {} },
  none: { tracks: [], tl: {} }, korean: { tracks: [["ko", "asr", jaAsr]], tl: {} }
};
const page = id => `<!doctype html><meta charset=utf-8><title>stand-in</title><style>body{margin:0;background:#0f0f0f}#movie_player{position:relative;width:1280px;height:720px;background:linear-gradient(160deg,#79b4e8 55%,#5d9a45 55%)}video{width:100%;height:100%}</style>
<div id=movie_player class="html5-video-player ytp-autohide"><video></video><div class=ytp-caption-window-container>NATIVE</div><button class="ytp-subtitles-button" aria-pressed="true" style="position:absolute;top:0"></button></div><script>
const n=8000*30,b=new Uint8Array(44+n).fill(128),d=new DataView(b.buffer),w=(o,s)=>[...s].forEach((c,i)=>b[o+i]=c.charCodeAt(0));
w(0,'RIFF');d.setUint32(4,36+n,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,8000,true);d.setUint16(32,1,true);d.setUint16(34,8,true);w(36,'data');d.setUint32(40,n,true);
document.querySelector('video').src=URL.createObjectURL(new Blob([b],{type:'audio/wav'}));
let id=${JSON.stringify(id)};const V=${JSON.stringify(Object.fromEntries(Object.entries(videos).map(([k, v]) => [k, v.tracks.map(t => [t[0], t[1]])])))},META=${JSON.stringify(Object.fromEntries(Object.entries(videos).map(([k, v]) => [k, [v.title, v.category]])))};const p=document.getElementById('movie_player');
const url=t=>location.origin+'/api/timedtext?v='+id+'&lang='+t[0]+(t[1]?'&kind='+t[1]:'');
p.getPlayerResponse=()=>({videoDetails:{videoId:id,title:META[id][0]},microformat:{playerMicroformatRenderer:{category:META[id][1]}},captions:V[id].length?{playerCaptionsTracklistRenderer:{captionTracks:V[id].map(t=>({languageCode:t[0],kind:t[1]||undefined,baseUrl:url(t)}))}}:undefined});
p.loadModule=()=>{};window.lang="ja";p.getAvailableAudioTracks=()=>id==="dubbed"?[1,2]:[1];p.getAudioTrack=()=>({getLanguageInfo:()=>({getId:()=>(document.body.dataset.voice||"en")+".4"})});p.setOption=()=>{document.body.dataset.asked=1+(+document.body.dataset.asked||0);const x=new XMLHttpRequest();x.open('GET',url(V[id][0])+'&fmt=json3&pot=TOKEN&c=WEB');x.send()};
window.go=v=>{id=v;history.pushState({},'','/watch?v='+v);document.dispatchEvent(new CustomEvent('yt-navigate-finish'))};</script>`;
const log = [], MODEL = process.env.MODEL_DIR, MT = process.env.MT_DIR; let modelHits = 0, mtHits = 0;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, "http://localhost"), g = k => u.searchParams.get(k);
  if (u.pathname === "/watch") { r.setHeader("content-type", "text/html"); return r.end(page(g("v"))); }
  if (u.pathname.startsWith("/model/") && MODEL) { modelHits++; r.setHeader("access-control-allow-origin", "*"); return fs.createReadStream(path.join(MODEL, path.normalize(u.pathname.slice(6)))).pipe(r); }
  if (u.pathname.startsWith("/mt/") && MT) { mtHits++; r.setHeader("access-control-allow-origin", "*"); return fs.createReadStream(path.join(MT, path.normalize(u.pathname.slice(3)))).pipe(r); }
  if (u.pathname !== "/api/timedtext") { r.statusCode = 404; return r.end(); }
  log.push(u.search); if (g("pot") !== "TOKEN") return r.end(""); // what YouTube does without a token
  const v = videos[g("v")];
  if (g("tlang")) { const t = v.tl[g("tlang")]; if (!t) { r.statusCode = 429; return r.end(); } return r.end(JSON.stringify(t)); }
  r.end(JSON.stringify(v.tracks.find(t => t[0] === g("lang") && t[1] === (g("kind") || ""))[2]));
});
let failed = 0; const ok = (name, pass, extra) => { if (!pass) failed++; console.log((pass ? "PASS " : "FAIL ") + name + (extra !== undefined && !pass ? "  got " + JSON.stringify(extra) : "")); };
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r)); const origin = "http://localhost:" + server.address().port;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "niji-")); fs.cpSync(ext, tmp + "/x", { recursive: true });
  fs.writeFileSync(tmp + "/x/manifest.json", fs.readFileSync(ext + "/manifest.json", "utf8").replaceAll("https://www.youtube.com/*", "http://localhost/*").replace('"icons"', '"web_accessible_resources": ["settings.html"], "icons"'));
  const mj = tmp + "/x/lib/model.js"; fs.writeFileSync(mj, fs.readFileSync(mj, "utf8").replace(/base: "[^"]*"/, `base: "${origin}/model/"`));
  const tj = tmp + "/x/lib/translate.js"; fs.writeFileSync(tj, fs.readFileSync(tj, "utf8").replace(/const BASE = "[^"]*"/, `const BASE = "${origin}/mt/"`));
  const sj = tmp + "/x/settings.js"; fs.writeFileSync(sj, fs.readFileSync(sj, "utf8").replace("https://www.youtube.com/*", "http://localhost/*"));
  const dj = tmp + "/x/lib/settings.js"; fs.writeFileSync(dj, fs.readFileSync(dj, "utf8").replace('translator: "builtin"', 'translator: "youtube"')); // most checks need fixed translations
  execSync("zip -qr ../x.xpi .", { cwd: tmp + "/x" });
  const o = new ff.Options().addArguments("-headless", "--width=1300", "--height=860").setPreference("media.autoplay.default", 0).setPreference("extensions.webextensions.uuids", JSON.stringify({ "nijimaku@nijimaku.local": "11111111-2222-4333-8444-555555555555" }));
  if (process.env.FIREFOX) o.setBinary(process.env.FIREFOX);
  const d = await new Builder().forBrowser("firefox").setFirefoxOptions(o).setFirefoxService(new ff.ServiceBuilder(process.env.GECKODRIVER).addArguments("--allow-system-access")).build();
  try {
    await d.installAddon(tmp + "/x.xpi", true);
    const seek = s => d.executeAsyncScript("const v=document.querySelector('video'),f=arguments[1];v.addEventListener('seeked',()=>setTimeout(()=>requestAnimationFrame(()=>requestAnimationFrame(f)),200),{once:true});v.currentTime=arguments[0]", s);
    const state = () => d.executeScript(`const b=document.querySelector('.nj-box');const t=e=>{const c=e.cloneNode(true);c.querySelectorAll('rt').forEach(x=>x.remove());return c.textContent};if(!b)return null;return{hidden:b.hidden,lines:[...b.querySelectorAll('.nj-line')].map(l=>[l.lang,t(l)]),on:[...b.querySelectorAll('.nj-on')].map(t),onColours:[...new Set([...b.querySelectorAll('.nj-on')].map(e=>getComputedStyle(e).color))],colours:new Set([...b.querySelectorAll('[data-g]')].map(e=>getComputedStyle(e).color)).size,groups:new Set([...b.querySelectorAll('[data-g]')].map(e=>e.dataset.g)).size,scale:[...b.querySelectorAll('.nj-on')].map(e=>getComputedStyle(e).transform),rt:[...b.querySelectorAll('rt')].map(e=>e.textContent),native:getComputedStyle(document.querySelector('.ytp-caption-window-container')).display,note:document.querySelector('.nj-note').textContent,hacked:window.hacked,img:b.querySelectorAll('img').length}`);
    const until = async (f, ms = 25000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await state().catch(() => null); if (s && f(s)) return s; await d.sleep(150); } return s || {}; };
    const shot = async n => fs.writeFileSync(path.join(out, n + ".png"), await d.takeScreenshot(), "base64");

    let t0 = Date.now(); await d.get(origin + "/watch?v=autoja"); await seek(1.7); let s = await until(x => x.lines.length);
    console.log("first video ready after " + (Date.now() - t0) + " ms");
    ok("Japanese video puts Japanese on top", s.lines && s.lines[0][0] === "ja" && s.lines[1][1] === "This circuit is very simple", s);
    s = await until(x => x.on.length); ok("回路 and circuit light up together", String(s.on) === "回路,circuit", s.on);
    ok("both have the same colour", s.onColours.length === 1, s.onColours); ok("each match has its own colour", s.colours === s.groups && s.groups >= 4, s);
    await d.sleep(250); s = await state(); ok("spoken words are larger", s.scale.length === 2 && s.scale.every(m => /matrix\(1\.45/.test(m)), s.scale);
    const fit = await d.executeScript(`const r=e=>e.getBoundingClientRect(),p=r(document.querySelector('#movie_player')),b=r(document.querySelector('.nj-box'));let bad=[];document.querySelectorAll('.nj-line').forEach(l=>{const w=[...l.querySelectorAll('.nj-w')].map(e=>[e.textContent,r(e)]).sort((a,b)=>a[1].left-b[1].left);w.forEach((x,i)=>{if(i&&w[i-1][1].right>x[1].left+2)bad.push(w[i-1][0]+'/'+x[0])})});return{share:b.height/p.height,bad}`);
    console.log("subtitle box height: " + (100 * fit.share).toFixed(1) + "% of the video"); ok("box is compact", fit.share < 0.125, fit); ok("big word doesn't cover its neighbours", !fit.bad.length, fit.bad);
    ok("furigana shown", s.rt.includes("かいろ"), s.rt); ok("YouTube's own captions hidden", s.native === "none", s.native); await shot("japanese-video");
    await seek(3.2); s = await state(); ok("highlight moves on to 簡単 / simple", String(s.on) === "簡単,simple", s.on);
    await seek(12.1); s = await state(); ok("食べなかった lights up didn't eat", String(s.on) === "食べなかった,didn't,eat", s.on);
    await seek(20); s = await state(); ok("nothing shown when nobody talks", s.hidden, s);
    ok("asks YouTube only with its token", log.filter(x => /nj=1/.test(x)).every(x => /pot=TOKEN/.test(x)));

    const press = v => d.executeScript("document.querySelector('.ytp-subtitles-button').setAttribute('aria-pressed',arguments[0])", v);
    await seek(1.7); await press("false"); await d.sleep(450); s = await state(); ok("CC button off hides everything", s.hidden && s.native !== "none", s);
    await press("true"); await d.sleep(450); s = await state(); ok("CC button on brings it back", !s.hidden && s.native === "none" && String(s.on) === "回路,circuit", s);
    await press("false"); await d.executeScript("document.body.dataset.asked=0;go('human')"); await d.sleep(1500); s = await state();
    ok("next video stays off, and CC isn't forced on", s.hidden && await d.executeScript("return document.body.dataset.asked") === "0", s); await press("true"); await until(x => !x.hidden); await d.executeScript("go('autoja')"); await until(x => x.lines.length && x.lines[0][0] === "ja");
    const alt = c => d.executeScript("document.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,code:arguments[0],bubbles:true}))", c);
    await alt("Period"); await d.sleep(300); s = await state(); ok("timing can be nudged", /0\.1 s later/.test(s.note), s.note); await alt("Comma"); await d.sleep(300);

    t0 = Date.now(); await d.executeScript("go('human')"); await seek(1.4); s = await until(x => x.lines.length && x.lines[0][0] === "en"); console.log("next video ready after " + (Date.now() - t0) + " ms");
    ok("English video puts English on top", s.lines && s.lines[0][0] === "en", s.lines); ok("two English lines join one Japanese line", s.lines[0][1] === "Let's build a big castle near the river today." && s.lines[1][1] === "今日は川の近くに大きな城を建てよう", s.lines);
    await seek(2.3); s = await state(); ok("castle timed from auto-captions", String(s.on) === "castle,城", s.on); await shot("english-video");
    await seek(7.9); s = await state(); ok("broke / 壊した", s.on.includes("broke") && s.on.includes("壊した"), s.on);
    ok("human translation used, not machine", !log.some(x => /v=human/.test(x) && /tlang/.test(x)));

    await d.actions().move({ origin: await d.findElement(By.css('.nj-ja .nj-w[data-i="0"]')) }).perform(); await d.sleep(150);
    ok("pointing at a word shows its meaning", /zombie/.test(await d.executeScript("return document.querySelector('.nj-tip').hidden?'':document.querySelector('.nj-tip').textContent")));

    await d.executeScript("go('dubbed')"); await seek(2.3); s = await until(x => x.lines.length && x.lines[0][0] === "en"); ok("dubbed video follows the English voice", s.lines && s.lines[0][0] === "en", s.lines);
    await d.executeScript("document.body.dataset.voice='ja'"); s = await until(x => !x.hidden && x.lines.length && x.lines[0][0] === "ja", 6000); ok("and switches when the voice changes", s.lines && s.lines[0][0] === "ja", s.lines);
    if (MODEL) {
      t0 = Date.now(); await d.executeScript("go('loose')"); await seek(1.2); await until(x => x.lines.length && /view/.test(x.lines[1] && x.lines[1][1]));
      for (let i = 0; i < 40; i++) { await seek(8.2); s = await state(); if (String(s.on) === "景色,view") break; await seek(6); await d.sleep(700); }
      console.log("AI matching active after " + (Date.now() - t0) + " ms"); ok("AI pairs 景色 with view", String(s.on) === "景色,view", s);
      await d.navigate().refresh(); await seek(1.2); await until(x => x.lines.length); await d.sleep(2500); await seek(8.2); s = await state();
      ok("model is downloaded only once", modelHits === 2, modelHits); ok("still matched after reload", String(s.on) === "景色,view", s.on);
    }
    await d.executeScript("go('evil')"); await seek(1.5); s = await until(x => x.lines.length && /circuit/.test(x.lines[0][1])); ok("caption text can't inject code", s.img === 0 && !s.hacked && s.lines[0][1].includes("<b>"), s);
    await d.executeScript("go('none')"); s = await until(x => /no captions/.test(x.note)); ok("says when there are no captions", /no captions/.test(s.note), s.note);
    await d.executeScript("go('korean')"); s = await until(x => /isn't in/.test(x.note)); ok("says when language isn't supported", /isn't in/.test(s.note), s.note);
    await d.executeScript("go('refused')"); await seek(1.7); s = await until(x => !x.hidden && x.lines.length === 1, 6000); ok("still shows Japanese if YouTube refuses to translate", s.lines && s.lines.length === 1 && s.lines[0][0] === "ja" && String(s.on) === "回路", s);
    if (MT) {
      t0 = Date.now(); s = await until(x => x.lines.length === 2); console.log("built-in translation shown after " + (Date.now() - t0) + " ms: " + JSON.stringify(s.lines)); ok("built-in Japanese to English", s.lines.length === 2 && /circuit/i.test(s.lines[1][1]) && s.on.some(x => /circuit/i.test(x)), s);
      const asked = log.length; await d.executeScript("go('refuseden')"); await seek(1.7); s = await until(x => !x.hidden && x.lines.length === 2 && x.lines[0][0] === "en"); console.log("built-in: " + JSON.stringify(s.lines));
      ok("built-in English to Japanese, whole phrase", s.lines.length === 2 && s.lines[0][1] === "today i built a huge castle" && /城/.test(s.lines[1][1]), s);
      ok("doesn't keep asking YouTube after a refusal", !log.slice(asked).some(x => /tlang/.test(x)), log.slice(asked));
      await seek(2.7); s = await state(); ok("castle lights up 城", s.on.includes("castle") && s.on.some(x => /城/.test(x)), s.on); await shot("built-in");
    } else { s = await until(x => /isn't available/.test(x.note)); ok("and says why", /isn't available/.test(s.note), s.note); }

    await d.executeScript("go('autoja')"); await seek(1.7); await until(x => x.lines.length === 2);
    const watch = await d.getWindowHandle(); await d.switchTo().newWindow("tab"); await d.get(origin + "/watch?v=none"); await d.executeScript("location.href='moz-extension://11111111-2222-4333-8444-555555555555/settings.html'"); await d.sleep(900); await shot("settings"); await d.findElement(By.id("report")).click(); await d.sleep(600);
    const [label, rep] = await d.executeScript("return [document.getElementById('report').textContent,document.getElementById('reporttext').value]"); const R = JSON.parse(rep || "{}");
    ok("report is copied with this video's timing", /Copied/.test(label) && R.v === "autoja" && R.wordTimes === "own" && /回路@1500/.test(JSON.stringify(R.shown)) && R.captions.length > 0, [label, rep]); ok("settings fit the popup", await d.executeScript("const w=document.body.getBoundingClientRect().right;return [...document.querySelectorAll('fieldset,input,select')].every(e=>e.getBoundingClientRect().right<=w)"));
    await d.executeScript(`const set=(k,v)=>{const e=document.querySelector('[data-k="'+k+'"]');if(e.type==='checkbox')e.checked=v;else e.value=v;e.dispatchEvent(new Event('input'))};set('jaSize',150);set('jaFont','Noto Serif CJK JP');set('furigana',false);set('order','en');set('grow',40)`); await d.sleep(500);
    await d.switchTo().window(watch); await d.sleep(700); s = await state();
    const f = await d.executeScript("const e=document.querySelector('.nj-ja'),c=getComputedStyle(e);return[c.fontFamily,parseFloat(c.fontSize)/parseFloat(getComputedStyle(e.parentElement).fontSize),getComputedStyle(e.querySelector('rt')).display]");
    ok("settings apply live", s.lines[0][0] === "en" && /Noto Serif CJK JP/.test(f[0]) && Math.abs(f[1] - 1.5) < 0.01 && f[2] === "none" && s.scale.every(m => /matrix\(1\.4/.test(m)), [s.lines, f, s.scale]);
    if (MT) {
      const conf = (await d.getAllWindowHandles()).find(h => h !== watch), put = async (k, v) => { await d.switchTo().window(conf); await d.executeScript("const e=document.querySelector('[data-k=\"'+arguments[0]+'\"]');e.value=arguments[1];e.dispatchEvent(new Event('input'))", k, v); await d.sleep(400); await d.switchTo().window(watch); };
      const en = x => (x.lines.find(l => l[0] === "ja") || [])[1] || "", asked = log.length;
      await put("translator", "builtin"); await d.executeScript("go('topic')"); await seek(1.6); s = await until(x => !x.hidden && /ボス/.test(en(x))); console.log("game video: " + JSON.stringify(s.lines));
      ok("game video: boss is ボス and chest is チェスト or 宝箱", /ボス/.test(en(s)) && /チェスト|宝箱/.test(en(s)), s.lines); ok("built-in doesn't ask YouTube", !log.slice(asked).some(x => /tlang/.test(x)));
      await seek(6.6); await put("words", "zombie = アンデッド"); s = await until(x => /アンデッド/.test(en(x)), 12000); ok("my own words are used", /アンデッド/.test(en(s)), s.lines);
      await d.switchTo().window(conf); await d.sleep(1200); const seen = await d.executeScript("return document.getElementById('topic').textContent"); ok("settings show the topic", /Games/.test(seen), seen); await shot("settings"); await d.switchTo().window(watch);
    }
    await d.executeScript("document.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,code:'KeyJ',bubbles:true}))"); await d.sleep(500); s = await state(); ok("Alt+J switches off and restores YouTube captions", s.hidden && s.native !== "none", s);
  } finally { await d.quit(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(failed ? failed + " FAILED" : "all passed"); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
