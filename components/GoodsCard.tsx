'use client';
import Ico, { LineIco } from '@/components/Ico';
import PostedSheet, { PostedLine } from './PostedSheet';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GOODS_OPTIONS, peopleAskFor, askFrom, asksPeople, upPeople, downPeople, GOODS_END, isPickup, PICKUP_NONE, goodsNow, similarPast, type GoodsItem, type GoodsReport, type LineNow, type PastGoods, itemSold } from '@/lib/goods';
import AskSlot, { tellAsked } from './AskSlot';
import GoodsSold from './GoodsSold';
import ToiletAsk from './ToiletAsk';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';
import { levelColor, relTime } from '@/lib/freshness';
import { tellList } from '@/lib/liveSteps';
import { ASK_AGAIN, isHot, LineBand, LineFollow, NoLine, PeopleAsk } from './LineState';

/**
 * グッズ売り場の列（案A・運営者の判断 2026-12-28）。ボタンは開催日だけ・それより前は1行だけ。地図には出さない。
 * 売り場が複数あると公式で分かったときは、名前ごとの行（1つ目は開いたまま・押した行も開く）。
 */
export default function GoodsCard({ eventId, shops, initial, serverNow, open, link, note, share, pickOnly, tip, itemsLink, items, past, toilet, endFrom, lineOnly, ask = false }: { /** ライブのページ：投稿のボタンは「会場にいる方へ」の枠に出し、ここにはくわしい内容だけ */ ask?: boolean; /** 列だけ（サッカー）：売り切れ・販売終了を出さない */ lineOnly: boolean; endFrom: number; toilet: boolean; past: PastGoods | null; items: GoodsItem[]; pickOnly: boolean; tip: number; itemsLink: string; note: string; share: GoodsShareInfo; eventId: number; shops: string[]; initial: GoodsReport[]; serverNow: number; open: boolean; link: string }) {
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [at, setAt] = useState<string[]>(shops.slice(0, 1)), [errAt, setErrAt] = useState(''); // 開いている売り場。2つ目を開いても、1つ目は開いたまま（運営者の依頼 2026-12-31）
  const [done, setDone] = useState<{ id: number; shop: string; value: string; people: number; at: number } | null>(null);
  const [thanks, setThanks] = useState(false); // お礼の画面
  const [askShop, setAskShop] = useState(shops.find((s) => !isPickup(s)) ?? shops[0] ?? ''); // 枠の中で選んでいる売り場
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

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

  useEffect(() => tellList('goods', list), [list]); // ライブのページのいちばん上の行も、すぐ変える

  const send = async (body: object) => {
    const r = await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return (await r.json()) as { ok: boolean; error?: string; report?: GoodsReport; size?: string };
  };
  async function tap(shop: string, value: string, trend = '', up?: number) {
    if (busy) return;
    setBusy(true); setErr(''); setErrAt(shop);
    try {
      const r = await send({ eventId, shop, value, trend, up });
      if (r.ok && r.report) { setList((l) => [r.report!, ...l.filter((x) => x.id !== r.report!.id)]); setNow(Date.now() + skew); setDone({ id: r.report.id, shop, value, people: r.report.people, at: r.report.created_at }); setThanks(true); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  async function people(n: number) {
    if (!done || busy) return;
    setBusy(true); setErr('');
    try {
      const r = await send({ id: done.id, people: n });
      if (r.ok) { setDone({ ...done, people: n }); setList((l) => l.map((x) => (x.id === done.id ? { ...x, people: n, size: r.size ?? x.size } : x))); } else setErr('人数を送れませんでした（投稿はできています）');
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
    <section className="gd" aria-label={title}><p className="gd-pre in"><b><span aria-hidden><Ico n="goods" /></span> {title}</b><span>{note ? `🕒 ${note}・` : ''}当日、{lineOnly || title === 'グッズ受け取りの列' ? '列' : '列と売り切れ'}の様子がここに出ます</span></p>{items.length > 0 && itemsLink && <p className="gd-f"><a href={itemsLink} target="_blank" rel="noopener noreferrer">公式のグッズのページ ↗</a></p>}{before}</section>
  );

  const cur = (shop: string) => goodsNow(list, shop, now, share.scale);
    // 「販売は終わっていた」は、2人以上なら「販売終了」・1人だけなら「販売終了かも」
  const labelOf = (shop: string, c: LineNow) => {
    const end = c.report.value === GOODS_END.value, n = end ? new Set(list.filter((r) => r.shop === shop && !r.item && r.value === GOODS_END.value && now - r.created_at < 3600_000).map((r) => r.who)).size : 0;
    return end ? `販売終了${n > 1 ? '' : 'かも'}` : c.report.label;
  };
  const state = (shop: string) => {
    const c = cur(shop);
    if (!c) return <NoLine list={list} shop={shop} now={now} />;
    const label = labelOf(shop, c);
    return <span className="gd-v">{c.stale ? <b className="old">⚠️ {label}</b> : <b style={{ background: levelColor(c.report.level) }}>{label}</b>}
      <small>{c.up && '📈 '}{c.people && <strong>{c.people}</strong>}{c.people && '・'}{relTime(c.report.created_at, now)}</small></span>;
  };
  const buttons = (shop: string) => {
    const mine = done?.shop === shop && now - done.at < ASK_AGAIN ? done : null, my = mine && list.find((r) => r.id === mine.id); // 5分たったら、また続きを聞く
    return (
      <div className="gd-in">
        {!mine && cur(shop)?.report.value === 'long' ? <LineFollow busy={busy} none={isPickup(shop) ? PICKUP_NONE : GOODS_OPTIONS[0].label} ups={upPeople(shop, share.scale, cur(shop)!.peopleN)} downs={downPeople(shop, share.scale, cur(shop)!.peopleN)} onTap={(v, t, u) => void tap(shop, v, t, u)} /> : <>
        {mine ? <PostedLine onOpen={() => setThanks(true)} /> : <p className="gd-q">いま見た状況をタップ</p>}
        <div className="gd-g">
          {GOODS_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={mine?.value === o.value} onClick={() => void tap(shop, o.value)}><LineIco v={o.value} />{o.value === 'none' && isPickup(shop) ? PICKUP_NONE : o.label}</button>)}
        </div>
        </>}
        {endFrom > 0 && !lineOnly && !isPickup(shop) && now >= endFrom && <button type="button" className="gd-end" disabled={busy} aria-pressed={mine?.value === GOODS_END.value} onClick={() => void tap(shop, GOODS_END.value)}>{GOODS_END.label}</button>}
        {thanks && mine && my && <PostedSheet key={mine.id} event={share.event} what={`${isPickup(shop) ? 'グッズ受け取りの列' : 'グッズ売り場の列'}${shop && `（${shop}）`}`} r={my} ask={asksPeople(list, my, shop, now, share.scale)} topic="goods" onUndone={() => { setThanks(false); setDone(null); setList((l) => l.filter((x) => x.id !== mine.id)); }} onClose={() => { setThanks(false); tellAsked('goods'); }}>
          {asksPeople(list, my, shop, now, share.scale) && <PeopleAsk opts={peopleAskFor('', share.scale, askFrom(list, my, shop, now, share.scale))} people={mine.people} busy={busy} onPick={(n) => void people(n)} />}
          {err && <p className="gd-err" role="alert">{err}</p>}
          <GoodsShare eventId={eventId} r={my} s={share} items={[]} />
          {toilet && <ToiletAsk />}
        </PostedSheet>}
        {err && (errAt || shops[0] || '') === shop && <p className="gd-err" role="alert">{err}</p>}
      </div>
    );
  };
  const one = shops.length < 2 ? cur(shops[0] ?? '') : null; // 売り場が1つなら、カードの上の帯に。複数なら行ごと（長い列の行だけ赤く）
  // いちばん上に「売り切れ Tシャツ・タオル」を1行で（運営者の依頼 2026-12-31）。2人以上のものを先に、1人だけのものは「かも」
  const out = lineOnly ? [] : (shops.length ? shops : ['']).filter((s) => !isPickup(s)).flatMap((s) => items.flatMap((x) => { const v = itemSold(list, s, x); return v ? [{ name: x.name, part: /^一部/.test(v.label), may: v.label.endsWith('かも'), first: v.first }] : []; }))
    .sort((a, b) => Number(a.may) - Number(b.may) || b.first - a.first).filter((x, k, l) => l.findIndex((y) => y.name === x.name) === k);
  const soldPart = (shop: string) => !lineOnly && !isPickup(shop) && <GoodsSold eventId={eventId} shop={shop} items={items} link={itemsLink} tip={tip} pickOnly={pickOnly} list={list} setList={setList} now={now} active={shops.length < 2 || (ask ? askShop === shop : at.includes(shop))} share={share} toilet={toilet} ask={ask} />;
  if (ask) {
    const pick = (l: string[]) => l.length > 1 && <div className="aq-shops" role="group" aria-label="売り場">{l.map((s) => <button key={s} type="button" aria-pressed={askShop === s} onClick={() => { setAskShop(s); setErr(''); }}>{s}</button>)}</div>;
    const sell = shops.filter((s) => !isPickup(s)), ss = shops.length ? shops : [''];
    return (
      <section className="gd" aria-label={title}>
        <AskSlot to="goods">{pick(shops)}{buttons(askShop)}</AskSlot>
        <AskSlot to="sold">{pick(sell)}</AskSlot>
        {shops.length > 1 ? shops.map((s) => <div key={s} className="gd-s"><p className="gd-l as"><span>{s}</span>{state(s)}</p>{soldPart(s)}</div>) : <>{shops.length === 1 && <p className="gd-one"><span>📍 {shops[0]}</span></p>}{soldPart(ss[0])}</>}
        {before}
        {link && <p className="gd-f"><a href={link} target="_blank" rel="noopener noreferrer">公式のグッズの案内 ↗</a></p>}
      </section>
    );
  }
  return (
    <section className={`gd${isHot(one) ? ' hot' : ''}`} aria-labelledby="gd-h">
      {one ? <LineBand id="gd-h" icon="goods" title={title} c={one} label={labelOf(shops[0] ?? '', one)} now={now} /> : <div className="gd-h"><h2 id="gd-h"><span aria-hidden><Ico n="goods" /></span>{title}</h2>{shops.length > 1 ? <span className="gd-n">{shops.length}か所</span> : <NoLine list={list} shop={shops[0] ?? ''} now={now} />}</div>}
      {out.length > 0 && <button type="button" className="gd-tp" onClick={(e) => e.currentTarget.closest('section')?.querySelector('.gi-h')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })}>
        <span>{[out.filter((x) => !x.may), out.filter((x) => x.may)].map((l, k) => l.length > 0 && <span key={k}><b className={k ? 'may' : undefined}><Ico n="soldout" /> 売り切れ{k > 0 && 'かも'}</b>{l.slice(0, 3).map((x, n) => <i key={x.name}>{n > 0 && '・'}{x.name}{x.part && <small>（一部）</small>}</i>)}{l.length > 3 && <small> ほか{l.length - 3}点</small>}</span>)}</span><em aria-hidden>›</em></button>}
      {(shops.length === 1 || note) && <p className="gd-one">{shops.length === 1 && <span>📍 {shops[0]}</span>}{note && <span>🕒 {note}</span>}</p>}
      {shops.length > 1 ? shops.map((s) => (
        <div key={s} className={`gd-s${isHot(cur(s)) ? ' hot' : ''}`}>
          <button type="button" className="gd-l" aria-expanded={at.includes(s)} onClick={() => { setAt(at.includes(s) ? at.filter((x) => x !== s) : [...at, s]); setErr(''); }}><span>{s}</span>{state(s)}<em aria-hidden>{at.includes(s) ? '▴' : '▾'}</em></button>
          {at.includes(s) && buttons(s)}
          {soldPart(s)}
        </div>
      )) : <>{buttons(shops[0] ?? '')}{soldPart(shops[0] ?? '')}</>}
      {before}
      {/* リンクはグッズのページが分かるときだけ（会場のトップでは役に立たない・運営者の依頼 2026-12-29） */}
      {(link || shops.length > 0 || note) && <p className="gd-f">{shops.length || note ? '場所・時間は変わることがあります。' : ''}{link && <a href={link} target="_blank" rel="noopener noreferrer">公式のグッズの案内 ↗</a>}</p>}
    </section>
  );
}
