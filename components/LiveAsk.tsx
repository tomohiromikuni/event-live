'use client';
import { useState } from 'react';
import { askFirst } from './FirstPost';
import AskSlot, { tellAsked } from './AskSlot';
import PostedSheet from './PostedSheet';
import type { GoodsReport } from '@/lib/goods';
import { LATES, lateLabel, NOT_YET, stepLabel, WAITS, waitLabel } from '@/lib/liveSteps';

type Kind = 'wait' | 'open' | 'start';
const Q: Record<Kind, [string, string]> = {
  wait: ['買えた人へ：何分くらい並びましたか？', 'グッズで並んだ時間'],
  open: ['入場は始まりましたか？', '入場'],
  start: ['何分遅れで始まりましたか？', '開演'],
};
/** ライブ・試合のページで足した投稿（並んだ時間・入場が始まった・開演の遅れ・lib/liveSteps.ts）。1人1つ・押し直すと書きかわる */
export default function LiveAsk({ kind, eventId, event, word, late = 0, onPosted }: { kind: Kind; eventId: number; event: string; word: '公演' | '試合'; /** 開演の時刻から何分たったか（まだ来ていない分は出さない） */ late?: number; onPosted: (r: GoodsReport) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [mine, setMine] = useState<GoodsReport | null>(null), [thanks, setThanks] = useState(false);
  const what = kind === 'start' && word === '試合' ? '試合の始まり' : Q[kind][1];
  const opts = kind === 'wait' ? WAITS.map((n) => ({ n, t: waitLabel(n) })) : kind === 'open' ? [{ n: 0, t: '🚪 入場が始まった' }] : [...LATES.filter((n) => !n || n <= late + 3), ...(late < 90 ? [NOT_YET] : [])].map((n) => ({ n, t: lateLabel(n) }));
  async function send(n: number) {
    if (busy || !(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, step: kind, n }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport };
      if (r.ok && r.report) { setMine(r.report); onPosted(r.report); setThanks(true); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  return (
    <div className="la">
      <p className="la-q"><b>{kind === 'start' && word === '試合' ? '試合は、何分遅れで始まりましたか？' : Q[kind][0]}</b></p>
      <div className={kind === 'open' ? 'one' : undefined}>{opts.map((o) => <button key={o.n} type="button" disabled={busy} aria-pressed={mine?.people === o.n} onClick={() => void send(o.n)}>{o.t}</button>)}</div>
      {mine && <p className="la-ok">✅ 「{stepLabel(mine)}」で投稿しました</p>}
      {err && <p className="gd-err" role="alert">{err}</p>}
      {thanks && mine && <PostedSheet event={event} what={what} r={mine} label={stepLabel(mine)} onClose={() => { setThanks(false); tellAsked(kind === 'open' ? 'gate' : kind); }} />}
    </div>
  );
}
