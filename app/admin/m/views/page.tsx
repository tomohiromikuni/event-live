import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import MHead from '../MHead';

export const dynamic = 'force-dynamic';

/** どこから来たか（ブラウザで判定した種類・components/ViewBeacon.tsx） */
const SRC: Record<string, string> = { search: '🔍検索', x: 'X', line: 'LINE', share: '🔗共有リンク', sns: 'ほかのSNS', internal: 'イベナウの中', direct: '直接', other: 'ほかのサイト' };
const ORDER = Object.keys(SRC);

function srcLine(m: Map<string, number> | undefined) {
  if (!m || m.size === 0) return '';
  return [...m.entries()].sort((a, b) => b[1] - a[1] || ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]))
    .map(([k, n]) => `${SRC[k] ?? k} ${n}`).join('・');
}

/** スマホ：今日どのイベントが・何経由で見られたか（運営者の依頼 2026-12）。0回のものは出さない */
export default async function MobileViews() {
  const today = todayJST();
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
      <MHead back />
      <h1 className="am-h1">👀 今日どこが見られた？</h1>
      <p className="am-sub">合計 {total}回・{rows.length}イベント（多い順・0回は出しません）</p>
      {all.size > 0 && <p className="am-card am-src-all"><b>何経由で来た？</b><br />{srcLine(all)}</p>}
      {rows.length === 0 ? <p className="am-card">今日はまだ見られていません</p> : (
        <ol className="am-items am-rank">{rows.map((r, i) => {
          const line = srcLine(byEvent.get(r.id));
          return (
            <li key={r.slug}><a href={`/events/${r.slug}`} target="_blank" rel="noopener">
              <span className="am-iname"><em>{i + 1}</em>{r.name}</span>
              {line && <span className="am-src">{line}</span>}
              <span className="am-inum">{r.n}回・{r.m}人<i>ページへ ›</i></span>
            </a></li>
          );
        })}</ol>
      )}
      <p className="am-foot">「何経由」はこの機能を入れた後の閲覧だけを数えます</p>
    </div>
  );
}
