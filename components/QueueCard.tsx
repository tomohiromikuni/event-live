'use client';
import Ico, { LineIco } from '@/components/Ico';
import PostedSheet, { PostedLine } from './PostedSheet';
import { useEffect, useState } from 'react';
import { goodsNow, peopleAskFor, upPeople, downPeople, asksPeople, askFrom, type GoodsReport } from '@/lib/goods';
import { QUEUES, queueOptions, type QueueKind } from '@/lib/queues';
import { levelColor } from '@/lib/freshness';
import { tellList } from '@/lib/liveSteps';
import { ASK_AGAIN, isHot, LineBand, LineFollow, NoLine, PeopleAsk } from './LineState';
import AskSlot, { tellAsked } from './AskSlot';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';

/** 入場の列・参拝の列（運営者の依頼 2026-12-28）。グッズの列と同じ見た目・同じしくみ。「長い列」の人にだけ、だいたいの人数も聞く（選択肢は会場の規模で変わる＝peopleFor） */
export default function QueueCard({ kind, eventId, initial, serverNow, open, share, ask = false }: { /** ライブのページ：「会場にいる方へ」の枠にボタンだけ出す */ ask?: boolean; kind: QueueKind; eventId: number; initial: GoodsReport[]; serverNow: number; open: boolean; share: GoodsShareInfo }) {
  const Q = QUEUES[kind];
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [posted, setDone] = useState<{ id: number; value: string; people: number; at: number } | null>(null);
  const [thanks, setThanks] = useState(false); // お礼の画面
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods.map((x) => { const p = prev.find((r) => r.id === x.id); return p && p.people && !x.people ? { ...x, people: p.people } : x; })]);
      setNow(d.now);
    };
    addEventListener('evenow:goods', on);
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    return () => { removeEventListener('evenow:goods', on); clearInterval(t); };
  }, [skew]);

  useEffect(() => { tellList(kind, list); }, [kind, list]);

  const done = posted && now - posted.at < ASK_AGAIN ? posted : null; // 5分たったら、また続きを聞く
  const send = async (body: object, fail: string, ok: (r: { report?: GoodsReport; size?: string }) => void) => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()) as { ok: boolean; error?: string; report?: GoodsReport; size?: string };
      if (r.ok) ok(r); else setErr(r.error ?? fail);
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  };
  const tap = (value: string, trend = '', up?: number) => send({ eventId, shop: Q.shop, value, trend, up }, '投稿できませんでした', (r) => { if (!r.report) return; setList((l) => [r.report!, ...l.filter((x) => x.id !== r.report!.id)]); setNow(Date.now() + skew); setDone({ id: r.report.id, value, people: r.report.people, at: r.report.created_at }); setThanks(true); });
  const people = (n: number) => done && send({ id: done.id, people: n }, '人数を送れませんでした（投稿はできています）', (r) => { setDone({ ...done, people: n }); setList((l) => l.map((x) => (x.id === done.id ? { ...x, people: n, size: r.size ?? x.size } : x))); });

  if (!open && ask) return null;
  if (!open) return <section className="gd" aria-label={Q.title}><p className="gd-pre in"><b><span aria-hidden><Ico n={Q.icon} /></span> {Q.title}</b><span>当日、列の様子がここに出ます</span></p></section>;
  const c = goodsNow(list, Q.shop, now, share.scale), mine = done && list.find((r) => r.id === done.id);
  const body = (
      <div className="gd-in">
        {!done && kind !== 'stall' && c?.report.value === 'long' ? <LineFollow busy={busy} none={Q.none} ups={upPeople(Q.shop, share.scale, c.peopleN)} downs={downPeople(Q.shop, share.scale, c.peopleN)} onTap={(v, t, u) => void tap(v, t, u)} /> : <>
        {done ? <PostedLine onOpen={() => setThanks(true)} /> : <p className="gd-q">いま見た状況をタップ</p>}
        <div className="gd-g">{queueOptions(kind).map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={done?.value === o.value} onClick={() => void tap(o.value)}><LineIco v={o.value} />{o.label}</button>)}</div>
        </>}
        {thanks && done && mine && <PostedSheet key={done.id} event={share.event} what={Q.title} r={mine} ask={kind !== 'stall' && asksPeople(list, mine, Q.shop, now, share.scale)} topic={kind} onUndone={() => { setThanks(false); setDone(null); setList((l) => l.filter((x) => x.id !== done.id)); }} onClose={() => { setThanks(false); tellAsked(kind); }}>
          {kind !== 'stall' && asksPeople(list, mine, Q.shop, now, share.scale) && <PeopleAsk opts={peopleAskFor(Q.shop, share.scale, askFrom(list, mine, Q.shop, now, share.scale))} people={done.people} busy={busy} onPick={(n) => void people(n)} />}
          {err && <p className="gd-err" role="alert">{err}</p>}
          <GoodsShare eventId={eventId} r={mine} s={share} items={[]} queue={Q} />
        </PostedSheet>}
        {err && <p className="gd-err" role="alert">{err}</p>}
      </div>
  );
  if (ask) return <AskSlot to={kind}>{body}</AskSlot>;
  return (
    <section className={`gd${isHot(c) ? ' hot' : ''}`} aria-labelledby={`q-${kind}`}>
      {c ? <LineBand id={`q-${kind}`} icon={Q.icon} title={Q.title} c={c} label={c.report.label} now={now} /> :
      <div className="gd-h"><h2 id={`q-${kind}`}><span aria-hidden><Ico n={Q.icon} /></span>{Q.title}</h2><NoLine list={list} shop={Q.shop} now={now} /></div>}
      {body}
    </section>
  );
}
