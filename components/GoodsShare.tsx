'use client';
import { useEffect, useState } from 'react';
import type { GoodsReport } from '@/lib/goods';
import { isPickup, GOODS_END, GOODS_SOLD, peopleShow, type Scale } from '@/lib/goods';
import { goodsImage } from '@/lib/goodsImage';
import { clockTime, levelColor } from '@/lib/freshness';
import { composePost, nowTok, shareUrl, xIntent } from '@/lib/share';

export type GoodsShareInfo = { scale: Scale; event: string; base: string; path: string; tags: string[] };

/** 投稿したあとに「この情報を X・インスタにも」（運営者の依頼 2026-12-28）。インスタは文を渡せないので、ストーリーズ用の画像を端末で作って渡す */
export default function GoodsShare({ eventId, r, s, items, queue }: { queue?: { icon: string; title: string }; items: string[]; eventId: number; r: GoodsReport; s: GoodsShareInfo }) {
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const people = peopleShow(r.shop, s.scale, r.people);
  const time = clockTime(r.created_at);
  // 押した瞬間に共有の画面を開けるように（iPhone は待つと開けない）、先に作っておく
  useEffect(() => {
    let on = true;
    goodsImage({ icon: queue?.icon ?? 'goods', title: queue?.title ?? (r.value === GOODS_SOLD.value || r.value === GOODS_END.value ? 'グッズ売り場' : isPickup(r.shop) ? 'グッズ受け取りの列' : 'グッズ売り場の列'), event: s.event, shop: queue ? '' : r.shop, label: r.label, color: levelColor(r.level), people, time }).then((f) => { if (on) setFile(f); }).catch(() => {});
    return () => { on = false; };
  }, [s.event, r.value, r.shop, r.label, r.level, people, time, queue?.icon, queue?.title]);

  const rec = (channel: string) => { fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, channel, context: 'live' }), keepalive: true }).catch(() => {}); };
  const sold = r.value === GOODS_SOLD.value;
  const lines = [`【${s.event}】`, r.value === GOODS_END.value ? `グッズ売り場、販売は終わっていました（${time}時点）` : sold ? `いま、グッズの売り切れが出ています（${time}時点）` : r.label === '長い列' ? `いま、${(queue?.title ?? (isPickup(r.shop) ? 'グッズ受け取りの列' : 'グッズの列')).replace(/の列$/, '')}が長い列になっています（${people ? `${people}・` : ''}${time}時点）` : `${queue?.title ?? (isPickup(r.shop) ? 'グッズ受け取りの列' : 'グッズ売り場の列')}、いま「${r.label}${people ? `・${people}` : ''}」です（${time}時点）`, sold && items.length ? `売り切れ：${items.slice(0, 4).join('・')}${items.length > 4 ? ' など' : ''}` : '', r.shop && !queue ? `📍 ${r.shop}` : '', 'もっと詳しく知りたい方はこちら👇'];
  const url = (ref: string) => `${shareUrl(s.base, s.path, ref)}&n=${nowTok(r.created_at)}`; // n＝サムネにこの投稿を出す（lib/sns/now.ts）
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
        <button type="button" className="ig" disabled={!file} onClick={() => void insta()}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.4" /><circle cx="17.4" cy="6.6" r="1.3" fill="currentColor" stroke="none" /></svg>インスタ</button>
      </div>
      <small className="gd-shn">{msg || 'インスタは、ストーリーズ用の画像ができます'}</small>
    </div>
  );
}
