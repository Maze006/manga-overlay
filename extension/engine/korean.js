// Rules for Korean: which readings to trust, tidying, slang to plain Korean, common phrases.

const SYLLABLE = /[가-힣]/;
const HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
/** Enough whole syllables that it cannot be a stray line in the art. */
export const hasHangul = s => (s.match(/[가-힣]/g) || []).length >= 2;
/** Rejects drawings misread as letters. */
export function mostlyKorean(s) {
  const letters = [...s].filter(c => /[\p{L}\p{N}]/u.test(c));
  if (/^[이미니으그스ㅣㅡㅇㅏㅓㅗㅜ]*$/.test(letters.join('')) && letters.length < 2) return false; // straight lines and circles
  return letters.some(c => SYLLABLE.test(c) || /[ㅋㅎㅠㅜ]/.test(c)) && letters.filter(c => HANGUL.test(c)).length >= letters.length * 0.7;
}

export function tidyKorean(s) {
  return s.normalize('NFC')
    .replace(/[！]/g, '!').replace(/[？]/g, '?').replace(/[，]/g, ',')
    .replace(/[.·∙⋅•‥…]{2,}|…|‥/g, '...').replace(/\s+(?=[.,!?~])/g, '')
    .replace(/(?<=[가-힣])\|/g, '이').replace(/(?<=[가-힣])\.(?=[가-힣])/g, '. ') // ㅣ read as a bar
    .replace(/,(?=\S)/g, ', ').replace(/([!?]|\.{3})(?=[가-힣])/g, '$1 ')
    .replace(/!{2,}/g, '!').replace(/\?{2,}/g, '?').replace(/[~∼～]+/g, '~')
    .replace(/[♥♡♪☆★]/g, '').replace(/\s+/g, ' ').trim();
}

const PHRASES = {
  '뭐': 'What?', '뭐라고': 'What did you say?', '뭐야': 'What the...?', '뭐지': 'What is it?', '네': 'Yes.', '예': 'Yes.', '응': 'Yeah.', '어': 'Yeah.', '그래': 'Okay.', '아니': 'No...', '아니요': 'No.', '아뇨': 'No.',
  '아': 'Ah.', '앗': 'Ah!', '헉': '*gasp*', '헐': 'Whoa...', '엥': 'Huh?', '에': 'Huh?', '흠': 'Hmm.', '음': 'Hmm...', '흥': 'Hmph.', '휴': 'Phew...', '하아': 'Haah...', '윽': 'Ugh!', '크윽': 'Ngh!', '큭': 'Heh.', '쳇': 'Tch!', '칫': 'Tch!', '젠장': 'Damn it!', '제길': 'Damn it!', '빌어먹을': 'Damn it!',
  '야': 'Hey!', '이봐': 'Hey!', '저기': 'Um...', '저기요': 'Excuse me!', '잠깐': 'Wait!', '잠깐만': 'Wait a second!', '잠깐만요': 'Wait a second!', '기다려': 'Wait!', '멈춰': 'Stop!', '그만': 'Stop!', '그만해': 'Stop it!', '하지마': "Don't!", '안돼': 'No!', '싫어': 'No!', '꺼져': 'Get lost!', '닥쳐': 'Shut up!', '조용히해': 'Be quiet!', '시끄러워': 'Shut up!', '죽어': 'Die!', '도망쳐': 'Run!', '가자': "Let's go!", '살려줘': 'Help me!', '살려주세요': 'Please help me!', '도와줘': 'Help me!',
  '진짜': 'Really?', '정말': 'Really?', '설마': "It can't be...", '말도안돼': 'No way!', '그럴리가': "That can't be...", '역시': 'I knew it.', '그렇구나': 'I see.', '그렇군': 'I see.', '그렇군요': 'I see.', '맞아': "That's right.", '맞아요': "That's right.", '당연하지': 'Of course!', '좋아': 'All right!', '됐어': 'Forget it.', '괜찮아': "It's okay.", '괜찮아요': "It's okay.", '몰라': "I don't know.", '대박': 'Awesome!', '최고': 'The best!', '거짓말': "That's a lie!", '바보': 'Idiot!', '미친': 'Holy crap!',
  '고마워': 'Thank you.', '고마워요': 'Thank you.', '고맙습니다': 'Thank you.', '감사합니다': 'Thank you.', '미안': 'Sorry.', '미안해': "I'm sorry.", '미안해요': "I'm sorry.", '죄송합니다': "I'm sorry.", '죄송해요': "I'm sorry.", '안녕': 'Hi!', '안녕하세요': 'Hello.', '안녕히가세요': 'Goodbye.', '여보세요': 'Hello?', '잘자': 'Good night.', '잘가': 'Bye!', '축하해': 'Congratulations!', '화이팅': 'You can do it!', '파이팅': 'You can do it!', '힘내': 'Hang in there!', '잘먹겠습니다': "Let's eat!", '잘먹었습니다': 'Thanks for the food!', '다녀왔습니다': "I'm home.", '다녀오겠습니다': "I'm off!", '어서오세요': 'Welcome!', '사랑해': 'I love you.',
  '어쩔수없지': "It can't be helped.", '헛소리하지마': 'Stop talking nonsense!', '이자식': 'You bastard!', '이자식이': 'You bastard!', '이새끼': 'You bastard!', '개소리야': 'Bullshit!', '무슨소리야': 'What are you talking about?', '뭔소리야': 'What are you talking about?', '뭔개소리야': 'What the hell are you talking about?', '배고파': "I'm hungry.", '배고파죽겠네': "I'm starving.", '너설마': "Don't tell me...", '알았어': 'Got it.', '알겠어': 'Got it.', '알겠습니다': 'Understood.',
  // sound effects
  '두근': '*ba-dump*', '두근두근': '*ba-dump ba-dump*', '쿵': '*THUD*', '쾅': '*BOOM*', '콰앙': '*BOOOM*', '탕': '*BANG*', '탁': '*tap*', '짝': '*clap*', '짝짝짝': '*clap clap*', '덜컥': '*clunk*', '벌컥': '*door bursts open*', '철컥': '*click*', '스윽': '*slide*', '슥': '*swish*', '휙': '*whoosh*', '휘익': '*whoosh*', '웅성웅성': '*murmur murmur*', '웅성': '*murmur*', '부들부들': '*tremble*', '덜덜': '*tremble*', '움찔': '*flinch*', '꿀꺽': '*gulp*', '반짝': '*sparkle*', '반짝반짝': '*sparkle*', '똑똑': '*knock knock*', '딩동': '*ding-dong*', '씨익': '*grin*', '피식': '*smirk*', '꼬르륵': '*stomach growls*', '훌쩍': '*sniffle*', '콜록': '*cough*', '콜록콜록': '*cough cough*', '하하': 'Haha!', '하하하': 'Hahaha!', '후후': 'Heh heh.', '호호': 'Ho ho!', '흑흑': '*sob*',
};
// The same words asked as a question.
const ASKED = {
  '네': 'Huh?', '예': 'Huh?', '어': 'Huh?', '응': 'Hm?', '그래': 'Really?', '아니': 'No?', '괜찮아': 'Are you okay?', '괜찮아요': 'Are you okay?', '좋아': 'Do you like it?', '맞아': 'Is that right?', '몰라': "You don't know?", '알았어': 'Got it?', '알겠어': 'Got it?', '가자': 'Shall we go?', '배고파': 'Are you hungry?', '싫어': "You don't want to?",
};

export function phraseKorean(s) {
  const key = s.replace(/[\s.,!?~]+/g, '');
  if (/^[ㅋㅎ]+$/.test(key)) return 'LOL';
  if (/^[ㅠㅜ]+$/.test(key)) return '*sob*';
  if (/[?？]/.test(s) && Object.hasOwn(ASKED, key)) return ASKED[key];
  return Object.hasOwn(PHRASES, key) ? PHRASES[key] : undefined;
}

/** Spoken Korean to the plain form the translator knows. */
export function plainKorean(s) {
  return s
    .replace(/\s*[ㅋㅎㅠㅜ]{2,}/g, '')
    .replace(/(^|\s)([가-힣]{1,2})(?:, |\.{3} ?|-)(?=\2)/g, '$1') // 뭐, 뭐야 -> 뭐야
    .replace(/~/g, '')
    .trim() || s;
}
