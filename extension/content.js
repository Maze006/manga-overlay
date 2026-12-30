// Finds manga-sized pictures near the screen and lays the English on top of them.
(() => {
  const MIN_SHOWN = 150, MIN_PIXELS = 70_000;
  const TRIES = 6, GIVE_UP_MS = 60_000;
  const pages = new Map(); // picture element -> state
  let enabled = false, visible = true, busy = false, setupNeeded = false;

  const near = new IntersectionObserver(entries => {
    for (const e of entries) {
      const p = pages.get(e.target);
      if (!p) continue;
      if (e.isIntersecting && !p.near && p.state === 'failed') { p.state = 'new'; p.tries = TRIES - 2; } // scrolled back: worth another go
      p.near = e.isIntersecting;
    }
    next();
  }, { rootMargin: '100% 0px', scrollMargin: '100% 0px' });
  const resized = new ResizeObserver(() => place());

  // ---------- choosing pictures ----------

  const big = (el, pic = el) => {
    const w = pic.naturalWidth ?? pic.width, h = pic.naturalHeight ?? pic.height;
    if (w * h < MIN_PIXELS || w / h > 5) return false;
    const r = el.getBoundingClientRect();
    return r.width >= MIN_SHOWN && r.height >= MIN_SHOWN;
  };
  const sourceOf = el => el instanceof HTMLImageElement ? el.currentSrc || el.src : 'canvas:' + fingerprint(el);

  // A 24x24 thumbnail is enough to notice that a canvas reader turned the page.
  const thumb = document.createElement('canvas');
  thumb.width = thumb.height = 24;
  const tg = thumb.getContext('2d', { willReadFrequently: true });
  function fingerprint(el) {
    try {
      tg.fillStyle = '#fff'; tg.fillRect(0, 0, 24, 24);
      tg.drawImage(el, 0, 0, 24, 24);
      const d = tg.getImageData(0, 0, 24, 24).data;
      let hash = 0;
      for (let i = 0; i < d.length; i += 4) hash = (hash * 31 + (d[i + 1] >> 3)) | 0;
      return String(hash);
    } catch { return 'locked'; }
  }

  function scan() {
    if (!enabled) return;
    for (const [el, p] of pages) if (!el.isConnected || p.bg && backgroundOf(el) !== p.source) forget(el, p);
    for (const el of all('img, canvas')) {
      if (el.dataset.mangaOverlay !== undefined) continue;
      const known = pages.get(el);
      if (!big(el)) continue;
      const source = sourceOf(el);
      if (known) {
        if (known.source === source) continue;
        if (el instanceof HTMLCanvasElement && known.pending !== source) { clear(known); known.pending = source; continue; } // wait until it settles
        forget(el, known);
      }
      if (source && source !== 'canvas:locked') watch(el, source);
    }
    for (const el of backgrounds()) {
      const url = backgroundOf(el);
      if (!url || pages.get(el)?.source === url) continue;
      const pic = loaded(url);
      if (!pic.naturalWidth || !big(el, pic)) continue;
      const { w, h } = pictureBox(el, pic);
      const r = el.getBoundingClientRect();
      if (w < r.width * 0.4 && h < r.height * 0.4) continue; // a small repeating pattern
      if (pages.has(el)) forget(el, pages.get(el));
      watch(el, url, pic);
    }
    place();
  }

  function watch(el, source, bg) {
    pages.set(el, { source, bg, state: 'new', near: false, tries: 0, wait: 0 });
    near.observe(el);
    resized.observe(el);
  }

  // Some readers keep their pages inside web components, which a normal search skips.
  const inner = new Set();
  function findInner() {
    for (const root of inner) if (!root.host.isConnected) inner.delete(root);
    const look = from => {
      for (const el of from.querySelectorAll('*')) {
        const root = el.shadowRoot || (el.localName.includes('-') ? chrome.dom?.openOrClosedShadowRoot(el) : null);
        if (!root) continue;
        if (!inner.has(root)) { inner.add(root); changes.observe(root, WATCH); }
        look(root);
      }
    };
    look(document);
  }
  const all = q => [document, ...inner].flatMap(root => [...root.querySelectorAll(q)]);

  // Others draw each page as a background picture.
  function backgrounds() {
    const found = new Set(all('[style*="url("]'));
    for (const fx of [0.3, 0.5, 0.7]) for (const fy of [0.25, 0.5, 0.75]) for (const el of document.elementsFromPoint(innerWidth * fx, innerHeight * fy)) found.add(el);
    return [...found].filter(el => el instanceof HTMLElement && el.dataset.mangaOverlay === undefined && !/^(html|body|img|canvas|video)$/.test(el.localName));
  }
  const backgroundOf = el => getComputedStyle(el).backgroundImage.match(/^url\("(.+)"\)$/)?.[1] || '';
  const loadedPics = new Map();
  function loaded(url) {
    if (!loadedPics.has(url)) {
      const pic = new Image();
      pic.onload = () => later();
      pic.src = url;
      loadedPics.set(url, pic);
      if (loadedPics.size > 60) loadedPics.delete(loadedPics.keys().next().value);
    }
    return loadedPics.get(url);
  }

  function clear(p) { p.spots = []; p.layer?.remove(); p.note?.remove(); p.layer = p.note = null; }
  function forget(el, p) { clear(p); near.unobserve(el); resized.unobserve(el); pages.delete(el); }

  // ---------- one picture at a time, closest to the reader first ----------

  async function next() {
    if (busy || !enabled || document.hidden || setupNeeded) return;
    let best, bestDistance = Infinity;
    for (const [el, p] of pages) {
      if (p.state !== 'new' || !p.near || !el.isConnected || p.wait > Date.now()) continue;
      const r = el.getBoundingClientRect();
      const d = r.top <= innerHeight && r.bottom >= 0 ? Math.max(0, r.top) / 1e4 : Math.abs(r.top);
      if (d < bestDistance) { best = el; bestDistance = d; }
    }
    if (!best) return ahead();
    busy = true;
    const el = best, p = pages.get(el);
    p.state = 'working';
    try {
      // A lost answer must not hold up every page after it.
      const answer = await Promise.race([ask(el, p), new Promise(ok => setTimeout(ok, GIVE_UP_MS, { error: 'no answer in time' }))]);
      if (pages.get(el) !== p) return; // page was turned meanwhile
      if (answer?.error === 'setup') {
        p.state = 'new';
        setupNeeded = true;
        setTimeout(() => { setupNeeded = false; next(); }, 15_000); // look again by itself
        if (!p.note) note(el, p, 'Manga Overlay: click its toolbar icon to finish setup');
      } else if (!answer || answer.error) {
        retry(p, answer?.error || 'no answer');
      } else {
        p.state = 'done';
        p.tries = 0;
        if (p.again) { p.again = false; p.state = 'new'; } // changed while this was running
        if (answer.layer) await show(el, p, answer.layer);
        p.spots = (answer.spots || []).map(s => ({ ...s, lang: answer.lang }));
      }
    } catch (e) {
      if (!chrome.runtime?.id) stop(); // a newer copy of the extension takes over
      else retry(p, e.message);
    } finally {
      busy = false;
      setTimeout(next, 0);
    }
  }

  // Busy servers and dropped connections pass: wait 1, 2, 4... seconds and try again.
  function retry(p, why) {
    p.tries++;
    p.state = p.tries < TRIES ? 'new' : 'failed';
    p.wait = Date.now() + 500 * 2 ** p.tries;
    if (p.state === 'failed') console.info('[Manga Overlay]', why);
    else setTimeout(next, p.wait - Date.now() + 20);
  }

  // ---------- getting the next pages ready while this one is being read ----------

  const AHEAD = 4;
  const prepared = new Set();
  const fetched = []; // pictures the site loaded without showing them yet
  let preparing = false;
  const loads = new PerformanceObserver(list => {
    for (const e of list.getEntries()) if ((e.initiatorType === 'img' || e.initiatorType === 'fetch' || e.initiatorType === 'link') && /^https?:/.test(e.name)) fetched.push(e.name);
    fetched.splice(0, fetched.length - 200);
  });

  // Same host and same kind of address as a page already translated here.
  const shape = url => { const u = new URL(url); return u.host + u.pathname.split('/').slice(0, -1).join('/').replace(/\d+/g, '#') + (u.pathname.match(/\.\w+$/)?.[0] || ''); };

  function upcoming() {
    const done = [...pages].filter(([, p]) => p.layer);
    if (!done.length) return []; // only on pages that really are manga
    const list = [];
    const inPage = all('img').filter(el => el.naturalWidth * el.naturalHeight >= 400_000);
    const last = Math.max(...done.map(([el]) => inPage.indexOf(el)));
    const hidden = inPage.map((el, i) => ({ el, away: Math.abs(i - last) })).filter(h => !h.el.getClientRects().length).sort((a, b) => a.away - b.away);
    list.push(...inPage.slice(last + 1, last + 1 + AHEAD), ...hidden.slice(0, AHEAD).map(h => h.el));
    const known = new Set(done.map(([, p]) => p.source).filter(s => /^https?:/.test(s)));
    const shapes = new Set([...known].map(shape));
    const urls = [...list.map(el => el.currentSrc || el.src), ...fetched.filter(u => shapes.has(shape(u))).slice(-AHEAD)];
    return [...new Set(urls)].filter(u => /^https?:/.test(u) && !known.has(u) && !prepared.has(u)).slice(0, AHEAD);
  }

  async function ahead() {
    if (preparing) return;
    const [url] = upcoming();
    if (!url) return;
    preparing = true;
    prepared.add(url);
    try { await chrome.runtime.sendMessage({ to: 'background', type: 'prepare', url, data: await fromCache(url) }); } catch { /* the page is translated when it is shown */ }
    preparing = false;
    setTimeout(next, 0);
  }

  async function ask(el, p) {
    const send = body => chrome.runtime.sendMessage({ to: 'background', type: 'page', ...body });
    if (/^https?:/.test(p.source)) {
      const answer = await send({ url: p.source, data: await fromCache(p.source) });
      if (answer?.error !== 'fetch') return answer;
    }
    const data = copyPixels(p.bg || el);
    return data ? send({ data }) : { error: 'This site does not let the picture be read' };
  }

  // The browser already has this picture: hand it over instead of downloading it twice.
  async function fromCache(url) {
    if (new URL(url).origin !== location.origin) return undefined;
    try {
      const r = await fetch(url, { mode: 'same-origin', cache: 'only-if-cached' });
      if (!r.ok) return undefined;
      const blob = await r.blob();
      return await new Promise((ok, fail) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = fail; f.readAsDataURL(blob); });
    } catch { return undefined; }
  }

  function copyPixels(el) {
    try {
      const c = document.createElement('canvas');
      c.width = el.naturalWidth ?? el.width;
      c.height = el.naturalHeight ?? el.height;
      c.getContext('2d').drawImage(el, 0, 0);
      return c.toDataURL('image/jpeg', 0.92);
    } catch { return null; }
  }

  // ---------- showing the English ----------

  async function show(el, p, dataUrl) {
    const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    if (pages.get(el) !== p || !el.isConnected) return;
    const c = document.createElement('canvas');
    c.width = bitmap.width; c.height = bitmap.height;
    c.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    p.note?.remove();
    const old = p.layer;
    p.layer = attach(el, c);
    placeOne(el, p);
    old?.remove();
  }

  // Sits beside the picture, so it scrolls with it and clicks pass through.
  function attach(el, node) {
    node.dataset.mangaOverlay = '';
    const set = (k, v) => node.style.setProperty(k, v, 'important');
    for (const [k, v] of Object.entries({ all: 'initial', position: 'absolute', left: '0', top: '0', margin: '0', padding: '0', border: '0', 'max-width': 'none', 'max-height': 'none', 'pointer-events': 'none', 'z-index': '2147483000' })) set(k, v);
    el.after(node);
    return node;
  }

  function note(el, p, text) {
    const n = document.createElement('div');
    n.textContent = text;
    p.note = attach(el, n);
    for (const [k, v] of Object.entries({ font: '600 13px system-ui, sans-serif', color: '#fff', background: '#1d1d1f', padding: '8px 12px', 'border-radius': '8px' })) n.style.setProperty(k, v, 'important');
    placeOne(el, p);
  }

  function placeOne(el, p) {
    for (const node of [p.layer, p.note]) {
      if (!node) continue;
      if (!node.isConnected) el.after(node); // the site rebuilt its list and dropped the English
      const css = getComputedStyle(el);
      const { x, y, w, h, clip } = pictureBox(el, p.bg, css);
      const shown = visible && w > 0 && css.visibility !== 'hidden' && css.opacity !== '0';
      const set = (k, v) => { if (node.style.getPropertyValue(k) !== v) node.style.setProperty(k, v, 'important'); };
      set('display', shown ? 'block' : 'none');
      if (!shown) continue;
      if (node === p.layer) { set('width', w + 'px'); set('height', h + 'px'); if (clip) set('clip-path', clip); }
      const at = node.getBoundingClientRect();
      const dx = x - at.left, dy = y - at.top;
      if (Math.abs(dx) > 0.5) set('left', parseFloat(node.style.left) + dx + 'px');
      if (Math.abs(dy) > 0.5) set('top', parseFloat(node.style.top) + dy + 'px');
    }
  }

  /** Where the picture itself is drawn: inside borders, padding, object-fit or background-size. */
  function pictureBox(el, bg, css = getComputedStyle(el)) {
    const r = el.getBoundingClientRect(), n = k => parseFloat(css[k]) || 0;
    let x = r.left + n('borderLeftWidth'), y = r.top + n('borderTopWidth');
    let w = r.width - n('borderLeftWidth') - n('borderRightWidth'), h = r.height - n('borderTopWidth') - n('borderBottomWidth');
    if (bg) {
      const nw = bg.naturalWidth, nh = bg.naturalHeight, size = css.backgroundSize;
      let pw = nw, ph = nh;
      if (size === 'contain' || size === 'cover') {
        const s = Math[size === 'contain' ? 'min' : 'max'](w / nw, h / nh);
        pw = nw * s; ph = nh * s;
      } else {
        const [a, b = 'auto'] = size.split(' '), len = (v, full) => v === 'auto' ? null : v.endsWith('%') ? full * parseFloat(v) / 100 : parseFloat(v);
        const sw = len(a, w), sh = len(b, h);
        pw = sw ?? (sh === null ? nw : nw * sh / nh);
        ph = sh ?? pw * nh / nw;
      }
      const at = (v, free) => v?.endsWith('%') ? free * parseFloat(v) / 100 : parseFloat(v) || 0;
      const left = at(css.backgroundPositionX, w - pw), top = at(css.backgroundPositionY, h - ph);
      const cut = v => Math.max(0, v).toFixed(1) + 'px';
      return { x: x + left, y: y + top, w: pw, h: ph, clip: `inset(${cut(-top)} ${cut(left + pw - w)} ${cut(top + ph - h)} ${cut(-left)})` };
    }
    x += n('paddingLeft'); y += n('paddingTop');
    w -= n('paddingLeft') + n('paddingRight'); h -= n('paddingTop') + n('paddingBottom');
    const nw = el.naturalWidth ?? el.width, nh = el.naturalHeight ?? el.height;
    if (css.objectFit === 'contain' || css.objectFit === 'scale-down') {
      const s = Math.min(w / nw, h / nh, css.objectFit === 'scale-down' ? 1 : Infinity);
      x += (w - nw * s) / 2; y += (h - nh * s) / 2; w = nw * s; h = nh * s;
    }
    return { x, y, w, h };
  }

  let frame = 0;
  function place() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      for (const [el, p] of pages) if (p.near && (p.layer || p.note)) placeOne(el, p);
    });
  }

  // A saved fix or name redraws the pages already translated.
  function redo() {
    prepared.clear();
    for (const p of pages.values()) {
      if (p.state === 'done') p.state = 'new';
      else if (p.state === 'working') p.again = true;
    }
    next();
  }

  /** The bubble under a point on screen, for fixer.js. */
  function spotAt(x, y) {
    if (!visible) return null;
    let best = null;
    for (const p of pages.values()) {
      if (!p.layer?.isConnected || !p.spots?.length) continue;
      const r = p.layer.getBoundingClientRect();
      if (!r.width || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      for (const s of p.spots) {
        const box = { left: r.left + s.x * r.width, top: r.top + s.y * r.height, width: s.w * r.width, height: s.h * r.height };
        if (x < box.left || y < box.top || x > box.left + box.width || y > box.top + box.height) continue;
        if (!best || box.width * box.height < best.box.width * best.box.height) best = { ...s, box };
      }
    }
    return best;
  }
  globalThis.mangaOverlay = { spotAt, hasSpots: () => visible && [...pages.values()].some(p => p.layer && p.spots?.length) };

  // ---------- start, stop, react to the page ----------

  let timer = 0;
  const later = () => { timer ||= setTimeout(() => { timer = 0; scan(); next(); }, 100); };
  const WATCH = { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset'] };
  const changes = new MutationObserver(list => {
    if (list.some(m => m.type === 'attributes' ? m.target instanceof HTMLImageElement : [...m.addedNodes, ...m.removedNodes].some(n => n.nodeType === 1 && n.dataset?.mangaOverlay === undefined))) later();
  });
  let ticker = 0;

  function start() {
    if (enabled) return;
    enabled = true;
    changes.observe(document.documentElement, WATCH);
    findInner();
    document.addEventListener('load', later, true);
    addEventListener('scroll', place, { capture: true, passive: true });
    addEventListener('resize', later);
    document.addEventListener('visibilitychange', later);
    // Keeps checking for as long as the page is open, so scrolling never needs a reload.
    // Often on pages with manga or canvases, rarely elsewhere.
    let beat = 0;
    ticker = setInterval(() => {
      if (!chrome.runtime?.id) return stop();
      if (document.hidden) return;
      const manga = [...pages.values()].some(p => p.layer);
      if (beat++ % 3 === 0) { findInner(); later(); }
      else if (manga || document.querySelector('canvas:not([data-manga-overlay])')) later();
      place();
    }, 700);
    loads.observe({ type: 'resource', buffered: true });
    later();
  }

  function stop() {
    enabled = false;
    changes.disconnect();
    loads.disconnect();
    clearInterval(ticker);
    document.removeEventListener('load', later, true);
    removeEventListener('scroll', place, { capture: true });
    removeEventListener('resize', later);
    document.removeEventListener('visibilitychange', later);
    inner.clear();
    for (const [el, p] of [...pages]) forget(el, p);
  }

  async function apply() {
    const { off = false, skip = [] } = await chrome.storage.local.get(['off', 'skip']);
    let site = location.hostname;
    try { site = top.location.hostname; } catch { site = new URL(location.ancestorOrigins?.[location.ancestorOrigins.length - 1] || location.href).hostname; }
    off || skip.includes(site) ? stop() : start();
  }

  // After an update a fresh copy starts in tabs that are already open: tidy up the old one.
  document.dispatchEvent(new Event('manga-overlay-replaced'));
  document.querySelectorAll('[data-manga-overlay]').forEach(n => n.remove());
  document.addEventListener('manga-overlay-replaced', () => { if (!chrome.runtime?.id) stop(); });

  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local') return;
    if (c.ready) { setupNeeded = false; for (const p of pages.values()) { p.note?.remove(); p.note = null; } redo(); later(); } // a new language: look at every page again
    if (c.off || c.skip) apply();
    if (c.fixes || c.names) redo();
  });
  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg.type === 'toggle') { visible = !visible; place(); }
    if (msg.type === 'status' && window === top) {
      const all = [...pages.values()];
      reply({ visible, done: all.filter(p => p.layer).length, working: all.filter(p => p.state === 'working').length, failed: all.filter(p => p.state === 'failed').length });
    }
  });
  apply();
})();
