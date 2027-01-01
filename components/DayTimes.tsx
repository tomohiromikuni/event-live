'use client';
import { useState } from 'react';
import Ico from '@/components/Ico';
import type { EndLink } from '@/lib/endLink';
import type { GoodsReport } from '@/lib/goods';
import { startedAt, lateLabel, NOT_YET } from '@/lib/liveSteps';
import type { Phase } from '@/lib/livePhase';
import { endOf, hmOf, type PastEnd, type Show } from '@/lib/showEnd';

type Cell = { label?: string; text: string; sub?: string };
/**
 * 段階とその日の時間を1枚に（案C・運営者の判断 2027-01-01・v30.3）：「入場前 → 公演中 → 帰り」の帯の下に、開場・開演・終わりの時刻。いまの段階はピンク。
 * 段を押すと、その段階の内容を先に見られる（初めて来た人に「帰り」もあると知ってもらう）。指で動かす丸は使いづらかったのでやめた。公式に書かれた時刻だけ・終わりは投稿か前回から。1日2回公演は、いまの回だけ（入場前は次の回）
 */
export default function DayTimes({ free, home, view, onView, phase, over, radar, shows, opens, goods, places, day, past, list, now, word, on, soccer }: { /** 開演時刻が公式に未確認の日（「いま」は付けず、自分で段を選んでもらう・v31.6） */ free: boolean; /** サッカーボールの絵はサッカーだけ（相撲・格闘技などは 🏟️ のまま） */ soccer: boolean; /** 帰りの内容がある */ home: boolean; /** 押して見ている段階（無ければ今の段階） */ view: Phase | null; onView: (p: Phase | null) => void; phase: Phase; /** 帰りの時間帯も終わった */ over: boolean; /** 過去の終演時刻へのリンク（外部・くわしい説明は「終わる時間」の行に） */ radar?: EndLink; shows: Show[]; /** 公演ごとの開場（無ければ 0） */ opens: number[]; /** 公式で分かるグッズ売り場の場所（無ければボタンを出さない） */ places: string[]; /** グッズの販売が始まる時刻（無ければ 0） */ goods: number; /** 前の日までは「1/7」 */ day: string; past: PastEnd | null; list: GoodsReport[]; now: number; word: '公演' | '試合'; on: boolean }) {
  const [where, setWhere] = useState(false);
  const s = (on && phase === 'gate' ? shows.find((x) => x.start > now) : on ? shows.filter((x) => x.start <= now).pop() : shows[0]) ?? shows[0] as Show | undefined;
  const i = s ? shows.indexOf(s) : 0, got = on && s ? endOf(list, s) : null, like = past?.shows[i] ?? past?.shows[past.shows.length - 1], st = on && s ? startedAt(list, s.start, s.next, now) : null;
  const guess = !!like && like.n > 1;
  const cells: Cell[] = [
    { label: '開場', text: opens[i] ? hmOf(opens[i]) : '未確認' },
    { label: word === '公演' ? '開演' : '開始', text: !s ? '未確認' : st && st.late > 0 ? `${hmOf(s.start + st.late * 60_000)}ごろ` : hmOf(s.start), sub: st && st.late !== NOT_YET ? `${lateLabel(st.late)}${st.n > 1 ? '' : 'かも'}` : undefined },
    got ? { text: `${hmOf(got.at)}ごろ`, sub: `${got.n}人の投稿` } : s?.official ? { label: '終了予定', text: hmOf(s.official) }
      : guess && s ? { text: `${hmOf(s.start + like.mins * 60_000)}ごろ`, sub: '前回と同じなら' } : { label: '終わり', text: '未確認' }];
  const steps = [['gate', 'before', '入場前'], ['show', word === '公演' ? 'show' : soccer ? 'match' : '🏟️', `${word}中`], ['home', 'home', '帰り']] as const;
  const base = phase === 'pre' ? 'gate' : phase, v = view && view !== 'pre' ? view : base, at = steps.findIndex(([k]) => k === base);
  const link = radar && !got && !s?.official && !guess && phase !== 'home';
  return (
    <section className="dt" aria-label="いまの段階と時間">
      <div className="dt-g" role="group" aria-label="見る段階">{steps.map(([k, e, t], x) => <button key={k} type="button" disabled={k === 'home' && !home && base !== 'home'} aria-pressed={v === k} aria-current={on && !free && k === base ? 'step' : undefined}
        className={`${free ? '' : on && k === base ? 'now' : on && x < at ? 'past' : ''}${v === k && (free || k !== base || !on) ? ' sel' : ''}`} onClick={() => { if (k !== v) onView(k === base ? null : k); }}>{on && !free && !over && k === base && <i>いま</i>}<span aria-hidden><Ico n={e} /></span> {t}</button>)}</div>
      <ol>{cells.map((c, x) => <li key={x}>{c.label && <span>{c.label}</span>} <b>{c.text}</b>{c.sub && <small>{c.sub}</small>}</li>)}</ol>
      {!i && (goods > 0 || places.length > 0) && (!on || base === 'gate') && (!s || goods < s.start) && <div className="dt-gw">
        <p className="dt-gs"><span><span aria-hidden><Ico n="goods" /></span> グッズ販売</span>{goods > 0 && <> <b>{hmOf(goods)}〜</b></>}{places.length > 0 && <button type="button" aria-expanded={where} onClick={() => setWhere(!where)}>場所 {where ? '▴' : '▾'}</button>}</p>
        {where && <ul>{places.map((x) => <li key={x}>{x}</li>)}</ul>}</div>}
      {shows.length > 1 && <p className="dt-n">{shows.length}回公演（{shows.map((x) => hmOf(x.start)).join('・')}）の{i + 1}回目</p>}
      {(!on || free || over || link) && <p className="dt-f"><span>{!on ? `📅 ${day ? `${day}の予定` : '当日の予定'}` : free ? '👆 いまの段階を押してください' : over ? `${word}は終わりました` : ''}</span>{link && <a href={radar.url} target="_blank" rel="noopener noreferrer">{radar.venue ? '会場の過去の終演' : '過去の終演時刻'} ↗</a>}</p>}
    </section>
  );
}
