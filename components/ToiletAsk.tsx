'use client';
import Ico from '@/components/Ico';
import { useEffect, useId, useState } from 'react';

/** グッズを投稿してくれた人へ「トイレを使ったら、列の様子も」（運営者の依頼 2026-12-28）。グッズの枠が2つ並ぶので、あとから押したほうにだけ出す */
export default function ToiletAsk() {
  const id = useId();
  const [on, setOn] = useState(true);
  useEffect(() => {
    const f = (e: Event) => setOn((e as CustomEvent<string>).detail === id);
    addEventListener('evenow:toiletask', f);
    dispatchEvent(new CustomEvent('evenow:toiletask', { detail: id }));
    return () => removeEventListener('evenow:toiletask', f);
  }, [id]);
  if (!on) return null;
  return (
    <div className="gd-ta"><span aria-hidden><Ico n="toilet" /></span><p>トイレを使ったら、列の様子も教えてもらえるとうれしいです</p>
      <button type="button" onClick={() => dispatchEvent(new Event('evenow:toilet'))}>トイレへ ›</button></div>
  );
}
