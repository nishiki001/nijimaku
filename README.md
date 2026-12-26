# Nijimaku 虹幕

Japanese and English subtitles together on YouTube, for Firefox 140 or newer. Matching words share a colour, and
both grow while they are being spoken. Free, open source, no account, no limits.

- The video's own language goes on top (you can change that).
- Furigana over kanji. Point at a word for its meaning.
- Fonts, sizes, colours, background, position and timing are adjustable: click the toolbar icon.
- YouTube's CC button (or the C key) turns the subtitles on and off. Alt+J switches Nijimaku itself off, so you get YouTube's own captions.
- If the highlight is early or late on a video, nudge it with Alt+, and Alt+. (comma: earlier, full stop: later).

## Install

**To try it:** open `about:debugging#/runtime/this-firefox`, click *Load Temporary Add-on* and pick `nijimaku-1.4.0.zip`.
Firefox forgets it when it closes.

**To keep it:** regular Firefox only keeps add-ons signed by Mozilla. Signing is free: at
https://addons.mozilla.org/developers/addon/submit/distribution choose *On your own*, upload `nijimaku-1.4.0.zip`,
then open the signed `.xpi` you get back in Firefox. (Firefox ESR and Developer Edition can skip this: set
`xpinstall.signatures.required` to `false` in `about:config`.)

## How it works

1. `page.js` downloads the captions YouTube's player uses, plus a second language: human-made if there is one, otherwise the built-in translator (YouTube's machine translation is an option in the settings).
   On dubbed videos it follows the voice you are listening to.
2. `lib/captions.js` lines up the two tracks. Word timing comes from YouTube's auto-captions; without them it is estimated from word length.
3. `lib/align.js` splits the Japanese with kuromoji and matches words using JMdict, katakana sound-alikes, numbers, and
   words that keep appearing together in the video.
4. `lib/model.js` improves the matches with a small multilingual AI model, a few lines ahead of playback. It is
   downloaded once (135 MB, from Hugging Face, checksum verified) and runs in your browser. You can switch it off in the settings.
5. `content.js` draws the overlay.

The built-in translator (`lib/translate.js`) uses Mozilla's Firefox translation models. Each direction is one download of about 38 MB.
Auto-captions are regrouped at the speaker's pauses first, so it translates whole phrases.

Before translating, `lib/topics.js` reads the title, tags, category and all the subtitles to work out the topic (games, computers,
cooking, music, fitness, money, film, cars, 3D printing or baseball) and picks words to suit: "chest" is チェスト in a game and 胸 in a
workout. Your own words go in the settings, one per line, like `chest = チェスト`. The topic lists are easy to extend.

It contacts YouTube, plus Hugging Face and Mozilla's model storage for those downloads. What you watch is not sent to anyone else.

## Reporting a problem

When timing or matching looks wrong, open the settings and press *Copy report for this video* at that moment, then paste it into an issue.

## Limits

- Loose translations still leave some words white, and wrong pairs are possible.
- It needs captions in Japanese or English. No livestreams, Shorts or embedded players.
- Machine-translated Japanese can sound unnatural.

## Tests

`npm i kuromoji@0.1.2 selenium-webdriver onnxruntime-node`, then `node test/align-check.js` and `node test/firefox-check.js`
(the second uses a stand-in for YouTube).
Set `MODEL_DIR` to a folder with the two model files to include the AI model. On loose, natural translations
(`test/loose-b.js`, not used for tuning) it finds 44 of 49 expected matches, against 38 with the dictionary alone. `extension/data/extra.tsv` is the easy place to add missing words.

`MT_DIR` (a folder with the translator files, laid out as in `lib/translate.js`) adds `node test/translate-check.js` and
`node test/topic-check.js`. On 23 made-up lines written after the topic lists, knowing the topic took the right word from 15 to 23.

## Licence

MIT, except the bundled dictionary data and kuromoji: see `extension/CREDITS.md`.
