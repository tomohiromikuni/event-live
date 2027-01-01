'use client';
import Ico from '@/components/Ico';
import { useState } from 'react';
import AskSlot, { tellAsked } from './AskSlot';
import PostedSheet from './PostedSheet';
import type { GoodsReport } from '@/lib/goods';
import { LATES, lateLabel, NOT_YET, okLate, stepLabel } from '@/lib/liveSteps';
import { hmOf } from '@/lib/showEnd';

type Kind = 'open' | 'start';
const Q: Record<Kind, [string, string]> = {
  open: ['入場は始まりましたか？', '入場'],
  start: ['もう始まりましたか？', '開演'],
};
/** ライブ・試合のページで足した投稿（入場が始まった・開演の遅れ・lib/liveSteps.ts）。1人1つ・押し直すと書きかわる */
export default function LiveAsk({ kind, eventId, event, word, start = 0, late = 0, onPosted }: { kind: Kind; eventId: number; event: string; word: '公演' | '試合'; /** 予定の開演の時刻 */ start?: number; /** 開演の時刻から何分たったか（まだ来ていない時刻は押せない） */ late?: number; onPosted: (r: GoodsReport) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [mine, setMine] = useState<GoodsReport | null>(null), [thanks, setThanks] = useState(false), [when, setWhen] = useState(false), [pick, setPick] = useState(0);
  const what = kind === 'start' && word === '試合' ? '試合の始まり' : Q[kind][1];
  const opts = kind === 'open' ? [{ n: 0, t: '入場が始まった' }] : [0, ...(late < 90 ? [NOT_YET] : [])].map((n) => ({ n, t: lateLabel(n) }));
  // 「遅れて始まった」を押した人にだけ、時刻のボタンを出す（打ち込みはしない）。分は 5分刻み
  const at = (n: number) => hmOf(start + n * 60_000), come = (n: number) => n <= late + 3, lated = !!mine && mine.people > 0;
  const more = Array.from({ length: 42 }, (_, i) => (i + 1) * 5).filter((n) => okLate(n) && come(n) && !LATES.includes(n)).reverse(), sel = more.includes(pick) ? pick : more[0];
  const said = mine ? (kind === 'start' && mine.people > 0 ? `${at(mine.people)}ごろ（${stepLabel(mine)}）` : stepLabel(mine)) : '';
  async function send(n: number) {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, step: kind, n }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport };
      if (r.ok && r.report) { setMine(r.report); onPosted(r.report); setThanks(true); setWhen(false); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  return (
    <div className="la">
      <p className="la-q"><b>{kind === 'start' && word === '試合' ? '試合は、もう始まりましたか？' : Q[kind][0]}</b></p>
      {kind === 'open' ? <div className="one">{opts.map((o) => <button key={o.n} type="button" disabled={busy} aria-pressed={mine?.people === o.n} onClick={() => void send(o.n)}><Ico n="gate" /> {o.t}</button>)}</div>
        : <div className={opts.length < 2 ? 'two' : undefined}>{opts.flatMap((o, i) => [
          <button key={o.n} type="button" disabled={busy} aria-pressed={!when && mine?.people === o.n} onClick={() => { setWhen(false); void send(o.n); }}>{o.t}</button>,
          ...(i ? [] : [<button key="late" type="button" disabled={busy || !come(5)} aria-pressed={when || lated} aria-expanded={when} onClick={() => setWhen(!when)}>遅れて始まった</button>])])}</div>}
      {when && <>
        <p className="la-t"><b>何時ごろ始まりましたか？</b>（予定は {hmOf(start)}）</p>
        <div>{LATES.map((n) => <button key={n} type="button" disabled={busy || !come(n)} aria-pressed={mine?.people === n} onClick={() => void send(n)}>{at(n)}</button>)}</div>
        {more.length > 0 && <div className="la-o"><select aria-label="ほかの時刻" value={sel} onChange={(ev) => setPick(Number(ev.target.value))}>{more.map((n) => <option key={n} value={n}>{at(n)}</option>)}</select>
          <button type="button" disabled={busy} onClick={() => void send(sel)}>この時刻で投稿</button></div>}
      </>}
      {mine && <p className="la-ok">✅ 「{said}」で投稿しました</p>}
      {err && <p className="gd-err" role="alert">{err}</p>}
      {thanks && mine && <PostedSheet event={event} what={what} r={mine} label={said} topic={kind === 'open' ? 'gate' : kind} onUndone={() => { setThanks(false); setMine(null); setWhen(false); }} onClose={() => { setThanks(false); tellAsked(kind === 'open' ? 'gate' : kind); }} />}
    </div>
  );
}
