'use client';
import { Fragment, useEffect, useState, type ReactNode } from 'react';

/**
 * 始まる前は「入場の列」を先に、始まったらグッズを先に（lib/gateFirst.ts）。押している途中で場所が動かないよう、並べかえるのは画面を開いたとき・戻ってきたときだけ。
 * ライブ・スポーツのページ（hall）は、来た人の流れに合わせて 入場 → グッズ → トイレ → コインロッカー（運営者の依頼 2026-12-28）。始まったあとの入場の列はいちばん下。
 */
export default function LiveOrder({ gate, goods, locker, live, hall, windows, serverNow }: { gate: ReactNode; goods: ReactNode; locker: ReactNode; live: ReactNode; hall: boolean; windows: [number, number][]; serverNow: number }) {
  const at = (n: number) => windows.some(([a, b]) => a <= n && n < b);
  const [first, setFirst] = useState(at(serverNow));
  useEffect(() => {
    const skew = serverNow - Date.now();
    const f = () => { if (document.visibilityState === 'visible') setFirst(at(Date.now() + skew)); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const g = <Fragment key="gate">{gate}</Fragment>, s = <Fragment key="goods">{goods}</Fragment>, k = <Fragment key="locker">{locker}</Fragment>, l = <Fragment key="live">{live}</Fragment>;
  return <>{hall ? (first ? [g, s, l, k] : [s, l, k, g]) : first ? [g, s, k, l] : [s, k, g, l]}</>;
}
