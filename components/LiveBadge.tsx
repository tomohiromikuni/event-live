'use client';
import { useEffect, useState } from 'react';
import { PHASE_EVENT, type Phase } from '@/lib/livePhase';

/** ライブ・試合のページの写真の上の札：開演までは「本日開催」、始まったら「開催中」（運営者の了承 2027-01-01・v33.2）。開演時刻が分からない日は「本日開催」のまま */
export default function LiveBadge({ initial, free }: { initial: Phase; free?: boolean }) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setP((e as CustomEvent<Phase>).detail);
    addEventListener(PHASE_EVENT, on);
    return () => removeEventListener(PHASE_EVENT, on);
  }, []);
  return <span className="badge live">{free || p === 'gate' ? '本日開催' : '● 開催中'}</span>;
}
