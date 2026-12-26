// Erases the Japanese and letters the English. Output is a see-through layer.
const FONT = '"Comic Neue", "Comic Sans MS", "Segoe UI", sans-serif';

export function render(page, blocks) {
  const { w, h, scale, bitmap } = page;
  const W = bitmap.width, H = bitmap.height;
  const up = Math.min(2, Math.max(1, 1600 / W), 16000 / H); // crisp letters on small scans
  const layer = new OffscreenCanvas(Math.round(W * up), Math.round(H * up));
  const g = layer.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const k = up / scale; // finder pixels -> layer pixels

  for (const b of blocks) {
    b.paper = paperColour(page, b);
    erase(g, b, w, h, k);
  }
  for (const b of blocks) letter(g, b, k);
  return layer;
}

// Middle value of the clean pixels between the letters.
function paperColour({ rgba, w }, b) {
  const seen = [[], [], []];
  for (let y = b.y0; y <= b.y1; y += 2) for (let x = b.x0; x <= b.x1; x += 2) {
    const i = y * w + x;
    if (b.labels[i] || b.labels[i - 1] || b.labels[i + 1] || b.labels[i - w] || b.labels[i + w]) continue;
    for (let c = 0; c < 3; c++) seen[c].push(rgba[i * 4 + c]);
  }
  const fallback = b.inverted ? 0 : 255;
  return seen.map(v => v.length ? v.sort((p, q) => p - q)[v.length >> 1] : fallback);
}

function erase(g, b, w, h, k) {
  const r = Math.max(2, Math.round(b.glyph * 0.08));
  const x0 = Math.max(0, b.x0 - r), y0 = Math.max(0, b.y0 - r);
  const x1 = Math.min(w - 1, b.x1 + r), y1 = Math.min(h - 1, b.y1 + r);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const patch = new OffscreenCanvas(bw, bh), p = patch.getContext('2d');
  const img = p.createImageData(bw, bh);
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
    if (!b.ids.has(b.labels[y * w + x])) continue;
    for (let Y = Math.max(y0, y - r); Y <= Math.min(y1, y + r); Y++) {
      for (let X = Math.max(x0, x - r); X <= Math.min(x1, x + r); X++) {
        const l = b.labels[Y * w + X];
        if (l && !b.ids.has(l)) continue; // never paint over the bubble outline
        const i = ((Y - y0) * bw + X - x0) * 4;
        img.data.set(b.paper, i);
        img.data[i + 3] = 255;
      }
    }
  }
  p.putImageData(img, 0, 0);
  g.drawImage(patch, x0 * k, y0 * k, bw * k, bh * k);
}

function letter(g, b, k) {
  const pad = b.glyph * 0.15;
  const room = b.room;
  const W = Math.max(8, (room.x1 - room.x0 - 2 * pad) * k), H = Math.max(8, (room.y1 - room.y0 - 2 * pad) * k);
  const words = b.english.toUpperCase().split(' ');
  const most = Math.max(12, b.glyph * k * 1.05), least = Math.max(8, Math.min(12, b.glyph * k * 0.45));
  let size = most, lines;
  for (; ; size = Math.max(least, size * 0.94)) {
    g.font = `700 ${size}px ${FONT}`;
    lines = wrap(g, words, W, size <= least * 1.3);
    if (lines && lines.length * size * 1.12 <= H) break;
    if (size <= least) { lines ||= wrap(g, words, W, true); break; }
  }
  const cx = (room.x0 + room.x1 + 1) / 2 * k, cy = (room.y0 + room.y1 + 1) / 2 * k;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = size * 0.28;
  g.strokeStyle = `rgb(${b.paper.join()})`;
  g.fillStyle = b.inverted ? '#fff' : '#000';
  const step = size * 1.12, top = cy - (lines.length - 1) * step / 2;
  lines.forEach((t, i) => g.strokeText(t, cx, top + i * step));
  lines.forEach((t, i) => g.fillText(t, cx, top + i * step));
}

// Word wrap. Long words are only hyphenated once the letters are already small.
function wrap(g, words, width, split) {
  const lines = [];
  let line = '';
  for (let word of words) {
    while (g.measureText(word).width > width) {
      if (!split || word.length < 4) { if (!split) return null; break; }
      let n = word.length - 1;
      while (n > 2 && g.measureText(word.slice(0, n) + '-').width > width) n--;
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, n) + '-');
      word = word.slice(n);
    }
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
