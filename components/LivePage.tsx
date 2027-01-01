'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GOODS_END, goodsNow, isPickup, itemSold, lastLine, type GoodsItem, type GoodsReport, type LineNow, type Scale } from '@/lib/goods';
import { levelColor, relTime } from '@/lib/freshness';
import EndCard from './EndCard';
import DayTimes from './DayTimes';
import LiveAsk from './LiveAsk';
import { endOf, END_SHOP, hmOf, type PastEnd, type Show } from '@/lib/showEnd';
import { lateLabel, LIST_EVENT, NOT_YET, openedAt, openFrom, startedAt, START_MS, waitLabel, waitNow } from '@/lib/liveSteps';
import { homeNow, PHASE_EVENT, phaseAt, type Phase, type PhaseInfo } from '@/lib/livePhase';

type Slot = 'home' | 'gate' | 'goods' | 'live' | 'locker';
type Key = Slot | 'sold' | 'start' | 'end';
/** 上の「いまの様子」に並べるもの → 時間の枠の下に並べるもの */
const ORDER: Record<Phase, [Key[], Key[]]> = {
  pre: [['goods', 'gate'], ['end', 'live', 'locker']], gate: [['goods', 'sold', 'gate'], ['end', 'live', 'locker']],
  show: [['start', 'end', 'goods', 'sold', 'live'], ['locker', 'gate']], home: [['end', 'home'], ['live', 'goods', 'sold']], // 帰りにコインロッカーは出さない（運営者の依頼 2026-12-31）
};
const ICON: Record<Key, string> = { gate: '🚪', goods: '🛍️', locker: '🔐', start: '🎵', end: '⏱️', sold: '🏷️', live: '🚻', home: '🚶' };
type State = { pill?: string; color?: string; old?: boolean; ago?: string; sub?: string; note?: string };

/**
 * ライブ・試合のページの並び（運営者の依頼・見本で決定 2027-01-01・v29.2）：いちばん上の「いまの会場の様子」1枚に、グッズの列・売り切れ・入場・開演・終わる時間を1行ずつ。
 * 行を押すとくわしく見る・投稿する（いちばん上の行は最初から開いておく）。その下に「今日の時間」、トイレ・ロッカーは1行ずつ。
 * 段階（入場前 → 公演中 → 帰り）は時刻で自動で変わる。開いたままの画面でも変えるが、押している途中・下のほうを読んでいるときは動かさず、画面の下に知らせを出す。
 * 部品は段階が変わっても作り直さない（同じ key・同じ入れ子で、並びと見た目だけ変える）。
 */
export default function LivePage({ info, steps, rest, word, shops, soldItems, scale, lockers, serverNow, initial, items, ends, times }: {
  ends: { eventId: number; event: string; shows: Show[]; past: PastEnd | null; radar?: { name: string; url: string } };
  /** 開場・グッズ販売の時刻など（components/DayTimes.tsx） */ times: { opens: number[]; goods: number; note: string; facts: string[]; day: string };
  info: PhaseInfo; /** 段階の帯を出すか（開催時間が分かるときだけ） */ steps: boolean; /** 期間の途中の、公演の無い日の一言 */ rest?: string; word: '公演' | '試合';
  shops: string[]; /** 売り切れを出す商品（列だけの催しは空） */ soldItems: GoodsItem[]; scale: Scale; lockers: number; serverNow: number; initial: GoodsReport[]; items: Partial<Record<Slot, ReactNode>> & { /** トイレが無いページ（館内図の無い会場） */ bare?: boolean };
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
    const mine = (ev: Event) => { const d = (ev as CustomEvent<{ key: 'goods' | 'gate'; list: GoodsReport[] }>).detail, of = (r: GoodsReport) => (d.key === 'gate' ? r.shop === 'q:gate' : !/^(q|lk):/.test(r.shop)); setList((l) => [...l.filter((r) => !of(r)), ...d.list.filter(of)]); };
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
  const A0 = ORDER[v][0].filter(has), B = ORDER[v][1].filter(has);
  // 最初から開いておく行：始まってすぐ（40分）は開演の遅れ、あとはグッズ（無ければいちばん上）。見ている途中で変わらないよう、段階が変わったときだけ決める
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const first = useMemo<Key | undefined>(() => (v === 'home' ? (homeNow(now, info) && has('end') ? 'end' : 'home') : v === 'show' && startOn && now < show!.start + 40 * 60_000 ? 'start' : items.goods ? 'goods' : A0[0]), [v, phase]);
  const isOpen = (k: Key) => open[k] ?? k === first;

  const trend = (c: LineNow | null) => (!c ? '' : c.up ? '📈 さらに伸びています' : c.less ? `↘️ 「${c.less.label}」の投稿も` : c.down ? '📉 少し減っています' : c.lasting ? `🕒 ${c.lasting}続いています` : '');
  const line = (ks: string[]): State => {
    const c = ks.map((s) => ({ s, c: goodsNow(list, s, now, scale) })).filter((x) => !!x.c).sort((a, b) => Number(a.c!.stale) - Number(b.c!.stale) || b.c!.report.level - a.c!.report.level || b.c!.report.created_at - a.c!.report.created_at)[0];
    if (!c) { const r = ks.map((s) => lastLine(list, s, now)).filter((x) => !!x).sort((a, b) => b!.created_at - a!.created_at)[0]; return r ? { sub: `最後の投稿 ${relTime(r.created_at, now)}`, pill: r.label, old: true } : { sub: 'まだ投稿なし' }; }
    const { s, c: x } = c, end = x!.report.value === GOODS_END.value;
    return { pill: end ? `販売終了${x!.count > 1 ? '' : 'かも'}` : x!.report.label, color: levelColor(x!.report.level), old: x!.stale, ago: `${x!.stale ? '⚠️ ' : ''}${relTime(x!.report.created_at, now)}`, sub: [ks.length > 1 && s, x!.people, !x!.stale && `${x!.count}人の投稿`].filter(Boolean).join('・'), note: trend(x) };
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
    if (k === 'sold') { const at = Math.max(...sold.map((x) => x.at)), all = [...new Set(sold.map((x) => x.item))]; return { sub: `${all.slice(0, 3).join('・')}${all.length > 3 ? ` ほか${all.length - 3}点` : ''}`, pill: sold.every((x) => x.label.endsWith('かも')) ? 'かも' : `${all.length}点`, color: levelColor(3), ago: relTime(at, now) }; }
    if (!live) return { sub: info.on || isOpen(k) ? '' : '当日、列の様子が出ます' };
    if (k === 'goods') { const w = waitNow(list, now), s = line(shops.length ? shops : ['']); return w ? { ...s, note: [`並んだ人：${waitLabel(w.mins)}（${w.n}人）`, s.note].filter(Boolean).join('　') } : s; }
    const s = line(['q:gate']), n = nextShow, o = n && openedAt(list, n.start, times.opens[shows.indexOf(n)] ?? 0);
    return o ? { ...s, note: `${o.n > 1 ? '入場が始まりました' : '入場が始まったかも'}（${hmOf(o.at)}）` } : s;
  };
  // まだ投稿の無い行は小さくして下へ（押そうとした行が動かないよう、並びを決めるのは開いたとき・段階が変わったときだけ）
  const empty = (k: Key) => live && k !== 'live' && k !== 'home' && !state(k).pill && !state(k).note;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const low = useMemo(() => A0.filter((k) => k !== first && empty(k)), [v, phase]);
  const A = [...A0.filter((k) => !low.includes(k)), ...A0.filter((k) => low.includes(k))];
  const name = (k: Key) => (k === 'gate' ? '入場の列' : k === 'goods' ? (shops.length && shops.every(isPickup) ? 'グッズ受け取りの列' : 'グッズの列') : k === 'locker' ? 'コインロッカー' : k === 'start' ? (word === '公演' ? '開演' : '試合開始') : k === 'sold' ? '売り切れ' : v === 'home' && live ? '終わった時間' : '終わる時間');
  const toSold = () => { setOpen((o) => ({ ...o, goods: true })); setTimeout(() => box.current?.querySelector('.gi-h')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }), 60); };
  const gi = nextShow ? shows.indexOf(nextShow) : -1, canOpen = live && !!nextShow && now >= openFrom(nextShow.start, times.opens[gi] ?? 0);
  const body = (k: Key): ReactNode => (k === 'end' ? <EndCard {...ends} word={word} list={list} now={now} asking={live && phase === 'home' && v === 'home' && homeNow(now, info)} onPosted={add} />
    : k === 'start' ? startOn && show && <LiveAsk key={show.start} kind="start" eventId={ends.eventId} event={ends.event} word={word} late={(now - show.start) / 60_000} onPosted={add} />
    : k === 'sold' ? null : <>{items[k]}
      {k === 'goods' && live && v !== 'pre' && <LiveAsk kind="wait" eventId={ends.eventId} event={ends.event} word={word} onPosted={add} />}
      {k === 'gate' && canOpen && <LiveAsk key={nextShow!.start} kind="open" eventId={ends.eventId} event={ends.event} word={word} onPosted={add} />}</>);

  const step = (p: Phase, icon: string, label: string) => <button type="button" aria-pressed={v === p} aria-current={info.on && phase === p ? 'step' : undefined} onClick={() => setView(p === phase ? null : p)}><span aria-hidden>{icon}</span> {label}{info.on && phase === p && <i>いま</i>}</button>;
  const later = !info.on || info.home.some(([a]) => a > now), timeCard = shows.length > 0 && v !== 'home' && <DayTimes key="time" shows={shows} {...times} past={ends.past} list={list} now={now} word={word} on={live} />;
  const row = (k: Key, l: Key[], board: boolean) => {
    const i = l.indexOf(k), on = i >= 0, s = k === 'live' || k === 'home' ? null : on ? state(k) : null, up = isOpen(k);
    return (
      <div key={k} className={`lv-i row${!board && i === 0 ? ' first' : ''}${!board && i === l.length - 1 ? ' last' : ''}${board && k !== 'live' ? ' bd' : ''}${board && !up && empty(k) ? ' lo' : ''}`} hidden={!on}>
        {s && <button type="button" className="lv-b" aria-expanded={k === 'sold' ? undefined : up} onClick={() => (k === 'sold' ? toSold() : setOpen({ ...open, [k]: !up }))}><i aria-hidden>{ICON[k]}</i><span>{name(k)}{s.sub && <small>{s.sub}</small>}{s.note && <small className="nt">{s.note}</small>}</span>
          {s.pill && <span className="lv-s"><b className={s.old ? 'old' : undefined} style={s.old ? undefined : { background: s.color }}>{s.pill}</b>{s.ago && <small>{s.ago}</small>}</span>}<em aria-hidden>{k === 'sold' ? '›' : up ? '▴' : '▾'}</em></button>}
        <div hidden={!!s && !up}>{body(k)}</div>
      </div>
    );
  };
  // 出していない段階の部品も、中身を保つために隠して置いておく
  const off: Key[] = (['home', 'goods', 'gate', 'live', 'locker', 'end'] as Key[]).filter((k) => has(k) && !A.includes(k) && !B.includes(k));
  return (
    <div className="lv" ref={box}>
      {rest && <p className="lv-nx">{rest}</p>}
      {steps && (info.on || has('home')) && <div className="lv-st" role="group" aria-label="いまの段階（押すと、ほかの段階の内容を見られます）">
        {step(info.on ? 'gate' : 'pre', '🚪', '入場前')}{step('show', word === '公演' ? '🎵' : '🏟️', `${word}中`)}{has('home') && step('home', '🚶', '帰り')}</div>}
      {v === 'home' && !homeNow(now, info) && !later && <p className="lv-nx"><span aria-hidden>🚶</span> 帰りの混雑の投稿は終わりました</p>}
      {[
        v === 'pre' && timeCard,
        A.length > 0 && <div key="head" className="lv-hd"><h2>{!live ? '当日わかること' : v === 'home' ? (homeNow(now, info) ? 'いまの帰りの様子' : '帰りの様子') : 'いまの会場の様子'}</h2><small>来場者の投稿</small></div>,
        ...A.map((k) => row(k, A, true)),
        A.length > 0 && <p key="foot" className="lv-ft">{live ? '👆 行を押すと、くわしく見る・投稿できます' : '👆 行を押すと、くわしく見られます'}</p>,
        v !== 'pre' && timeCard,
        ...B.map((k) => row(k, B, false)),
        ...off.map((k) => row(k, [], false)),
        items.bare && <div key="bare">{items.live}</div>,
      ]}
      {wait && <button type="button" className="lv-go" onClick={() => { go('home'); setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}><b>🚶 帰りの情報に切り替わりました</b><span>見る ›</span></button>}
    </div>
  );
}
