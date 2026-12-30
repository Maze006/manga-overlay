import { LANGUAGES, readyLanguages, translatorState } from './engine/translate.js';
const $ = id => document.getElementById(id);

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const host = /^https?:/.test(tab?.url || '') ? new URL(tab.url).hostname : '';
const { off = false, skip = [] } = await chrome.storage.local.get(['off', 'skip']);

$('on').checked = !off;
$('here').checked = !skip.includes(host);
$('site').textContent = host || 'this site';
$('siteRow').hidden = !host;

$('on').onchange = () => { chrome.storage.local.set({ off: !$('on').checked }); setTimeout(status, 400); };
$('here').onchange = async () => {
  const { skip = [] } = await chrome.storage.local.get('skip');
  const rest = skip.filter(s => s !== host);
  await chrome.storage.local.set({ skip: $('here').checked ? rest : [...rest, host] });
  setTimeout(status, 400);
};
$('setup').onclick = () => { chrome.tabs.create({ url: 'setup.html' }); window.close(); };

$('fix').onclick = async () => { await chrome.tabs.sendMessage(tab.id, { type: 'fix' }).catch(() => {}); window.close(); };
$('words').onclick = () => { chrome.runtime.openOptionsPage(); window.close(); };

const unsupported = await translatorState('ja') === 'unsupported';
const have = await readyLanguages();
const missing = Object.keys(LANGUAGES).filter(l => !have.includes(l));
$('setup').textContent = have.length ? `Add ${missing.map(l => LANGUAGES[l]).join(' and ')}` : 'Finish setup';
$('setup').className = have.length ? 'quiet' : '';
$('setup').hidden = unsupported || !missing.length;

async function status() {
  $('fix').disabled = true;
  if (!$('on').checked) { $('status').textContent = 'Turned off everywhere.'; return; }
  if (host && !$('here').checked) { $('status').textContent = 'Turned off on this site.'; return; }
  if (unsupported) { $('status').textContent = 'This browser has no built-in translator. Use Google Chrome.'; return; }
  const s = host && await chrome.tabs.sendMessage(tab.id, { type: 'status' }, { frameId: 0 }).catch(() => null);
  $('fix').disabled = !s?.done || !s.visible;
  $('status').textContent = !s ? 'Open a manga page to start.'
    : s.working ? `Translating… ${s.done} done so far.`
    : s.done ? `${s.done} ${s.done === 1 ? 'picture' : 'pictures'} translated here.`
    : s.failed ? 'This site does not let its pictures be read.'
    : `No ${have.map(l => LANGUAGES[l]).join(' or ')} text found in the pictures here yet. Ordinary web text is not translated.`;
}
status();
setInterval(status, 1000);
