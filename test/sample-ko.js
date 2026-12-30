// Draws a made-up webtoon strip with known Korean text, so accuracy can be scored.
export const TRUTH_KO = [
  '오늘은 날씨가 정말 좋네요', '그러게! 산책하러 가자', '뭐?', '그녀는 어제부터 학교에 오지 않았어',
  '내가 널 지켜줄게!', '설마... 범인이 이 안에 있는 건가', '고마워', '조용히 해', '야, 너 지금 뭐 하는 거야?!', '그때 그의 눈빛이 변했다',
];
export async function samplePageKo(font = 'Malgun Gothic', size = 30, weight = 700) {
  const W = 720, H = 2400;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  await document.fonts.load(`${weight} ${size}px "${font}"`, TRUTH_KO.join('')).catch(() => {});
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const art = (y, h, a, b) => { const p = g.createLinearGradient(0, y, W, y + h); p.addColorStop(0, a); p.addColorStop(1, b); g.fillStyle = p; g.fillRect(0, y, W, h); };
  art(60, 560, '#7fa8c9', '#d9b08c'); art(820, 620, '#54406b', '#c78'); art(1600, 300, '#111', '#223'); art(2050, 250, '#bcd', '#8a9');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const text = (x, y, lines, colour) => { g.fillStyle = colour; g.font = `${weight} ${size}px "${font}"`; lines.forEach((t, i) => g.fillText(t, x, y + (i - (lines.length - 1) / 2) * size * 1.4)); };
  const bubble = (x, y, w, h, ...lines) => { g.beginPath(); g.ellipse(x, y, w / 2, h / 2, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); text(x, y, lines, '#000'); };
  bubble(220, 180, 320, 200, '오늘은 날씨가', '정말 좋네요');
  bubble(520, 400, 300, 190, '그러게!', '산책하러 가자');
  bubble(150, 500, 130, 110, '뭐?');
  text(360, 720, ['그녀는 어제부터', '학교에 오지 않았어'], '#000');
  bubble(230, 960, 330, 180, '내가 널', '지켜줄게!');
  bubble(480, 1230, 340, 240, '설마...', '범인이 이 안에', '있는 건가');
  bubble(140, 1340, 190, 120, '고마워');
  text(360, 1750, ['조용히 해'], '#fff');
  bubble(400, 2010, 420, 200, '야, 너 지금', '뭐 하는 거야?!');
  text(360, 2350, ['그때 그의 눈빛이 변했다'], '#000');
  return createImageBitmap(c);
}
