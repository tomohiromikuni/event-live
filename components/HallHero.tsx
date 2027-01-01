'use client';
import { useEffect, useState } from 'react';
import { PHASE_EVENT, type Phase } from '@/lib/livePhase';

/** ライブ・試合のページの、写真の上の見出し。いま知りたいことに合わせて、入場前・公演中・帰りで変わる（案①・運営者の判断 2026-12-31・v25.8。小さい文は「良いLiveに！」＝運営者の依頼 2027-01-01・v30.5） */
export default function HallHero({ words, good, initial }: { /** 「Live」「公演」「試合」など */ good: string; words: Record<'gate' | 'show' | 'home', string>; initial: Phase }) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setP((e as CustomEvent<Phase>).detail);
    addEventListener(PHASE_EVENT, on);
    return () => removeEventListener(PHASE_EVENT, on);
  }, []);
  return <p className="hb-h hb-two hb-hall"><span className="hb-1">みんなで知らせ合って、良い{good}に！</span><span className="hb-2">{words[p === 'pre' ? 'gate' : p]}が「<span className="hb-ima">今</span>」わかる</span></p>;
}
