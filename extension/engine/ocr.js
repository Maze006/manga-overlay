// Small offline text readers, one per language, CPU only. Each loads the first time it is needed.
import * as ort from '../lib/ort.wasm.min.mjs';

const HEIGHT = 48;
const FILES = {
  ja: ['ppocr-rec-v6-small-manga.onnx', 'ppocrv6_dict.txt'],          // PP-OCRv6 small, manga-tuned, 21 MB
  ko: ['ppocr-rec-v5-mobile-korean.onnx', 'ppocrv5_korean_dict.txt'], // PP-OCRv5 mobile, 13 MB
};
const ready = {};

export function loadReader(base, lang = 'ja') {
  return ready[lang] ||= (async () => {
    ort.env.wasm.wasmPaths = new URL('lib/', base).href;
    // At most 6 threads, never more than half the CPU, so the PC stays responsive.
    ort.env.wasm.numThreads = self.crossOriginIsolated
      ? Math.max(1, Math.min(6, navigator.hardwareConcurrency >> 1)) : 1;
    const [model, dict] = await Promise.all([
      fetch(new URL('models/' + FILES[lang][0], base)).then(r => r.arrayBuffer()),
      fetch(new URL('models/' + FILES[lang][1], base)).then(r => r.text()),
    ]);
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    const chars = ['', ...dict.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' '];
    return { session, chars };
  })().catch(e => { ready[lang] = null; throw e; });
}

/** Reads one line. `line` is a canvas already cropped, upright = left to right. */
export async function readLine(reader, line) {
  const width = line.width;
  const px = line.getContext('2d').getImageData(0, 0, width, HEIGHT).data;
  const n = width * HEIGHT;
  const input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    input[i] = px[i * 4] / 127.5 - 1;
    input[i + n] = px[i * 4 + 1] / 127.5 - 1;
    input[i + 2 * n] = px[i * 4 + 2] / 127.5 - 1;
  }
  const { session, chars } = reader;
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, HEIGHT, width]) };
  const out = (await session.run(feeds))[session.outputNames[0]];
  const [, steps, classes] = out.dims;
  if (classes !== chars.length) throw new Error(`Character list mismatch: ${classes} vs ${chars.length}`);

  let text = '', sum = 0, count = 0, last = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0, p = -Infinity;
    for (let c = 0, o = t * classes; c < classes; c++, o++) if (out.data[o] > p) { p = out.data[o]; best = c; }
    if (best && best !== last) { text += chars[best]; sum += p; count++; }
    last = best;
  }
  out.dispose?.();
  return { text, score: count ? sum / count : 0, count };
}

/** Cuts a line out of the page, hides neighbours, and lays columns on their side. */
export function cropLine(page, line, block, vertical) {
  const { w, h, scale, bitmap } = page, { labels } = block;
  const pad = Math.max(2, Math.round(block.glyph * 0.12));
  const x0 = Math.max(0, line.x0 - pad), y0 = Math.max(0, line.y0 - pad);
  const x1 = Math.min(w, line.x1 + 1 + pad), y1 = Math.min(h, line.y1 + 1 + pad);
  const cw = x1 - x0, ch = y1 - y0;

  const crop = new OffscreenCanvas(cw, ch);
  const cx = crop.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bitmap, x0 / scale, y0 / scale, cw / scale, ch / scale, 0, 0, cw, ch);
  // Blank out furigana, outlines and neighbouring columns.
  const img = cx.getImageData(0, 0, cw, ch), d = img.data;
  const bg = block.inverted ? 0 : 255;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    if (!foreign(x + x0, y + y0)) continue;
    const i = (y * cw + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = bg;
  }
  if (block.inverted) for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
  cx.putImageData(img, 0, 0);

  const long = vertical ? ch : cw, thick = vertical ? cw : ch;
  const width = Math.max(48, Math.min(1600, Math.round(long * HEIGHT / thick)));
  const out = new OffscreenCanvas(width, HEIGHT);
  const o = out.getContext('2d', { willReadFrequently: true });
  o.imageSmoothingQuality = 'high';
  o.fillStyle = '#fff';
  o.fillRect(0, 0, width, HEIGHT);
  if (vertical) { // quarter turn anticlockwise: top of the column becomes the left
    o.translate(0, HEIGHT);
    o.rotate(-Math.PI / 2);
    o.drawImage(crop, 0, 0, HEIGHT, width);
  } else o.drawImage(crop, 0, 0, width, HEIGHT);
  return out;

  function foreign(x, y) {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = x + i, Y = y + j;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const l = labels[Y * w + X];
      if (l && line.ids.has(l)) return false;
    }
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const X = x + i, Y = y + j;
      if (X >= 0 && Y >= 0 && X < w && Y < h && labels[Y * w + X]) return true;
    }
    return false;
  }
}
