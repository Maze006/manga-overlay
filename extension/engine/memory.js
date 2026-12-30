// Remembers the text read from each picture, so a page opened again skips the slow part.
// Stored in this browser only: a fingerprint of the picture and its text, never the picture.
const ENGINE = 1; // raise when detect.js or ocr.js changes what it finds
const MOST = 3000;
let opening;

function db() {
  return opening ||= new Promise((ok, fail) => {
    const r = indexedDB.open('manga-overlay', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages', { keyPath: 'id' }).createIndex('at', 'at');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }).catch(e => { opening = null; throw e; });
}
const done = request => new Promise((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
const store = async mode => (await db()).transaction('pages', mode).objectStore('pages');

export async function recall(id) {
  try {
    const page = await done((await store('readonly')).get(id));
    // Pages kept before Korean was added were read as Japanese.
    return page?.engine === ENGINE ? { lang: page.lang || 'ja', tried: page.tried || ['ja'], reads: new Map(page.reads), complete: true } : null;
  } catch { return null; }
}

export async function remember(id, { lang, tried, reads }) {
  try {
    const pages = await store('readwrite');
    await done(pages.put({ id, engine: ENGINE, lang, tried, reads: [...reads], at: Date.now() }));
    let extra = await done(pages.count()) - MOST;
    if (extra <= 0) return;
    pages.index('at').openCursor().onsuccess = e => { const c = e.target.result; if (c && extra-- > 0) { c.delete(); c.continue(); } };
  } catch { /* remembering is a bonus: reading works without it */ }
}

export const countPages = async () => done((await store('readonly')).count());
export const forgetPages = async () => done((await store('readwrite')).clear());
