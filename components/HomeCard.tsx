'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { askFirst } from './FirstPost';
import PostedSheet, { PostedLine } from './PostedSheet';
import { askFrom, asksPeople, upPeople, downPeople, goodsNow, GOODS_OPTIONS, peopleAskFor, type GoodsReport } from '@/lib/goods';
import { exShop, homeOf, isExit, homeLabel, OUT_SHOP } from '@/lib/homeShop';
import { PICK_EXIT, setExitNow } from '@/lib/exitStore';
import { EXITS } from '@/lib/venueExits';
import { FLOORS, floorLabel } from '@/lib/venueFloor';
import VenueFloor from './VenueFloor';
import { levelColor, relTime } from '@/lib/freshness';
import { NoLine, ASK_AGAIN, isHot, LineBand, LineFollow, PeopleAsk } from './LineState';
import { PHASE_EVENT } from '@/lib/livePhase';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';

/**
 * 帰りの混雑（運営者の判断 2026-12-31・lib/homeward.ts）：会場の出口と、帰りの駅。終わるころ（windows）だけページのいちばん上に出す。
 * 押している途中で動かないよう、出し入れは画面を開いたとき・戻ってきたときだけ（投稿ボタンを押した人の画面では消さない）
 * 館内図にゲートがある会場（lib/venueExits.ts）は、出口ごとの様子も（v24.9）：投稿のあった出口を空いている順に並べ、図のゲートを押して投稿する
 */
export default function HomeCard({ eventId, floor, shops: every, windows, initial, serverNow, share, cards = false, ahead = false }: { /** 帰りの時間帯の前でも、駅名と出口の名前だけ先に見せる（投稿はまだできない・運営者の依頼 2026-12-31） */ ahead?: boolean; /** ライブ・試合のページ（components/LivePage.tsx）：駅と出口を1枚ずつのカードに。出し入れは LivePage に合わせる（v25.5） */ cards?: boolean; eventId: number; /** 館内図の key（無い会場は空） */ floor: string; shops: string[]; windows: [number, number][]; initial: GoodsReport[]; serverNow: number; share: GoodsShareInfo }) {
  const at = (n: number) => windows.some(([a, b]) => a <= n && n < b);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [show, setShow] = useState(at(serverNow)), [now, setNow] = useState(serverNow);
  const [list, setList] = useState(initial);
  const [done, setDone] = useState<Record<string, { id: number; value: string; at: number }>>({}), [last, setLast] = useState(''), [thanks, setThanks] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [opened, setOpened] = useState<Record<string, boolean>>({}); // 1行ずつのとき、開いている駅・出口（いちばん上は最初から開く）
  const [map, setMap] = useState(false), [gate, setGate] = useState('');
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods]);
      setNow(d.now);
    };
    const vis = () => { if (document.visibilityState === 'visible') { setNow(Date.now() + skew); setShow(at(Date.now() + skew)); } };
    addEventListener('evenow:goods', on); document.addEventListener('visibilitychange', vis);
    const tick = () => { setNow(Date.now() + skew); if (cards) setShow(at(Date.now() + skew)); };
    addEventListener(PHASE_EVENT, tick);
    const t = setInterval(tick, 15_000);
    return () => { removeEventListener(PHASE_EVENT, tick); removeEventListener('evenow:goods', on); document.removeEventListener('visibilitychange', vis); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skew]);
  // 出口ごと
  const shops = every.filter((s) => !isExit(s)), gates = EXITS[floor] ?? [];
  const box = useRef<HTMLDivElement>(null), live = useRef(show); // 下見のあいだは、図の出口を押しても投稿の画面を開かない
  useEffect(() => { live.current = show; }, [show]);
  useEffect(() => {
    setExitNow((show || map) && gates.length ? { floor, of: Object.fromEntries(gates.map((g) => [g.name, goodsNow(list, exShop(g.name), now, share.scale)])) } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, map, list, now, floor]);
  useEffect(() => {
    const on = (ev: Event) => { if (!live.current) return; setErr(''); setGate((ev as CustomEvent<string>).detail); };
    addEventListener(PICK_EXIT, on);
    return () => { removeEventListener(PICK_EXIT, on); setExitNow(null); };
  }, []);
  const open = map || !!gate;
  useEffect(() => {
    if (!open) return;
    const b = document.body.style, prev = b.overflow; b.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (box.current) setGate(''); else setMap(false); };
    addEventListener('keydown', esc);
    return () => { b.overflow = prev; removeEventListener('keydown', esc); };
  }, [open]);
  if (!show && !(ahead && (!windows.length || windows.some(([a]) => a > now)))) return null;

  async function tap(shop: string, value: string, trend = '', up?: number) {
    if (busy || !(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, shop, value, trend, up }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport };
      if (r.ok && r.report) { const p = r.report; setList((l) => [p, ...l.filter((x) => x.id !== p.id)]); setNow(Date.now() + skew); setDone((d) => ({ ...d, [shop]: { id: p.id, value, at: p.created_at } })); setLast(shop); setThanks(true); setGate(''); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  // 「かなり待つ」「かなり混雑」の人にだけ、だいたいの人数（任意・グッズの列と同じ・運営者の依頼 2026-12-31）
  async function people(id: number, n: number) {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, people: n }) })).json()) as { ok: boolean; size?: string };
      if (r.ok) setList((l) => l.map((x) => (x.id === id ? { ...x, people: n, size: r.size ?? x.size } : x))); else setErr('人数を送れませんでした（投稿はできています）');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  const rows = shops.map((shop) => ({ shop, c: goodsNow(list, shop, now, share.scale), mine: done[shop] && now - done[shop].at < ASK_AGAIN ? done[shop] : null }));
  const mine = last && done[last] ? list.find((r) => r.id === done[last].id) : undefined;
  // 投稿のあった出口：新しいもの（30分以内）を空いている順に、そのあとに古いもの
  const byGate = gates.map((g) => ({ g, c: goodsNow(list, exShop(g.name), now, share.scale) })).filter((x): x is { g: (typeof gates)[number]; c: NonNullable<typeof x.c> } => !!x.c)
    .sort((a, b) => Number(a.c.stale) - Number(b.c.stale) || a.c.report.level - b.c.report.level || b.c.report.created_at - a.c.report.created_at);
  const fl = FLOORS.find((f) => f.key === floor), at1 = gates.find((g) => g.name === gate), gc = at1 ? goodsNow(list, exShop(gate), now, share.scale) : null, gm = at1 ? done[exShop(gate)] : undefined;
  const easy = gc && !gc.stale && gc.report.level > 0 ? byGate.find((x) => x.g.name !== gate && !x.c.stale && x.c.report.level < gc.report.level) : undefined;
  const btns = (shop: string, m: { value: string } | null | undefined, c?: { report: GoodsReport; peopleN: number } | null) => !m && c?.report.value === 'long'
    ? <LineFollow busy={busy} none={homeLabel(shop, 'none')!} home={{ long: homeLabel(shop, 'long')!, some: homeLabel(shop, 'some')!, st: shop.startsWith('q:st:') }} ups={upPeople(shop, share.scale, c.peopleN)} downs={downPeople(shop, share.scale, c.peopleN)} onTap={(v, t, u) => void tap(shop, v, t, u)} />
    : <div className="gd-g">{GOODS_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={m?.value === o.value} onClick={() => void tap(shop, o.value)}><u style={{ background: levelColor(o.level) }} />{homeLabel(shop, o.value)}</button>)}</div>;
  const gateOk = gm && now - gm.at < ASK_AGAIN;
  /** 1つの駅・出口の中身（カードの見出しの下） */
  const inner = ({ shop, mine: m, c }: (typeof rows)[number]) => {
    const out = shop === OUT_SHOP;
    return <>
      {out && gates.length > 0 && <>
        <div className="hm-x">
          {byGate.length > 0 && <p>出口ごとのようす（空いている順）</p>}
          {byGate.slice(0, 5).map(({ g, c: x }) => <button key={g.name} type="button" onClick={() => { setErr(''); setGate(g.name); }}><b>{g.name}{!x.stale && x.report.value === 'long' && x.people && <em>列 {x.people}</em>}</b>{x.stale ? <i className="old">⚠️ {x.report.label}</i> : <i style={{ background: levelColor(x.report.level) }}>{x.report.label}</i>}<small>{relTime(x.report.created_at, now)}{!x.stale && <span>{x.count}人の投稿</span>}</small></button>)}
          <button type="button" className="hm-map" onClick={() => setMap(true)}>🗺️ 図で出口をえらんで投稿 ›</button>
        </div>
        <p className="hm-any">ゲートが分からない人は、こちらから</p>
      </>}
      {m && <PostedLine onOpen={() => { setLast(shop); setThanks(true); }} />}
      {cards && !m && c?.report.value !== 'long' && !(out && gates.length > 0) && <p className="gd-q">いま見た状況をタップ</p>}
      {btns(shop, m, c)}
    </>;
  };
  const after = <>
    {err && !gate && <p className="gd-err" role="alert">{err}</p>}
  </>;
  const sheets = <>
      {map && fl && createPortal(<>
        <div className="sheet-backdrop" onClick={() => setMap(false)} />
        <div className="sheet floor-sheet" role="dialog" aria-modal="true" aria-label="出口の図"><VenueFloor floor={fl} pins={[]} lang="ja" exitOnly ahead={!show} onPick={() => {}} onClose={() => setMap(false)} /></div>
      </>, document.body)}
      {at1 && createPortal(<>
        <div className="sheet-backdrop hm-bk" onClick={() => setGate('')} />
        <div className="sheet hm hm-g" ref={box} role="dialog" aria-modal="true" aria-label={`${gate}の混み具合`}>
          <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label="閉じる" onClick={() => setGate('')}>✕</button></div>
          <span className="fl-badge">{floorLabel(at1.floor, true)}</span><h3>🚪 {gate}</h3>
          {gc && <p className={`hm-now${gc.stale ? ' old' : ''}`} style={gc.stale ? undefined : { background: levelColor(gc.report.level) }}><b>{gc.stale && '⚠️ '}{gc.report.label}</b><small>{gc.people && <strong>{gc.people}</strong>}{gc.stale ? '' : `${gc.count}人の投稿・`}{relTime(gc.report.created_at, now)}</small></p>}
          {easy && <p className="hm-easy">いま空いている出口：{easy.g.name}（{easy.c.report.label}）</p>}
          {gateOk ? <PostedLine onOpen={() => { setLast(exShop(gate)); setThanks(true); setGate(''); }} /> : gc?.report.value !== 'long' && <p className="hm-any big">いま見た状況をタップ</p>}
          {btns(exShop(gate), gateOk ? gm : null, gc)}
          {err && <p className="gd-err" role="alert">{err}</p>}
          <p className="hm-any">公演によって使えない出口があります。会場の案内に従ってください。</p>
        </div>
      </>, document.body)}
      {thanks && mine && <PostedSheet key={mine.id} event={share.event} what={homeOf(last)?.title ?? ''} r={mine} ask={asksPeople(list, mine, last, now, share.scale)} onClose={() => setThanks(false)}>
        {asksPeople(list, mine, last, now, share.scale) && <PeopleAsk opts={peopleAskFor(last, share.scale, askFrom(list, mine, last, now, share.scale))} people={mine.people} busy={busy} onPick={(n) => void people(mine.id, n)} />}
        {err && <p className="gd-err" role="alert">{err}</p>}
        <GoodsShare eventId={eventId} r={mine} s={share} items={[]} queue={homeOf(last)} /></PostedSheet>}
  </>;
  // 始まる前・公演中：どこの様子が見られるかだけ（名前と、出る言葉の見本）
  if (!show) return (
    <section className="gd hm hm-pre" aria-label="帰りに見られる情報">
      {[...shops].sort((a, b) => Number(a === OUT_SHOP) - Number(b === OUT_SHOP)).map((shop) => {
        const out = shop === OUT_SHOP, w = homeOf(shop)!;
        return (
          <div key={shop} className="hm-r">
            <p className="hm-t"><b><span aria-hidden>{w.icon}</span> {out ? w.title : shop.slice(5)}</b>{out && gates.length > 0 && <span className="gd-n">{gates.length}か所</span>}</p>
            {out && gates.length > 0 && <><p className="hm-names">{gates.map((g) => <span key={g.name}>{g.name}</span>)}</p>
              <button type="button" className="hm-see" onClick={() => setMap(true)}>🗺️ 出口の場所を図で見る ›</button></>}
            <p className="hm-kinds" aria-label="出る様子">{GOODS_OPTIONS.map((o) => <span key={o.value}><u style={{ background: levelColor(o.level) }} />{homeLabel(shop, o.value)}</span>)}</p>
          </div>
        );
      })}
      <p className="hm-note">投稿できるのは、終わるころからです</p>
      {map && sheets}
    </section>
  );
  const Box = cards ? 'div' : 'section';
  return (
    <Box className={cards ? 'hm-cards' : `gd hm${rows.some((x) => isHot(x.c)) || byGate.some((x) => isHot(x.c)) ? ' hot' : ''}`} {...(cards ? {} : { 'aria-labelledby': 'home-h' })}>
      {cards ? [...rows].sort((a, b) => Number(a.shop === OUT_SHOP) - Number(b.shop === OUT_SHOP)).map((x, i, l) => {
        const out = x.shop === OUT_SHOP, c = x.c, up = opened[x.shop] ?? i === 0, hot = out ? byGate.find((g) => isHot(g.c)) : undefined;
        return (
          <div key={x.shop} className="hm-row">
            <button type="button" className="lv-b" aria-expanded={up} onClick={() => setOpened({ ...opened, [x.shop]: !up })}><i aria-hidden>{homeOf(x.shop)!.icon}</i>
              <span>{out ? homeOf(x.shop)!.title : x.shop.slice(5)}<small>{c ? [c.people, !c.stale && `${c.count}人の投稿`].filter(Boolean).join('・') : out && byGate.length ? `${byGate.length}か所の投稿` : 'まだ投稿なし'}</small>{(c?.up || c?.lasting) && <small className="nt">{c.up ? `📈 さらに${out ? '伸びて' : '混んで'}います` : `🕒 ${c.lasting}続いています`}</small>}</span>
              {c ? <span className="lv-s"><b className={c.stale ? 'old' : undefined} style={c.stale ? undefined : { background: levelColor(c.report.level) }}>{c.report.label}</b><small>{c.stale && '⚠️ '}{relTime(c.report.created_at, now)}</small></span> : hot ? <span className="lv-s"><b style={{ background: levelColor(hot.c.report.level) }}>{hot.g.name}</b><small>{hot.c.report.label}</small></span> : null}<em aria-hidden>{up ? '▴' : '▾'}</em></button>
            {up && <div className="gd hm">{inner(x)}</div>}
            {(last ? x.shop === last : i === l.length - 1) && after}
          </div>
        );
      }) : <>
        <div className="hm-h"><h2 id="home-h"><span aria-hidden>🚶</span> 帰りの混雑</h2><p>いまの様子をタップで知らせ合えます</p></div>
        {rows.map((x) => {
          const { shop, c } = x, out = shop === OUT_SHOP;
          return (
            <div key={shop} className={`hm-r${isHot(c) ? ' hot' : ''}`}>
              <p className="hm-t"><b><span aria-hidden>{homeOf(shop)!.icon}</span> {out ? homeOf(shop)!.title : shop.slice(5)}</b>
                {c ? <span className="gd-v">{c.stale ? <b className="old">⚠️ {c.report.label}</b> : <b style={{ background: levelColor(c.report.level) }}>{c.report.label}</b>}<small>{c.up && '📈 '}{c.people && <strong>{c.people}・</strong>}{c.stale ? '' : `${c.count}人の投稿・`}{relTime(c.report.created_at, now)}{c.lasting && `・${c.lasting}続く`}</small></span> : !(out && byGate.length) && <NoLine list={list} shop={shop} now={now} />}</p>
              {inner(x)}
            </div>
          );
        })}
        {after}
      </>}
      {sheets}
    </Box>
  );
}
