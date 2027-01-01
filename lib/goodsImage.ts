import { ICONS } from '@/components/Ico';
/** インスタのストーリーズ用の画像（1080×1920）を、端末の中で描く。サーバーには送らない・保存しない（2026-12-28） */
export async function goodsImage(d: { icon: string; title: string; event: string; shop: string; label: string; color: string; people: string; time: string }): Promise<File | null> {
  const W = 1080, H = 1920, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  if (!c) return null;
  const fam = getComputedStyle(document.body).fontFamily || 'sans-serif', ink = '#1a1333';
  const font = (px: number, w = 900) => { c.font = `${w} ${px}px ${fam}`; };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, line = 0) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = ink; c.stroke(); } };
  const text = (s: string, y: number, px: number, color = ink, w = 900) => { font(px, w); while (c.measureText(s).width > 860 && px > 26) font(--px, w); c.fillStyle = color; c.textAlign = 'center'; c.fillText(s, W / 2, y); };
  /** 幅に合わせて最大3行に分ける */
  const wrap = (s: string, px: number) => { font(px); const out: string[] = []; let l = ''; for (const ch of s) { if (c.measureText(l + ch).width > 840) { out.push(l.trim()); l = ch.trim(); } else l += ch; } if (l) out.push(l.trim()); return out; };
  await document.fonts?.load(`900 60px ${fam}`, d.event + d.label).catch(() => null);
  c.fillStyle = '#ffd23f'; c.fillRect(0, 0, W, H);
  // 上下はインスタの表示が重なるので、中身は真ん中に置く
  box(72, 332, 960, 1240, 56, ink); box(60, 316, 960, 1240, 56, '#fff6e4', 8);
  let names = wrap(d.event, 62); if (names.length > 3) names = [...names.slice(0, 2), `${names[2].slice(0, -1)}…`];
  names.forEach((l, i) => text(l, 440 + i * 80, 62));
  const y = 440 + names.length * 80;
  // 絵（public/icons）があれば見出しの左に描く。読めなければ見出しだけ
  const im = ICONS.includes(d.icon) ? await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `/icons/${d.icon}.webp`; }) : null;
  if (im) { let px = 66; font(px); while (c.measureText(d.title).width > 760 && px > 26) font(--px); const w = c.measureText(d.title).width, x = (W - w - 104) / 2; c.drawImage(im, x, y - 10, 88, 88); c.fillStyle = ink; c.textAlign = 'left'; c.fillText(d.title, x + 104, y + 60); }
  else text(ICONS.includes(d.icon) ? d.title : `${d.icon} ${d.title}`, y + 60, 66);
  if (d.shop) text(d.shop, y + 130, 40, '#5b556e', 700);
  font(118); const bw = Math.min(880, c.measureText(d.label).width + 130);
  box((W - bw) / 2, y + 190, bw, 210, 105, d.color); text(d.label, y + 336, 118, '#fff');
  if (d.people) text(d.people, y + 510, 96, d.color);
  text(`${d.time} 時点`, y + (d.people ? 610 : 510), 58);
  text('来場者の投稿です（公式の発表ではありません）', 1370, 34, '#5b556e', 700);
  text('いまの列・トイレは「イベナウ！」で検索', 1470, 44);
  text('www.evenow.jp', 1520, 34, '#5b556e', 700);
  const b = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/png'));
  return b && new File([b], 'evenow-goods.png', { type: 'image/png' });
}
