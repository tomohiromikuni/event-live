import type { Story } from './sns/story';

/** インスタのストーリーズ用の画像（1080×1920）を端末の中で描く。サーバーには送らない・保存しない（v25.9） */
export async function storyImage(d: Story, feed = false): Promise<File | null> {
  const W = 1080, H = feed ? 1350 : 1920, // feed＝ふつうの投稿（4:5）。中身は同じものを少し小さく
     cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); if (!c) return null;
  const fam = getComputedStyle(document.body).fontFamily || 'sans-serif', INK = '#1a1333', PINK = '#e0245e', YEL = '#ffd23f';
  const font = (px: number, w = 900) => { c.font = `${w} ${px}px ${fam}`; };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, line = 0) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } };
  /** 幅に入る大きさまで文字を小さくして書く */
  const text = (s: string, x: number, y: number, px: number, color = INK, o: { max?: number; w?: number; align?: CanvasTextAlign } = {}) => {
    const max = o.max ?? 860; font(px, o.w); while (c.measureText(s).width > max && px > 24) font(--px, o.w);
    c.fillStyle = color; c.textAlign = o.align ?? 'center'; c.fillText(s, x, y); return c.measureText(s).width;
  };
  // 使う字の分だけ読み込む（字ごとに分かれた書体なので、1つ読めなくてもほかは使えるように分けて待つ）
  const all = [d.name, d.chip, d.place, d.title, ...d.items.map((x) => x[1]), ...d.live.flatMap((l) => [l.name, l.label, l.time]), 'イベナウ！会場の今がわかる', '登録不要・無料　押すだけで知らせられます', '主催者とは関係のない非公式サイトです'].join('');
  const chars = [...new Set(all)], loads = [900, 700].flatMap((w) => chars.map((ch) => document.fonts.load(`${w} 60px ${fam}`, ch)));
  await Promise.race([Promise.allSettled(loads).then(() => document.fonts.ready), new Promise((ok) => setTimeout(ok, 6000))]);

  c.fillStyle = d.art ? INK : PINK; c.fillRect(0, 0, W, H);
  if (d.art) {
    const im = new Image(); im.src = d.art;
    if (await im.decode().then(() => true, () => false)) {
      const h = feed ? 860 : 1060, k = Math.max(W / im.width, h / im.height), w2 = im.width * k, h2 = im.height * k;
      c.drawImage(im, (W - w2) / 2, (h - h2) / 2, w2, h2);
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(26,19,51,.55)'); g.addColorStop(.55, 'rgba(26,19,51,.6)'); g.addColorStop(1, INK);
      c.fillStyle = g; c.fillRect(0, 0, W, h);
    }
  } else { c.fillStyle = 'rgba(255,255,255,.09)'; for (const [x, y, r] of [[90, 210, 210], [980, 520, 260], [160, H - 130, 240], [960, H - 270, 150]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }

  if (feed) { c.translate(97, -95); c.scale(.82, .82); }
  // 上下250pxほどはインスタの表示が重なるので、中身は間に置く
  // 英語・カタカナの言葉の途中では改行しない（長すぎる言葉だけ1文字ずつ）
  font(60); const words = (d.name.match(/[A-Za-z0-9.:/&'’!！→-]+|[ァ-ヶー]+|[一-龠々]+|[（(「『【]?[ぁ-ん]+|./gu) ?? []).flatMap((x) => (c.measureText(x).width > 900 ? [...x] : [x]));
  let px = 88, names: string[] = [];
  for (; px >= 60; px -= 7) { font(px); names = []; let l = ''; for (const ch of words) { if (c.measureText(l + ch).width > 920) { names.push(l.trim()); l = ch.trim(); } else l += ch; } if (l) names.push(l.trim()); if (names.length <= 2) break; }
  if (names.length > 3) names = [...names.slice(0, 2), `${names[2].slice(0, -1)}…`];
  font(52); const cw = Math.min(940, c.measureText(d.chip).width + 80);
  box((W - cw) / 2, 290, cw, 92, 46, YEL, 6); text(d.chip, W / 2, 355, 52, INK, { max: cw - 50 });
  names.forEach((l, i) => text(l, W / 2, 400 + px * 1.18 * (i + 1), px, '#fff', { max: 940 }));
  const y0 = 400 + px * 1.18 * names.length + 76; text(d.place, W / 2, y0, 44, '#fff', { max: 940 });

  const rows = d.live.length || d.items.length, RH = 118, top = Math.max(y0 + 60, 800 + (4 - rows) * 40), ch = 214 + rows * RH + 24;
  box(82, top + 12, 940, ch, 48, INK); box(70, top, 940, ch, 48, '#fff6e4', 8);
  text(d.title, W / 2, top + 76, 42, '#5b556e');
  // 「今」だけ黄色の札
  const a = '会場の', b = 'がわかる'; font(72); const wa = c.measureText(a).width, wb = c.measureText(b).width, wi = 104, tot = wa + wb + wi + 24; let x = (W - tot) / 2;
  text(a, x, top + 172, 72, INK, { align: 'left' }); x += wa + 12; box(x, top + 100, wi, 92, 20, YEL, 6); text('今', x + wi / 2, top + 171, 72); x += wi + 12; text(b, x, top + 172, 72, INK, { align: 'left' });
  for (let i = 0; i < rows; i++) {
    const y = top + 222 + i * RH; box(110, y, 860, 100, 26, '#fff', 4);
    if (d.live.length) { const l = d.live[i]; const w = text(`${l.label}　${l.time}`, 940, y + 65, 40, PINK, { align: 'right', max: 430 }); text(l.name, 140, y + 65, 40, INK, { align: 'left', max: 800 - w - 30 }); }
    else { text(d.items[i][0], 180, y + 69, 52); text(d.items[i][1], 236, y + 67, 48, INK, { align: 'left', max: 700 }); }
  }
  const yb = top + ch + 86; // この下は、リンクのスタンプを置く場所として空けておく
  text('登録不要・無料　押すだけで知らせられます', W / 2, yb, 40, '#fff');
  // ロゴ
  const P = new Path2D('M22 8h66a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H48L26 96V78h-4A16 16 0 0 1 6 62V24A16 16 0 0 1 22 8z');
  font(46); const lw = 84 + c.measureText('イベナウ！').width, lx = (W - lw) / 2;
  c.save(); c.translate(lx, 180); c.scale(.62, .62); c.fillStyle = YEL; c.fill(P); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(P); c.beginPath(); c.arc(44, 43, 13, 0, 7); c.fillStyle = PINK; c.fill(); c.stroke(); c.restore();
  text('イベナウ！', lx + 84, 226, 46, '#fff', { align: 'left' });
  text('主催者とは関係のない非公式サイトです', W / 2, 1712, 30, 'rgba(255,255,255,.85)', { w: 700 });
  const out = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/jpeg', .92));
  return out && new File([out], feed ? 'evenow-post.jpg' : 'evenow-story.jpg', { type: 'image/jpeg' });
}
