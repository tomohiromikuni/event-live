'use client';
import Ico from '@/components/Ico';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isSoccer, GOODS_END, goodsNow, isPickup, itemSold, lastLine, type GoodsItem, type GoodsReport, type LineNow, type Scale } from '@/lib/goods';
import { levelColor, relTime } from '@/lib/freshness';
import BoardRow, { newest } from './BoardRow';
import EndCard from './EndCard';
import type { EndLink } from '@/lib/endLink';
import DayTimes from './DayTimes';
import LiveAsk from './LiveAsk';
import { useUndone } from './UndoPost';
import AskSlot, { ASKED, slotId } from './AskSlot';
import { ASK_AGAIN } from './LineState';
import { OUT_SHOP } from '@/lib/homeShop';
import { endOf, END_SHOP, hmOf, type PastEnd, type Show } from '@/lib/showEnd';
import { lateLabel, LIST_EVENT, NOT_YET, openedAt, openFrom, startedAt, START_MS } from '@/lib/liveSteps';
import { LiveMain } from '@/lib/liveMain';
import { homeNow, PHASE_EVENT, phaseAt, type Phase, type PhaseInfo } from '@/lib/livePhase';

type Slot = 'home' | 'gate' | 'goods' | 'live' | 'locker';
type Key = Slot | 'sold' | 'start' | 'end';
/** 上の「いまの様子」に並べるもの（帰りは、あとに駅と出口） */
const BOARD: Record<Phase, Key[]> = { pre: [], gate: ['goods', 'sold', 'gate'], show: ['start', 'end', 'goods', 'sold'], home: ['end'] };
/** 「会場にいる方へ」で聞く順。1つ投稿すると次へ（帰りは、あとに出口と駅） */
const ASKS: Record<Phase, string[]> = { pre: [], gate: ['goods', 'gate', 'sold'], show: ['goods', 'start', 'sold'], home: ['end'] };
/** 下の「くわしく」 */
const MORE: Record<Phase, Key[]> = { pre: ['goods', 'end', 'live', 'locker', 'home'], gate: ['goods', 'live', 'locker', 'end', 'home'], show: ['goods', 'end', 'locker', 'home'], home: ['home', 'goods', 'end', 'live'] }; // 帰りにコインロッカーは出さない（運営者の依頼 2026-12-31）
const ICON: Record<Key, string> = { gate: 'gate', goods: 'goods', locker: 'locker', start: 'start', end: 'end', sold: 'soldout', live: 'toilet', home: 'home' };
type State = { pill?: string; color?: string; old?: boolean; more?: string; at?: number; ago?: string; sub?: string; note?: string };

/**
 * ライブ・試合のページの並び（運営者の依頼 2027-01-01・v29.2「なるべく分かりやすく、投稿したくなるつくりに・くわしい内容は下へ」）：
 * いちばん上に段階と時間（components/DayTimes.tsx・v30.3）、①いまの様子（色の帯）②会場にいる方へ＝1つずつ聞いて、大きなボタンを押すだけ（投稿すると次の質問へ）③くわしく（売り切れの一覧・トイレ・ロッカーなど・折りたたみ）。
 * 段階（入場前 → 公演中 → 帰り）は時刻で自動で変わる。開いたままの画面でも変えるが、押している途中・下のほうを読んでいるときは動かさず、画面の下に知らせを出す。
 * 投稿のボタンは各カードの中身（人数・お礼・共有）をそのまま使い、②の枠の中に出す（components/AskSlot.tsx）。部品は段階が変わっても作り直さない。
 */
export default function LivePage({ info, rest, word, shops, soldItems, soldOk, scale, lockers, serverNow, initial, items, ends, times, homeShops, goodsMore, seen }: { /** 帰りの駅・会場の出口（q:st:駅名・q:out） */ homeShops: string[]; /** グッズの「くわしく」に出すものがある（前回の売り切れ・公式のリンクなど） */ goodsMore: boolean; /** きょうこのページを見た人（実際の数・少ないうちは 0） */ seen: number;
  ends: { eventId: number; event: string; shows: Show[]; past: PastEnd | null; radar?: EndLink };
  /** 開場・グッズ販売の時刻など（components/DayTimes.tsx） */ times: { opens: number[]; goods: number; day: string };
  info: PhaseInfo; /** 期間の途中の、公演の無い日の一言 */ rest?: string; word: '公演' | '試合';
  shops: string[]; /** 売り切れを出す商品（列だけの催しは空） */ soldItems: GoodsItem[]; /** 売り切れの投稿を受け付ける（列だけのサッカーは false） */ soldOk: boolean; scale: Scale; lockers: number; serverNow: number; initial: GoodsReport[]; items: Partial<Record<Slot, ReactNode>> & { /** トイレが無いページ（館内図の無い会場） */ bare?: boolean };
}) {
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [now, setNow] = useState(serverNow), [phase, setPhase] = useState(() => phaseAt(serverNow, info));
  const [view, setView] = useState<Phase | null>(null); // 段を押して、ほかの段階を見ているとき
  const [open, setOpen] = useState<Partial<Record<Key, boolean>>>({}), [list, setList] = useState(initial);
  const [topic, setTopic] = useState(''), [told, setTold] = useState<Record<string, number>>({}); // いま聞いていること・投稿したこと
  const [wait, setWait] = useState(false); // 切り替わったことを、画面の下で知らせている
  const box = useRef<HTMLDivElement>(null), touched = useRef(0), cur = useRef(phase);

  const go = (p: Phase) => { cur.current = p; setPhase(p); setView(null); setOpen({}); setTopic(''); setWait(false); dispatchEvent(new CustomEvent(PHASE_EVENT, { detail: p })); };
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
  const has = (k: Key) => (k === 'sold' ? sold.length > 0 && !!items.goods : k === 'start' ? startOn : k === 'end' ? shows.length > 0 : !!items[k] && !(k === 'live' && items.bare));
  const going = v === 'home' && live && homeNow(now, info), homes = going && items.home ? [...homeShops].sort((a, b) => Number(a === OUT_SHOP) - Number(b === OUT_SHOP)) : [];
  const main = v === 'show' && has('live'); // 公演中は、館内のトイレを段階の枠のすぐ下に大きく（運営者の判断 2027-01-01・v31.5）
  const later = !info.on || !!info.free || info.home.some(([a]) => a > now), ahead = view === 'home' && phase !== 'home' && !going;
  const more = (ahead ? ['home' as Key] : MORE[v]).filter((k) => has(k) && (k !== 'home' || (later && !going)) && (k !== 'goods' || goodsMore || sold.length > 0));

  const trend = (c: LineNow | null) => (!c ? '' : c.up ? '📈 さらに伸びています' : c.less ? `↘️ 「${c.less.label}」の投稿も` : c.down ? '📉 少し減っています' : c.lasting ? `🕒 ${c.lasting}続いています` : '');
  const line = (ks: string[]): State => {
    const c = ks.map((s) => ({ s, c: goodsNow(list, s, now, scale) })).filter((x) => !!x.c).sort((a, b) => Number(a.c!.stale) - Number(b.c!.stale) || b.c!.report.level - a.c!.report.level || b.c!.report.created_at - a.c!.report.created_at)[0];
    if (!c) { const r = ks.map((s) => lastLine(list, s, now)).filter((x) => !!x).sort((a, b) => b!.created_at - a!.created_at)[0]; return r ? { sub: '最後の投稿', ago: relTime(r.created_at, now), pill: r.label, old: true, at: r.created_at } : { sub: 'まだ投稿なし' }; }
    const { s, c: x } = c, end = x!.report.value === GOODS_END.value;
    return { pill: end ? `販売終了${x!.count > 1 ? '' : 'かも'}` : x!.report.label, color: levelColor(x!.report.level), old: x!.stale, ago: `${x!.stale ? '⚠️ ' : ''}${relTime(x!.report.created_at, now)}`, sub: [ks.length > 1 && s.replace(/^q:out:?/, ''), x!.people, !x!.stale && `${x!.count}人の投稿`].filter(Boolean).join('・'), note: trend(x), at: x!.report.created_at };
  };
  const state = (k: Key): State => {
    if (k === 'home') return { sub: homeShops.filter((h) => h !== OUT_SHOP).map((h) => h.slice(5)).join('・') || undefined };
    if (k === 'locker') return { sub: `${lockers}か所` };
    if (k === 'end') {
      const s = (phase === 'home' || phase === 'show' ? show : nextShow) ?? shows[shows.length - 1], g = live ? endOf(list, s) : null, i = shows.indexOf(s), p = ends.past?.shows[i] ?? ends.past?.shows[ends.past.shows.length - 1];
      return g ? { pill: `${hmOf(g.at)}ごろ`, color: '#2446c8', sub: `${g.n}人の投稿${g.n > 1 ? '' : '・終わったかも'}` } : s.official ? { pill: hmOf(s.official), color: '#2446c8', sub: '公式の予定' } : p && p.n > 1 ? { pill: `${hmOf(s.start + p.mins * 60_000)}ごろ`, color: '#2446c8', sub: '前回と同じ長さなら' } : { sub: phase === 'home' && live ? '何時ごろ終わったか、教えてください' : 'まだ分かりません' };
    }
    if (k === 'start') {
      const s = show && startedAt(list, show.start, show.next, now);
      if (!s || !show) return { sub: show ? `${hmOf(show.start)}の予定` : '' };
      const may = s.n > 1 || s.late === NOT_YET ? '' : 'かも', on = s.late > 0; // 時刻の行は幅が足りないので「かも」は下の小さい文へ
      return { sub: `${on ? `${lateLabel(s.late)}${may}` : `${hmOf(show.start)}の予定`}・${s.n}人の投稿`, pill: on ? `${hmOf(show.start + s.late * 60_000)}ごろ` : `${lateLabel(s.late)}${may}`, color: levelColor(on || s.late === NOT_YET ? 1 : 0), ago: relTime(s.at, now), at: s.at };
    }
    if (k === 'sold') { const l = [...sold].sort((a, b) => b.at - a.at), all = [...new Set(l.map((x) => x.item))]; return { pill: all[0], more: all.length > 1 ? `ほか${all.length - 1}件` : undefined, sub: l.every((x) => x.label.endsWith('かも')) ? '売り切れかも' : undefined, color: levelColor(3), ago: relTime(l[0].at, now), at: l[0].at }; }
    if (!live) return { sub: '' };
    if (k === 'goods') return line(shops.length ? shops : ['']);
    const s = line(['q:gate']), n = nextShow, o = n && openedAt(list, n.start, times.opens[shows.indexOf(n)] ?? 0);
    return o ? { ...s, note: `${o.n > 1 ? '入場が始まりました' : '入場が始まったかも'}（${hmOf(o.at)}）` } : s;
  };
  const name = (k: Key) => (k === 'gate' ? '入場の列' : k === 'goods' ? (shops.length && shops.every(isPickup) ? 'グッズ受け取りの列' : 'グッズの列') : k === 'home' ? '帰りの駅・出口' : k === 'locker' ? 'コインロッカー' : k === 'start' ? (word === '公演' ? '開演' : '試合開始') : k === 'sold' ? '売り切れ' : phase === 'home' && live ? '終わった時間' : '終わる時間');
  const jump = (id: string, block: ScrollLogicalPosition = 'center') => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block }), 60);
  const toMore = (k: Key) => { setOpen((o) => ({ ...o, [k]: true })); jump(`more-${k}`, 'start'); };
  const hname = (s: string) => (s === OUT_SHOP ? '会場の出口' : s.slice(5));

  // ① いまの様子：投稿のあるものだけを行に。無いものは下に小さくまとめる
  type Row = { id: string; icon: string; name: string; s: State; go: () => void };
  const ask = (t: string) => { setTopic(t); jump('ask', 'center'); };
  const rows: Row[] = [...BOARD[v].filter(has).map((k): Row => ({ id: k, icon: ICON[k], name: name(k), s: state(k), go: () => (asks.includes(k) && k !== 'sold' ? ask(k) : toMore(k === 'sold' ? 'goods' : k)) })),
    ...homes.map((h): Row => ({ id: h, icon: h === OUT_SHOP ? 'exit' : 'station', name: hname(h), s: line(h === OUT_SHOP ? [h, ...new Set(list.filter((r) => r.shop.startsWith(`${OUT_SHOP}:`)).map((r) => r.shop))] : [h]), go: () => ask(h) }))];
  const full = rows.filter((r) => r.s.pill || r.s.note).sort((a, b) => newest(a.s, b.s)), none = rows.filter((r) => !r.s.pill && !r.s.note);

  // ② 会場にいる方へ
  const sells = !!items.goods && !(shops.length && shops.every(isPickup)), selling = sells && soldOk;
  const asks: string[] = !live || (v !== phase && !going) ? [] : [...ASKS[v].filter((t) => (t === 'goods' ? !!items.goods : t === 'gate' ? !!items.gate : t === 'sold' ? selling : t === 'start' ? startOn : going && shows.length > 0)), ...[...homes].reverse()];
  const doneAt = (t: string) => { const at = told[t]; return !!at && (!/^(goods|gate|q:)/.test(t) || now - at < ASK_AGAIN); }; // 列・混雑は、5分たったらまた聞く
  // 始まってすぐ（40分）は開演の遅れを先に。見ている途中で変わらないよう、段階が変わったときだけ決める
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lead = useMemo(() => (v === 'show' && startOn && now < show!.start + 40 * 60_000 ? 'start' : asks[0] ?? ''), [v, phase]);
  const t0 = asks.includes(topic) ? topic : asks.includes(lead) ? lead : asks[0] ?? '', allDone = asks.length > 0 && asks.every(doneAt);
  const latestAsks = useRef<{ asks: string[]; done: (t: string) => boolean }>({ asks, done: doneAt });
  useEffect(() => { latestAsks.current = { asks, done: doneAt }; });
  useEffect(() => {
    const on = (ev: Event) => {
      const { topic: t, stay } = (ev as CustomEvent<{ topic: string; stay: boolean }>).detail, { asks: l, done } = latestAsks.current, i = l.indexOf(t);
      setTold((o) => ({ ...o, [t]: Date.now() + skew }));
      if (!stay) setTopic([...l.slice(i + 1), ...l.slice(0, Math.max(0, i))].find((x) => !done(x)) ?? t);
    };
    addEventListener(ASKED, on);
    return () => removeEventListener(ASKED, on);
  }, [skew]);
  // お礼の画面で取り消したら、行も✅も元に戻す
  useUndone((d) => { if (d.kind !== 'goods') return; setList((l) => l.filter((r) => r.id !== d.id)); if (d.topic) { const t = d.topic; setTold((o) => { const n = { ...o }; delete n[t]; return n; }); setTopic(t); } });
  const endGot = going && show ? endOf(list, show) : null;
  const label = (t: string) => (t === 'goods' ? (sells ? 'グッズの列' : '受け取りの列') : t === 'gate' ? '入場の列' : t === 'sold' ? '売り切れ' : t === 'start' ? name('start') : t === 'end' ? '終わった時間' : hname(t));
  const quest = (t: string) => (t === 'sold' ? '売り切れはありましたか？' : t === 'start' ? 'もう始まりましたか？' : t === 'end' ? (endGot ? `${hmOf(endGot.at)}ごろで合っていますか？` : '何時ごろ終わりましたか？') : t === OUT_SHOP ? '出口は、いまどうですか？' : `${label(t)}は、いまどうですか？`);
  // 投稿したくなる一言。数・時刻は実際のものだけ
  const nudge = (t: string) => {
    if (t === 'sold') return sold.length ? 'ほかにも見かけたら教えてください' : 'これから買う人が、いちばん知りたい情報です';
    if (t === 'end') return '迎えに来る人・次の公演の人の役に立ちます';
    const r = rows.find((x) => x.id === t)?.s, last = list.filter((x) => (t === 'start' ? x.shop === 'q:start' : t === 'goods' ? !/^(q|lk):/.test(x.shop) && !x.item && x.value !== 'soldout' : t === OUT_SHOP ? x.shop.startsWith(OUT_SHOP) : x.shop === (t === 'gate' ? 'q:gate' : t))).reduce((m, x) => Math.max(m, x.created_at), 0);
    return !last ? 'まだ投稿がありません。最初の1人になりませんか？' : now - last < 600_000 && r?.pill ? `いまは「${r.pill}」と出ています` : `最後の投稿は${relTime(last, now)}です`;
  };
  const gi = nextShow ? shows.indexOf(nextShow) : -1, canOpen = live && !!nextShow && now >= openFrom(nextShow.start, times.opens[gi] ?? 0);

  const timeCard = <DayTimes free={!!info.free} soccer={isSoccer({ name: ends.event, genre_slug: 'sports' })} home={has('home')} view={view} onView={(p) => { setView(p); setOpen({}); }} phase={phase} over={live && phase === 'home' && !homeNow(now, info)} auto={live && phase !== 'home'} shows={shows} opens={times.opens} goods={times.goods} day={times.day} radar={ends.radar} past={ends.past} list={list} now={now} word={word} on={live} />;
  const detail = (k: Key) => {
    const i = k === 'live' && main ? 99 : more.indexOf(k), s = k === 'live' ? null : state(k), up = !!open[k] || (k === 'home' && v === 'home');
    return (
      <div key={k} id={`more-${k}`} className={k === 'live' && main ? 'lv-i' : `lv-i row${i === 0 ? ' first' : ''}${i === more.length - 1 ? ' last' : ''}`} hidden={i < 0} style={{ scrollMarginTop: 76, order: i === 99 ? 1 : 10 + i }}>
        {s && !(k === 'home' && v === 'home') && <button type="button" className="lv-b" aria-expanded={up} onClick={() => setOpen({ ...open, [k]: !up })}><i aria-hidden><Ico n={ICON[k]} /></i><span>{k === 'goods' ? (sold.length ? 'グッズ・売り切れの一覧' : 'グッズのこと') : name(k)}{k !== 'goods' && s.sub && <small>{s.sub}</small>}</span>
          {s.pill && k === 'end' && <span className="lv-s"><b style={{ background: s.color }}>{s.pill}</b></span>}<em aria-hidden>{up ? '▴' : '▾'}</em></button>}
        <div hidden={!!s && !up}>{k === 'end' ? <EndCard {...ends} word={word} list={list} now={now} asking={going && phase === 'home'} onPosted={add} /> : items[k as Slot]}</div>
      </div>
    );
  };
  const seeds = [!!items.goods && 'グッズの列', soldOk && sells && '売り切れ', !!items.gate && '入場の列', shows.length > 0 && '終わる時間', homeShops.length > 0 && '帰りの駅・出口'].filter((x): x is string => !!x);
  return (
    <LiveMain.Provider value={main}><div className="lv" ref={box}>
      {rest && <p className="lv-nx">{rest}</p>}
      {timeCard}
      {v === 'home' && shows.length > 0 && (ahead || (going && !told.end)) && <div className="lv-ep"><i aria-hidden><Ico n="end" /></i><p><b>{ahead ? '終わったら、終わりの時間をぜひ投稿してください' : '終わりの時間を、ぜひ投稿してください'}</b><span>次回開催時の参考になります</span></p>{going && <button type="button" onClick={() => ask('end')}>投稿 ›</button>}</div>}
      {v === 'home' && !going && !later && <p className="lv-nx"><span aria-hidden><Ico n="home" /></span> 帰りの混雑の投稿は終わりました</p>}
      {!live && v !== 'home' && seeds.length > 0 && <section className="bq"><div className="lv-hd"><h2>{times.day ? `${times.day}、ここで分かること` : '当日、ここで分かること'}</h2></div>
        <div className="bq-in"><p className="bq-seeds">{seeds.map((x) => <span key={x}>{x}</span>)}</p><p>会場に着いたら、1つ押すだけ。見たままの様子を、みんなで教え合えます。</p></div></section>}
      {live && !ahead && (full.length > 0 || (!asks.length && rows.length > 0)) && <section className="bq bd o2" aria-label={v === 'home' ? '帰りの様子' : '会場の様子'}>
        <div className="lv-hd"><h2>{v === 'home' ? (going ? 'いまの帰りの様子' : '帰りの様子') : 'いまの会場の様子'}</h2><small>来場者の投稿</small></div>
        <div className="bq-in">
          {full.map((r) => <BoardRow key={r.id} icon={r.icon} name={r.name} {...r.s} go={r.go} />)}
          {none.map((r) => <BoardRow key={r.id} icon={r.icon} name={r.name} go={r.go} />)}
        </div></section>}
      {/* 枠はいつも置いておく（各カードのボタンが、この中に出る） */}
      <section className="aq o2" id="ask" aria-label="会場にいる方へ" hidden={!asks.length}>
        <div className="aq-h"><h2><span aria-hidden><Ico n="tell" /></span> いま会場にいる方へ</h2><p>見たままを1つ押すだけ。{seen > 0 ? `きょう${seen.toLocaleString()}人が見ました` : '登録はいりません'}</p></div>
        {asks.length > 1 && <><div className="aq-s"><i aria-hidden>1</i>教えるものを選ぶ</div><div className="aq-t" style={{ gridTemplateColumns: `repeat(${asks.length === 4 ? 2 : Math.min(3, asks.length)}, minmax(0, 1fr))` }} role="group" aria-label="教えること">{asks.map((t) => <button key={t} type="button" aria-pressed={t0 === t} onClick={() => setTopic(t)}><i aria-hidden><Ico n={doneAt(t) ? '✅' : ICON[t as Key] ?? (t === OUT_SHOP ? 'exit' : 'station')} /></i>{label(t)}</button>)}</div></>}
        {allDone ? <p className="aq-ok" role="status"><Ico n="thanks" /> ぜんぶ教えていただき、ありがとうございます！</p> : null}
        {t0 && <><h3>{asks.length > 1 && <i aria-hidden>2</i>}<b>{quest(t0)}</b></h3><p className="aq-n">{nudge(t0)}</p></>}
        {['goods', 'gate', 'sold', 'start', 'end', ...homeShops].map((t) => <div key={t} id={slotId(t)} className={`aq-b${t === 'sold' ? ' sold' : ''}`} hidden={t !== t0} />)}
      </section>
      {startOn && show && <AskSlot to="start"><LiveAsk key={show.start} kind="start" eventId={ends.eventId} event={ends.event} word={word} start={show.start} late={(now - show.start) / 60_000} onPosted={add} /></AskSlot>}
      {canOpen && <AskSlot to="gate"><LiveAsk key={nextShow!.start} kind="open" eventId={ends.eventId} event={ends.event} word={word} onPosted={add} /></AskSlot>}
      <div hidden>{items.gate}</div>
      {more.length > 0 && !ahead && <h2 className="lv-more o9">くわしく</h2>}
      {[...more, ...(['goods', 'end', 'live', 'locker', 'home'] as Key[]).filter((k) => has(k) && !more.includes(k))].map(detail)}
      {items.bare && items.live}
      {wait && <button type="button" className="lv-go" onClick={() => { go('home'); setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}><b><Ico n="home" /> 帰りの情報に切り替わりました</b><span>見る ›</span></button>}
    </div></LiveMain.Provider>
  );
}
