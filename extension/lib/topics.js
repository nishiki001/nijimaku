/* Works out what a video is about before translating it, and which words change meaning there.
 * en rule: [word, Japanese to use, clearer English for the translator (optional)]
 *   "A|B" accepts either; the first is used when the translator picked something else.
 * ja rule: [Japanese, clearer Japanese for the translator] */
(function (root) {
"use strict";
const TOPICS = {
  game: { name: "Games", category: /gaming/i,
    hint: /\b(minecraft|gameplay|gaming|games?|gamer|boss(es)?|loot|spawn(s|ed)?|respawn|creepers?|mobs?|npcs?|xp|quests?|dungeon|speedrun|playthrough|walkthrough|let'?s play|nether|redstone|enemy|enemies|weapons?|armou?r|mana|health bar|level(l?ing|led)? up|pvp|roblox|zelda|pokemon|elden ring|fortnite|villagers?|inventory|respawned|controller|console)\b|ゲーム|実況|マイクラ|マインクラフト|攻略|ボス|敵|装備|クリーパー|村人|ダンジョン|レベル上げ|ポケモン|ゼルダ/gi,
    en: [["chest", "チェスト|宝箱", "treasure chest"], ["chests", "チェスト|宝箱", "treasure chests"], ["boss", "ボス", "boss monster"], ["bosses", "ボス", "boss monsters"], ["seed", "シード値|シード", "seed value"], ["chunk", "チャンク"], ["chunks", "チャンク"], ["build", "ビルド", null, "noun"], ["spawn", "スポーン", null, "noun"],
      ["mob", "モブ|モンスター", "monster"], ["mobs", "モブ|モンスター", "monsters"], ["mob farm", "モンスターファーム", "monster farm"], ["drops", "ドロップ", null, "noun"], ["loot", "戦利品"], ["phase", "フェーズ|段階"], ["phases", "フェーズ|段階"], ["mana", "マナ"], ["spell", "呪文|魔法", "magic spell"], ["spells", "呪文|魔法", "magic spells"], ["quest", "クエスト"], ["quests", "クエスト"], ["party", "パーティー"], ["tank", "タンク"], ["map", "マップ"], ["stage", "ステージ"], ["skill", "スキル"], ["skills", "スキル"], ["run", "ラン|プレイ", null, "noun"], ["raid", "レイド|襲撃"], ["shield", "盾"], ["pickaxe", "ツルハシ"], ["furnace", "かまど"], ["obsidian", "黒曜石"], ["cobblestone", "丸石"], ["crafting table", "作業台"], ["iron ore", "鉄鉱石"], ["bed", "ベッド"], ["health", "体力|ヘルス|HP"], ["stats", "ステータス"], ["save", "セーブ", null, "noun"], ["glitch", "バグ|グリッチ"], ["base", "拠点|ベース"], ["farm", "農場|ファーム|トラップ"], ["portal", "ポータル"], ["block", "ブロック"], ["blocks", "ブロック"], ["lobby", "ロビー"], ["server", "サーバー"]],
    pre: [[/\bdespawn(s|ed|ing)?\b/gi, (_, e) => ({ s: "disappears", ed: "disappeared", ing: "disappearing" })[e] || "disappear"], [/\bboss (drops|dropped)\b/gi, "boss monster $1"], [/\b(minecraft|creepers?|endermans?|endermen|skeletons?|nether|netherite|redstone|elytra|hoppers?|enchantment|steve|alex|withers?|blazes?|ghasts?|piglins?|ender dragon|ender pearls?)\b/gi, w => w.replace(/\b[a-z]/g, c => c.toUpperCase())]],
    ja: [["湧き潰し", "敵が出ないように明かりを置く作業"], ["湧く", "出現する"], ["湧いて", "出現して"], ["湧いた", "出現した"], ["素材", "材料"], ["ツルハシ", "ピッケル"], ["つるはし", "ピッケル"], ["拠点", "基地"]],
    jaen: [["ツルハシ", "pickaxe", /\b(pickle|sting|pick|pickel|piccel|pickers?|stingles?|ice axe)\b/i], ["つるはし", "pickaxe", /\b(pickle|sting|pick|pickel|ice axe)\b/i]] },
  web: { name: "Computers and web", category: /science & technology/i,
    hint: /\b(website|web ?page|home ?page|html|css|javascript|python|code|coding|programming|developer|software|linux|windows 1[01]|app|browser|server|database|api|github|git|terminal|install(ed|ing)?|download|file|folder|click|login|password|laptop|cpu|gpu|ssd|tutorial|function|variable|wordpress|firefox|chrome)\b|プログラミング|パソコン|サイト|ブラウザ|コード|アプリ|サーバー|ソフト|ファイル|設定|インストール|クリック/gi,
    en: [["home page", "ホームページ", "homepage"], ["homepage", "ホームページ"], ["home screen", "ホーム画面"], ["function", "関数"], ["functions", "関数"], ["branch", "ブランチ"], ["window", "ウィンドウ"], ["windows", "ウィンドウ"], ["tab", "タブ"], ["driver", "ドライバー"], ["drivers", "ドライバー"], ["cookie", "Cookie|クッキー"], ["cookies", "Cookie|クッキー"], ["string", "文字列"], ["array", "配列"], ["class", "クラス"], ["object", "オブジェクト"], ["library", "ライブラリ|ライブラリー"], ["header", "ヘッダー"], ["footer", "フッター"], ["thread", "スレッド"], ["bug", "バグ"], ["bugs", "バグ"], ["patch", "パッチ"], ["port", "ポート"], ["host", "ホスト"], ["shell", "シェル"], ["package", "パッケージ"], ["variable", "変数"], ["loop", "ループ"], ["repository", "リポジトリ"], ["key", "キー"], ["mouse", "マウス"], ["memory", "メモリ|メモリー"], ["script", "スクリプト"], ["menu", "メニュー"], ["style", "スタイル", null, "noun"], ["container", "コンテナ|コンテナー"], ["link", "リンク"], ["layout", "レイアウト"]],
    pre: [[/\bpush(ed)? (it|this|that|the code|my code|the changes|our changes|everything) to\b/gi, (_, e, o) => (e ? "uploaded " : "upload ") + o + " to"], [/\bfreez(es|ing)\b/gi, (_, e) => (e === "es" ? "stops responding" : "becoming unresponsive")]],
    post: [[/\bpush/i, /アップロード/g, "プッシュ"], [/\bpush/i, /押し込/g, "プッシュし込"]], ja: [["サーバーが落ちた", "サーバーが停止した"]] },
  cooking: { name: "Cooking", category: /howto/i,
    hint: /\b(recipes?|cook(ing|ed)?|bak(e|ing|ed)|kitchen|chef|ingredients?|dough|flour|butter|garlic|onions?|sauce|oven|frying|pan|simmer|boil(ed|ing)?|chicken|tablespoons?|teaspoons?|delicious|bread|salt|pepper|eggs?)\b|料理|レシピ|炒め|煮|焼き|材料|大さじ|小さじ|卵|醤油|キッチン/gi,
    en: [["dough", "生地"], ["batter", "生地"], ["stock", "だし汁|スープ|出汁", "soup stock"], ["pinch", "ひとつまみ|少々"], ["heat", "火|加熱|熱"], ["pan", "フライパン|鍋|パン"], ["ground beef", "牛ひき肉"], ["zest", "皮"], ["pepper", "コショウ|こしょう|胡椒"]],
    pre: [[/\bseason (the|your|it|them|with)\b/gi, "add salt and pepper to flavor $1"], [/\b(let|leave) (the \w+|it|them) rest\b/gi, "$1 $2 sit"], [/\bfold in\b/gi, "gently mix in"], [/\bbeat the eggs\b/gi, "whisk the eggs"]],
    post: [[/\bseason\b/i, /味見/g, "味付け"]], ja: [["卵を溶い", "卵をかき混ぜ"], ["卵を溶く", "卵をかき混ぜる"], ["卵を溶き", "卵をかき混ぜ"]] },
  music: { name: "Music", category: /music/i,
    hint: /\b(song(s|writing)?|music|guitar|piano|chords?|melody|chorus|verse|drums?|bass|singer|singing|album|lyrics?|band|tempo|producer|mix(ing)?|vocals?|strum(ming)?|fret|scale)\b|音楽|ギター|ピアノ|曲|歌|作曲|コード進行|サビ|ドラム|ベース/gi,
    en: [["bridge", "ブリッジ"], ["chorus", "サビ|コーラス"], ["verse", "Aメロ|ヴァース|バース"], ["key", "キー|調", "musical key"], ["chord", "コード|和音"], ["chords", "コード|和音"], ["scale", "スケール|音階"], ["fret", "フレット"], ["frets", "フレット"], ["bar", "小節"], ["bars", "小節"], ["measure", "小節"], ["note", "音符|音|ノート"], ["notes", "音符|音|ノート"], ["track", "トラック"], ["amp", "アンプ"], ["bass", "ベース"], ["beat", "ビート", null, "noun"], ["pitch", "音程|ピッチ"], ["hook", "フック"], ["mix", "ミックス", null, "noun"], ["string", "弦"], ["strings", "弦"], ["pick", "ピック", null, "noun"], ["record", "レコード", null, "noun"]],
    pre: [[/\bstrum (down|up)\b/gi, "strum the guitar $1"], [/\bstrum\b(?! the)/gi, "strum the guitar"]], ja: [["サビ", "コーラス"]] },
  fitness: { name: "Fitness", category: null,
    hint: /\b(workouts?|exercises?|gym|muscles?|squats?|push-?ups?|reps?|abs?|cardio|dumbbells?|bodyweight|stretch(ing|es)?|protein|plank|glutes?|biceps|training|warm-?up|fitness|yoga|lunges?|bench press)\b|筋トレ|トレーニング|運動|ストレッチ|腹筋|筋肉|ヨガ/gi,
    en: [["core", "体幹|コア"], ["chest", "胸"], ["set", "セット", null, "noun"], ["sets", "セット"], ["squat", "スクワット"], ["squats", "スクワット"], ["form", "フォーム", null, "noun"], ["plank", "プランク"], ["cardio", "有酸素運動"], ["bench", "ベンチ"]],
    pre: [[/\b(\w+) sets of (\w+) reps\b/gi, "$2 times per set, for $1 sets in total"], [/\breps\b/gi, "repetitions"], [/\brep\b/gi, "repetition"], [/\bengage your core\b/gi, "tighten your core muscles"]] },
  finance: { name: "Money", category: null,
    hint: /\b(stocks?|invest(ing|ment|ments|ors?)?|shares?|dividends?|portfolio|market|crypto|bitcoin|interest rates?|etfs?|trading|broker|inflation|savings|index funds?|bonds?)\b|株|投資|配当|仮想通貨|金利|資産/gi,
    en: [["share", "株|株式", null, "noun"], ["shares", "株|株式"], ["position", "ポジション"], ["positions", "ポジション"], ["bond", "債券"], ["bonds", "債券"], ["yield", "利回り", null, "noun"], ["dividend", "配当|配当金"], ["dividends", "配当|配当金"], ["interest", "金利|利息|利子"], ["short", "空売り", null, "noun"], ["fund", "ファンド|基金"], ["portfolio", "ポートフォリオ"], ["asset", "資産"], ["assets", "資産"]], pre: [] },
  film: { name: "Film", category: /film/i,
    hint: /\b(movies?|films?|director|scenes?|cinema(tic|tography)?|actors?|actress|camera|shots?|screenplay|trailer|sequel|plot|footage|lens|editing)\b|映画|監督|撮影|俳優|映像|カメラ|編集/gi,
    en: [["shot", "ショット|カット", "camera shot"], ["shots", "ショット|カット", "camera shots"], ["long shot", "ロングショット", "wide camera shot"], ["cast", "キャスト", null, "noun"], ["scene", "シーン|場面"], ["frame", "フレーム"], ["cut", "カット", null, "noun"], ["score", "音楽|スコア", "film music"], ["lead", "主役|主演", null, "noun"], ["plot", "ストーリー|筋|プロット"], ["lens", "レンズ"], ["take", "テイク", null, "noun"]], pre: [] },
  car: { name: "Cars", category: /autos/i,
    hint: /\b(cars?|engine|brakes?|tires?|tyres?|clutch|gearbox|transmission|honda|toyota|nissan|mechanic|garage|motor|exhaust|suspension|horsepower|turbo|bumper|drive|wheels?|oil change)\b|車|エンジン|タイヤ|ブレーキ|整備|バイク/gi,
    en: [["clutch", "クラッチ"], ["plug", "プラグ"], ["plugs", "プラグ"], ["jack", "ジャッキ"], ["hood", "ボンネット"], ["trunk", "トランク"], ["gear", "ギア"], ["tire", "タイヤ"], ["tires", "タイヤ"], ["belt", "ベルト"], ["pads", "パッド"], ["exhaust", "マフラー|排気"], ["battery", "バッテリー"], ["steering wheel", "ハンドル"]],
    pre: [[/\b(won't|doesn't|didn't|will not) turn over\b/gi, "$1 start"], [/\bjack up the car\b/gi, "lift the car with a jack"]] },
  print3d: { name: "3D printing", category: null,
    hint: /\b(3d print(er|ing|ed|s)?|filament|nozzle|slicer|bed level(l?ing)?|pla|petg|extruder|layer height|orca slicer|bambu|stl|infill|print bed)\b|3Dプリンタ|フィラメント|ノズル|積層/gi,
    en: [["bed", "ベッド|プレート", "print bed"], ["slicer", "スライサー"], ["nozzle", "ノズル"], ["layer", "レイヤー|層"], ["layers", "レイヤー|層"], ["filament", "フィラメント"], ["support", "サポート", null, "noun"], ["supports", "サポート", null, "noun"], ["brim", "ブリム"], ["infill", "インフィル|充填"], ["print", "プリント|印刷", null, "noun"]],
    pre: [[/\b(is|isn't|is not|are not) level\b/gi, "$1 horizontal"]] },
  baseball: { name: "Baseball", category: null,
    hint: /\b(baseball|mlb|pitcher|home ?run|innings?|batter|ohtani|dodgers|yankees|catcher|strikeout|bullpen|shortstop|outfield(er)?|fastball)\b|野球|大谷|投手|打者|ホームラン|甲子園/gi,
    en: [["strike", "ストライク"], ["strikes", "ストライク"], ["ball", "ボール"], ["base", "塁|ベース"], ["bases", "塁|ベース"], ["batter", "打者|バッター"], ["bat", "バット", null, "noun"], ["pitch", "投球|球", null, "noun"], ["run", "得点|点", null, "noun"], ["runs", "得点|点", null, "noun"], ["walk", "四球|フォアボール", null, "noun"], ["out", "アウト", null, "noun"], ["hit", "ヒット|安打", null, "noun"], ["inning", "回|イニング"], ["fast ball", "速球"], ["fastball", "速球"], ["home run", "ホームラン"]], pre: [] }
};
const GENERAL = { // YouTube talk, whatever the topic
  pre: [[/\b(leave|drop|hit|smash) (a |the |that )?like( button)?\b/gi, "press the like button"], [/\bsubscribe\b(?! to)/gi, "subscribe to the channel"], [/\bhome page\b/gi, "homepage"], [/\blink in the (bio|description)\b/gi, "link in the video description"], [/\bin the description\b/gi, "in the video description"]],
  ja: [["高評価", "いいね"], ["チャンネル登録", "チャンネルの登録"], ["概要欄", "動画の説明欄"], ["配信", "ライブ配信"]]
};

const count = (rx, text) => { const seen = {}; for (const m of text.matchAll(rx)) { const w = m[0].toLowerCase(); seen[w] = (seen[w] || 0) + 1; } return Object.values(seen).reduce((n, x) => n + 1 + Math.min(2, Math.log2(x)), 0); };
/* meta: {title, tags, category, about}; returns topic ids, strongest first */
function detect(meta, transcript) {
  const m = meta || {}, size = Math.max(1, Math.sqrt((transcript || "").length / 1500)), out = [];
  for (const id in TOPICS) {
    const t = TOPICS[id];
    const label = 3 * count(t.hint, m.title || "") + 1.5 * Math.min(4, count(t.hint, (m.tags || []).join(" , "))) + 0.7 * Math.min(4, count(t.hint, (m.about || "").slice(0, 600))) + (t.category && t.category.test(m.category || "") ? 2.5 : 0);
    out.push([id, label + count(t.hint, transcript || "") / size]);
  }
  out.sort((a, b) => b[1] - a[1]);
  return out.filter(x => x[1] >= 4 && x[1] >= out[0][1] * 0.6).slice(0, 2).map(x => x[0]);
}

/* "chest = チェスト" per line: the user's own words beat everything else */
function parseWords(text) {
  return (text || "").split("\n").map(l => l.split(/\s*[=＝:：]\s*/).map(x => x.trim())).filter(x => x.length === 2 && x[0] && x[1]).map(([a, b]) => (/[ぁ-ヶ一-龯]/.test(a) ? [b, a] : [a, b])).slice(0, 500);
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* Everything the translator needs for one video */
function plan(topics, words) {
  const own = parseWords(words), rules = own.map(([en, ja]) => ({ en, ja: [ja], own: true })), known = new Set(own.map(x => x[0].toLowerCase()));
  for (const id of topics) for (const [en, ja, say, noun] of TOPICS[id].en) if (!known.has(en)) { known.add(en); rules.push({ en, ja: ja.split("|"), say, noun: !!noun }); }
  rules.sort((a, b) => b.en.length - a.en.length);
  rules.forEach(r => { r.rx = new RegExp("(?<![\\w'-])" + esc(r.en).replace(/ /g, "\\s+") + "(?![\\w'-])", "i"); });
  return { topics, rules, own, pre: topics.flatMap(t => TOPICS[t].pre || []).concat(GENERAL.pre), post: topics.flatMap(t => TOPICS[t].post || []), ja: topics.flatMap(t => TOPICS[t].ja || []).concat(GENERAL.ja), jaen: topics.flatMap(t => TOPICS[t].jaen || []) };
}
const BEFORE_NOUN = /(?:^|\s)(a|an|the|my|your|his|her|our|their|this|that|these|those|new|best|good|first|last|next|one|two|three|every|each|some|any|no|of|more)\s+$/i;
/* is this word a noun here? only asked for words like "run" and "build" */
const nounAt = (text, r) => { const m = r.rx.exec(text); return !!m && BEFORE_NOUN.test(text.slice(0, m.index)); };
const active = (p, text) => { let rest = text; return p.rules.filter(r => { if (!r.rx.test(rest) || (r.noun && !nounAt(rest, r))) return false; rest = rest.replace(r.rx, m => "\u0001".repeat(m.length)); return true; }); };

function before(p, text, from) {
  if (from === "ja") { for (const [a, b] of p.ja) if (!text.includes(b)) text = text.split(a).join(b); return text; }
  const use = active(p, text);
  for (const [a, b] of p.pre) text = text.replace(a, b);
  for (const r of use) if (r.say && !text.toLowerCase().includes(r.say.toLowerCase())) text = text.replace(new RegExp(r.rx.source, "gi"), r.say);
  return text;
}
/* Fix words the translator still got wrong. align(ja text, en text) -> {chunks, words, links} */
async function after(p, source, out, to, align) {
  if (to === "en") {
    for (const [ja, en, wrong] of p.jaen) if (source.includes(ja) && !out.toLowerCase().includes(en)) out = out.replace(wrong, en);
    for (const [en, ja] of p.own) if (source.includes(ja) && !out.toLowerCase().includes(en.toLowerCase())) {
      const a = await align(source, out), j = a.chunks.findIndex(c => !c.punct && (c.t.includes(ja) || c.base === ja)), l = a.links.find(x => x.ja === j);
      if (l) { const e = l.en.filter(i => !a.words[i].stop); if (e.length) { a.words[e[0]].t = en; e.slice(1).forEach(i => { a.words[i].t = ""; }); out = a.words.map(w => w.t).join("").replace(/ {2,}/g, " "); } }
    }
    return out.replace(/^[a-z]/, c => c.toUpperCase());
  }
  for (const [src, a, b] of p.post) if (src.test(source)) out = out.replace(a, b);
  for (const r of active(p, source)) {
    if (r.ja.some(x => out.includes(x))) continue;
    const a = await align(out, source), want = r.en.toLowerCase().split(/\s+/), at = a.words.findIndex((w, i) => !w.punct && w.t.toLowerCase() === want[want.length - 1] && (want.length === 1 || (a.words[i - 2] || {}).t?.toLowerCase() === want[want.length - 2]));
    const l = a.links.find(x => x.en.includes(at)), c = l && a.chunks[l.ja];
    if (!c || c.func || c.verb) continue; // swapping a verb would break the sentence
    c.t = r.ja[0]; out = a.chunks.map(x => x.t).join("");
  }
  return out;
}
const names = ids => ids.map(i => TOPICS[i].name);
const api = { TOPICS, detect, plan, before, after, active, names, parseWords };
if (typeof module !== "undefined") module.exports = api; else root.NijiTopics = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
