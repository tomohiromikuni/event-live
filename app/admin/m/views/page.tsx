import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { SRC } from '@/lib/viewSrc';
import MHead from '../MHead';

export const dynamic = 'force-dynamic';

const ORDER = Object.keys(SRC);
const sorted = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));

/** 経由ごとの札（イベントの行の中） */
function SrcChips({ m, total }: { m?: Map<string, number>; total: number }) {
  const list = m ? sorted(m) : [];
  const known = list.reduce((s, [, n]) => s + n, 0);
  if (list.length === 0 && total === 0) return null;
  return (
    <span className="am-chips">
      {list.map(([k, n]) => <span key={k} className="am-chip">{SRC[k]?.[0] ? `${SRC[k][0]} ` : ''}{SRC[k]?.[1] ?? k}から <b>{n}</b></span>)}
      {total > known && <span className="am-chip am-chip-off">記録前 {total - known}</span>}
    </span>
  );
}

/** スマホ：今日どのイベントが・何経由で見られたか（運営者の依頼 2026-12）。0回のものは出さない */
export default async function MobileViews({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const now = todayJST(), d = (await searchParams).d ?? '';
  const today = /^\d{4}-\d{2}-\d{2}$/.test(d) && d < now ? d : now, past = today !== now; // 前の日も見られる（運営者の依頼 2026-12-31）
  const word = past ? `${Number(today.slice(5, 7))}/${Number(today.slice(8))}` : '今日';
  const rows = await q<{ id: number; slug: string; name: string; n: number; m: number }>(`SELECT e.id, e.slug, e.name, v.views AS n, v.visitors AS m FROM event_views v JOIN events e ON e.id = v.event_id
    WHERE v.day = $1 AND v.views > 0 ORDER BY v.views DESC, v.visitors DESC LIMIT 100`, [today]);
  const srcRows = await q<{ event_id: number; src: string; views: number }>('SELECT event_id, src, views FROM event_view_sources WHERE day = $1 AND views > 0', [today]).catch(() => []);
  const byEvent = new Map<number, Map<string, number>>();
  const all = new Map<string, number>();
  for (const r of srcRows) {
    const m = byEvent.get(r.event_id) ?? new Map<string, number>();
    m.set(r.src, r.views); byEvent.set(r.event_id, m);
    all.set(r.src, (all.get(r.src) ?? 0) + r.views);
  }
  const total = rows.reduce((s, r) => s + r.n, 0);
  return (
    <div className="admin-m">
      <MHead back={past ? '/admin/m/views/log' : true} />
      <h1 className="am-h1">👀 {word}どこが見られた？</h1>
      <p className="am-want-k"><a href="/admin/m/views/log">📚 これまでの記録を見る</a></p>
      <p className="am-sub">合計 {total}回・{rows.length}イベント（多い順・0回は出しません）</p>
      {all.size > 0 && (() => {
        const known = [...all.values()].reduce((a, b) => a + b, 0);
        return (
          <section className="am-card am-src-all">
            <p className="am-label">どこから来た？（{word}の合計）</p>
            <ul className="am-srclist">
              {sorted(all).map(([k, n]) => <li key={k}><span>{SRC[k]?.[0] ? `${SRC[k][0]} ` : ''}{SRC[k]?.[1] ?? k}</span><b>{n}<small>回</small></b></li>)}
              {total > known && <li className="am-chip-off"><span>記録を始める前の閲覧</span><b>{total - known}<small>回</small></b></li>}
            </ul>
          </section>
        );
      })()}
      {rows.length === 0 ? <p className="am-card">{past ? 'この日の記録はありません' : '今日はまだ見られていません'}</p> : (
        <ol className="am-items am-rank">{rows.map((r, i) => {
          return (
            <li key={r.slug}><a href={`/events/${r.slug}`} target="_blank" rel="noopener">
              <span className="am-iname"><em>{i + 1}</em>{r.name}</span>
              <SrcChips m={byEvent.get(r.id)} total={r.n} />
              <span className="am-inum">{r.n}回・{r.m}人<i>ページへ ›</i></span>
            </a></li>
          );
        })}</ol>
      )}
    </div>
  );
}
