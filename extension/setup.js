import { getTranslator, LANGUAGES, translatorState } from './engine/translate.js';
const $ = id => document.getElementById(id);

function make(tag, props) { return Object.assign(document.createElement(tag), props); }

function ready() {
  document.querySelector('h1').textContent = 'Ready to read';
  $('text').textContent = 'Open any page in a language marked Ready. The English appears over the original by itself. That includes tabs you already have open.';
  $('note').textContent = 'Press Alt+J at any time to see the original.';
}

for (const [lang, name] of Object.entries(LANGUAGES)) {
  const li = make('li', {}), go = make('button', { textContent: `Get ${name}` });
  const bar = make('progress', { max: 1, value: 0, hidden: true });
  const state = make('span', { className: 'soft', textContent: 'Ready', hidden: true });
  bar.setAttribute('aria-label', `${name} download`);
  li.append(make('b', { textContent: name }), bar, state, go);
  $('packs').append(li);

  const done = () => { go.hidden = bar.hidden = true; state.hidden = false; ready(); };
  go.onclick = async () => {
    go.disabled = true;
    bar.hidden = false;
    $('note').textContent = `Downloading ${name}. Keep this tab open.`;
    try {
      await getTranslator(lang, v => { bar.value = v; });
      done();
      chrome.storage.local.set({ ready: Date.now() });
    } catch (e) {
      go.disabled = false;
      bar.hidden = true;
      $('note').textContent = `The ${name} download did not finish. Check your connection and try again. (${e.message || e})`;
    }
  };

  const now = await translatorState(lang);
  if (now === 'available') done();
  else if (now === 'unsupported' || now === 'unavailable') {
    go.hidden = true;
    state.hidden = false;
    state.textContent = 'Not available in this browser';
    $('note').textContent = 'Please use Google Chrome on a computer.';
  }
}
