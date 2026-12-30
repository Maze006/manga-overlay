import { countPages, forgetPages } from './engine/memory.js';

const $ = id => document.getElementById(id);
const load = async () => { const { names = [], fixes = {} } = await chrome.storage.local.get(['names', 'fixes']); return { names, fixes }; };

function row(ja, en, save, remove) {
  const li = document.createElement('li');
  const from = Object.assign(document.createElement('span'), { textContent: ja, lang: /[가-힣]/.test(ja) ? 'ko' : 'ja' });
  const to = Object.assign(document.createElement('input'), { value: en, placeholder: 'Kept as it is' });
  to.setAttribute('aria-label', `English for ${ja}`);
  to.onchange = () => save(to.value.trim());
  const drop = Object.assign(document.createElement('button'), { textContent: 'Remove', className: 'quiet' });
  drop.setAttribute('aria-label', `Remove ${ja}`);
  drop.onclick = remove;
  li.append(from, to, drop);
  return li;
}

async function draw() {
  const { names, fixes } = await load();
  $('names').replaceChildren(...names.map(n => row(n.ja, n.en,
    async en => { if (!en) return draw(); const now = (await load()).names; await chrome.storage.local.set({ names: now.map(x => x.ja === n.ja ? { ...x, en } : x) }); },
    async () => chrome.storage.local.set({ names: (await load()).names.filter(x => x.ja !== n.ja) }))));
  $('fixes').replaceChildren(...Object.entries(fixes).reverse().map(([ja, en]) => row(ja, en,
    async value => chrome.storage.local.set({ fixes: { ...(await load()).fixes, [ja]: value } }),
    async () => { const now = (await load()).fixes; delete now[ja]; await chrome.storage.local.set({ fixes: now }); })));
  $('none').hidden = Object.keys(fixes).length > 0;
}

$('add').onsubmit = async e => {
  e.preventDefault();
  const ja = $('ja').value.trim(), en = $('en').value.trim();
  const ok = /[\u3041-\u3096\u30a1-\u30fa\u3400-\u9fff々가-힣]/.test(ja) && en;
  $('problem').hidden = !!ok;
  if (!ok) { $('problem').textContent = 'The first box needs the name in Japanese or Korean letters.'; return; }
  await chrome.storage.local.set({ names: [...(await load()).names.filter(n => n.ja !== ja), { ja, en }] });
  $('add').reset();
  $('ja').focus();
};
async function showCount() {
  const n = await countPages().catch(() => 0);
  $('count').textContent = n ? `${n} ${n === 1 ? 'page' : 'pages'} remembered. They open faster the next time. Only their text is kept, not the pictures.`
    : 'None yet. Pages you have read open faster the next time.';
  $('forget').hidden = !n;
}
$('forget').onclick = async () => {
  chrome.runtime.sendMessage({ to: 'reader', type: 'forget' }).catch(() => {});
  await forgetPages();
  showCount();
};
showCount();
chrome.storage.onChanged.addListener(c => { if (c.names || c.fixes) draw(); });
draw();
