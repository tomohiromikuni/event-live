'use client';
import Ico from '@/components/Ico';
import { useState } from 'react';
import AskSlot, { tellAsked } from './AskSlot';
import EndRadar from './EndRadar';
import type { EndLink } from '@/lib/endLink';
import PostedSheet from './PostedSheet';
import type { GoodsReport } from '@/lib/goods';
import { END_STEP, roundEnd, endAt, endOf, hmOf, lengthOf, type PastEnd, type Show } from '@/lib/showEnd';

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
/**
 * 終わる時間（運営者の依頼 2026-12-31・lib/showEnd.ts）：始まる前・公演中は1枚の小さな枠（公式の終演時刻 → 前回の投稿 → 未確認）、
 * 帰りの時間帯は「何時ごろ終わりましたか？」。推測の時刻は書かない（「同じ長さなら」は、2人以上の投稿があった前回だけ）。
 */
export default function EndCard({ eventId, event, word, shows, past, radar, list, now, asking, onPosted }: { onPosted?: (r: GoodsReport) => void; eventId: number; event: string; word: '公演' | '試合'; shows: Show[]; past: PastEnd | null; /** 同じ出演者の過去の終演時刻（外部の非公式サイト・lib/endLink.ts） */ radar?: EndLink; list: GoodsReport[]; now: number; /** 帰りの時間帯（投稿できる） */ asking: boolean }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [mine, setMine] = useState<GoodsReport | null>(null), [thanks, setThanks] = useState(false), [fix, setFix] = useState(false), [pick, setPick] = useState(0);
  const all = mine ? [mine, ...list.filter((r) => r.id !== mine.id && !(r.shop === mine.shop && r.who === mine.who && endAt(r) > shows[0].start && r.created_at <= mine.created_at))] : list;
  const fin = word === '公演' ? '終演' : '試合終了', multi = shows.length > 1;
  const rows = shows.map((s, i) => ({ s, i, got: endOf(all, s) })), cur = rows.filter((x) => x.s.start < now).pop();
  const ask = asking && !!cur && (!mine || fix);
  // 10分刻み。はじめは、いま出ている時刻（直すときは自分の時刻・まだ無ければいま）を選んでおく
  const top = roundEnd(now), low = cur ? Math.max(Math.ceil((cur.s.start + 31 * 60_000) / END_STEP) * END_STEP, top - 4 * 3600_000) : top;
  const times = Array.from({ length: Math.max(1, (top - low) / END_STEP + 1) }, (_, k) => top - k * END_STEP);
  const base = mine ? roundEnd(endAt(mine)) : cur?.got?.at ?? 0, sel = [pick, base].find((t) => times.includes(t)) ?? top;

  async function send(t: number) {
    const skew = now - Date.now() > 60_000 || Date.now() - now > 60_000 ? now - Date.now() : 0; // 端末の時計がずれているとき
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, ended: Math.max(0, Math.round((Date.now() + skew - t) / 60_000)) }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport };
      if (r.ok && r.report) { setMine(r.report); onPosted?.(r.report); setFix(false); setThanks(true); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }

  const p = past && past.shows.length ? past : null;
  const pastLine = p && <p className="ed-p">{p.same ? `${md(p.date)}` : `前回（${md(p.date)}${p.venue ? ` ${p.venue}` : ''}）`}は {p.shows.map((x) => `${hmOf(x.end)}ごろ${fin}${x.n > 1 ? '' : 'かも'}（${lengthOf(x.mins)}）`).join('・')}</p>;
  return (
    <section className={`ed${ask ? ' ask' : ''}${multi ? ' multi' : ''}`} aria-label="終わる時間">
      {rows.map(({ s, i, got }) => {
        const like = p && (p.shows[i] ?? p.shows[p.shows.length - 1]);
        return (
          <div key={s.start} className="ed-r">
            <p className="ed-h"><b><span aria-hidden><Ico n="end" /></span> {multi ? `${i + 1}回目の終わり` : '終わる時間'}</b>
              {got ? <strong>{hmOf(got.at)}ごろ{fin}{got.n > 1 ? '' : 'かも'}</strong> : s.official ? <strong>{hmOf(s.official)}{fin}予定</strong> : like && like.n > 1 ? <strong>同じ長さなら {hmOf(s.start + like.mins * 60_000)}ごろ</strong> : <em>まだ分かりません</em>}</p>
            {got ? <p className="ed-p">来場者 {got.n}人の投稿{s.official ? `・公式の予定は ${hmOf(s.official)}` : ''}</p> : s.official ? <p className="ed-p">公式の案内です。前後することがあります</p> : null}
          </div>
        );
      })}
      {pastLine}
      {!ask && rows.every((x) => !x.got && !x.s.official) && <p className="ed-p">{p ? '来場者の投稿です。日によって変わります' : `公式の${fin}時刻は未確認です。終わるころ、来場者の投稿で出ます`}</p>}
      {radar && rows.some((x) => !x.got) && <EndRadar to={radar} />}
      <AskSlot to="end">{ask && <div className="ed-a">
        <p className="ed-q">{mine ? '時刻を直す' : base ? `${hmOf(base)}ごろで合っていますか？` : `${word}が終わったのは、何時ごろですか？`}</p>
        {!mine && base > 0 && <p className="ed-p">ちがうときは、時刻を直してください</p>}
        <div>{/* 文字は上に重ねて、どの端末でも真ん中に出す（iPhone は select の文字を左に寄せる・運営者の依頼 2027-01-01） */}
          <span className="ed-t"><b aria-hidden>{hmOf(sel)}</b><svg aria-hidden width="12" height="18" viewBox="0 0 12 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6.5 6 2.5l4 4M2 11.5l4 4 4-4" /></svg><select aria-label="終わった時刻" value={sel} onChange={(ev) => setPick(Number(ev.target.value))}>{times.map((t) => <option key={t} value={t}>{hmOf(t)}</option>)}</select></span>
          <button type="button" disabled={busy} onClick={() => void send(sel)}>{!mine && base === sel ? '合っている' : 'この時刻で投稿'}</button></div>
        <p className="ed-w">次回の終わる時間の予測に役立ちます。<br />ぜひ教えてください🙏</p>
      </div>}
      {mine && <p className="ed-ok">✅ {hmOf(roundEnd(endAt(mine)))}ごろ終わったと投稿しました{asking && !fix && <button type="button" onClick={() => setFix(true)}>直す</button>}</p>}</AskSlot>
      {err && <p className="gd-err" role="alert">{err}</p>}
      {thanks && mine && <PostedSheet event={event} what="終わった時刻" r={mine} label={`${hmOf(roundEnd(endAt(mine)))}ごろ`} topic="end" onUndone={() => { setThanks(false); setMine(null); setFix(false); }} onClose={() => { setThanks(false); tellAsked('end'); }}><p className="ed-w">次回の終わる時間の予測に、大切に使わせていただきます。</p></PostedSheet>}
    </section>
  );
}
