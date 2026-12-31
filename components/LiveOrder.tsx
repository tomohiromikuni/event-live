'use client';
import { Fragment, useEffect, useState, type ReactNode } from 'react';

/**
 * 始まる前は「入場の列」を先に、始まったらグッズを先に（lib/gateFirst.ts）。押している途中で場所が動かないよう、並べかえるのは画面を開いたとき・戻ってきたときだけ。
 * ライブ・スポーツのページは components/LivePage.tsx（v25.5）。
 */
export default function LiveOrder({ gate, goods, locker, live, windows, serverNow }: { gate: ReactNode; goods: ReactNode; locker: ReactNode; live: ReactNode; windows: [number, number][]; serverNow: number }) {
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
  return <>{first ? [g, s, k, l] : [s, k, g, l]}</>;
}
