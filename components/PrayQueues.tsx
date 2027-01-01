'use client';
import { useEffect, useRef, useState } from 'react';
import { goodsNow, lastLine, type GoodsReport } from '@/lib/goods';
import { levelColor, relTime } from '@/lib/freshness';
import { LIST_EVENT } from '@/lib/liveSteps';
import { QUEUES, queueKinds } from '@/lib/queues';
import { ASKED, slotId } from './AskSlot';
import { ASK_AGAIN } from './LineState';
import QueueCard from './QueueCard';
import type { GoodsShareInfo } from './GoodsShare';

const KINDS = queueKinds('pray');
/**
 * 神社・お寺の列（運営者の依頼 2027-01-01「屋台・お守り・参拝の列を、ライブの列みたいな感じで」。屋台だけは列でなく混雑のようす）：①いまの様子（投稿のあるものだけ短い行で）②境内にいる方へ＝1つずつ聞いて、大きなボタンを押すだけ。
 * 投稿のしくみは入場の列と同じ（components/QueueCard.tsx の ask）。屋台が出ているかは分からないので「あります」とは書かない。
 */
export default function PrayQueues({ eventId, initial, serverNow, open, share }: { eventId: number; initial: GoodsReport[]; serverNow: number; open: boolean; share: GoodsShareInfo }) {
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [list, setList] = useState(initial), [now, setNow] = useState(serverNow), [topic, setTopic] = useState(KINDS[0]), [told, setTold] = useState<Record<string, number>>({});
  const tabs = useRef<HTMLDivElement>(null);
  const doneAt = (k: string, n = now) => !!told[k] && n - told[k] < ASK_AGAIN; // 5分たったら、また聞く
  const done = useRef(doneAt);
  useEffect(() => { done.current = doneAt; });
  useEffect(() => {
    const on = (ev: Event) => { const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail; setList((l) => [...l.filter((r) => d.now - r.created_at < 30_000 && !d.goods.some((x) => x.id === r.id)), ...d.goods]); setNow(d.now); };
    const mine = (ev: Event) => { const d = (ev as CustomEvent<{ key: string; list: GoodsReport[] }>).detail, shop = KINDS.includes(d.key as never) && QUEUES[d.key as (typeof KINDS)[number]].shop; if (shop) setList((l) => [...l.filter((r) => r.shop !== shop), ...d.list.filter((r) => r.shop === shop)]); };
    const asked = (ev: Event) => {
      const t = (ev as CustomEvent<{ topic: string }>).detail.topic, i = KINDS.indexOf(t as never), n = Date.now() + skew;
      if (i < 0) return;
      setTold((o) => ({ ...o, [t]: n }));
      const next = [...KINDS.slice(i + 1), ...KINDS.slice(0, i)].find((x) => !done.current(x, n));
      if (next) setTopic(next);
    };
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    addEventListener('evenow:goods', on); addEventListener(LIST_EVENT, mine); addEventListener(ASKED, asked);
    return () => { clearInterval(t); removeEventListener('evenow:goods', on); removeEventListener(LIST_EVENT, mine); removeEventListener(ASKED, asked); };
  }, [skew]);
  useEffect(() => { const b = tabs.current?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (b) tabs.current!.scrollTo({ left: b.offsetLeft - tabs.current!.offsetLeft - 60 }); }, [topic]);

  if (!open) return (
    <section className="sq bq"><div className="lv-hd"><h2>当日、ここで分かること</h2></div>
      <div className="bq-in"><p className="bq-seeds">{KINDS.map((k) => <span key={k}>{QUEUES[k].title}</span>)}</p><p>着いたら、1つ押すだけ。見たままの様子を、みんなで教え合えます。</p></div></section>
  );
  const ask = (k: (typeof KINDS)[number]) => { setTopic(k); setTimeout(() => document.getElementById('ask')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }), 60); };
  const rows = KINDS.map((k) => {
    const c = goodsNow(list, QUEUES[k].shop, now, share.scale), last = c ? null : lastLine(list, QUEUES[k].shop, now);
    return { k, pill: c?.report.label ?? last?.label, old: c ? c.stale : true, color: levelColor(c?.report.level ?? 0), ago: c ? `${c.stale ? '⚠️ ' : ''}${relTime(c.report.created_at, now)}` : last ? relTime(last.created_at, now) : '',
      sub: c ? [c.people, !c.stale && `${c.count}人の投稿`].filter(Boolean).join('・') : '最後の投稿', note: c?.up ? '📈 さらに伸びています' : c?.less ? `↘️ 「${c.less.label}」の投稿も` : c?.down ? '📉 少し減っています' : c?.lasting ? `🕒 ${c.lasting}続いています` : '' };
  });
  const full = rows.filter((r) => r.pill), none = rows.filter((r) => !r.pill), t = rows.find((r) => r.k === topic)!;
  const at = list.reduce((m, r) => (r.shop === QUEUES[topic].shop ? Math.max(m, r.created_at) : m), 0);
  const nudge = !at ? (topic === 'stall' ? 'だいたいの様子で大丈夫です。最初の1人になりませんか？' : 'まだ投稿がありません。最初の1人になりませんか？') : now - at < 600_000 && t.pill ? `いまは「${t.pill}」。見たままを教えてください` : `最後の投稿は${relTime(at, now)}。いまも同じですか？`;
  return (
    <div className="sq">
      {full.length > 0 && <section className="bq" aria-label="境内の様子">
        <div className="lv-hd"><h2>いまの境内の様子</h2><small>来場者の投稿</small></div>
        <div className="bq-in">{full.map((r) => <button key={r.k} type="button" className="lv-b" onClick={() => ask(r.k)}><i aria-hidden>{QUEUES[r.k].icon}</i><span>{QUEUES[r.k].title}{r.sub && <small>{r.sub}</small>}{r.note && <small className="nt">{r.note}</small>}</span>
          <span className="lv-s"><b className={r.old ? 'old' : undefined} style={r.old ? undefined : { background: r.color }}>{r.pill}</b><small>{r.ago}</small></span><em aria-hidden>›</em></button>)}
          {none.length > 0 && <p className="bq-no"><b>まだ投稿なし</b><span>{none.map((r) => <button key={r.k} type="button" onClick={() => ask(r.k)}>{QUEUES[r.k].title}</button>)}</span></p>}</div></section>}
      <section className="aq" id="ask" aria-label="境内にいる方へ">
        <div className="aq-h"><h2><span aria-hidden>📣</span> 境内にいる方へ</h2><small>登録不要・押すだけ</small></div>
        <div className="aq-t" ref={tabs} role="group" aria-label="教えること">{KINDS.map((k) => <button key={k} type="button" aria-pressed={topic === k} onClick={() => setTopic(k)}>{doneAt(k) && '✅ '}{QUEUES[k].title}</button>)}</div>
        {KINDS.every((k) => doneAt(k)) && <p className="aq-ok" role="status">🎉 ぜんぶ教えていただき、ありがとうございます！</p>}
        <h3><span>{topic === 'stall' ? '屋台' : QUEUES[topic].title}は、</span><span>いまどうですか？</span></h3><p className="aq-n">{nudge}</p>
        {KINDS.map((k) => <div key={k} id={slotId(k)} className="aq-b" hidden={k !== topic} />)}
      </section>
      {KINDS.map((k) => <QueueCard key={k} ask kind={k} eventId={eventId} initial={initial} serverNow={serverNow} open share={share} />)}
    </div>
  );
}
