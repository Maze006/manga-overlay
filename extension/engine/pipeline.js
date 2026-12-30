import { detect } from './detect.js';
import { cropLine, readLine } from './ocr.js';
import { hasHangul, mostlyKorean, phraseKorean, tidyKorean } from './korean.js';
import { hasKana, mostlyJapanese, tidyJapanese } from './translate.js';
import { render } from './render.js';

// What sets the languages apart. `proof` is what one bubble must show for the page to count.
const RULES = {
  ja: { ours: mostlyJapanese, proof: b => hasKana(b.text), tidy: tidyJapanese, join: '' },
  ko: { ours: mostlyKorean, proof: b => hasHangul(b.text) || b.score >= 0.95 && !!phraseKorean(b.text), tidy: tidyKorean, join: ' ' },
};

export const newMemo = () => ({ lang: null, reads: new Map(), tried: [], complete: false });

/**
 * Page picture in, see-through English layer out (or null if none of `langs` is on it).
 * The languages are tried in order; a page is in one language. `memo` keeps what was read
 * from this picture, so a paused or repeated page picks up from there.
 */
export async function translatePage(bitmap, reader, translate, langs = ['ja'], memo = newMemo(), pause = () => false) {
  const page = prepare(bitmap);
  const time = { find: 0, read: 0 };
  let blocks = [], found = [];
  // A finished page only needs its own language again. One without text gets the languages not tried yet.
  for (const lang of memo.complete && memo.reads.size ? [memo.lang] : langs.filter(l => !memo.tried.includes(l))) {
    if (memo.lang !== lang) Object.assign(memo, { lang, reads: new Map(), complete: false });
    ({ blocks, found } = await readPage(page, lang, () => reader(lang), memo, pause, time));
    if (blocks.length) break;
  }
  memo.complete = true;
  const spent = { find: Math.round(time.find), read: Math.round(time.read) };
  if (!blocks.length) return { blocks, found: found.length, layer: null, time: spent };

  let t = performance.now();
  for (const b of blocks) b.english = await translate(b.text, memo.lang);
  spent.translate = Math.round(performance.now() - t);
  t = performance.now();
  const layer = render(page, blocks.filter(b => b.english));
  spent.render = Math.round(performance.now() - t);
  // Where each bubble is, as shares of the picture, so it can be clicked at any size.
  const spots = blocks.map(b => {
    const x = Math.min(b.x0, b.room.x0), y = Math.min(b.y0, b.room.y0);
    const r = Math.max(b.x1, b.room.x1), l = Math.max(b.y1, b.room.y1);
    return { ja: b.text, en: b.english, x: x / page.w, y: y / page.h, w: (r - x) / page.w, h: (l - y) / page.h };
  });
  return { blocks, spots, lang: memo.lang, found: found.length, layer, time: spent };
}

/** The bubbles of one page read in one language, or none when the page is not in it. */
async function readPage(page, lang, reader, memo, pause, time) {
  const rules = RULES[lang];
  let t = performance.now();
  const found = detect(page.gray, page.w, page.h, lang);
  time.find += performance.now() - t;
  t = performance.now();

  // Most text-like first: hair and screentone also look like ink on paper.
  for (const b of found) b.rank = textLikeness(b);
  found.sort((a, b) => b.rank - a.rank);
  const blocks = [];
  let misses = 0;
  const { reads } = memo;
  if (memo.complete) for (const b of found) { const read = reads.get(placeOf(b)); if (read) blocks.push(Object.assign(b, read)); }
  else for (const block of found.slice(0, 120)) {
    const place = placeOf(block);
    if (!reads.has(place)) {
      await breathe();
      if (pause()) throw new Paused();
      reads.set(place, await readBlock(page, block, await reader(), rules));
    }
    const read = reads.get(place);
    const need = read.count < 2 ? 0.9 : 0.8;
    if (rules.ours(read.text) && read.score >= need) { blocks.push(Object.assign(block, read)); misses = 0; }
    else if (++misses >= 20) break;
  }
  time.read += performance.now() - t;
  const good = blocks.some(rules.proof) ? blocks : [];
  if (!memo.complete) {
    memo.tried.push(lang);
    memo.reads = new Map(good.map(b => [placeOf(b), reads.get(placeOf(b))]));
  }
  return { blocks: good, found };
}

// Lets waiting messages in. Without it a long page would block newer requests and the popup.
const gate = new MessageChannel();
function breathe() { return new Promise(ok => { gate.port1.onmessage = ok; gate.port2.postMessage(0); }); }

/** Thrown when a page being prepared ahead must make way for one on screen. */
export class Paused extends Error {}

const placeOf = b => `${b.inverted ? 'w' : 'b'}${b.x0},${b.y0},${b.x1},${b.y1}`;

// Letters are alike in size and sit on clean paper; drawings are neither.
function textLikeness({ clean, members, glyph }) {
  const sizes = members.map(c => c.size).filter(s => s >= glyph / 2);
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  const spread = Math.sqrt(sizes.reduce((a, b) => a + (b - mean) ** 2, 0) / sizes.length) / mean;
  return (clean - 0.8) * 5 * (1 - Math.min(0.8, spread)) * Math.min(1, members.length / 8);
}

function prepare(bitmap) {
  const W = bitmap.width, H = bitmap.height;
  const target = W > H ? 2000 : 1200;
  const scale = Math.min(2, target / W, Math.sqrt(24e6 / (W * H)));
  const w = Math.round(W * scale), h = Math.round(H * scale);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(bitmap, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  return { bitmap, gray, rgba: d, w, h, scale };
}

const HOPELESS = 0.5; // real first lines score 0.67 and up

async function readBlock(page, block, reader, rules) {
  let best = { text: '', score: 0, count: 0 };
  for (const layout of block.layouts) {
    let sum = 0, count = 0;
    const texts = [];
    for (const line of layout.lines) {
      const r = await readLine(reader, cropLine(page, line, block, layout.vertical));
      texts.push(line.trails && !/[.…]$/.test(r.text) ? r.text + '...' : r.text); sum += r.score * r.count; count += r.count;
      if (line === layout.lines[0] && r.score < HOPELESS) break; // hair or hatching: the other lines would be too
    }
    const score = count ? sum / count : 0;
    if (score > best.score) best = { text: rules.tidy(texts.join(rules.join)), score, count, vertical: layout.vertical };
    if (best.score > 0.95 && best.count > 3) break; // clearly the right way round
  }
  return best;
}
