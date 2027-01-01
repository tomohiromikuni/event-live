'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GOODS_END, goodsNow, isPickup, itemSold, lastLine, type GoodsItem, type GoodsReport, type LineNow, type Scale } from '@/lib/goods';
import { levelColor, relTime } from '@/lib/freshness';
import EndCard from './EndCard';
import DayTimes, { endKnown } from './DayTimes';
import type { EndLink } from '@/lib/endLink';
import LiveAsk from './LiveAsk';
import AskSlot from './AskSlot';
import { endOf, END_SHOP, hmOf, type PastEnd, type Show } from '@/lib/showEnd';
import { lateLabel, LIST_EVENT, NOT_YET, openedAt, openFrom, startedAt, START_MS } from '@/lib/liveSteps';
import { homeNow, PHASE_EVENT, phaseAt, type Phase, type PhaseInfo } from '@/lib/livePhase';

type Slot = 'home' | 'gate' | 'goods' | 'live' | 'locker';
type Key = Slot | 'start' | 'end';
/** 上に大きく出すカード（前の形：色の帯と投稿のボタンが同じカードの中）。公演がある時間帯だけ */
const BIG: Record<Phase, Key[]> = { pre: [], gate: ['gate', 'goods'], show: ['start', 'goods'], home: ['home', 'end'] };
/** 下の「くわしく」（押すと開く1行ずつ） */
const MORE: Record<Phase, Key[]> = { pre: ['goods', 'end', 'live', 'locker'], gate: ['live', 'locker', 'end'], show: ['live', 'end', 'locker', 'gate'], home: ['goods', 'live'] }; // 帰りにコインロッカーは出さない（運営者の依頼 2026-12-31）
const ICON: Record<Key, string> = { gate: '🚪', goods: '🛍️', locker: '🔐', start: '🎵', end: '⏱️', live: '🚻', home: '🚶' };
type State = { pill?: string; color?: string; old?: boolean; ago?: string; sub?: string; note?: string };

/**
 * ライブ・試合のページの並び（運営者の依頼 2027-01-01・v29.5）：①いま使うカードを1枚ずつ（色の帯＝いまの状況と、投稿のボタンが同じカードの中）②Liveタイムライン（目安）③くわしく（トイレ・ロッカーなど・折りたたみ）。
 * v29.4 の「いまの会場の様子」「会場にいる方へ（1つずつ聞く枠）」は、様子と投稿が分かれて見にくかったのでやめた。
 * 段階（入場前 → 公演中 → 帰り）は時刻で自動で変わる。開いたままの画面でも変えるが、押している途中・下のほうを読んでいるときは動かさず、画面の下に知らせを出す。部品は段階が変わっても作り直さない。
 */
export default function LivePage({ info, steps, rest, word, shops, soldItems, soldOk, scale, lockers, serverNow, initial, items, ends, times, homeShops, goodsMore, seen }: { /** 帰りの駅・会場の出口（q:st:駅名・q:out） */ homeShops: string[]; /** グッズの「くわしく」に出すものがある（前回の売り切れ・公式のリンクなど） */ goodsMore: boolean; /** きょうこのページを見た人（実際の数・少ないうちは 0） */ seen: number;
  ends: { eventId: number; event: string; shows: Show[]; past: PastEnd | null; radar?: EndLink };
  /** 開場・グッズ販売の時刻など（components/DayTimes.tsx） */ times: { opens: number[]; goods: number; note: string; facts: string[]; day: string };
  info: PhaseInfo; /** 段階の帯を出すか（開催時間が分かるときだけ） */ steps: boolean; /** 期間の途中の、公演の無い日の一言 */ rest?: string; word: '公演' | '試合';
  shops: string[]; /** 売り切れを出す商品（列だけの催しは空） */ soldItems: GoodsItem[]; /** 売り切れの投稿を受け付ける（列だけのサッカーは false） */ soldOk: boolean; scale: Scale; lockers: number; serverNow: number; initial: GoodsReport[]; items: Partial<Record<Slot, ReactNode>> & { /** トイレが無いページ（館内図の無い会場） */ bare?: boolean };
}) {
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [now, setNow] = useState(serverNow), [phase, setPhase] = useState(() => phaseAt(serverNow, info));
  const [view, setView] = useState<Phase | null>(null); // 帯を押して、ほかの段階を見ているとき
  const [open, setOpen] = useState<Partial<Record<Key, boolean>>>({}), [list, setList] = useState(initial);
  const [wait, setWait] = useState(false); // 切り替わったことを、画面の下で知らせている
  const box = useRef<HTMLDivElement>(null), touched = useRef(0), cur = useRef(phase);

  const go = (p: Phase) => { cur.current = p; setPhase(p); setView(null); setOpen({}); setWait(false); dispatchEvent(new CustomEvent(PHASE_EVENT, { detail: p })); };
  const add = (r: GoodsReport) => { setList((l) => [r, ...l.filter((x) => x.id !== r.id)]); setNow(Date.now() + skew); };
  useEffect(() => {
    const check = (back = false) => {
      const n = Date.now() + skew, p = phaseAt(n, info);
      setNow(n);
      if (p === cur.current) { setWait(false); return; }
      const top = (box.current?.getBoundingClientRect().top ?? 0) > -60;
      const busy = Date.now() - touched.current < 12_000 || !!document.querySelector('[role="dialog"]') || ['INPUT', 'SELECT'].includes(document.activeElement?.tagName ?? '');
      if (back || (top && !busy)) go(p); else if (p === 'home') setWait(true);
    };
    const vis = () => { if (document.visibilityState === 'visible') check(!document.querySelector('[role="dialog"]') && document.activeElement?.tagName !== 'INPUT'); };
    const tap = () => { touched.current = Date.now(); };
    // サーバーの短い控えにまだ無い、直前の自分の投稿は消さない
    const on = (ev: Event) => { const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail; setList((l) => [...l.filter((r) => d.now - r.created_at < 30_000 && !d.goods.some((x) => x.id === r.id)), ...d.goods]); setNow(d.now); };
    // グッズ・入場のカードで投稿したら、いちばん上の行もすぐ変える
    const mine = (ev: Event) => { const d = (ev as CustomEvent<{ key: 'goods' | 'gate' | 'home'; list: GoodsReport[] }>).detail, of = (r: GoodsReport) => (d.key === 'gate' ? r.shop === 'q:gate' : d.key === 'home' ? /^q:(out|st:)/.test(r.shop) : !/^(q|lk):/.test(r.shop)); setList((l) => [...l.filter((r) => !of(r)), ...d.list.filter(of)]); };
    check(true);
    const t = setInterval(check, 15_000);
    addEventListener('evenow:goods', on); addEventListener(LIST_EVENT, mine); addEventListener('pointerdown', tap); document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); removeEventListener('evenow:goods', on); removeEventListener(LIST_EVENT, mine); removeEventListener('pointerdown', tap); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skew]);

  const v = view ?? phase, live = info.on && !rest, { shows } = ends;
  const show = shows.filter((s) => s.start <= now).pop(), nextShow = shows.find((s) => s.start > now), startOn = live && !!show && now < show.start + START_MS;
  const sold = soldItems.length && live ? (shops.length ? shops : ['']).filter((s) => !isPickup(s)).flatMap((s) => soldItems.flatMap((x) => { const y = itemSold(list, s, x); return y ? [y] : []; })) : [];
  const has = (k: Key) => (k === 'start' ? startOn : k === 'end' ? shows.length > 0 : !!items[k] && !(k === 'live' && items.bare));
  const going = v === 'home' && live && homeNow(now, info);
  const big = live ? BIG[v].filter(has) : v === 'home' ? (['home', 'end'] as Key[]).filter(has) : [];
  const more = MORE[v].filter((k) => has(k) && !big.includes(k) && (k !== 'goods' || goodsMore || sold.length > 0) && (k !== 'end' || live || v === 'home' || !ends.radar || !!ends.past || shows.some((x) => endKnown(x, null, shows, list)))); // 前の日まで・まだ何も分からないときは、タイムラインのリンクだけ（同じことを2回書かない）

  const trend = (c: LineNow | null) => (!c ? '' : c.up ? '📈 さらに伸びています' : c.less ? `↘️ 「${c.less.label}」の投稿も` : c.down ? '📉 少し減っています' : c.lasting ? `🕒 ${c.lasting}続いています` : '');
  const line = (ks: string[]): State => {
    const c = ks.map((s) => ({ s, c: goodsNow(list, s, now, scale) })).filter((x) => !!x.c).sort((a, b) => Number(a.c!.stale) - Number(b.c!.stale) || b.c!.report.level - a.c!.report.level || b.c!.report.created_at - a.c!.report.created_at)[0];
    if (!c) { const r = ks.map((s) => lastLine(list, s, now)).filter((x) => !!x).sort((a, b) => b!.created_at - a!.created_at)[0]; return r ? { sub: `最後の投稿 ${relTime(r.created_at, now)}`, pill: r.label, old: true } : { sub: 'まだ投稿なし' }; }
    const { s, c: x } = c, end = x!.report.value === GOODS_END.value;
    return { pill: end ? `販売終了${x!.count > 1 ? '' : 'かも'}` : x!.report.label, color: levelColor(x!.report.level), old: x!.stale, ago: `${x!.stale ? '⚠️ ' : ''}${relTime(x!.report.created_at, now)}`, sub: [ks.length > 1 && s.replace(/^q:out:?/, ''), x!.people, !x!.stale && `${x!.count}人の投稿`].filter(Boolean).join('・'), note: trend(x) };
  };
  const state = (k: Key): State => {
    if (k === 'locker') return { sub: `${lockers}か所` };
    if (k === 'end') {
      const s = (v === 'home' || v === 'show' ? show : nextShow) ?? shows[shows.length - 1], g = live ? endOf(list, s) : null, i = shows.indexOf(s), p = ends.past?.shows[i] ?? ends.past?.shows[ends.past.shows.length - 1];
      return g ? { pill: `${hmOf(g.at)}ごろ`, color: '#2446c8', sub: `${g.n}人の投稿${g.n > 1 ? '' : '・終わったかも'}` } : s.official ? { pill: hmOf(s.official), color: '#2446c8', sub: '公式の予定' } : p && p.n > 1 ? { pill: `${hmOf(s.start + p.mins * 60_000)}ごろ`, color: '#2446c8', sub: '前回と同じ長さなら' } : { sub: v === 'home' && live ? '何時ごろ終わったか、教えてください' : 'まだ分かりません' };
    }
    if (k === 'start') {
      const s = show && startedAt(list, show.start, show.next, now);
      return { sub: show ? `${hmOf(show.start)}の予定${s ? `・${s.n}人の投稿` : ''}` : '', ...(s && { pill: `${lateLabel(s.late)}${s.n > 1 || s.late === NOT_YET ? '' : 'かも'}`, color: levelColor(s.late > 0 || s.late === NOT_YET ? 1 : 0), ago: relTime(s.at, now) }) };
    }
    if (!live) return { sub: '' };
    if (k === 'goods') return line(shops.length ? shops : ['']);
    const s = line(['q:gate']), n = nextShow, o = n && openedAt(list, n.start, times.opens[shows.indexOf(n)] ?? 0);
    return o ? { ...s, note: `${o.n > 1 ? '入場が始まりました' : '入場が始まったかも'}（${hmOf(o.at)}）` } : s;
  };
  const name = (k: Key) => (k === 'gate' ? '入場の列' : k === 'goods' ? (shops.length && shops.every(isPickup) ? 'グッズ受け取りの列' : 'グッズの列') : k === 'locker' ? 'コインロッカー' : v === 'home' && live ? '終わった時間' : '終わる時間');
  const sells = !!items.goods && !(shops.length && shops.every(isPickup));
  const gi = nextShow ? shows.indexOf(nextShow) : -1, canOpen = live && !!nextShow && now >= openFrom(nextShow.start, times.opens[gi] ?? 0);

  const step = (p: Phase, icon: string, label: string) => <button type="button" aria-pressed={v === p} aria-current={info.on && phase === p ? 'step' : undefined} onClick={() => { setView(p === phase ? null : p); setOpen({}); }}><span aria-hidden>{icon}</span> {label}{info.on && phase === p && <i>いま</i>}</button>;
  const later = !info.on || info.home.some(([a]) => a > now), timeCard = shows.length > 0 && v !== 'home' && <DayTimes radar={ends.radar} event={ends.event} shows={shows} {...times} past={ends.past} list={list} now={now} word={word} on={live} />;
  const card = (k: Key) => {
    const top = big.includes(k), i = more.indexOf(k), fold = !top && k !== 'live' && k !== 'home', s = fold ? state(k) : null, up = !!open[k];
    return (
      <div key={k} className={`lv-i ${top ? 'big' : 'row'}${!top && i === 0 ? ' first' : ''}${!top && i === more.length - 1 ? ' last' : ''}`} hidden={!top && i < 0}>
        {s && <button type="button" className="lv-b" aria-expanded={up} onClick={() => setOpen({ ...open, [k]: !up })}><i aria-hidden>{ICON[k]}</i><span>{k === 'goods' ? (sold.length ? 'グッズ・売り切れの一覧' : 'グッズのこと') : name(k)}{k !== 'goods' && s.sub && <small>{s.sub}</small>}</span>
          {s.pill && <span className="lv-s"><b className={s.old ? 'old' : undefined} style={s.old ? undefined : { background: s.color }}>{s.pill}</b></span>}<em aria-hidden>{up ? '▴' : '▾'}</em></button>}
        <div hidden={fold && !up}>{k === 'end' ? <EndCard {...ends} word={word} list={list} now={now} asking={going && phase === 'home'} onPosted={add} />
          : k === 'start' ? show && <section className="gd st"><div className="gd-h"><h2><span aria-hidden>{ICON.start}</span>{word === '公演' ? '開演' : '試合開始'}</h2><span className="gd-n">{hmOf(show.start)}の予定</span></div><LiveAsk key={show.start} kind="start" eventId={ends.eventId} event={ends.event} word={word} late={(now - show.start) / 60_000} onPosted={add} /></section> : items[k as Slot]}</div>
      </div>
    );
  };
  // 上のカード →（タイムライン）→ 下の1行ずつ。並びは CSS の order でなく、key つきの1つの並びで変える（部品を作り直さない）
  const order: (Key | 'time' | 'more')[] = [...big, 'time', 'more', ...more, ...(['home', 'gate', 'goods', 'end', 'live', 'locker'] as Key[]).filter((k) => has(k) && !big.includes(k) && !more.includes(k))];
  const seeds = [!!items.goods && 'グッズの列', soldOk && sells && '売り切れ', !!items.gate && '入場の列', shows.length > 0 && '終わる時間', homeShops.length > 0 && '帰りの駅・出口'].filter((x): x is string => !!x);
  return (
    <div className="lv" ref={box}>
      {rest && <p className="lv-nx">{rest}</p>}
      {steps && (info.on || has('home')) && <div className="lv-st" role="group" aria-label="いまの段階（押すと、ほかの段階の内容を見られます）">
        {step(info.on ? 'gate' : 'pre', '🚪', '入場前')}{step('show', word === '公演' ? '🎵' : '🏟️', `${word}中`)}{has('home') && step('home', '🚶', '帰り')}</div>}
      {steps && phase !== 'home' && !rest && (phase !== 'show' || has('home')) && <p className="lv-au"><span aria-hidden>🔄</span> {phase === 'show' ? '終わるころ、「帰り」に自動で変わります' : `時間になると「${word}中」${has('home') ? '「帰り」' : ''}に自動で変わります`}</p>}
      {v === 'home' && !going && !later && <p className="lv-nx"><span aria-hidden>🚶</span> 帰りの混雑の投稿は終わりました</p>}
      {!live && v !== 'home' && seeds.length > 0 && <section className="bq"><div className="lv-hd"><h2>{times.day ? `${times.day}、ここで分かること` : '当日、ここで分かること'}</h2></div>
        <div className="bq-in"><p className="bq-seeds">{seeds.map((x) => <span key={x}>{x}</span>)}</p><p>会場に着いたら、1つ押すだけ。見たままの様子を、みんなで教え合えます。</p></div></section>}
      {live && v === phase && big.length > 0 && <p className="lv-call"><b><span aria-hidden>📣</span> 会場にいたら、見たままを押すだけ</b><small>{seen > 0 ? `きょう ${seen.toLocaleString()}人が見ました` : '登録不要'}</small></p>}
      {canOpen && v === 'gate' && <AskSlot to="open"><LiveAsk key={nextShow!.start} kind="open" eventId={ends.eventId} event={ends.event} word={word} onPosted={add} /></AskSlot>}
      {order.map((k) => (k === 'time' ? <div key="time">{timeCard}</div> : k === 'more' ? more.length > 0 && <h2 key="more" className="lv-more">くわしく</h2> : card(k)))}
      {items.bare && items.live}
      {wait && <button type="button" className="lv-go" onClick={() => { go('home'); setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}><b>🚶 帰りの情報に切り替わりました</b><span>見る ›</span></button>}
    </div>
  );
}
