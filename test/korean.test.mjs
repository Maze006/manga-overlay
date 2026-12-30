// Run: node test/korean.test.mjs
import { hasHangul, mostlyKorean, phraseKorean, plainKorean, tidyKorean } from '../extension/engine/korean.js';
import { findNames, prepareNames } from '../extension/engine/own.js';
const names = prepareNames([{ ja: '지훈', en: 'Jihoon' }, { ja: '수아', en: 'Sua' }]);
const who = s => findNames(s, names).used.map(n => n.en).join();
const groups = [
  [tidyKorean, { '야,너 지금': '야, 너 지금', '설마…범인이': '설마... 범인이', '안 돼!!': '안 돼!', '눈빛|변했다': '눈빛이변했다', '갔다.그리고': '갔다. 그리고', '뭐 ?!': '뭐?!', '3.5배': '3.5배' }],
  [plainKorean, { '뭐, 뭐야?!': '뭐야?!', '너... 너 누구야': '너 누구야', '고마워 ㅋㅋ': '고마워', 'ㅋㅋㅋ': 'ㅋㅋㅋ', '아, 진짜 짜증나!': '아, 진짜 짜증나!', '가자~': '가자' }],
  [phraseKorean, { '고마워!': 'Thank you.', '안 돼!': 'No!', '하지 마!': "Don't!", '괜찮아?': 'Are you okay?', '괜찮아.': "It's okay.", 'ㅋㅋㅋ': 'LOL', '두근두근': '*ba-dump ba-dump*', '학교에 가자': undefined, 'constructor': undefined }],
  [mostlyKorean, { '뭐?': true, '이': false, 'ㅣ': false, '1234': false, 'HELLO': false, 'S급 헌터': true, 'ㅋㅋㅋ': true }],
  [hasHangul, { '고마워': true, '뭐?': false, 'ネッシー': false }],
  [who, { '지훈아, 빨리 와!': 'Jihoon', '지훈이가 돌아왔다': 'Jihoon', '지훈 씨': 'Jihoon', '강지훈': '', '지훈탁': '', '수아는 어디?': 'Sua', '박수아': '' }],
];
let bad = 0, all = 0;
for (const [f, cases] of groups) for (const [from, want] of Object.entries(cases)) { all++; const got = f(from); if (got !== want) { bad++; console.log(`${f.name}: ${from}\n   got  ${got}\n   want ${want}`); } }
console.log(`${all - bad} of ${all} right`);
process.exitCode = bad ? 1 : 0;
