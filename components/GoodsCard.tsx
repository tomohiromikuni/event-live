'use client';
import { askFirst } from './FirstPost';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GOODS_OPTIONS, peopleFor, GOODS_END, isPickup, PICKUP_NONE, GOODS_SOLD, goodsNow, goodsSold, similarPast, type GoodsItem, type GoodsReport, type PastGoods } from '@/lib/goods';
import SoldWhat from './SoldWhat';
import ToiletAsk from './ToiletAsk';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';
import { levelColor, relTime } from '@/lib/freshness';

/**
 * グッズ売り場の列（案A・運営者の判断 2026-12-28）。ボタンは開催日だけ・それより前は1行だけ。地図には出さない。
 * 売り場が複数あると公式で分かったときは、名前ごとの行（押した行だけボタンが開く）。
 */
export default function GoodsCard({ eventId, shops, initial, serverNow, open, link, note, share, pickOnly, items, past, toilet, endFrom, lineOnly }: { /** 列だけ（サッカー）：売り切れ・販売終了を出さない */ lineOnly: boolean; endFrom: number; toilet: boolean; past: PastGoods | null; items: GoodsItem[]; pickOnly: boolean; note: string; share: GoodsShareInfo; eventId: number; shops: string[]; initial: GoodsReport[]; serverNow: number; open: boolean; link: string }) {
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [at, setAt] = useState(shops[0] ?? '');
  const [done, setDone] = useState<{ id: number; shop: string; value: string; people: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tips, setTips] = useState<string[]>([]); // 自分が書いた売り切れの商品名（X・インスタ用）

  // 商品の一覧に、来場者が書いた新しい商品が増えたら読み直す（20秒ごとの自動更新で届く）
  const router = useRouter(), known = useRef(new Set(items.map((x) => x.name)));
  useEffect(() => { for (const x of items) known.current.add(x.name); }, [items]);
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      // サーバーの短い控えにまだ無い、直前の自分の投稿は消さない
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods.map((x) => { const p = prev.find((r) => r.id === x.id); return p && p.people && !x.people ? { ...x, people: p.people } : x; })]);
      setNow(d.now);
      const add = d.goods.filter((x) => x.item && !known.current.has(x.item));
      if (add.length) { for (const x of add) known.current.add(x.item); router.refresh(); }
    };
    addEventListener('evenow:goods', on);
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    return () => { removeEventListener('evenow:goods', on); clearInterval(t); };
  }, [skew, router]);

  const send = async (body: object) => {
    const r = await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return (await r.json()) as { ok: boolean; error?: string; report?: GoodsReport };
  };
  async function tap(shop: string, value: string) {
    if (busy || !(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = await send({ eventId, shop, value });
      if (r.ok && r.report) { setList((l) => [r.report!, ...l.filter((x) => x.id !== r.report!.id)]); setNow(Date.now() + skew); setDone({ id: r.report.id, shop, value, people: 0 }); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  async function people(n: number) {
    if (!done || busy) return;
    setBusy(true); setErr('');
    try {
      const r = await send({ id: done.id, people: n });
      if (r.ok) { setDone({ ...done, people: n }); setList((l) => l.map((x) => (x.id === done.id ? { ...x, people: n } : x))); } else setErr('人数を送れませんでした（投稿はできています）');
    } catch { setErr('電波が弱く、人数を送れませんでした（投稿はできています）'); }
    setBusy(false);
  }

  /** 前回の売り切れ：似た商品があればその商品の下に、無いものは「前回は○○が○時ごろ」とまとめて（運営者の依頼 2026-12-28） */
  const when = past ? `${Number(past.date.slice(0, 4)) !== new Date(serverNow).getFullYear() ? `${past.date.slice(0, 4)}/` : ''}${Number(past.date.slice(5, 7))}/${Number(past.date.slice(8))}` : '';
  const matched = new Set(items.map((x) => similarPast(x.name, past)?.item).filter(Boolean));
  const rest = past?.items.filter((x) => !matched.has(x.item)) ?? [];
  const before = past && (
    <details className="gd-past" open={!open}><summary><b>前回の売り切れ</b><small>{when}{past.same ? '（この公演の前の日）' : past.venue && ` ${past.venue}`}</small></summary>
      {matched.size > 0 && <ul>{items.map((x) => ({ x, p: similarPast(x.name, past) })).filter((y) => y.p).sort((a, b) => a.p!.at.padStart(5, '0').localeCompare(b.p!.at.padStart(5, '0'))).slice(0, 6).map(({ x, p }) =>
        <li key={x.name}><span>{x.name}{p!.item !== x.name && <small>前回の似た商品：{p!.item}</small>}</span><b>{p!.at}ごろ</b><small>{p!.label}・{p!.n}人</small></li>)}</ul>}
      {rest.length > 0 && (matched.size > 0 ? <p>前回は、ほかに{rest.slice(0, 5).map((x) => `${x.item}（${x.at}ごろ）`).join('、')}の売り切れの投稿がありました。</p>
        : <ul>{rest.slice(0, 6).map((x) => <li key={x.item}><span>{x.item}</span><b>{x.at}ごろ</b><small>{x.label}・{x.n}人</small></li>)}</ul>)}
      {past.long && <p>グッズ売り場は {past.long}に「長い列」の投稿がありました。</p>}
      <small>前回の来場者の投稿です。今回とは品ぞろえ・数がちがうことがあります。</small></details>
  );

  const title = shops.length > 0 && shops.every(isPickup) ? 'グッズ受け取りの列' : 'グッズ売り場の列';
  if (!open) return (
    <section className="gd" aria-label={title}><p className="gd-pre in"><b><span aria-hidden>🛍️</span> {title}</b><span>{note ? `🕒 ${note}・` : ''}当日、{lineOnly || title === 'グッズ受け取りの列' ? '列' : '列と売り切れ'}の様子がここに出ます</span></p>{before}</section>
  );

  const state = (shop: string) => {
    const c = goodsNow(list, shop, now, share.scale);
    if (!c) return <span className="gd-n">まだ投稿なし</span>;
    // 「販売は終わっていた」は、2人以上なら「販売終了」・1人だけなら「販売終了かも」
    const end = c.report.value === GOODS_END.value, n = end ? new Set(list.filter((r) => r.shop === shop && !r.item && r.value === GOODS_END.value && now - r.created_at < 3600_000).map((r) => r.who)).size : 0;
    const label = end ? `販売終了${n > 1 ? '' : 'かも'}` : c.report.label;
    return <span className="gd-v">{c.stale ? <b className="old">⚠️ {label}</b> : <b style={{ background: levelColor(c.report.level) }}>{label}</b>}
      <small>{c.people && <strong>{c.people}</strong>}{c.people && '・'}{relTime(c.report.created_at, now)}</small></span>;
  };
  const buttons = (shop: string) => {
    const mine = done?.shop === shop ? done : null;
    return (
      <div className="gd-in">
        <p className="gd-q" role="status">{mine ? '✅ 投稿しました。ありがとうございます！' : 'いま見た状況をタップ'}</p>
        <div className="gd-g">
          {GOODS_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={mine?.value === o.value} onClick={() => void tap(shop, o.value)}><u style={{ background: levelColor(o.level) }} />{o.value === 'none' && isPickup(shop) ? PICKUP_NONE : o.label}</button>)}
        </div>
        {endFrom > 0 && !lineOnly && !isPickup(shop) && now >= endFrom && <button type="button" className="gd-end" disabled={busy} aria-pressed={mine?.value === GOODS_END.value} onClick={() => void tap(shop, GOODS_END.value)}>{GOODS_END.label}</button>}
        {mine?.value === 'long' && (
          <div className="gd-p"><p>だいたい何人くらい？<small>（任意）</small></p>
            <div>{peopleFor('', share.scale).map((x) => <button key={x.value} type="button" disabled={busy} aria-pressed={mine.people === x.value} onClick={() => void people(x.value)}>{x.ask}</button>)}</div></div>
        )}
        {(items.length === 0 || pickOnly) && !lineOnly && !isPickup(shop) && (() => {
          const sold = goodsSold(list, shop);
          return (
            <div className="gd-so"><div className="gd-sr"><p><b>{items.length ? '一覧にない商品の売り切れ' : 'グッズの売り切れ'}</b><small>{sold ? <><strong>{sold.n}人が投稿</strong>・{relTime(sold.at, now)}</> : '見かけたら教えてください'}</small></p>
              <button type="button" disabled={busy} aria-pressed={mine?.value === GOODS_SOLD.value} onClick={() => void tap(shop, GOODS_SOLD.value)}><span aria-hidden>🏷️</span>売り切れあり</button></div>
              {mine?.value === GOODS_SOLD.value && <SoldWhat reportId={mine.id} onSent={(t) => { setTips((l) => [...l, t]); router.refresh(); }} />}</div>
          );
        })()}
        {mine && list.some((r) => r.id === mine.id) && <GoodsShare eventId={eventId} r={list.find((r) => r.id === mine.id)!} s={share} items={mine.value === GOODS_SOLD.value ? tips : []} />}
        {mine && toilet && <ToiletAsk />}
        {err && at === shop && <p className="gd-err" role="alert">{err}</p>}
      </div>
    );
  };
  return (
    <section className="gd" aria-labelledby="gd-h">
      <div className="gd-h"><h2 id="gd-h"><span aria-hidden>🛍️</span>{title}</h2>{shops.length > 1 ? <span className="gd-n">{shops.length}か所</span> : state(shops[0] ?? '')}</div>
      {(shops.length === 1 || note) && <p className="gd-one">{shops.length === 1 && <span>📍 {shops[0]}</span>}{note && <span>🕒 {note}</span>}</p>}
      {shops.length > 1 ? shops.map((s) => (
        <div key={s} className="gd-s">
          <button type="button" className="gd-l" aria-expanded={at === s} onClick={() => { setAt(at === s ? '' : s); setErr(''); }}><span>{s}</span>{state(s)}<em aria-hidden>{at === s ? '▴' : '▾'}</em></button>
          {at === s && buttons(s)}
        </div>
      )) : buttons(shops[0] ?? '')}
      {before}
      <p className="gd-f">{shops.length || note ? '場所・時間は変わることがあります。' : '売り場の場所・販売時間は '}{link ? <a href={link} target="_blank" rel="noopener noreferrer">{shops.length || note ? '公式の案内 ↗' : '公式サイトで ↗'}</a> : '公式の案内でご確認ください'}</p>
    </section>
  );
}
