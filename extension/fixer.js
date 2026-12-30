// Alt+click a bubble (or use "Fix a translation" in the popup) to correct it or save a name.
(() => {
  const overlay = globalThis.mangaOverlay;
  let fixing = false, armed = false, current = null;
  let host, root, $;

  const STYLE = `
    :host { all: initial; color-scheme: light dark; }
    * { box-sizing: border-box; }
    .frame { position: fixed; border: 2px solid #c2334d; border-radius: 6px; pointer-events: none; }
    .bar, .card { position: fixed; font: 14px/1.45 system-ui, sans-serif; background: light-dark(#fff, #1d1d1f); color: light-dark(#1d1d1f, #f2f2f2); box-shadow: 0 2px 6px #0003, 0 12px 32px #0004; border-radius: 10px; }
    .bar { left: 50%; bottom: 20px; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 16px; white-space: nowrap; }
    .card { width: 320px; max-height: calc(100vh - 16px); overflow: auto; padding: 16px; display: grid; gap: 12px; }
    h2 { font-size: 15px; margin: 0; }
    p { margin: 0; }
    form { display: grid; gap: 8px; }
    form + form { border-top: 1px solid light-dark(#ddd, #3a3a3d); padding-top: 12px; }
    label { display: grid; gap: 4px; font-size: 13px; color: light-dark(#555, #b5b5b8); }
    .ja { font-size: 17px; line-height: 1.5; user-select: text; cursor: text; overflow-wrap: anywhere; }
    .soft { font-size: 13px; color: light-dark(#555, #b5b5b8); }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .row { display: flex; gap: 8px; }
    textarea, input { font: 14px/1.45 system-ui, sans-serif; width: 100%; padding: 8px; border: 1px solid light-dark(#aaa, #636366); border-radius: 6px; background: light-dark(#fff, #2a2a2d); color: inherit; }
    label textarea, label input { color: light-dark(#1d1d1f, #f2f2f2); }
    textarea { resize: vertical; min-height: 64px; }
    button { font: 600 14px system-ui, sans-serif; padding: 8px 14px; border: 1px solid transparent; border-radius: 8px; background: #c2334d; color: #fff; cursor: pointer; }
    button.quiet { background: none; color: inherit; border-color: light-dark(#aaa, #636366); }
    :focus-visible { outline: 2px solid #c2334d; outline-offset: 2px; }
    [hidden] { display: none !important; }`;

  const HTML = `
    <div class="frame" hidden></div>
    <div class="bar" hidden><span>Click a bubble to fix it</span><button class="quiet" id="done">Done</button></div>
    <div class="card" role="dialog" aria-label="Fix this bubble" hidden>
      <h2>Fix this bubble</h2>
      <p class="ja" id="ja"></p>
      <form id="fix">
        <label>English <textarea id="en" rows="3"></textarea></label>
        <p class="soft">Leave it empty to keep the original.</p>
        <div class="row"><button>Save</button><button type="button" class="quiet" id="undo">Undo my fix</button><button type="button" class="quiet" id="close">Cancel</button></div>
      </form>
      <form id="name">
        <p class="soft">Always spell a name the same way. Select it in the text above, or type it.</p>
        <div class="pair"><label>Original name <input id="nameJa" required></label><label>English name <input id="nameEn" required></label></div>
        <p class="soft" id="problem" role="alert" hidden></p>
        <div class="row"><button class="quiet">Save name</button></div>
      </form>
    </div>`;

  function build() {
    if (host?.isConnected) return;
    host = document.createElement('div');
    host.dataset.mangaOverlay = '';
    host.style.cssText = 'all: initial !important; position: fixed !important; inset: 0 auto auto 0 !important; z-index: 2147483647 !important;';
    root = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLE);
    root.adoptedStyleSheets = [sheet]; // works where the site forbids inline styles
    root.append(new DOMParser().parseFromString(HTML, 'text/html').body);
    $ = q => root.querySelector(q);
    $('#done').onclick = () => setFixing(false);
    $('#close').onclick = close;
    $('#fix').onsubmit = e => { e.preventDefault(); saveFix($('#en').value.trim()); };
    $('#undo').onclick = () => saveFix(null);
    $('#name').onsubmit = e => { e.preventDefault(); saveName(); };
    $('#ja').onmouseup = () => { const t = root.getSelection()?.toString().trim(); if (t) { $('#nameJa').value = t; $('#nameEn').focus(); } };
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'touchstart']) host.addEventListener(type, e => e.stopPropagation());
  }

  // ---------- saving ----------

  async function saveFix(english) {
    const { fixes = {} } = await chrome.storage.local.get('fixes');
    if (english === null) delete fixes[current.ja];
    else fixes[current.ja] = english;
    await chrome.storage.local.set({ fixes });
    close();
  }

  async function saveName() {
    const ja = $('#nameJa').value.trim(), en = $('#nameEn').value.trim();
    if (!/[\u3041-\u3096\u30a1-\u30fa\u3400-\u9fff々가-힣]/.test(ja) || !en) {
      $('#problem').textContent = 'The first box needs the name in Japanese or Korean letters.';
      $('#problem').hidden = false;
      return;
    }
    const { names = [] } = await chrome.storage.local.get('names');
    await chrome.storage.local.set({ names: [...names.filter(n => n.ja !== ja), { ja, en }] });
    close();
  }

  // ---------- opening and closing ----------

  async function open(spot) {
    build();
    current = spot;
    const { fixes = {} } = await chrome.storage.local.get('fixes');
    if (!host.isConnected) (document.fullscreenElement || document.documentElement).append(host);
    $('#ja').textContent = spot.ja;
    $('#ja').lang = $('#nameJa').lang = spot.lang || 'ja';
    $('#en').value = spot.en;
    $('#undo').hidden = !Object.hasOwn(fixes, spot.ja);
    $('#nameJa').value = $('#nameEn').value = '';
    $('#problem').hidden = true;
    const card = $('.card'), { box } = spot;
    card.hidden = false;
    frame(box);
    const w = card.offsetWidth, h = card.offsetHeight;
    const right = box.left + box.width + 12;
    const left = right + w <= innerWidth - 8 ? right : Math.max(8, box.left - w - 12);
    card.style.left = `${left}px`;
    card.style.top = `${Math.max(8, Math.min(box.top, innerHeight - h - 8))}px`;
    $('#en').focus();
    $('#en').select();
  }

  function close() {
    current = null;
    if (!root) return;
    $('.card').hidden = $('.frame').hidden = true;
    if (!fixing) host.remove();
  }

  function setFixing(on) {
    if (on && !overlay.hasSpots()) return;
    fixing = on;
    if (on) {
      build();
      (document.fullscreenElement || document.documentElement).append(host);
      $('.bar').hidden = false;
    } else if (root) { $('.bar').hidden = true; close(); }
  }

  function frame(box) {
    const f = $('.frame');
    f.hidden = !box;
    if (box) Object.assign(f.style, { left: `${box.left - 3}px`, top: `${box.top - 3}px`, width: `${box.width + 6}px`, height: `${box.height + 6}px` });
  }

  // ---------- listening without getting in the site's way ----------

  const swallow = e => { e.preventDefault(); e.stopImmediatePropagation(); };

  function onPress(e) {
    if (!e.isTrusted || e.target === host) return;
    if (e.type === 'pointerdown') {
      armed = e.button === 0 && (fixing || e.altKey) && (fixing || !!overlay.spotAt(e.clientX, e.clientY));
      if (!armed && current) close();
    }
    if (!armed) return;
    swallow(e); // the site must not turn the page or follow a link
    if (e.type !== 'click') return;
    armed = false;
    const spot = overlay.spotAt(e.clientX, e.clientY);
    if (spot) open(spot);
    else close();
  }
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) addEventListener(type, onPress, true);

  addEventListener('mousemove', e => {
    if (!fixing || current || e.target === host) return;
    frame(overlay.spotAt(e.clientX, e.clientY)?.box);
  }, { capture: true, passive: true });
  addEventListener('scroll', e => { if (root && host.isConnected && e.target !== host) current ? close() : frame(null); }, { capture: true, passive: true });

  function onKey(e) {
    if (!fixing && !current) return;
    if (e.type === 'keydown' && e.key === 'Escape') { swallow(e); return current ? close() : setFixing(false); }
    if (e.target !== host) return;
    if (e.type === 'keydown' && e.key === 'Enter' && e.ctrlKey) { swallow(e); $('#fix').requestSubmit(); return; }
    e.stopImmediatePropagation(); // typing here must not trigger the site's shortcuts
  }
  for (const type of ['keydown', 'keypress', 'keyup']) addEventListener(type, onKey, true);

  chrome.runtime.onMessage.addListener(msg => { if (msg.type === 'fix') setFixing(true); });
})();
