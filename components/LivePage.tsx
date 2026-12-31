'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { goodsNow, type GoodsReport } from '@/lib/goods';
import { LiveMain } from '@/lib/liveMain';
import { levelColor, relTime } from '@/lib/freshness';
import EndCard from './EndCard';
import type { PastEnd, Show } from '@/lib/showEnd';
import { homeNow, PHASE_EVENT, phaseAt, type Phase, type PhaseInfo } from '@/lib/livePhase';

type Key = 'home' | 'gate' | 'goods' | 'live' | 'locker';
/** 大きく出すもの → 1行ずつ（押すと開く） */
const ORDER: Record<Phase, [Key[], Key[]]> = {
  pre: [['gate', 'goods'], ['live', 'locker']], gate: [['gate', 'goods'], ['live', 'locker']],
  show: [['live'], ['goods', 'locker', 'gate']] /* 公演中はトイレがいちばん（運営者の依頼 2026-12-31） */, home: [['home'], ['live', 'goods']], // 帰りにコインロッカーは出さない（運営者の依頼 2026-12-31）
};
const NO_TOILET: [Key[], Key[]] = [['goods'], ['locker', 'gate']]; // 館内図の無い会場の公演中
const NAME: Record<Exclude<Key, 'live' | 'home'>, [string, string]> = { gate: ['🚪', '入場の列'], goods: ['🛍️', 'グッズの列'], locker: ['🔐', 'コインロッカー'] };

/**
 * ライブ・試合のページの並び（運営者の依頼・見本で決定 2026-12-31・v25.5）：いま使うものだけ大きく、ほかは1行ずつ。
 * 段階（入場前 → 公演中 → 帰り）は時刻で自動で変わる。開いたままの画面でも変えるが、押している途中・下のほうを読んでいるときは動かさず、画面の下に知らせを出す。
 * 開催時間が分からない公演は段階の帯を出さない（並びだけ）。部品は段階が変わっても作り直さない（同じ key・同じ入れ子）。
 */
export default function LivePage({ info, steps, rest, word, places, shops, lockers, serverNow, initial, items, ends }: {
  /** 終わる時間（始まる時刻が分かる公演だけ） */ ends?: { eventId: number; event: string; shows: Show[]; past: PastEnd | null; radar?: { name: string; url: string } };
  info: PhaseInfo; /** 段階の帯を出すか（開催時間が分かるときだけ） */ steps: boolean; /** 期間の途中の、公演の無い日の一言 */ rest?: string; word: '公演' | '試合'; /** 「出口と駅」など */ places: string;
  shops: string[]; lockers: number; serverNow: number; initial: GoodsReport[]; items: Partial<Record<Key, ReactNode>> & { /** トイレが無いページ（館内図の無い会場） */ bare?: boolean };
}) {
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [now, setNow] = useState(serverNow), [phase, setPhase] = useState(() => phaseAt(serverNow, info));
  const [view, setView] = useState<Phase | null>(null); // 帯を押して、ほかの段階を見ているとき
  const [open, setOpen] = useState<Partial<Record<Key, boolean>>>({}), [list, setList] = useState(initial);
  const [wait, setWait] = useState(false); // 切り替わったことを、画面の下で知らせている
  const box = useRef<HTMLDivElement>(null), touched = useRef(0), cur = useRef(phase);

  const go = (p: Phase) => { cur.current = p; setPhase(p); setView(null); setOpen({}); setWait(false); dispatchEvent(new CustomEvent(PHASE_EVENT, { detail: p })); };
  useEffect(() => {
    const check = (back = false) => {
      const n = Date.now() + skew, p = phaseAt(n, info);
      setNow(n);
      if (p === cur.current) { setWait(false); return; }
      const top = (box.current?.getBoundingClientRect().top ?? 0) > -60;
      const busy = Date.now() - touched.current < 12_000 || !!document.querySelector('[role="dialog"]') || document.activeElement?.tagName === 'INPUT';
      if (back || (top && !busy)) go(p); else if (p === 'home') setWait(true);
    };
    const vis = () => { if (document.visibilityState === 'visible') check(!document.querySelector('[role="dialog"]') && document.activeElement?.tagName !== 'INPUT'); };
    const tap = () => { touched.current = Date.now(); };
    const on = (ev: Event) => { const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail; setList(d.goods); setNow(d.now); };
    check(true);
    const t = setInterval(check, 15_000);
    addEventListener('evenow:goods', on); addEventListener('pointerdown', tap); document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); removeEventListener('evenow:goods', on); removeEventListener('pointerdown', tap); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skew]);

  const v = view ?? phase, [big, rows] = v === 'show' && (items.bare || !items.live) ? NO_TOILET : ORDER[v];
  const has = (k: Key) => !!items[k];
  const row = rows.filter((k) => has(k) && !(k === 'live' && items.bare));
  const all = [...big, ...rows, ...(['home', 'gate', 'goods', 'live', 'locker'] as Key[]).filter((k) => !big.includes(k) && !rows.includes(k))].filter(has);
  const status = (k: Key) => {
    if (k === 'locker') return <small>{lockers}か所</small>;
    const c = (k === 'gate' ? ['q:gate'] : shops.length ? shops : ['']).map((s) => goodsNow(list, s, now)).filter((x) => !!x && !x.stale).sort((a, b) => b!.report.created_at - a!.report.created_at)[0];
    return c ? <span className="lv-s"><b style={{ background: levelColor(c.report.level) }}>{c.report.label}</b><small>{relTime(c.report.created_at, now)}</small></span> : null;
  };
  const step = (p: Phase, icon: string, label: string) => <button type="button" aria-pressed={v === p} aria-current={info.on && phase === p ? 'step' : undefined} onClick={() => setView(p === phase ? null : p)}><span aria-hidden>{icon}</span> {label}{info.on && phase === p && <i>いま</i>}</button>;
  const later = !info.on || info.home.some(([a]) => a > now);
  return (
    <div className="lv" ref={box}>
      {rest && <p className="lv-nx">{rest}</p>}
      {v !== 'home' && phase !== 'home' && has('home') && steps && later && <p className="lv-nx one"><span aria-hidden>🚶</span> 終わるころ「帰りの混雑」に切り替わります</p>}
      {steps && (info.on || has('home')) && <div className="lv-st" role="group" aria-label="いまの段階（押すと、ほかの段階の内容を見られます）">
        {step(info.on ? 'gate' : 'pre', '🚪', '入場前')}{step('show', word === '公演' ? '🎵' : '🏟️', `${word}中`)}{has('home') && step('home', '🚶', '帰り')}</div>}
      {v === 'home' && (homeNow(now, info)
        ? <div className="lv-sw" role="status"><b><span aria-hidden>🚶</span> 帰りの情報に切り替わりました</b><p>{places}の混み具合を、みんなで知らせ合えます</p></div>
        : !later && <p className="lv-nx"><span aria-hidden>🚶</span> 帰りの混雑の投稿は終わりました</p>)}
      {ends && ends.shows.length > 0 && <EndCard {...ends} word={word} list={list} now={now} asking={info.on && phase === 'home' && v === 'home' && homeNow(now, info)} />}
      {all.map((k) => {
        const mode = big.includes(k) ? 'big' : row.includes(k) ? 'row' : k === 'live' ? 'bare' : 'off', i = row.indexOf(k), fold = mode === 'row' && k !== 'live';
        return (
          <div key={k} className={`lv-i ${mode}${i === 0 ? ' first' : ''}${i >= 0 && i === row.length - 1 ? ' last' : ''}`} hidden={mode === 'off'}>
            {fold ? <button type="button" className="lv-b" aria-expanded={!!open[k]} onClick={() => setOpen({ ...open, [k]: !open[k] })}><i aria-hidden>{NAME[k as 'gate'][0]}</i><span>{NAME[k as 'gate'][1]}</span>{status(k)}<em aria-hidden>{open[k] ? '▴' : '▾'}</em></button> : null}
            <div hidden={fold && !open[k]}>{k === 'live' ? <LiveMain.Provider value={mode === 'big'}>{items[k]}</LiveMain.Provider> : items[k]}</div>
          </div>
        );
      })}
      {wait && <button type="button" className="lv-go" onClick={() => { go('home'); setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}><b>🚶 帰りの情報に切り替わりました</b><span>見る ›</span></button>}
    </div>
  );
}
