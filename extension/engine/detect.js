// Rule-based manga text finder. No AI here: ink blobs -> clusters -> columns.
// Works on a greyscale page; all coordinates are in that page's pixels.

const INK = 165;          // darker than this counts as ink
const PAPER = 205;        // lighter than this counts as paper
const MAX_GLYPH = 0.085;  // biggest glyph, as a share of page width

/** Finds text blocks, both black-on-white and white-on-black. `lang` sets how lines are laid out. */
export function detect(gray, w, h, lang = 'ja') {
  const dark = findBlocks(gray, w, h, false, lang);
  const inverted = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) inverted[i] = 255 - gray[i];
  const light = findBlocks(inverted, w, h, true, lang)
    .filter(b => !dark.some(d => overlap(b, d) > 0.2));
  return [...dark, ...light];
}

function findBlocks(gray, w, h, inverted, lang) {
  const { labels, comps } = components(gray, w, h);
  const maxGlyph = Math.max(28, Math.min(w, 1600) * MAX_GLYPH);

  for (const c of comps) {
    c.w = c.x1 - c.x0 + 1;
    c.h = c.y1 - c.y0 + 1;
    c.size = Math.max(c.w, c.h);
    // A large, thin, hollow shape is a bubble outline or drawing, not a letter.
    const outline = c.size > 45 && c.area < c.w * c.h * 0.12;
    c.text = c.size >= 3 && c.size <= maxGlyph && c.area >= 5 && !outline;
  }

  let blocks = [];
  for (const members of joinColumns([...cluster(comps, labels, w, h, maxGlyph)], comps, labels, w, lang)) {
    const block = describe(members, gray, labels, w, h, lang);
    if (block) blocks.push({ ...block, inverted, labels });
  }
  if (lang === 'ja') blocks = foldFurigana(blocks);
  for (const b of blocks) b.room = growRoom(b, blocks, gray, labels, w, h);
  return blocks;
}

// ---------- connected ink blobs (8-neighbour, two pass union-find) ----------

function components(gray, w, h) {
  const labels = new Int32Array(w * h);
  const parent = [0];
  const find = a => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };

  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (gray[i] >= INK) continue;
      let l = 0;
      const join = n => {
        if (!n) return;
        n = find(n);
        if (!l) l = n;
        else if (n !== l) { const lo = Math.min(l, n); parent[Math.max(l, n)] = lo; l = lo; }
      };
      if (x) join(labels[i - 1]);
      if (y) {
        join(labels[i - w]);
        if (x) join(labels[i - w - 1]);
        if (x < w - 1) join(labels[i - w + 1]);
      }
      if (!l) { l = parent.length; parent.push(l); }
      labels[i] = l;
    }
  }

  const id = new Int32Array(parent.length);
  const comps = [];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (!labels[i]) continue;
      const root = find(labels[i]);
      let n = id[root];
      if (!n) { comps.push({ x0: x, y0: y, x1: x, y1: y, area: 0 }); n = id[root] = comps.length; }
      labels[i] = n; // comps index + 1
      const c = comps[n - 1];
      c.area++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      c.y1 = y;
    }
  }
  return { labels, comps };
}

// ---------- group glyph-sized blobs that sit close together ----------

function cluster(comps, labels, w, h, maxGlyph) {
  const cell = Math.ceil(maxGlyph);
  const cols = Math.ceil(w / cell) + 1;
  const grid = new Map();
  const text = [];
  comps.forEach((c, i) => {
    if (!c.text) return;
    c.id = i + 1;
    c.group = text.length;
    text.push(c);
    const key = ((c.y0 / cell) | 0) * cols + ((c.x0 / cell) | 0);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(c);
  });

  const parent = text.map((_, i) => i);
  const find = a => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };

  for (const a of text) {
    const gx = (a.x0 / cell) | 0, gy = (a.y0 / cell) | 0;
    for (let y = gy - 2; y <= gy + 2; y++) for (let x = gx - 2; x <= gx + 2; x++) {
      for (const b of grid.get(y * cols + x) || []) {
        if (b.group <= a.group || find(a.group) === find(b.group)) continue;
        const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
        const dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1);
        const reach = Math.max(0.7 * Math.min(a.size, b.size), (Math.max(a.size, b.size) > 45 ? 0.15 : 0.3) * Math.max(a.size, b.size));
        if (Math.max(dx, dy) > reach) continue;
        if (crossesArt(a, b, comps, labels, w)) continue;
        parent[find(b.group)] = find(a.group);
      }
    }
  }

  const groups = new Map();
  for (const c of text) {
    const g = find(c.group);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(c);
  }
  return groups.values();
}

// Second pass: columns of one bubble can be spaced wider than the letters.
// Korean letters are drawn in small parts, so their size says less about the line spacing.
function joinColumns(groups, comps, labels, w, lang) {
  const spacing = lang === 'ko' ? 1.4 : 0.9;
  const list = groups.map(members => {
    const sizes = members.map(c => c.size).sort((a, b) => a - b);
    return { ...bounds(members), members, glyph: sizes[Math.floor(sizes.length * 0.85)] };
  });
  const big = list.filter(g => g.glyph >= 9).sort((a, b) => a.x0 - b.x0);
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
      const a = big[i], b = big[j];
      const g = Math.max(a.glyph, b.glyph);
      if (b.x0 - a.x1 > g * 1.5) { if (b.x0 > a.x1 + 300) break; continue; }
      if (Math.min(a.glyph, b.glyph) < g * (lang === 'ko' ? 0.4 : 0.62) || !sameText(a, b, g, comps, labels, w, spacing)) continue;
      const members = [...a.members, ...b.members];
      big[i] = { ...bounds(members), members, glyph: g };
      big.splice(j, 1);
      j = i;
      again = true;
    }
  }
  // Loose dots (！ … 。) join the text they belong to.
  for (const dot of list.filter(g => g.glyph < 9)) {
    for (const g of big) {
      const dx = Math.max(dot.x0 - g.x1, g.x0 - dot.x1), dy = Math.max(dot.y0 - g.y1, g.y0 - dot.y1);
      if (Math.max(dx, dy) > g.glyph * 0.6 || dx > 0 && dy > 0) continue;
      if (!sameText(g, dot, g.glyph, comps, labels, w, spacing)) continue;
      g.members.push(...dot.members);
      Object.assign(g, bounds(g.members));
      break;
    }
  }
  return big.map(g => g.members);
}

function sameText(a, b, g, comps, labels, w, spacing) {
  const dx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), dy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
  const beside = dx > 0 && dx <= g * 1.5 && -dy >= 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0);
  const stacked = dy > 0 && dy <= g * spacing && -dx >= 0.6 * Math.min(a.x1 - a.x0, b.x1 - b.x0);
  const nested = dx <= 0 && dy <= 0;
  if (!beside && !stacked) return nested;
  // Nothing drawn may lie in the gap between them.
  const x0 = Math.min(a.x1, b.x1), x1 = Math.max(a.x0, b.x0), y0 = Math.min(a.y1, b.y1), y1 = Math.max(a.y0, b.y0);
  const [X0, X1] = x0 < x1 ? [x0, x1] : [x1, x0], [Y0, Y1] = y0 < y1 ? [y0, y1] : [y1, y0];
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const l = labels[y * w + x];
    if (l && !comps[l - 1].text) return false;
  }
  return true;
}

// A bubble outline or drawing between two glyphs means they are separate text.
function crossesArt(a, b, comps, labels, w) {
  const ax = (a.x0 + a.x1) / 2, ay = (a.y0 + a.y1) / 2;
  const bx = (b.x0 + b.x1) / 2, by = (b.y0 + b.y1) / 2;
  const n = Math.ceil(Math.max(Math.abs(ax - bx), Math.abs(ay - by)));
  for (let i = 1; i < n; i++) {
    const x = Math.round(ax + (bx - ax) * i / n), y = Math.round(ay + (by - ay) * i / n);
    const l = labels[y * w + x];
    if (l && !comps[l - 1].text) return true;
  }
  return false;
}

// ---------- turn a cluster into lines, or reject it ----------

function describe(members, gray, labels, w, h, lang) {
  const box = bounds(members);
  const sizes = members.map(c => c.size).sort((a, b) => a - b);
  const glyph = sizes[Math.floor(sizes.length * 0.85)];
  if (glyph < 9 || members.length < 2) return null;
  const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1;
  if (Math.max(bw, bh) < glyph * (lang === 'ko' ? 1.15 : 1.5)) return null;

  // Text sits on clean paper. Hair, hatching and screentone do not.
  const ids = new Set(members.map(c => c.id));
  let paper = 0, other = 0, ink = 0;
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
    const i = y * w + x;
    if (ids.has(labels[i])) ink++;
    else if (gray[i] > PAPER) paper++;
    else if (!touchesInk(labels, i, w)) other++;
  }
  const clean = paper / (paper + other + 1);
  if (clean < 0.8) return null;
  const density = ink / (bw * bh);
  if (density < 0.04 || density > (lang === 'ko' ? 0.72 : 0.6)) return null;

  if (lang === 'ko') {
    const rows = splitRows(members, labels, w, glyph, box);
    return { ...box, glyph: rows.em, members, ids, clean, layouts: [rows] };
  }
  const vertical = splitLines(members, labels, w, glyph, box, true);
  const horizontal = splitLines(members, labels, w, glyph, box, false);
  let order;
  if (bw < glyph * 1.6) order = [vertical];
  else if (bh < glyph * 1.6) order = [horizontal];
  else {
    // Lines are further apart than the glyphs inside them.
    const v = vertical.gap, z = horizontal.gap;
    if (v > z * 1.6) order = [vertical];
    else if (z > v * 1.6) order = [horizontal];
    else order = [vertical, horizontal]; // unclear: the reader tries both
  }
  return { ...box, glyph, members, ids, clean, layouts: order };
}

function touchesInk(labels, i, w) {
  return labels[i - 1] || labels[i + 1] || labels[i - w] || labels[i + w];
}

/** How much ink each column (or row) holds, and the unbroken stretches of it. */
function inkRuns(members, labels, w, box, vertical) {
  const from = vertical ? box.x0 : box.y0;
  const size = (vertical ? box.x1 : box.y1) - from + 1;
  const profile = new Uint32Array(size);
  for (const c of members) {
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) {
      if (labels[y * w + x] === c.id) profile[(vertical ? x : y) - from]++;
    }
  }
  const runs = [];
  for (let i = 0; i < size; i++) {
    if (!profile[i]) continue;
    const start = i;
    while (i < size && profile[i]) i++;
    runs.push([start, i - 1]);
  }
  return { from, profile, runs };
}

function linesFrom(runs, members, from, vertical) {
  return runs.map(([a, b]) => {
    const lo = a + from, hi = b + from;
    const own = members.filter(c => {
      const mid = vertical ? (c.x0 + c.x1) / 2 : (c.y0 + c.y1) / 2;
      return mid >= lo - 1 && mid <= hi + 1;
    });
    return own.length && { ...bounds(own), ids: new Set(own.map(c => c.id)) };
  }).filter(Boolean);
}

// Korean runs left to right. The bottom part of a letter (받침) can float free of the
// top, so a thin strip of ink belongs to the line it is closest to.
function splitRows(members, labels, w, glyph, box) {
  let { from, profile, runs } = inkRuns(members, labels, w, box, false);
  const thick = r => r[1] - r[0] + 1;
  const full = Math.max(...runs.map(thick));
  for (let i = 0; i < runs.length && runs.length > 1;) {
    if (thick(runs[i]) >= Math.min(full, glyph * 1.3) * 0.62) { i++; continue; }
    const up = i ? runs[i][0] - runs[i - 1][1] : Infinity, down = i < runs.length - 1 ? runs[i + 1][0] - runs[i][1] : Infinity;
    if (Math.min(up, down) > glyph * 0.45) { i++; continue; } // a line of its own, such as "..."
    const j = up <= down ? i - 1 : i;
    runs.splice(j, 2, [runs[j][0], runs[j + 1][1]]);
    i = j;
  }
  const sizes = runs.map(thick).sort((a, b) => a - b);
  const em = Math.max(glyph, Math.min(glyph * 1.5, sizes[sizes.length >> 1]));
  runs = runs.flatMap(r => thick(r) > em * 1.7 ? cut(r, profile, em) : [r]);
  const lines = linesFrom(runs, members, from, false);
  for (const line of lines) line.trails = trailsOff(members.filter(c => line.ids.has(c.id)), em);
  return { vertical: false, lines, em };
}

// "..." at the end of a line. The Korean reader tends to leave it out.
function trailsOff(own, em) {
  const isDot = c => c.size < em * 0.24 && c.w < c.h * 1.8 && c.h < c.w * 1.8;
  const end = Math.max(...own.filter(c => !isDot(c)).map(c => c.x1));
  return own.filter(c => isDot(c) && c.x0 > end).length >= 2;
}

function splitLines(members, labels, w, glyph, box, vertical) {
  let { from, profile, runs } = inkRuns(members, labels, w, box, vertical);
  // Two touching columns: cut at the thinnest point.
  runs = runs.flatMap(r => cut(r, profile, glyph));
  // Halves of one character (い, 川) belong together.
  for (let i = 1; i < runs.length;) {
    const a = runs[i - 1], b = runs[i];
    const both = b[1] - a[0] + 1;
    const narrow = Math.max(a[1] - a[0], b[1] - b[0]) + 1 < glyph * 0.6;
    if (both <= glyph * 1.15 && (narrow || b[0] - a[1] < glyph * 0.12)) { a[1] = b[1]; runs.splice(i, 1); }
    else i++;
  }

  // Furigana: a thin line hugging the right of (or above) a full-size line.
  const thick = r => r[1] - r[0] + 1;
  const isRuby = runs.map((r, i) => {
    const base = vertical ? runs[i - 1] : runs[i + 1];
    const next = vertical ? runs[i + 1] : runs[i - 1];
    if (!base || thick(base) < glyph * 0.7 || thick(r) >= Math.max(glyph, thick(base)) * 0.62) return false;
    const gap = vertical ? r[0] - base[1] : base[0] - r[1];
    const after = next ? (vertical ? next[0] - r[1] : r[0] - next[1]) : Infinity;
    return gap < glyph * 0.4 || gap < glyph * 0.65 && gap < after;
  });
  const main = runs.filter((_, i) => !isRuby[i]);

  let gap = 0;
  for (let i = 1; i < main.length; i++) gap += main[i][0] - main[i - 1][1];
  gap = main.length > 1 ? gap / (main.length - 1) : 0;

  const lines = linesFrom(main, members, from, vertical);
  if (vertical) lines.reverse(); // manga columns read right to left
  return { vertical, lines, gap };
}

function cut([a, b], profile, glyph) {
  if (b - a + 1 < glyph * 1.35) return [[a, b]];
  let best = -1, low = Infinity;
  const edge = Math.round(glyph * 0.35);
  for (let i = a + edge; i <= b - edge; i++) if (profile[i] < low) { low = profile[i]; best = i; }
  let peak = 0;
  for (let i = a; i <= b; i++) peak = Math.max(peak, profile[i]);
  if (best < 0 || low > peak * 0.35) return [[a, b]];
  return [...cut([a, best - 1], profile, glyph), ...cut([best + 1, b], profile, glyph)];
}

// Furigana found as separate text: erase it with its kanji, never translate it.
function foldFurigana(blocks) {
  return blocks.filter(small => {
    const host = blocks.find(b => {
      if (b === small || small.glyph > b.glyph * 0.62) return false;
      if (Math.min(small.x1 - small.x0, small.y1 - small.y0) > b.glyph * 0.75) return false;
      const dx = Math.max(small.x0 - b.x1, b.x0 - small.x1), dy = Math.max(small.y0 - b.y1, b.y0 - small.y1);
      return Math.max(dx, dy) < b.glyph * 0.45;
    });
    if (!host) return true;
    for (const id of small.ids) host.ids.add(id);
    Object.assign(host, bounds([host, small]));
    return false;
  });
}

// ---------- how much blank bubble is around the text ----------

function growRoom(block, blocks, gray, labels, w, h) {
  // English needs width, so also try starting from just the middle of the text.
  let best = null, most = -1;
  for (const part of [1, 0.7, 0.4]) {
    const r = growFrom(part, block, blocks, gray, labels, w, h);
    const rw = r.x1 - r.x0 + 1, rh = r.y1 - r.y0 + 1;
    const worth = rw * rh * Math.min(1, rw / rh / 0.8);
    if (worth > most * 1.05) { most = worth; best = r; }
  }
  return best;
}

function growFrom(part, block, blocks, gray, labels, w, h) {
  const trim = Math.floor((block.y1 - block.y0) * (1 - part) / 2);
  const r = { x0: block.x0, y0: block.y0 + trim, x1: block.x1, y1: block.y1 - trim };
  const bw = r.x1 - r.x0, limitX = Math.max(bw * 0.9, block.glyph * 3), limitY = block.glyph * 1.2;
  const min = { x0: Math.max(2, block.x0 - limitX), y0: Math.max(2, block.y0 - limitY) };
  const max = { x1: Math.min(w - 3, block.x1 + limitX), y1: Math.min(h - 3, block.y1 + limitY) };
  const others = blocks.filter(b => b !== block);
  const clear = (x, y) => {
    const i = y * w + x;
    return gray[i] > PAPER || block.ids.has(labels[i]) || touchesInk(labels, i, w) && !labels[i];
  };
  const free = (x0, y0, x1, y1) => {
    for (const o of others) if (x0 <= o.x1 && x1 >= o.x0 && y0 <= o.y1 && y1 >= o.y0) return false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!clear(x, y)) return false;
    return true;
  };
  for (let moved = true; moved;) {
    moved = false;
    if (r.x0 > min.x0 && free(r.x0 - 1, r.y0, r.x0 - 1, r.y1)) { r.x0--; moved = true; }
    if (r.x1 < max.x1 && free(r.x1 + 1, r.y0, r.x1 + 1, r.y1)) { r.x1++; moved = true; }
    if (r.y0 > min.y0 && free(r.x0, r.y0 - 1, r.x1, r.y0 - 1)) { r.y0--; moved = true; }
    if (r.y1 < max.y1 && free(r.x0, r.y1 + 1, r.x1, r.y1 + 1)) { r.y1++; moved = true; }
  }
  return r;
}

// ---------- small helpers ----------

function bounds(list) {
  const b = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  for (const c of list) {
    b.x0 = Math.min(b.x0, c.x0); b.y0 = Math.min(b.y0, c.y0);
    b.x1 = Math.max(b.x1, c.x1); b.y1 = Math.max(b.y1, c.y1);
  }
  return b;
}

function overlap(a, b) {
  const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return x > 0 && y > 0 ? x * y / ((a.x1 - a.x0 + 1) * (a.y1 - a.y0 + 1)) : 0;
}
