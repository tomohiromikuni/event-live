'use client';
import { useMemo, useRef } from 'react';

/** クラッカー（投稿ありがとうのときに、左右から紙吹雪がパンと飛ぶ）。動きを減らす設定の端末では出さない */
const CONFETTI_COLORS = ['#e0245e', '#ffd23f', '#3fd2c7', '#7c3aed', '#16a34a', '#2563eb', '#fb923c'];
export function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 36 }, (_, i) => {
    const left = i % 2 === 0; // 左右の2か所から
    const a = ((15 + Math.random() * 55) * Math.PI) / 180; // 真上から内側へ 15〜70°
    const dist = 160 + Math.random() * 220;
    return {
      left, color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      x: Math.round((left ? 1 : -1) * Math.sin(a) * dist),
      y: Math.round(-Math.cos(a) * dist),
      r: Math.round(Math.random() * 720 - 360), d: Math.round(Math.random() * 120), w: 6 + Math.round(Math.random() * 6),
    };
  }), []);
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((c, i) => (
        <i key={i} className={c.left ? 'l' : 'r'} style={{
          background: c.color, width: c.w, height: c.w * 1.6, animationDelay: `${c.d}ms`,
          ['--x' as string]: `${c.x}px`, ['--y' as string]: `${c.y}px`, ['--r' as string]: `${c.r}deg`,
        }} />
      ))}
    </div>
  );
}

/**
 * 下から出る画面を、下にスワイプして閉じる（いちばん上までスクロールしているときだけ。地図の上の操作は除く）。
 * 指に合わせて画面が下がり、100px 以上か速く下げたら閉じる。
 */
export function useSwipeClose(onClose: () => void) {
  const st = useRef<{ y: number; t: number; dy: number; on: boolean } | null>(null);
  return {
    onTouchStart(e: React.TouchEvent<HTMLDivElement>) {
      const el = e.currentTarget;
      if (el.scrollTop > 0 || (e.target as HTMLElement).closest('.leaflet-container, .vf-scroll')) { st.current = null; return; }
      st.current = { y: e.touches[0].clientY, t: Date.now(), dy: 0, on: false };
    },
    onTouchMove(e: React.TouchEvent<HTMLDivElement>) {
      const s = st.current;
      if (!s) return;
      const dy = e.touches[0].clientY - s.y;
      if (!s.on && dy < 8) { if (dy < -4) st.current = null; return; } // 上へ動かしたときは中身のスクロール
      s.on = true; s.dy = Math.max(0, dy);
      const el = e.currentTarget;
      el.style.transition = 'none';
      el.style.transform = `translateY(${s.dy}px)`;
    },
    onTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
      const s = st.current, el = e.currentTarget;
      st.current = null;
      if (!s?.on) return;
      const fast = s.dy > 40 && s.dy / Math.max(1, Date.now() - s.t) > 0.6;
      el.style.transition = 'transform .18s ease-out';
      if (s.dy > 100 || fast) { el.style.transform = 'translateY(100%)'; setTimeout(onClose, 160); }
      else el.style.transform = '';
    },
  };
}
