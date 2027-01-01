'use client';
import { useRef, useState } from 'react';
import type { EndLink } from '@/lib/endLink';
import type { GoodsReport } from '@/lib/goods';
import { startedAt, lateLabel, NOT_YET } from '@/lib/liveSteps';
import type { Phase } from '@/lib/livePhase';
import { endOf, hmOf, type PastEnd, type Show } from '@/lib/showEnd';

type Node = { t: number; text: string; label: string; sub?: string };
/**
 * 段階とその日の時間を1本の線で（案A・運営者の判断 2027-01-01・v30.1）：グッズ → 開場 → 開演 → 終わり。いまの所に黄色い札「いま 入場前」。
 * 線の上の丸は指で動かせる（運営者の依頼 2027-01-01：初めて来た人に「帰り」の投稿もあると知ってもらい、帰りにまた開いてもらう）：離した所にいちばん近い段階の内容を見せる。公式に書かれた時刻だけ・終わりは投稿か前回から。1日2回公演は、いまの回だけ（入場前は次の回）
 */
export default function DayTimes({ home, view, onView, phase, over, auto, radar, shows, opens, goods, day, past, list, now, word, on }: { /** 帰りの内容がある */ home: boolean; /** 丸を動かして見ている段階（無ければ今の段階） */ view: Phase | null; onView: (p: Phase | null) => void; phase: Phase; /** 帰りの時間帯も終わった */ over: boolean; /** このあと自動で変わる */ auto: boolean; /** 過去の終演時刻へのリンク（外部・くわしい説明は「終わる時間」の行に） */ radar?: EndLink; shows: Show[]; /** 公演ごとの開場（無ければ 0） */ opens: number[]; /** グッズの販売が始まる時刻（無ければ 0） */ goods: number; /** 前の日までは「1/7」 */ day: string; past: PastEnd | null; list: GoodsReport[]; now: number; word: '公演' | '試合'; on: boolean }) {
  const line = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<number | null>(null);
  const s = (on && phase === 'gate' ? shows.find((x) => x.start > now) : on ? shows.filter((x) => x.start <= now).pop() : shows[0]) ?? shows[0];
  if (!s) return null;
  const i = shows.indexOf(s), got = on ? endOf(list, s) : null, like = past?.shows[i] ?? past?.shows[past.shows.length - 1], st = on ? startedAt(list, s.start, s.next, now) : null;
  const guess = !!like && like.n > 1;
  const nodes: Node[] = [
    ...(!i && goods && goods < s.start ? [{ t: goods, text: hmOf(goods), label: 'グッズ販売' }] : []), ...(opens[i] ? [{ t: opens[i], text: hmOf(opens[i]), label: '開場' }] : []),
    { t: s.start, text: hmOf(s.start), label: word === '公演' ? '開演' : '試合開始', sub: st && st.late !== NOT_YET ? `${lateLabel(st.late)}${st.n > 1 ? '' : 'かも'}` : undefined },
    got ? { t: got.at, text: `${hmOf(got.at)}ごろ`, label: '終わり', sub: `${got.n}人の投稿` } : s.official ? { t: s.official, text: hmOf(s.official), label: '終わる予定' }
      : guess ? { t: 0, text: `${hmOf(s.start + like.mins * 60_000)}ごろ`, label: '終わり', sub: '前回と同じなら' } : { t: 0, text: '未確認', label: '終わり' }].sort((a, b) => Number(!a.t) - Number(!b.t) || a.t - b.t);
  const n = nodes.length, mid = (k: number) => ((k + 0.5) / n) * 100;
  // 段階ごとの丸の位置。開演と終わりは、時計でなく段階に合わせる
  const passed = !on ? 0 : phase === 'gate' ? Math.min(n - 2, nodes.filter((x) => x.t && x.t <= now).length) : n - 2;
  const at: Record<'gate' | 'show' | 'home', number> = { gate: passed ? (mid(passed - 1) + mid(passed)) / 2 : mid(0), show: (mid(n - 2) + mid(n - 1)) / 2, home: mid(n - 1) };
  const base = phase === 'pre' ? 'gate' : phase, v = view && view !== 'pre' ? view : base, steps = (['gate', 'show', 'home'] as const).filter((x) => x !== 'home' || home || base === 'home');
  const pos = drag ?? at[v], real = at[base], done = !on ? 0 : base === 'home' ? n : base === 'show' ? n - 1 : passed;
  const pick = (x: (typeof steps)[number]) => { if (x !== v) onView(x === base ? null : x); };
  const near = (x: number) => steps.reduce((m, y) => (Math.abs(at[y] - x) < Math.abs(at[m] - x) ? y : m));
  const move = (ev: React.PointerEvent) => { const b = line.current!.getBoundingClientRect(), x = Math.min(at[steps[steps.length - 1]], Math.max(at.gate, ((ev.clientX - b.left) / b.width) * 100)); setDrag(x); pick(near(x)); };
  const name = (x: string) => (x === 'home' ? '帰り' : x === 'show' ? `${word}中` : '入場前');
  const link = radar && !got && !s.official && !guess && phase !== 'home';
  return (
    <section className="dt" aria-label="いまの段階と時間">
      <div ref={line} className={`dt-s${drag === null ? '' : ' on'}`} role="slider" tabIndex={0} aria-label="見る段階" aria-valuemin={0} aria-valuemax={steps.length - 1} aria-valuenow={steps.indexOf(v)} aria-valuetext={name(v)}
        onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); move(ev); }} onPointerMove={(ev) => { if (drag !== null) move(ev); }} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
        onKeyDown={(ev) => { const k = steps.indexOf(v) + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0), x = steps[k]; if (x && x !== v) { ev.preventDefault(); pick(x); } }}>
        <div className="dt-p"><b className={on && v === base ? undefined : 'day'} style={{ left: `clamp(52px, ${pos}%, calc(100% - 52px))` }}>{v !== base ? name(v) : !on ? (day ? `${day}の予定` : '当日の予定') : over ? `${word}は終わりました` : `いま ${name(base)}`}</b></div>
        <div className="dt-l"><div className="dt-b" style={{ left: `${mid(0)}%`, right: `${mid(0)}%` }}><i style={{ width: `${on ? ((real - mid(0)) / (mid(n - 1) - mid(0))) * 100 : 0}%` }} /></div>
          <ol style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>{nodes.map((x, k) => <li key={x.label} className={k < done ? 'd' : undefined}><b>{x.text}</b><u aria-hidden /><span>{x.label}</span>{x.sub && <small>{x.sub}</small>}</li>)}</ol>
          <i className="dt-k" style={{ left: `${pos}%` }} aria-hidden><s>‹›</s></i></div>
      </div>
      <p className="dt-h"><span aria-hidden>👆</span> 丸を動かすと、{steps.includes('home') && base !== 'home' ? `${base === 'gate' ? `${word}中・` : ''}帰り` : 'ほかの時間'}の内容も見られます</p>
      {shows.length > 1 && <p className="dt-n">{shows.length}回公演（{shows.map((x) => hmOf(x.start)).join('・')}）の{i + 1}回目</p>}
      {(auto || link) && <p className="dt-f">{auto && <span><span aria-hidden>🔄</span> 時間で自動で変わります</span>}{link && <a href={radar.url} target="_blank" rel="noopener noreferrer">{radar.venue ? 'この会場の過去の終演' : '過去の終演時刻'} ↗</a>}</p>}
    </section>
  );
}
