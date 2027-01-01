'use client';
import { useEffect, useState } from 'react';
import { markGsc, useGscGone } from '../../gscMark';

/** Google に登録：URL をコピーして Search Console を開く。押した時点で「申請済み」（ホームの一覧と同じ記録） */
export default function LiveCopy({ slug, url, home, done }: { slug: string; url: string; home: string; done: boolean }) {
  const [now, setNow] = useState(done), [gone] = useGscGone();
  useEffect(() => { if (gone.includes(slug)) setNow(true); }, [gone, slug]);
  const old = () => {
    try {
      const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    } catch { /* コピーできない端末 */ }
  };
  if (now) return <span className="lv-g ok">✅ 申請済み</span>;
  return <a className="lv-g" href={home} target="_blank" rel="noopener noreferrer" onClick={() => {
    try { void navigator.clipboard.writeText(url).catch(old); } catch { old(); }
    markGsc(slug); setTimeout(() => setNow(true), 800);
  }}>📋 Google</a>;
}
