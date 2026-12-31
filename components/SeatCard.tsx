'use client';
import { askFirst } from './FirstPost';
import { useMemo, useState } from 'react';
import SeatMap from './SeatMap';
import { cellKey, seatDrawing } from '@/lib/seatMap';
import { cleanTags, SEAT_FILL, SEAT_TAGS, SEES, type SeatGroup, type SeatShow, type SeatTag } from '@/lib/seatShow';
import type { SeatVenue } from '@/lib/seatView';
import type { SeatMine } from '@/lib/seatStore';

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/**
 * 席からの見え方（見本で決定 2026-12-31・v25.0・写真なし・選ぶだけ・v25.3 で席の図をタップする形に）。
 * 上：この会場に来た人の投稿を、図の色で（1公演ずつ・公演名と日付を必ず書く）。下：終演後から3日間だけ、席のあたりを押して選ぶ欄。いちばん下：3Dの見え方サイトへのリンク（v25.2・ある会場だけ）。どれも無ければ何も出さない。
 */
export default function SeatCard({ eventId, venue, day, initial, mine }: { eventId: number; venue: SeatVenue; /** いま投稿できる公演の日（受付していなければ空） */ day: string; initial: SeatShow[]; mine: SeatMine | null }) {
  const [list, setList] = useState(initial);
  const [f, setF] = useState<SeatMine>(mine ?? { area: '', side: '', depth: '', see: '', tags: [] });
  const [sent, setSent] = useState(!!mine);
  const [showId, setShowId] = useState(0);
  const [spot, setSpot] = useState(''); // 見る図で押した所
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const d = useMemo(() => seatDrawing(venue.plan), [venue]);
  const cell = d.cells.find((c) => c.key === cellKey(f));
  const show = list.find((s) => s.id === showId) ?? list[0], at = show?.cells.find((c) => c.key === (spot || show.cells.find((x) => d.cells.some((y) => y.key === x.key))?.key)), blank = spot && !at ? d.cells.find((c) => c.key === spot) : undefined;
  const put = (x: Partial<SeatMine>) => { setF({ ...f, ...x }); setErr(''); };
  const see = SEES.find((s) => s.value === f.see);
  if (!list.length && !day && !venue.sim) return null;

  async function send() {
    if (busy) return;
    if (!cell || !f.see) { setErr(!cell ? '図で、席のあたりを押してください' : 'ステージの見え方を選んでください'); return; }
    if (!(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/seats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, ...f }) })).json()) as { ok: boolean; error?: string; list?: SeatShow[] };
      if (r.ok) { setSent(true); setList(r.list ?? list); setShowId(eventId); setSpot(cellKey(f)); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  const row = (label: string, opts: readonly string[], now: string, set: (v: string) => void, must = false) => (
    <div className="st-g" role="group" aria-label={label}>{opts.map((o) => <button key={o} type="button" aria-pressed={now === o} onClick={() => set(now === o && !must ? '' : o)}>{o}</button>)}</div>
  );

  const line = (g: SeatGroup) => <><div><b>{g.name}</b><i style={{ background: g.color }}>{g.label}</i></div>{g.tags.length > 0 && <p>{g.tags.map((x) => <span key={x}>{x}</span>)}</p>}<small>{g.n}人の投稿</small></>;

  return (
    <section className="gd st" aria-labelledby="st-h">
      <div className="gd-h"><h2 id="st-h"><span aria-hidden>👀</span>{list.length || !day ? '席からの見え方' : '席からの見え方は？'}</h2></div>
      {list.length > 0 && <>
        {list.length > 1 ? <select className="st-sel" aria-label="どの公演の見え方を見るか" value={show.id} onChange={(e) => { setShowId(Number(e.target.value)); setSpot(''); }}>{list.map((s) => <option key={s.id} value={s.id}>{md(s.day)} {s.now ? 'この公演' : s.name}（{s.n}人）</option>)}</select>
          : <p className="st-s"><b>{show.now ? 'この公演' : show.name}</b>（{md(show.day)}）に来た{show.n}人の投稿です</p>}
        <SeatMap d={d} label={`${venue.title}の席からの見え方の図`} fill={Object.fromEntries(show.cells.map((c) => [c.key, SEAT_FILL[c.label]]))} now={spot || at?.key} prefer={(c) => show.cells.some((x) => x.key === c.key)} onPick={(c) => setSpot(c.key)} />
        <p className="st-lg">{Object.entries(SEAT_FILL).filter(([k]) => k !== '人による' || show.cells.some((c) => c.label === k)).map(([k, c]) => <span key={k}><i style={{ background: c }} />{k}</span>)}<span><i />投稿なし</span></p>
        <div className="st-at" aria-live="polite">{at ? line(at) : blank && <><b>{blank.name}</b><small>まだ投稿がありません</small></>}<small>色のついた所を押すと、内容が出ます。ステージの場所は公演で変わります</small></div>
        {show.cells.length > 1 && <details className="st-d"><summary>文字の一覧で見る（{show.cells.length}か所）</summary><ul className="st-l">{show.cells.map((g) => <li key={g.key}>{line(g)}</li>)}</ul></details>}
      </>}
      {day && (sent ? (
        <div className="st-done" role="status"><b>✅ 投稿しました。ありがとうございます！</b><span>次に来る人のページに出ます</span><button type="button" onClick={() => setSent(false)}>直す</button></div>
      ) : (
        <div className="st-f">
          <p className="st-s">{list.length > 0 && <b>あなたの席は、どう見えましたか？<br /></b>}{md(day)}の公演に来た人へ。次に来る人の参考になります（細かい席番は聞きません）</p>
          <h3>どのあたりの席？<small>（だいたいでOK）</small></h3>
          <SeatMap d={d} pin label={`${venue.title}の席の図。自分の席のあたりを押す`} now={cell?.key} onPick={(c) => put({ area: c.area, side: c.side, depth: c.depth })} />
          <div className={cell ? 'st-pick on' : 'st-pick'} aria-live="polite"><b>{cell ? cell.name : '👆 図で、座っていたあたりを押す'}</b>
            <label>{cell ? 'ちがうときは、もう一度図を押すか、ここで選ぶ' : '図が押しにくいときは、ここで選ぶ'}<select value={cell?.key ?? ''} onChange={(e) => { const c = d.cells.find((x) => x.key === e.target.value); if (c) put({ area: c.area, side: c.side, depth: c.depth }); }}><option value="" disabled>一覧から選ぶ</option>{d.cells.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select></label></div>
          <h3>ステージは？</h3>
          {row('見え方', SEES.map((s) => s.label), see?.label ?? '', (v) => put({ see: SEES.find((s) => s.label === v)!.value }), true)}
          <h3>当てはまるもの<small>（いくつでも・無くてもOK）</small></h3>
          <div className="st-g" role="group" aria-label="当てはまるもの">{(Object.keys(SEAT_TAGS) as SeatTag[]).map((t) => <button key={t} type="button" aria-pressed={f.tags.includes(t)} onClick={() => put({ tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] })}>{SEAT_TAGS[t]}</button>)}</div>
          {cell && see && <p className="st-o">📝 こう載ります<br /><b>{cell.name}：{see.label}</b>{f.tags.length > 0 && <><br />{cleanTags(f.tags).map((t) => SEAT_TAGS[t]).join('・')}</>}</p>}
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
