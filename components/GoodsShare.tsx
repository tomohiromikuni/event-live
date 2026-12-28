'use client';
import { useEffect, useState } from 'react';
import type { GoodsReport } from '@/lib/goods';
import { GOODS_PEOPLE } from '@/lib/goods';
import { goodsImage } from '@/lib/goodsImage';
import { clockTime, levelColor } from '@/lib/freshness';
import { composePost, lineShare, shareUrl, xIntent } from '@/lib/share';

export type GoodsShareInfo = { event: string; base: string; path: string; tags: string[] };

/** 投稿したあとに「この情報を X・インスタにも」（運営者の依頼 2026-12-28）。インスタは文を渡せないので、ストーリーズ用の画像を端末で作って渡す */
export default function GoodsShare({ eventId, r, s }: { eventId: number; r: GoodsReport; s: GoodsShareInfo }) {
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const people = GOODS_PEOPLE.find((p) => p.value === r.people)?.show ?? '';
  const time = clockTime(r.created_at);
  // 押した瞬間に共有の画面を開けるように（iPhone は待つと開けない）、先に作っておく
  useEffect(() => {
    let on = true;
    goodsImage({ event: s.event, shop: r.shop, label: r.label, color: levelColor(r.level), people, time }).then((f) => { if (on) setFile(f); }).catch(() => {});
    return () => { on = false; };
  }, [s.event, r.shop, r.label, r.level, people, time]);

  const rec = (channel: string) => { fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, channel, context: 'live' }), keepalive: true }).catch(() => {}); };
  const lines = [`【${s.event}】`, `グッズ売り場の列、いま「${r.label}${people ? `・${people}` : ''}」です（${time}時点）`, r.shop ? `📍 ${r.shop}` : '', '現地のいまの様子はこちら'];
  const url = (ref: string) => shareUrl(s.base, s.path, ref);
  async function insta() {
    if (!file) return;
    rec('instagram');
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setMsg('画像を保存しました。インスタを開いて選んでください');
  }
  return (
    <div className="gd-sh">
      <p>この情報を、X・インスタにも出しませんか？</p>
      <div>
        <a className="x" href={xIntent(composePost(lines, url('x_live'), s.tags))} target="_blank" rel="noopener noreferrer" onClick={() => rec('x')}>𝕏 投稿</a>
        <button type="button" className="ig" disabled={!file} onClick={() => void insta()}>📷 インスタ</button>
        <a className="ln" href={lineShare(composePost(lines, url('line_live'), s.tags, 1000))} target="_blank" rel="noopener noreferrer" onClick={() => rec('line')}>LINE</a>
      </div>
      <small className="gd-shn">{msg || 'インスタは、ストーリーズ用の画像ができます'}</small>
    </div>
  );
}
