/**
 * 会場の中へ吸い込まれる動き（運営者の判断 2026-12-26・約1秒）。
 * 地図の控え（見た目だけの写し）を画面いっぱいに広げながら会場へ寄り、黄色で満たしてから館内図を開く。閉じるときは逆の動き。
 * 画面の動きを減らす設定の人・地図が画面に見えていないときは、動きなしですぐ開く／閉じる（play が false を返す）
 */
const cl = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t: number) => 1 - Math.pow(1 - t, 3);
const NS = 'http://www.w3.org/2000/svg';
/** 館内図が出始める所（0〜1） */
const OPEN_AT = 0.66;
let busy = false;

/** root＝地図の枠。mode in＝中へ（onSwap で館内図を開く）／ out＝外へ（onSwap で館内図を消す） */
export function venueDive(root: HTMLElement | null, mode: 'in' | 'out', onSwap: () => void): boolean {
  if (busy) return true;
  const map = root?.querySelector<HTMLElement>('.leaflet-container');
  if (!map || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  // 会場が地図に映っていなければ（動かした・遠くを見ているなど）、会場の表示に戻してから始める
  const area = () => map.querySelector<SVGPathElement>('path.venue-area');
  const M = map.getBoundingClientRect();
  if (M.bottom < 60 || M.top > vh - 40) return false;
  const inside = (r: DOMRect) => { const x = r.x + r.width / 2, y = r.y + r.height / 2; return r.width > 6 && x > M.left && x < M.right && y > M.top && y < M.bottom; };
  if (mode === 'out' || !area() || !inside(area()!.getBoundingClientRect())) window.dispatchEvent(new CustomEvent('evenow:home', { detail: { still: true } }));
  const path = area(), P = path?.getBoundingClientRect(), seen = !!P && inside(P);
  const cx = seen ? P!.x + P!.width / 2 : M.x + M.width / 2, cy = seen ? P!.y + P!.height / 2 : M.y + M.height / 2;
  const S = seen ? Math.min(14, Math.max(1.8, (1.25 * vw) / Math.max(P!.width, P!.height))) : 5;
  const tx = vw / 2, ty = vh * 0.6;

  const box = document.createElement('div'); box.className = 'vdive'; box.setAttribute('aria-hidden', 'true');
  const layer = document.createElement('div'); layer.className = 'vdive-map';
  const copy = map.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id'); copy.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); copy.querySelectorAll('path.venue-area').forEach((e) => e.remove());
  copy.style.cssText += `;position:absolute;left:${M.x}px;top:${M.y}px;width:${M.width}px;height:${M.height}px;margin:0;border:0;overflow:visible`;
  layer.append(copy); box.append(layer);
  const fades = [...copy.querySelectorAll<HTMLElement>('.leaflet-marker-pane, .leaflet-control-container, .leaflet-tooltip-pane')];
  // 会場の範囲だけは線で描き直す（大きくしてもぼやけない・線が太くならない）
  let g: SVGGElement | null = null;
  // 位置は枠どうしの差で出す（getScreenCTM は Safari で地図のずらしを数えないことがある）
  const sv = path?.ownerSVGElement;
  if (seen && sv) {
    const r = sv.getBoundingClientRect(), v = sv.viewBox.baseVal;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'vdive-area');
    g = document.createElementNS(NS, 'g');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', path!.getAttribute('d') ?? ''); p.setAttribute('transform', `translate(${r.x - v.x} ${r.y - v.y})`);
    p.setAttribute('fill', '#ffd23f'); p.setAttribute('fill-opacity', '0.5'); p.setAttribute('stroke', '#e11d48'); p.setAttribute('stroke-linejoin', 'round');
    g.append(p); svg.append(g); box.append(svg);
  }
  const glow = document.createElement('div'); glow.className = 'vdive-glow'; box.append(glow);
  layer.style.transformOrigin = `${cx}px ${cy}px`;

  const render = (t: number) => {
    const z = io(seg(t, 0, 0.68)), s = Math.pow(S, z), f = 1 - out(seg(t, 0.12, 0.6)), dx = (tx - cx) * z, dy = (ty - cy) * z;
    box.style.clipPath = `inset(${Math.max(0, M.top) * f}px ${Math.max(0, vw - M.right) * f}px ${Math.max(0, vh - M.bottom) * f}px ${Math.max(0, M.left) * f}px round ${14 * f}px)`;
    layer.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
    const k = 1 - seg(t, 0.05, 0.32); for (const e of fades) e.style.opacity = String(k);
    if (g) {
      g.setAttribute('transform', `translate(${cx + dx} ${cy + dy}) scale(${s}) translate(${-cx} ${-cy})`);
      const w = Math.pow(s, 0.75), p = g.firstElementChild!;
      p.setAttribute('stroke-width', String(4 / w)); p.setAttribute('stroke-dasharray', `${10 / w} ${6 / w}`);
    }
    glow.style.opacity = String(seg(t, 0.5, 0.68));
  };

  busy = true;
  let swapped = false, ended = false;
  const swap = () => { if (!swapped) { swapped = true; onSwap(); } };
  const end = () => { if (ended) return; ended = true; busy = false; swap(); box.remove(); };
  const safe = setTimeout(end, 2200); // 途中で止まっても（別の画面へ切り替えたなど）必ず終わる
  const done = () => { clearTimeout(safe); end(); };
  const FULL = 1000;
  render(mode === 'in' ? 0 : 0.7);
  document.body.append(box);
  const t0 = performance.now();
  if (mode === 'in') {
    requestAnimationFrame(function step() {
      if (ended) return;
      const t = (performance.now() - t0) / FULL;
      if (t < 0.7) render(t); else render(0.7);
      if (t >= OPEN_AT) swap();
      if (t >= OPEN_AT + 0.12) box.style.opacity = String(1 - seg(t, OPEN_AT + 0.16, 1.05)); // 館内図が出たら、うしろの黄色を消す
      if (t >= 1.05) done(); else requestAnimationFrame(step);
    });
  } else {
    const wait = 170; // 先に館内図が小さくなって消える（.floor-sheet.leave）
    requestAnimationFrame(function step() {
      if (ended) return;
      const ms = performance.now() - t0;
      box.style.opacity = String(cl(ms / 90));
      if (ms >= wait) { swap(); render(0.7 * (1 - cl((ms - wait) / 480))); }
      if (ms >= wait + 480) done(); else requestAnimationFrame(step);
    });
  }
  return true;
}
