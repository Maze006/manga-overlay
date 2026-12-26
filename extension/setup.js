import { getTranslator, translatorState } from './engine/translate.js';
const $ = id => document.getElementById(id);

function done() {
  document.querySelector('h1').textContent = 'Ready to read';
  $('text').textContent = 'Open any manga page. The English appears over the Japanese by itself. That includes manga tabs you already have open.';
  $('go').hidden = $('bar').hidden = true;
  $('note').textContent = 'Press Alt+J at any time to see the original.';
  chrome.storage.local.set({ ready: Date.now() });
}

const state = await translatorState();
if (state === 'available') done();
else if (state === 'unsupported' || state === 'unavailable') {
  $('go').hidden = true;
  $('note').textContent = 'This browser cannot translate Japanese on its own. Please use Google Chrome on a computer.';
}

$('go').onclick = async () => {
  $('go').disabled = true;
  $('bar').hidden = false;
  $('note').textContent = 'Downloading. Keep this tab open.';
  try {
    await getTranslator(v => { $('bar').value = v; });
    done();
  } catch (e) {
    $('go').disabled = false;
    $('bar').hidden = true;
    $('note').textContent = `The download did not finish. Check your connection and try again. (${e.message || e})`;
  }
};
