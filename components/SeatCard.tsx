'use client';
import { askFirst } from './FirstPost';
import { useState } from 'react';
import { cleanTags, DEPTHS, SEAT_TAGS, SEES, type SeatGroup, type SeatTag } from '@/lib/seatShow';
import type { SeatVenue } from '@/lib/seatView';
import type { SeatMine } from '@/lib/seatStore';

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const FIRST = 4;

/**
 * 席からの見え方（見本で決定 2026-12-31・v25.0・写真なし・選ぶだけ）。
 * 上：この会場に来た人の投稿（公演名と日付を必ず書く）。下：終演後から3日間だけ、選ぶ欄。いちばん下：3Dの見え方サイトへのリンク（v25.2・ある会場だけ）。どれも無ければ何も出さない。
 */
export default function SeatCard({ eventId, venue, day, initial, mine }: { eventId: number; venue: SeatVenue; /** いま投稿できる公演の日（受付していなければ空） */ day: string; initial: SeatGroup[]; mine: SeatMine | null }) {
  const [list, setList] = useState(initial);
  const [f, setF] = useState<SeatMine>(mine ?? { area: '', side: '', depth: '', see: '', tags: [] });
  const [sent, setSent] = useState(!!mine);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const flat = f.area === venue.areas[0]; // 床の席は左右を聞かない
  const put = (x: Partial<SeatMine>) => { setF({ ...f, ...x }); setErr(''); };
  const text = [f.area, !flat && f.side, f.depth].filter(Boolean).join('・'), see = SEES.find((s) => s.value === f.see);
  if (!list.length && !day && !venue.sim) return null;

  async function send() {
    if (busy) return;
    if (!f.area || !f.see) { setErr(!f.area ? '席のあたりを選んでください' : 'ステージの見え方を選んでください'); return; }
    if (!(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/seats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, ...f, side: flat ? '' : f.side }) })).json()) as { ok: boolean; error?: string; list?: SeatGroup[] };
      if (r.ok) { setSent(true); setList(r.list ?? list); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  const row = (label: string, opts: readonly string[], now: string, set: (v: string) => void, must = false) => (
    <div className="st-g" role="group" aria-label={label}>{opts.map((o) => <button key={o} type="button" aria-pressed={now === o} onClick={() => set(now === o && !must ? '' : o)}>{o}</button>)}</div>
  );

  return (
    <section className="gd st" aria-labelledby="st-h">
      <div className="gd-h"><h2 id="st-h"><span aria-hidden>👀</span>{list.length || !day ? '席からの見え方' : '席からの見え方は？'}</h2></div>
      {list.length > 0 && <>
        <p className="st-s">{venue.title}に来た人の投稿です。ステージの場所は公演で変わります</p>
        <ul className="st-l">{(all ? list : list.slice(0, FIRST)).map((g) => (
          <li key={g.key}>
            <div><b>{g.name}</b><i style={{ background: g.color }}>{g.label}</i></div>
            {g.tags.length > 0 && <p>{g.tags.map((t) => <span key={t}>{t}</span>)}</p>}
            <small>{g.n}人・{g.now ? 'この公演' : g.show}（{md(g.day)}）のとき</small>
          </li>))}</ul>
        {list.length > FIRST && !all && <button type="button" className="lk-more" onClick={() => setAll(true)}>ほかの{list.length - FIRST}件を見る</button>}
      </>}
      {day && (sent ? (
        <div className="st-done" role="status"><b>✅ 投稿しました。ありがとうございます！</b><span>次に来る人のページに出ます</span><button type="button" onClick={() => setSent(false)}>直す</button></div>
      ) : (
        <div className="st-f">
          <p className="st-s">{list.length > 0 && <b>あなたの席は、どう見えましたか？<br /></b>}{md(day)}の公演に来た人へ。次に来る人の参考になります（細かい席番は聞きません）</p>
          <h3>どのあたりの席？</h3>
          {row('階', venue.areas, f.area, (v) => put({ area: v }), true)}
          {f.area && !flat && row('左右（分かれば）', venue.sides, f.side, (v) => put({ side: v }))}
          {f.area && row('前後（分かれば）', DEPTHS, f.depth, (v) => put({ depth: v }))}
          <h3>ステージは？</h3>
          {row('見え方', SEES.map((s) => s.label), see?.label ?? '', (v) => put({ see: SEES.find((s) => s.label === v)!.value }), true)}
          <h3>当てはまるもの<small>（いくつでも・無くてもOK）</small></h3>
          <div className="st-g" role="group" aria-label="当てはまるもの">{(Object.keys(SEAT_TAGS) as SeatTag[]).map((t) => <button key={t} type="button" aria-pressed={f.tags.includes(t)} onClick={() => put({ tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] })}>{SEAT_TAGS[t]}</button>)}</div>
          {f.area && see && <p className="st-o">📝 こう載ります<br /><b>{text}：{see.label}</b>{f.tags.length > 0 && <><br />{cleanTags(f.tags).map((t) => SEAT_TAGS[t]).join('・')}</>}</p>}
          {err && <p className="gd-err" role="alert">{err}</p>}
          <button type="button" className="want-b" disabled={busy} onClick={() => void send()}>{busy ? '送っています…' : 'この内容で投稿する'}</button>
        </div>
      ))}
      {venue.sim && <>
        {!list.length && !day && <p className="st-s">終演のころから、来た人の投稿を受け付けます</p>}
        <a className="st-3d" href={`https://twconcertview.com/ja/3d/${venue.sim}`} target="_blank" rel="noopener noreferrer"><b>🔭 3Dで席からの見え方を見る ↗</b><small>{venue.title}・ファンが作った非公式のサイトです（目安）</small></a>
      </>}
    </section>
  );
}
