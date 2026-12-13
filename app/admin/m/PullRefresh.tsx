'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

const GO = 70; // これ以上引いて離すと更新

// スマホの管理ページ：画面のいちばん上で下に引っぱって離すと更新（ボタンの代わり）
export default function PullRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [pending, start] = useTransition();
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    const down = (e: TouchEvent) => {
      startY.current = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (startY.current == null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0 || window.scrollY > 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = Math.min(dy * 0.5, 110);
      setPull(pullRef.current);
    };
    const up = () => {
      if (startY.current != null && pullRef.current >= GO) start(() => router.refresh());
      startY.current = null; pullRef.current = 0; setPull(0);
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    window.addEventListener('touchcancel', up);
    return () => {
      window.removeEventListener('touchstart', down);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
      window.removeEventListener('touchcancel', up);
    };
  }, [router]);

  const show = pending || pull > 8;
  const y = pending ? 56 : pull;
  const label = pending ? '更新中…' : pull >= GO ? '離すと更新' : '下に引いて更新';
  return (
    <div className={`am-ptr${show ? ' on' : ''}${pending ? ' busy' : ''}`} style={{ transform: `translate(-50%, ${y - 44}px)` }} aria-live="polite">
      <span className="am-ptr-i" style={pending ? undefined : { transform: `rotate(${Math.min(pull / GO, 1) * 180}deg)` }}>↻</span>{label}
    </div>
  );
}
