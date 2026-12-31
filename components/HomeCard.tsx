'use client';
import { useEffect, useState } from 'react';
import { askFirst } from './FirstPost';
import { goodsNow, GOODS_OPTIONS, type GoodsReport } from '@/lib/goods';
import { homeOf, OUT_LABELS, OUT_SHOP } from '@/lib/homeShop';
import { levelColor, relTime } from '@/lib/freshness';
import { ASK_AGAIN, isHot } from './LineState';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';

/**
 * 帰りの混雑（運営者の判断 2026-12-31・lib/homeward.ts）：会場の出口と、帰りの駅。終わるころ（windows）だけページのいちばん上に出す。
 * 押している途中で動かないよう、出し入れは画面を開いたとき・戻ってきたときだけ（投稿ボタンを押した人の画面では消さない）
 */
export default function HomeCard({ eventId, shops, windows, initial, serverNow, share }: { eventId: number; shops: string[]; windows: [number, number][]; initial: GoodsReport[]; serverNow: number; share: GoodsShareInfo }) {
  const at = (n: number) => windows.some(([a, b]) => a <= n && n < b);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [show, setShow] = useState(at(serverNow)), [now, setNow] = useState(serverNow);
  const [list, setList] = useState(initial);
  const [done, setDone] = useState<Record<string, { id: number; value: string; at: number }>>({}), [last, setLast] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods]);
      setNow(d.now);
    };
    const vis = () => { if (document.visibilityState === 'visible') { setNow(Date.now() + skew); setShow(at(Date.now() + skew)); } };
    addEventListener('evenow:goods', on); document.addEventListener('visibilitychange', vis);
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    return () => { removeEventListener('evenow:goods', on); document.removeEventListener('visibilitychange', vis); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skew]);
  if (!show) return null;

  async function tap(shop: string, value: string) {
    if (busy || !(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, shop, value }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport };
      if (r.ok && r.report) { const p = r.report; setList((l) => [p, ...l.filter((x) => x.id !== p.id)]); setNow(Date.now() + skew); setDone((d) => ({ ...d, [shop]: { id: p.id, value, at: p.created_at } })); setLast(shop); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  const rows = shops.map((shop) => ({ shop, c: goodsNow(list, shop, now), mine: done[shop] && now - done[shop].at < ASK_AGAIN ? done[shop] : null }));
  const mine = last && done[last] ? list.find((r) => r.id === done[last].id) : undefined;
  return (
    <section className={`gd hm${rows.some((x) => isHot(x.c)) ? ' hot' : ''}`} aria-labelledby="home-h">
      <div className="hm-h"><h2 id="home-h"><span aria-hidden>🚶</span> 帰りの混雑</h2><p>いまの様子をタップで知らせ合えます</p></div>
      {rows.map(({ shop, c, mine: m }) => {
        const q = homeOf(shop)!, out = shop === OUT_SHOP;
        return (
          <div key={shop} className={`hm-r${isHot(c) ? ' hot' : ''}`}>
            <p className="hm-t"><b><span aria-hidden>{q.icon}</span> {out ? q.title : shop.slice(5)}</b>
              {c ? <span className="gd-v">{c.stale ? <b className="old">⚠️ {c.report.label}</b> : <b style={{ background: levelColor(c.report.level) }}>{c.report.label}</b>}<small>{c.stale ? '' : `${c.count}人・`}{relTime(c.report.created_at, now)}{c.lasting && `・${c.lasting}続く`}</small></span> : <span className="gd-n">まだ投稿なし</span>}</p>
            <div className="gd-g">{GOODS_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={m?.value === o.value} onClick={() => void tap(shop, o.value)}><u style={{ background: levelColor(o.level) }} />{out ? OUT_LABELS[o.value] : o.value === 'none' ? q.none : o.label}</button>)}</div>
            {m && <p className="gd-q" role="status">✅ 投稿しました。ありがとうございます！</p>}
          </div>
        );
      })}
      {mine && <GoodsShare eventId={eventId} r={mine} s={share} items={[]} queue={homeOf(last)} />}
      {err && <p className="gd-err" role="alert">{err}</p>}
    </section>
  );
}
