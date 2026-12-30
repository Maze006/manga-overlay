// Fixed rules first, Chrome's built-in offline translator for the rest.
import { plainSpeech } from './casual.js';
import { phraseKorean, plainKorean } from './korean.js';
import { findNames, prepareNames, respell } from './own.js';

const PHRASES = {
  'え': 'Eh?', 'えっ': 'Huh?', 'ええ': 'Yes.', 'えええ': 'Whaaat?!', 'ええっ': 'What?!', 'はい': 'Yes.', 'はいっ': 'Yes!',
  'うん': 'Yeah.', 'ううん': 'Nuh-uh.', 'いや': 'No...', 'いいえ': 'No.', 'あ': 'Ah.', 'あっ': 'Ah!', 'ああ': 'Yeah.', 'おい': 'Hey!',
  'おお': 'Ooh!', 'おっ': 'Oh!', 'ん': 'Hm?', 'んっ': 'Mm!', 'は': 'Huh?', 'はぁ': 'Haah...', 'はあ': 'Haah...', 'ふう': 'Phew...', 'ふぅ': 'Phew...',
  'ふん': 'Hmph.', 'へえ': 'Ooh...', 'へぇ': 'Ooh...', 'ほら': 'Look!', 'ねえ': 'Hey...', 'ねぇ': 'Hey...', 'なに': 'What?', '何': 'What?',
  'なにっ': 'What?!', '何っ': 'What?!', 'なんだ': 'What is it?', '何だ': 'What is it?', 'なんだと': 'What did you say?!', '何だと': 'What did you say?!',
  'くそ': 'Damn it!', 'くそっ': 'Damn it!', 'クソ': 'Damn it!', 'ちっ': 'Tch!', 'チッ': 'Tch!', 'くっ': 'Ngh!', 'うっ': 'Ugh!', 'うわっ': 'Whoa!',
  'うわあ': 'Waaah!', 'うわああ': 'Waaaah!', 'きゃあ': 'Eeek!', 'きゃっ': 'Eek!', 'やった': 'I did it!', 'よし': 'All right!', 'よしっ': 'All right!',
  'まさか': "It can't be...", 'そんな': 'No way...', 'なるほど': 'I see.', 'そうか': 'I see...', 'そうだ': "That's right.", 'すごい': 'Amazing!',
  'すげえ': 'Awesome!', 'すげぇ': 'Awesome!', 'やめろ': 'Stop it!', 'やめて': 'Stop!', '待て': 'Wait!', '待って': 'Wait!', 'まて': 'Wait!',
  '逃げろ': 'Run!', '行くぞ': "Let's go!", 'いくぞ': "Let's go!", 'ありがとう': 'Thank you.', 'ごめん': 'Sorry.', 'すみません': 'Excuse me.',
  'おはよう': 'Good morning.', 'ただいま': "I'm home.", 'おかえり': 'Welcome back.', 'いただきます': "Let's eat!", 'お前': 'You...', 'おまえ': 'You...',
  'いってきます': "I'm off!", '行ってきます': "I'm off!", 'いってらっしゃい': 'Have a good day!', '行ってらっしゃい': 'Have a good day!',
  'ごちそうさま': 'Thanks for the food!', 'ごちそうさまでした': 'Thanks for the food!', 'おはよ': 'Morning!', 'おやすみ': 'Good night.',
  'さようなら': 'Goodbye.', 'またね': 'See you!', 'バイバイ': 'Bye-bye!', 'もしもし': 'Hello?', 'ふぁ': '*yawn*', 'ふあ': '*yawn*',
  'うるせえ': 'Shut up!', 'うるさい': 'Shut up!', 'うっせえ': 'Shut up!', '黙れ': 'Shut up!', 'ふざけるな': 'Quit messing around!', 'ふざけんな': 'Quit messing around!',
  '冗談じゃない': "You've got to be kidding me!", '面倒くさい': 'What a pain.', 'めんどくさい': 'What a pain.', '知らない': "I don't know.", '知らん': "I don't know.",
  'わからない': "I don't know.", 'わかんない': "I don't know.", 'マジ': 'Seriously?', 'マジで': 'Seriously?', 'マジかよ': 'Are you serious?!', 'マジですか': 'Seriously?',
  'やばい': 'Oh crap!', 'ヤバい': 'Oh crap!', 'ヤバイ': 'Oh crap!', '遅刻だ': "I'm late!", '遅い': "You're late!", '痛い': 'Ouch!', '寒い': "It's cold...", '嘘': 'No way!', 'うそ': 'No way!',
  '嘘だろ': 'No way!', '腹減った': "I'm hungry.", '助けて': 'Help me!', '何と言った': 'What did you say?', '仕方ない': "It can't be helped.", 'しょうがない': "It can't be helped.",
  '黙ってろ': 'Shut up!', 'うるさい黙ってろ': 'Shut up!', 'うるさい黙れ': 'Shut up!', '嫌': 'No!', 'そんなわけない': 'No way!', 'そんなわけあるか': 'As if!',
  '見ていられない': "I can't watch this.", 'だるい': 'Ugh, what a drag...', 'あーあ': 'Aww...',
  '放せ': 'Let go!', '離せ': 'Let go!', '頑張れ': 'You can do it!', 'がんばれ': 'You can do it!', '頑張って': 'Good luck!', '死ね': 'Die!', '来るな': 'Stay back!',
  // sound effects
  'ドキ': '*ba-dump*', 'ドキドキ': '*ba-dump ba-dump*', 'ドキッ': '*ba-dump!*', 'ドン': '*BOOM*', 'ドーン': '*BOOOM*', 'バン': '*BANG*',
  'バタン': '*SLAM*', 'ゴゴゴ': '*rumble*', 'ゴゴゴゴ': '*RUMBLE*', 'ザワ': '*murmur*', 'ザワザワ': '*murmur murmur*', 'ザッ': '*step*',
  'シーン': '*silence*', 'ニヤ': '*smirk*', 'ニヤリ': '*smirk*', 'ニコ': '*smile*', 'ニコッ': '*smile*', 'ガタ': '*clatter*', 'ガタッ': '*clatter*',
  'ガチャ': '*click*', 'ピンポーン': '*ding-dong*', 'ビクッ': '*flinch*', 'ハッ': '*gasp*', 'ゴクリ': '*gulp*', 'キラキラ': '*sparkle*',
};

const KANA = /[\u3041-\u3096\u30a1-\u30fa]/;
const JAPANESE = /[\u3041-\u3096\u30a1-\u30fa\u3400-\u9fff]/;
export const hasKana = s => KANA.test(s);
/** Rejects drawings misread as a jumble of Latin and kana. */
export function mostlyJapanese(s) {
  const letters = [...s].filter(c => /[\p{L}\p{N}]/u.test(c));
  if (/^[一二三十口日ロエニハー]*$/.test(letters.join(''))) return false; // straight lines in the art
  return letters.length > 0 && letters.filter(c => JAPANESE.test(c) || c === 'ー').length >= letters.length * 0.7;
}

export function tidyJapanese(s) {
  return s.replace(/\s+/g, '')
    .replace(/[.．・･。]{2,}|…+|‥+/g, '…')
    .replace(/[〜～]/g, 'ー').replace(/ー{2,}/g, 'ー')
    .replace(/[!！]/g, '！').replace(/[?？]/g, '？')
    .replace(/！{2,}/g, '！').replace(/？{2,}/g, '？')
    .replace(/[♥♡♪☆★]/g, '');
}

function tidyEnglish(s, ja) {
  let t = s.trim().replace(/…/g, '...').replace(/\.{4,}/g, '...').replace(/\s+/g, ' ');
  const shout = /[！!]/.test(ja), ask = /[？?]/.test(ja);
  t = t.replace(/[!?. ]*[!?.]$/, m => m === '...' ? m : ask && shout ? '?!' : ask ? '?' : shout ? '!' : m);
  if (/[a-z0-9]$/i.test(t)) t += ask && shout ? '?!' : ask ? '?' : shout ? '!' : /(…|\.\.\.)$/.test(ja) ? '...' : '.';
  return t;
}

export function phrase(ja) {
  const core = ja.replace(/[！？…。、ー]+$/g, '').replace(/^[…、]+/, '');
  const plain = core.replace(/ー/g, ''); // いただきまーす is still いただきます
  const bare = core.length > 2 ? core.replace(/[なよねぞぜさ]$/, '') : core; // うるさいな, 遅いぞ
  const hit = [core, plain, bare].filter(k => Object.hasOwn(PHRASES, k)).map(k => PHRASES[k])[0];
  return hit ? withTone(hit, ja) : null;
}

// Known phrases follow the bubble: a shout ends in "!", a question in "?".
function withTone(hit, ja) {
  if (hit.startsWith('*')) return hit;
  const shout = /[！!]/.test(ja), ask = /[？?]/.test(ja);
  return shout || ask ? hit.replace(/[.!?]+$/, ask && shout ? '?!' : ask ? '?' : '!') : hit;
}

/** Languages this extension can read, by the name shown to the reader. */
export const LANGUAGES = { ja: 'Japanese', ko: 'Korean' };
const translators = {};
export async function translatorState(lang) {
  if (!('Translator' in self)) return 'unsupported';
  return Translator.availability({ sourceLanguage: lang, targetLanguage: 'en' });
}
/** Languages whose pack is on this PC. Only these are looked for on a page. */
export async function readyLanguages() {
  const all = Object.keys(LANGUAGES);
  const states = await Promise.all(all.map(translatorState));
  return all.filter((_, i) => states[i] === 'available');
}
export function getTranslator(lang, onProgress) {
  return translators[lang] ||= Translator.create({
    sourceLanguage: lang, targetLanguage: 'en',
    monitor: m => onProgress && m.addEventListener('downloadprogress', e => onProgress(e.loaded)),
  }).catch(e => { translators[lang] = null; throw e; });
}

let fixes = {}, names = [];
export function setOwnWords(own = {}) {
  fixes = own.fixes || {};
  names = prepareNames(own.names);
}

/** English for one bubble. A reader's fix always wins; an empty fix keeps the original. */
export async function translate(text, lang = 'ja') {
  return Object.hasOwn(fixes, text) ? fixes[text] : lang === 'ko' ? korean(text) : line(text);
}

async function korean(ko) {
  const known = s => { const hit = phraseKorean(s) ?? phraseKorean(plainKorean(s)); return hit && withTone(hit, s); };
  const whole = known(ko);
  if (whole) return whole;
  const parts = ko.match(/[^!?.]+[!?.]*\s*/g) || [ko];
  if (parts.length < 2 || !parts.some(known)) return machine(ko, 'ko');
  const out = [];
  for (const p of parts) out.push(known(p) ?? await machine(p.trim(), 'ko'));
  return out.join(' ');
}

async function line(ja) {
  const whole = phrase(ja) ?? phrase(plainSpeech(ja));
  if (whole) return whole;
  // やべえ、遅刻だ！ -> a known phrase next to another sentence is handled on its own.
  const [, first, rest] = ja.match(/^([^、！？。…]{2,6})、(.+)$/) || [];
  // ああ and お前 mean too many things to translate apart from their sentence.
  const opener = first && !/^(ああ|お前|おまえ|てめ.*)$/.test(first) && (phrase(first) ?? phrase(plainSpeech(first)));
  if (opener) return `${opener} ${await line(rest)}`;
  const parts = ja.match(/[^！？。]+[！？。…]*/g) || [ja];
  if (parts.length > 1 && parts.some(p => phrase(plainSpeech(p)))) {
    const out = [];
    for (const p of parts) out.push(phrase(p) ?? phrase(plainSpeech(p)) ?? await machine(p));
    return out.join(' ');
  }
  return machine(ja);
}

async function machine(ja, lang = 'ja') {
  const t = await getTranslator(lang);
  const { ja: text, used } = findNames(lang === 'ko' ? plainKorean(ja) : plainSpeech(ja), names);
  let english = respell(await t.translate(text), used);
  const kept = s => used.every(n => s.search(n.said) >= 0);
  if (!kept(english)) {
    // The translator read a name its own way: put the wanted spelling in and ask again.
    let spelled = text;
    for (const n of used) spelled = spelled.replaceAll(n.ja, n.en);
    const second = await t.translate(spelled);
    if (kept(second)) english = second;
  }
  for (const n of used) english = english.replace(n.said, n.en);
  return tidyEnglish(english, ja);
}
