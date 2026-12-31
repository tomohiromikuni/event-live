'use client';
import { useEffect, useState } from 'react';
import { PHASE_EVENT, type Phase } from '@/lib/livePhase';

/** ライブ・試合のページの、写真の上の見出し。帰りの時間帯だけ「帰りの混雑」に変わる（v25.5） */
export default function HallHero({ word, initial }: { word: string; initial: Phase }) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setP((e as CustomEvent<Phase>).detail);
    addEventListener(PHASE_EVENT, on);
    return () => removeEventListener(PHASE_EVENT, on);
  }, []);
  return <p className="hb-h hb-two hb-hall"><span className="hb-1">みんなの投稿で</span><span className="hb-2">{p === 'home' ? '帰りの混雑' : word}が「<span className="hb-ima">今</span>」わかる</span></p>;
}
