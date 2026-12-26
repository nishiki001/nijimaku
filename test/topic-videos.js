// Small made-up videos: {title, tags, category, lines: [[line, must match, must not match]]}
// "held" ones were written before the word lists were tuned and are only used for scoring.
module.exports = { tune: [
  { topic: "game", title: "I Built the ULTIMATE Base in Minecraft!", category: "Gaming", lines: [["i opened the chest and got a diamond sword", /チェスト|宝箱/, /胸/], ["the boss drops a rare item", /ボス/, /上司/], ["the seed for this world is in the description", /シード/, /種/], ["load the chunk before you leave", /チャンク/, /塊/]] },
  { topic: "music", title: "How to write a pop song (music theory)", category: "Education", lines: [["the bridge comes after the second chorus", /ブリッジ/, /橋/], ["this song is in the key of c", /キー|調/, /鍵/]] },
  { topic: "cooking", title: "Easy chicken recipe", category: "Howto & Style", lines: [["season the chicken and let it rest", /味付け|味をつけ|塩/, /味見/]] },
  { topic: "fitness", title: "Full body workout for beginners", category: "Sports", lines: [["do three sets of ten reps", /10回.*3セット|3セット/, /10回の1回/], ["today we're training chest and back", /胸/, /チェスト|宝箱/]] },
  { topic: "film", title: "Movie review and film analysis", category: "Film & Animation", lines: [["the director used a long shot here", /ロングショット/, /長打/]] },
  { topic: "car", title: "Fixing my car engine", category: "Autos & Vehicles", lines: [["the engine won't turn over", /かから/, /ひっくり返/]] },
  { topic: "print3d", title: "3D printer bed leveling guide", category: "Science & Technology", lines: [["the bed is not level", /水平/, /レベルでは/]] },
  { topic: "baseball", title: "MLB highlights", category: "Sports", lines: [["he got a strike and then a home run", /ストライク/, /攻撃/]] }
], held: [
  { topic: "game", title: "Beating Elden Ring without leveling", category: "Gaming", lines: [["i put it back in the chest", /チェスト|宝箱/, /胸/], ["this boss has two phases", /ボス/, /上司/], ["i need more mana for this spell", /マナ/, /綴/], ["he dropped a legendary weapon", /ドロップ|落と/, null], ["my build is all about strength", /ビルド/, /建物|建築/]] },
  { topic: "web", title: "Build a website with HTML and CSS - tutorial for beginners", category: "Education", lines: [["go to the home page and scroll down", /ホームページ/, /家/], ["the header and the footer are the same on every page", /ヘッダー.*フッター/, null], ["now we style the button", /ボタン/, null], ["push it to the main branch", /プッシュ/, /押し込/], ["there is a bug in this function", /関数/, /機能/]] },
  { topic: "music", title: "Guitar lesson: play your first song", category: "Music", lines: [["put your finger on the third fret", /フレット/, null], ["the chorus has four chords", /サビ|コーラス/, /合唱/], ["strum down twice", /ストローク|ストラム|かき鳴ら/, null], ["let's play it in another key", /キー/, /鍵/]] },
  { topic: "cooking", title: "Perfect homemade bread recipe", category: "Howto & Style", lines: [["let the dough rest for an hour", /生地/, /休憩/], ["season it with salt and pepper", /味付け|味を|塩/, /季節/], ["add a pinch of salt", /ひとつまみ|少々/, null]] },
  { topic: "fitness", title: "10 minute ab workout at home", category: "Sports", lines: [["give me five more reps", /回|レップ/, /担当|代表/], ["engage your core", /体幹|コア/, /核/], ["your chest should touch the floor", /胸/, /チェスト|宝箱/]] },
  { topic: "finance", title: "How to invest in stocks for beginners", category: "Education", lines: [["these shares pay a dividend", /配当/, /共有/], ["i sold my position yesterday", /ポジション|保有|株/, /職|地位/]] },
  { topic: "car", title: "Changing brake pads on my old Honda", category: "Autos & Vehicles", lines: [["jack up the car first", /ジャッキ/, null], ["the clutch is worn out", /クラッチ/, null]] },
  { topic: null, title: "My trip to the countryside", category: "Travel & Events", lines: [["i held it to my chest", /胸/, /チェスト|宝箱/], ["we crossed the bridge", /橋/, /ブリッジ/], ["my boss called me", /上司/, /ボス敵/], ["i planted the seeds in the garden", /種/, /シード/]] }
], fresh: [
  { topic: "game", title: "Hollow Knight - first playthrough", category: "Gaming", lines: [["there's a chest behind this wall", /チェスト|宝箱/, /胸/], ["the final boss is so hard", /ボス/, /上司/], ["i have no health left", /体力|ヘルス|HP/, /健康/], ["i lost all my loot", /戦利品|アイテム/, /略奪/], ["he killed me with one hit", /一撃|一発|1発|1回/, /ヒット曲/]] },
  { topic: "web", title: "How I made my own website for free", category: "Science & Technology", lines: [["this is what the home page looks like", /ホームページ/, /家/], ["add a link to the menu", /リンク.*メニュー|メニュー.*リンク/, null], ["i hosted it on my own server", /サーバー/, null], ["open the window next to it", /ウィンドウ/, /窓/], ["the string is empty", /文字列/, /弦|紐|ひも/]] },
  { topic: "music", title: "Learn this piano song in 10 minutes", category: "Music", lines: [["the verse only has three chords", /コード|和音/, /詩|節/], ["play these notes with your left hand", /音/, /メモ/], ["there are four beats in a bar", /小節/, /バー|酒場/]] },
  { topic: "cooking", title: "Simple soup recipe for winter", category: "Howto & Style", lines: [["add two cups of stock", /スープ|だし|出汁/, /株|在庫/], ["put the pan on low heat", /弱火/, null]] },
  { topic: "finance", title: "Dividend stocks explained", category: "Education", lines: [["the interest went up", /金利|利息|利子/, /関心|興味/], ["i bought ten shares", /株/, /共有|シェア/]] },
  { topic: "film", title: "Why this movie is a masterpiece", category: "Film & Animation", lines: [["the opening shot is beautiful", /ショット|カット|シーン|映像/, /撃|射/], ["the cast is perfect", /キャスト|配役|出演/, /鋳|石膏/]] },
  { topic: null, title: "A day in my life in Osaka", category: "People & Blogs", lines: [["i went home and slept", /家|帰/, /ホームページ/], ["i have a pain in my chest", /胸/, /チェスト/], ["i took some notes in class", /メモ|ノート/, /音符/], ["we sat at the bar", /バー/, /小節/]] }
] };
