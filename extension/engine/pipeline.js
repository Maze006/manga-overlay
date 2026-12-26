import { detect } from './detect.js';
import { cropLine, readLine } from './ocr.js';
import { hasKana, mostlyJapanese, tidyJapanese } from './translate.js';
import { render } from './render.js';

/**
 * Page picture in, see-through English layer out (or null if not Japanese).
 * `memo` keeps what was read from this picture: { reads: Map, complete }. A paused or
 * repeated page picks up from there instead of reading again.
 */
export async function translatePage(bitmap, reader, translate, memo = { reads: new Map() }, pause = () => false) {
  const time = { start: performance.now() };
  const page = prepare(bitmap);
  const found = detect(page.gray, page.w, page.h);
  time.find = performance.now();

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
      reads.set(place, await readBlock(page, block, await reader()));
    }
    const read = reads.get(place);
    const need = read.count < 2 ? 0.9 : 0.8;
    if (mostlyJapanese(read.text) && read.score >= need) { blocks.push(Object.assign(block, read)); misses = 0; }
    else if (++misses >= 20) break;
  }
  time.read = performance.now();
  if (!memo.complete) {
    memo.complete = true;
    memo.reads = new Map(blocks.some(b => hasKana(b.text)) ? blocks.map(b => [placeOf(b), reads.get(placeOf(b))]) : []);
  }
  if (!blocks.some(b => hasKana(b.text))) return { blocks: [], found: found.length, layer: null, time: spans(time) };

  for (const b of blocks) b.english = await translate(b.text);
  time.translate = performance.now();
  const layer = render(page, blocks.filter(b => b.english));
  time.render = performance.now();
  // Where each bubble is, as shares of the picture, so it can be clicked at any size.
  const spots = blocks.map(b => {
    const x = Math.min(b.x0, b.room.x0), y = Math.min(b.y0, b.room.y0);
    const r = Math.max(b.x1, b.room.x1), l = Math.max(b.y1, b.room.y1);
    return { ja: b.text, en: b.english, x: x / page.w, y: y / page.h, w: (r - x) / page.w, h: (l - y) / page.h };
  });
  return { blocks, spots, found: found.length, layer, time: spans(time) };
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

async function readBlock(page, block, reader) {
  let best = { text: '', score: 0, count: 0 };
  for (const layout of block.layouts) {
    let text = '', sum = 0, count = 0;
    for (const line of layout.lines) {
      const r = await readLine(reader, cropLine(page, line, block, layout.vertical));
      text += r.text; sum += r.score * r.count; count += r.count;
      if (line === layout.lines[0] && r.score < HOPELESS) break; // hair or hatching: the other lines would be too
    }
    const score = count ? sum / count : 0;
    if (score > best.score) best = { text: tidyJapanese(text), score, count, vertical: layout.vertical };
    if (best.score > 0.95 && best.count > 3) break; // clearly the right way round
  }
  return best;
}

function spans(t) {
  const out = {};
  let last = t.start;
  for (const k of ['find', 'read', 'translate', 'render']) if (t[k]) { out[k] = Math.round(t[k] - last); last = t[k]; }
  return out;
}
