import { newMemo, Paused, translatePage } from './engine/pipeline.js';
import { loadReader } from './engine/ocr.js';
import { forgetPages, recall, remember } from './engine/memory.js';
import { getTranslator, readyLanguages, setOwnWords, translate } from './engine/translate.js';

const IDLE_MS = 60_000; // free all memory after a minute without manga
const base = chrome.runtime.getURL('/');
const urgent = [], ahead = []; // pages on screen always go before pages prepared early
const memos = new Map();   // picture fingerprint -> texts read from it
const results = new Map(); // address or fingerprint -> finished English layer
let ownKey = '', langKey = '', running = false, idle;

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.to !== 'reader') return;
  if (msg.type === 'forget') { memos.clear(); results.clear(); forgetPages().catch(() => {}); return; }
  (msg.type === 'prepare' ? ahead : urgent).push({ msg, reply });
  pump();
  return true;
});

async function pump() {
  if (running) return;
  running = true;
  clearTimeout(idle);
  while (urgent.length || ahead.length) {
    const early = !urgent.length;
    const job = early ? ahead.shift() : urgent.shift();
    try {
      const result = await run(job.msg, early ? () => urgent.length > 0 : undefined);
      job.reply(early ? { ok: !result.error } : result);
    } catch (e) {
      if (e instanceof Paused) ahead.unshift(job);
      else job.reply({ error: String(e.message || e) });
    }
  }
  running = false;
  idle = setTimeout(() => chrome.runtime.sendMessage({ to: 'background', type: 'idle' }), IDLE_MS);
}

async function run({ url, data, own, secret }, pause) {
  const words = JSON.stringify(own);
  if (words !== ownKey) { ownKey = words; results.clear(); setOwnWords(own); }
  const langs = await readyLanguages();
  if (!langs.length) return { error: 'setup' };
  if (langs.join() !== langKey) { langKey = langs.join(); results.clear(); } // a new language: look at every page again
  if (url && results.has(url)) return results.get(url);
  // The language of the last manga goes first, so the other reader is rarely started.
  const last = localStorage.getItem('last');
  langs.sort((a, b) => (b === last) - (a === last));

  // Start both up while the picture is still arriving.
  loadReader(base, langs[0]).catch(() => {});
  getTranslator(langs[0]).catch(() => {});

  let blob;
  try {
    let r = await fetch(data || url, data ? {} : { credentials: 'include', cache: 'force-cache' });
    // Chrome also keeps failed answers. Without this one bad moment would block the picture for good.
    if (!r.ok) r = await fetch(url, { credentials: 'include', cache: 'reload' });
    if (!r.ok) throw new Error(r.status);
    blob = await r.blob();
  } catch { return { error: 'fetch' }; }
  const id = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('');
  if (results.has(id)) return results.get(id);

  let memo = memos.get(id);
  if (!memo) {
    memo = await recall(id) || newMemo();
    keep(memos, id, memo, 80);
  }
  const known = memo.complete ? memo.tried.length : 0;
  const bitmap = await createImageBitmap(blob);
  try {
    const { layer, spots, lang, time } = await translatePage(bitmap, l => loadReader(base, l), translate, langs, memo, pause);
    if (memo.tried.length > known && !secret) remember(id, memo);
    if (lang) localStorage.setItem('last', lang);
    const t = performance.now();
    const result = layer ? { count: spots.length, spots, lang, time, layer: await toDataUrl(await layer.convertToBlob({ type: 'image/png' })) } : { count: 0, time };
    time.pack = Math.round(performance.now() - t);
    keep(results, id, result, 24);
    if (url) keep(results, url, result, 24);
    return result;
  } finally { bitmap.close(); }
}

function keep(map, key, value, most) {
  map.delete(key);
  map.set(key, value);
  if (map.size > most) map.delete(map.keys().next().value);
}

function toDataUrl(blob) {
  return new Promise((ok, fail) => {
    const f = new FileReader();
    f.onload = () => ok(f.result);
    f.onerror = () => fail(f.error);
    f.readAsDataURL(blob);
  });
}
