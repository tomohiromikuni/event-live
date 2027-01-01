'use client';
import Ico from '@/components/Ico';
import PostedSheet, { PostedLine } from './PostedSheet';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';
import { useEffect, useState } from 'react';
import { goodsNow, type GoodsReport } from '@/lib/goods';
import { LOCKER_OPTIONS, lockerShop, type Locker } from '@/lib/lockers';
import { levelColor, relTime } from '@/lib/freshness';
import type { Floor } from '@/lib/venueFloor';
import { FloorMini } from './VenueFloor';

const FIRST = 4;
/**
 * コインロッカーの場所と空き（運営者の判断 2026-12-28）。場所は会場の公式の案内だけ。行を押すと、館内図のどこかと3つのボタンが開く。
 * 投稿はグッズの列と同じしくみ（/api/goods・shop は「lk:場所」）。1時間以上前のものは出さない。
 */
export default function LockerCard({ eventId, floor, places, info, src, initial, serverNow, open, share }: { share: GoodsShareInfo; eventId: number; floor: Floor; places: Locker[]; info: string; src: string; initial: GoodsReport[]; serverNow: number; open: boolean }) {
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [at, setAt] = useState('');
  const [all, setAll] = useState(false);
  const [done, setDone] = useState<{ shop: string; value: string; r: GoodsReport } | null>(null), [thanks, setThanks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods]);
      setNow(d.now);
    };
    addEventListener('evenow:goods', on);
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    return () => { removeEventListener('evenow:goods', on); clearInterval(t); };
  }, [skew]);

  async function tap(shop: string, value: string) {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, shop, value }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport };
      if (r.ok && r.report) { setList((l) => [r.report!, ...l]); setNow(Date.now() + skew); setDone({ shop, value, r: r.report }); setThanks(true); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  // 数が公式に出ている会場だけ、合計も（全部の場所の数が分かるときだけ足す）
  const count = (p: Locker) => (/\d+個/.test(p.note ?? '') ? (p.note!.split('個')[0].match(/\d+/g) ?? []).reduce((a, x) => a + Number(x), 0) : 0);
  const total = Number(/全部で(\d+)/.exec(info)?.[1] ?? 0) || (places.every(count) ? places.reduce((a, p) => a + count(p), 0) : 0);
  const st = new Map(places.map((p) => [p.k, goodsNow(list, lockerShop(p.k), now)]));
  // 投稿のある所（空きのある順）を先に、あとは公式の順のまま。押している行は動かさない
  const rank = (p: Locker) => { const c = st.get(p.k); return !c ? 9 : c.stale ? 8 : c.report.level; };
  const sorted = at ? places : [...places].sort((a, b) => rank(a) - rank(b));
  const shown = all || places.length <= FIRST + 1 ? sorted : sorted.filter((p, i) => i < FIRST || p.k === at);
  return (
    <section className="gd lk" id="locker" aria-labelledby="lk-h">
      <div className="gd-h"><h2 id="lk-h"><span aria-hidden><Ico n="locker" /></span>コインロッカーの空き</h2><span className="gd-n">{places.length}か所{total ? `・全${total}個` : ''}</span></div>
      <p className="lk-i">{info}{!open && '。当日、空きの様子がここに出ます'}</p>
      {shown.map((p) => {
        const c = st.get(p.k), shop = lockerShop(p.k), mine = done?.shop === shop ? done.value : '', on = at === p.k;
        return (
          <div key={p.k} className="gd-s">
            <button type="button" className="gd-l" aria-expanded={on} onClick={() => { setAt(on ? '' : p.k); setErr(''); if (!on && places.indexOf(p) >= FIRST) setAll(true); }}>
              <span>{p.name}{p.note && <small>{p.note}</small>}</span>
              {c ? <span className="gd-v">{c.stale ? <b className="old">⚠️ {c.report.label}</b> : <b style={{ background: levelColor(c.report.level) }}>{c.report.label}</b>}<small>{relTime(c.report.created_at, now)}</small></span> : null}
              <em aria-hidden>{on ? '▴' : '▾'}</em></button>
            {on && (
              <div className="gd-in">
                {p.at && <FloorMini floor={floor} toilet={{ floor: p.at[0], x: p.at[1], y: p.at[2], name: p.name, en: p.name }} lang="ja" />}
                {open ? <>
                  {mine ? <PostedLine onOpen={() => setThanks(true)} /> : <p className="gd-q">いま見た状況をタップ</p>}
                  <div className="gd-g">{LOCKER_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={mine === o.value} onClick={() => void tap(shop, o.value)}><u style={{ background: levelColor(o.level) }} />{o.label}</button>)}</div>
                  {thanks && done && mine && <PostedSheet key={done.r.id} event={share.event} what={`コインロッカー（${p.name}）`} r={done.r} onUndone={() => { setThanks(false); setDone(null); setList((l) => l.filter((x) => x.id !== done.r.id)); }} onClose={() => setThanks(false)}><GoodsShare eventId={eventId} r={done.r} s={share} items={[]} queue={{ icon: 'locker', title: `コインロッカー（${p.name}）` }} /></PostedSheet>}
                  {err && <p className="gd-err" role="alert">{err}</p>}
                </> : !p.at && <p className="gd-q">空きの投稿は、開催日に受け付けます</p>}
              </div>
            )}
          </div>
        );
      })}
      {shown.length < places.length && <button type="button" className="lk-more" onClick={() => setAll(true)}>ほかの{places.length - shown.length}か所を見る ▾</button>}
      <p className="gd-f">場所は目安です。使える時間・料金は変わることがあります。<a href={src} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a></p>
    </section>
  );
}
