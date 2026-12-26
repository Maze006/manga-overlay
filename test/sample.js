// Draws a made-up manga page with known text, so accuracy can be scored.
export const TRUTH = [
  '今日はとても天気がいいですね', '本当にそうだな！散歩に行こう', 'えっ？', '彼女は昨日から学校に来ていない',
  '俺がお前を守ってやる！', 'まさか…犯人はこの中にいるのか', 'ありがとう', '静かにしろ',
];
export async function samplePage(font = 'Yu Gothic') {
  const b = (x, y, w, h, html, extra = '') => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:4px solid #000;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;${extra}"><div style="writing-mode:vertical-rl;line-height:1.35">${html}</div></div>`;
  const html = `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:1100px;height:1600px;background:#fff;font:700 30px '${font}'">
  <div style="position:absolute;left:30px;top:30px;width:1030px;height:700px;border:5px solid #000;background:repeating-linear-gradient(60deg,#bbb 0 3px,#eee 3px 12px)"></div>
  <div style="position:absolute;left:30px;top:770px;width:500px;height:790px;border:5px solid #000;background:radial-gradient(#777 1.5px,#fff 2px) 0 0/7px 7px"></div>
  <div style="position:absolute;left:560px;top:770px;width:500px;height:790px;border:5px solid #000;background:#222"></div>
  ${b(780, 70, 230, 320, '今日はとても<br/>天気がいい<br/>ですね')}
  ${b(420, 120, 230, 330, '本当に<br/>そうだな！<br/>散歩に行こう')}
  ${b(120, 80, 130, 190, 'えっ？')}
  ${b(90, 380, 250, 330, '<ruby>彼女<rt>かのじょ</rt></ruby>は<ruby>昨日<rt>きのう</rt></ruby>から<br/>学校に来て<br/>いない')}
  ${b(260, 820, 220, 320, '俺がお前を<br/>守ってやる！')}
  ${b(70, 1180, 260, 330, 'まさか…<br/>犯人はこの<br/>中にいるのか')}
  ${b(800, 830, 150, 300, 'ありがとう')}
  <div style="position:absolute;left:640px;top:1250px;writing-mode:vertical-rl;color:#fff;font-size:38px">静かにしろ</div></div>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="1600"><foreignObject width="1100" height="1600">${html}</foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 1100; c.height = 1600;
  c.getContext('2d').drawImage(img, 0, 0);
  return createImageBitmap(c);
}
