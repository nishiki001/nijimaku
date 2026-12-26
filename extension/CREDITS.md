# Third-party parts

- `data/jmdict.tsv` is derived from **JMdict** (2020 edition, via the jamdict-data package), property of the
  Electronic Dictionary Research and Development Group (https://www.edrdg.org/), used under the group's licence,
  Creative Commons Attribution-ShareAlike 4.0. The derived file is under the same licence. Changes: reformatted, some fields dropped.
- `vendor/kuromoji.js` and `vendor/kuromoji-dict/`: **kuromoji.js** 0.1.2, Apache License 2.0, with mecab-ipadic data.
  See `vendor/kuromoji-LICENSE.txt` and `vendor/kuromoji-NOTICE.md`.

- `vendor/onnxruntime/`: **ONNX Runtime Web**, MIT License, Copyright (c) Microsoft Corporation.
- `vendor/bergamot/`: **Bergamot Translator** 0.4.9 (`@browsermt/bergamot-translator`), Mozilla Public License 2.0.
  Source: https://github.com/browsermt/bergamot-translator
- Downloaded on first use, not bundled: **Firefox translation models** (en-ja, ja-en) by Mozilla,
  https://github.com/mozilla/translations
- Downloaded on first use, not bundled: **distiluse-base-multilingual-cased-v2** by sentence-transformers, Apache License 2.0
  (ONNX version by Xenova, https://huggingface.co/Xenova/distiluse-base-multilingual-cased-v2).

Everything else is MIT licensed; see `LICENSE`.
