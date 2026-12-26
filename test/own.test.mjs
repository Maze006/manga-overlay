// Run: node test/own.test.mjs
import { findNames, prepareNames, respell } from '../extension/engine/own.js';
const names = prepareNames([{ ja: '奈央', en: 'Nao' }, { ja: '山田', en: 'Yamada' }, { ja: 'はる', en: 'Haru' }, { ja: 'ルフィ', en: 'Luffy' }, { ja: '大月圭吾', en: 'Keigo Otsuki' }]);
const cases = [
  ['奈な央おさん', '奈央さん', 'Nao'], ['奈央の鞄', '奈央の鞄', 'Nao'], ['山の田んぼ', '山の田んぼ', ''], ['山田君！', '山田君！', 'Yamada'], ['はるちゃん', 'はるちゃん', 'Haru'],
  ['はるばる来た', 'はるばる来た', ''], ['お前がルフィか', 'お前がルフィか', 'Luffy'], ['ルフィアだ', 'ルフィアだ', ''], ['この大月圭吾一生の不覚', 'この大月圭吾一生の不覚', 'Keigo Otsuki'], ['今日は雨だ', '今日は雨だ', ''],
];
let bad = 0;
for (const [from, want, who] of cases) { const { ja, used } = findNames(from, names); const got = used.map(n => n.en).join(); if (ja !== want || got !== who) { bad++; console.log(from, '->', ja, got, '| want', want, who); } }
const spelling = [
  ["This Keigo Otsuki's ignorance", '大月圭吾', 'Keigo Ohtsuki', "This Keigo Ohtsuki's ignorance"], ["It's good", '奈央', 'Nao', "It's good"], ['Good morning everyone', '未央', 'Mio', 'Good morning everyone'],
  ['Are you Rufi?', 'ルフィ', 'Luffy', 'Are you Rufi?'], ['Thank you Nao', '奈央', 'Nao', 'Thank you Nao'], ['Daigetsu is here', '大月', 'Otsuki', 'Daigetsu is here'],
];
for (const [from, ja, en, want] of spelling) { cases.push(0); const got = respell(from, prepareNames([{ ja, en }])); if (got !== want) { bad++; console.log(from, '->', got, '| want', want); } }
console.log(`${cases.length - bad} of ${cases.length} right`);
process.exitCode = bad ? 1 : 0;
