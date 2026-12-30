# Manga Overlay

Chrome extension that replaces Japanese and Korean text in manga, manhwa and webtoons with English, on any site, automatically.
Free, no account, no server. Pictures are read and translated on your own PC.

## Install (once)

1. Download this repo (**Code > Download ZIP**) and unzip it somewhere permanent.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension` folder.
5. A setup tab opens. Click **Get Japanese**, **Get Korean** or both, and wait for "Ready to read".

Keep the folder where it is: Chrome runs the extension from there.

## Use

Open a manga page. English appears by itself, starting with the page you are looking at.
The language is recognised on its own. To add the other one later, use the **Add** button in the popup.

- Keep scrolling: new pages are found and translated for as long as the tab is open. If a picture fails to load, it is tried again.
- **Alt+click** a bubble to fix its English, or to save how a name should be spelled. The popup's **Fix a translation** button does the same without the Alt key.
- **Names and fixes** in the popup lists everything you saved, to edit or remove. It can also forget the pages remembered for faster opening.
- **Alt+J** switches between English and the original.
- The toolbar icon turns it off everywhere, or just on the current site.
- The icon shows "…" while a picture is being worked on. The first pages take a few seconds; the next ones are prepared while you read.

## How it works

| Step | Method | File |
|---|---|---|
| Find text, columns, rows, furigana, bubble space | rules | `engine/detect.js` |
| Read the characters | small offline readers: Japanese 21 MB, Korean 13 MB | `engine/ocr.js` |
| Pick the language | the last one read goes first, the other is tried when nothing is found | `engine/pipeline.js` |
| Slang to plain Japanese (食いてえ → 食いたい) | rules | `engine/casual.js` |
| Korean tidying, slang, phrases and sound effects | rules and a fixed list | `engine/korean.js` |
| Remember pages already read | text only, in this browser | `engine/memory.js` |
| Your saved names and fixes | kept in this browser only | `engine/own.js`, `fixer.js` |
| Japanese phrases and sound effects | fixed list, easy to extend | `engine/translate.js` |
| Everything else | Chrome's built-in translator | `engine/translate.js` |
| Erase and letter | rules | `engine/render.js` |

While you read, the next few pages the site has already loaded are translated in the background. A page on screen always goes first. Pages read in incognito windows are not remembered.

A language you have not added is never looked for and its reader never loads.

The reader starts only when a manga-sized picture is near the screen and shuts down after 60 idle seconds.

## Known limits

- Removing the extension from Chrome also deletes your saved names and fixes. Reloading it does not.
- A fix belongs to the exact original line, so it also applies wherever that same line appears again.
- Desktop Google Chrome 138 or newer.
- Only text inside pictures is translated, not ordinary web text (use Chrome's own page translation for that).
- Large hand-drawn sound effects, titles and slanted text are usually left as they are.
- Korean is read left to right only, not in vertical columns.
- One picture is read in one language.
- A bubble cut in half between two pictures of a webtoon is not joined.
- Each bubble is translated alone, so "he/she/I" can be wrong.
- Very small or blurry scans are read less accurately. Thumbnails are skipped.
- Readers that lock their pictures are not supported.

## After changing the files

Open `chrome://extensions`, click the reload arrow on Manga Overlay. Open manga tabs pick up the new version by themselves.

## Tests

`node test/casual.test.mjs` checks the Japanese slang rules, `node test/korean.test.mjs` the Korean rules, `node test/own.test.mjs` the names.

`node test/serve.mjs`, then open http://localhost:8765/test/engine.html and run `await check()` or `await sampleKo()` in the console. If port 8765 is taken, set `PORT` to another one.

## Credits

Readers: [PP-OCRv6 small, manga fine-tune](https://huggingface.co/fumetodev/PP-OCRv6_small_rec_manga) and
[PP-OCRv5 mobile, Korean](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx) (both Apache-2.0), with the
[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) character list (Apache-2.0), run by [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 (MIT).

## License

This project's own code is under [MITNC-1.1](LICENSE) (MIT + No Capture, `LicenseRef-MITNC-1.1`): free to use, change, share and sell, except for the AI labs described in the license. It is source-available, not OSI open source.

The bundled readers, character lists and runtime are not covered by it. They keep their own licenses, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
