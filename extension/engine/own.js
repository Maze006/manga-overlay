// The reader's own fixes and names. They live in this browser and are never sent anywhere.
const HONORIFIC = 'さん|ちゃん|くん|君|様|さま|先輩|先生|殿';
const KOREAN_AFTER = '씨|님|군|양|선배|선생|형|누나|오빠|언니|아저씨|이?[가야랑]|은|는|을|를|의|에|와|과|도|만|아|이|한테|처럼|보다|부터|까지|이?라|인|입';
const isKanji = c => /[一-龯々]/.test(c);
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches a name even when its furigana was read into it: 奈な央おさん is 奈央さん. */
export function nameMatcher(ja) {
  const chars = [...ja];
  let s = '';
  chars.forEach((c, i) => {
    s += escape(c);
    const next = chars[i + 1];
    // A lone particle is grammar, not furigana: 山の田 is not 山田.
    if (next && isKanji(c) && isKanji(next)) s += `(?:(?![のはがをにとへもやで]${next})[ぁ-ん]{1,3})?`;
  });
  if (isKanji(chars.at(-1))) s += `(?:[ぁ-ん]{1,3}(?=${HONORIFIC}))?`;
  // Short kana names must not match inside longer words: はる is not はるばる.
  if (/^[ぁ-んー]+$/.test(ja)) s = `(?<![ぁ-ん])${s}(?=${HONORIFIC}|[はがをにのもとへや、。！？…]|[^ぁ-ん]|$)`;
  if (/^[ァ-ヶー]+$/.test(ja)) s = `(?<![ァ-ヶー])${s}(?![ァ-ヶー])`;
  // 지은 is not in 강지은 or 지은탁: a name starts a word and only an ending may follow it.
  if (/^[가-힣]+$/.test(ja)) s = `(?<![가-힣])${s}(?=${KOREAN_AFTER}|[^가-힣]|$)`;
  return new RegExp(s, 'g');
}

export function prepareNames(list = []) {
  return list.filter(n => n.ja && n.en)
    .sort((a, b) => b.ja.length - a.ja.length)
    .map(n => ({ ...n, find: nameMatcher(n.ja), said: new RegExp(`(?<![a-z])${escape(n.en)}(?![a-z])`, 'gi') }));
}

/** Swaps near spellings for the saved one: Otsuki becomes Ohtsuki. */
export function respell(english, names) {
  for (const n of names) {
    if (english.search(n.said) >= 0) continue;
    let all = true;
    const next = n.en.split(/\s+/).reduce((text, want) => {
      if (text.toLowerCase().split(/[^\p{L}]+/u).includes(want.toLowerCase())) return text;
      let best = null, least = Math.floor(want.length / 3) + 1;
      for (const [word] of text.matchAll(/(?<!\p{L})\p{Lu}\p{L}{2,}/gu)) {
        const d = distance(word.toLowerCase(), want.toLowerCase());
        if (d < least) { least = d; best = word; }
      }
      if (!best) { all = false; return text; }
      return text.replace(best, want);
    }, english);
    if (all) english = next;
  }
  return english;
}

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = now;
  }
  return row[b.length];
}

/** Cleans up misread names and says which ones are in the line. */
export function findNames(ja, names) {
  const used = [];
  for (const n of names) {
    const clean = ja.replace(n.find, n.ja);
    if (!clean.includes(n.ja) || ja.search(n.find) < 0) continue;
    ja = clean;
    used.push(n);
  }
  return { ja, used };
}
