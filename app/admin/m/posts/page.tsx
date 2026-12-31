import { queueOf } from '@/lib/queues';
import { isOut, OUT_LABELS } from '@/lib/homeShop';
import { isLockerShop, LOCKER_OPTIONS, lockerName } from '@/lib/lockers';
import { floorOf } from '@/lib/hall';
import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { GOODS_OPTIONS, peopleShow, scaleOf, GOODS_SIZES, GOODS_SOLD, GOODS_END, isPickup, PICKUP_NONE, GOODS_BAD, ITEM_OPTIONS } from '@/lib/goods';
import { SEES } from '@/lib/seatShow';
import { hideGoodsReport, hideSeatView } from '@/app/admin/actions';
import MHead from '../MHead';
import { XPostLink } from '@/components/admin/XPostLink';
import { lastLiveOnX, manualLiveText, X_AGAIN } from '@/lib/sns/compose';
import { withSex } from '@/lib/toiletSex';
import { xIntent } from '@/lib/share';

export const dynamic = 'force-dynamic';

const WHO = ['#1d4ed8', '#be185d', '#15803d', '#b45309', '#6d28d9', '#0e7490', '#b91c1c', '#4b5563'];
/** 0→A・25→Z・26→AA */
const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const hm = (ms: number) => new Date(Number(ms)).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });

/**
 * スマホ：今日の投稿をイベントごとに。そのまま X にもっていける（運営者の依頼 2026-12）。
 * 文面は直近2時間の投稿から作る（地点ごとに最新1件・意見が割れている地点は出さない・「公式発表ではありません」）。X の投稿画面を開くだけで、自動では投稿しない（0円）。
 */
export default async function MobilePosts() {
  const todayMs = Date.parse(`${todayJST()}T00:00:00+09:00`);
  const evs = await q<{ id: number; slug: string; name: string; venue_name: string; prefecture: string; n: number; last: number }>(`SELECT e.id, e.slug, e.name, e.venue_name, e.prefecture, COUNT(*)::int AS n, MAX(r.created_at) AS last
    FROM (SELECT event_id, ip_hash, hidden, created_at FROM reports UNION ALL SELECT event_id, ip_hash, hidden, created_at FROM goods_reports UNION ALL SELECT event_id, ip_hash, hidden, created_at FROM seat_views) r JOIN events e ON e.id = r.event_id WHERE r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $1
    GROUP BY e.id ORDER BY last DESC LIMIT 30`, [todayMs]);
  const list = await Promise.all(evs.map(async (e) => ({
    ...e,
    goods: await q<{ id: number; shop: string; item: string; size: string; value: string; people: number; created_at: number; client_id: string }>('SELECT id, shop, item, size, value, people, created_at, client_id FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND created_at >= $2 ORDER BY created_at DESC LIMIT 40', [e.id, todayMs]),
    reps: await q<{ spot: string; sex: string; label: string; created_at: number; client_id: string }>(`SELECT s.name AS spot, r.sex, r.label, r.created_at, r.client_id FROM reports r JOIN spots s ON s.id = r.spot_id
      WHERE r.event_id = $1 AND r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $2 ORDER BY r.created_at DESC LIMIT 8`, [e.id, todayMs]),
    seats: await q<{ id: number; area: string; side: string; depth: string; see: string; created_at: number; client_id: string }>('SELECT id, area, side, depth, see, created_at, client_id FROM seat_views WHERE event_id = $1 AND hidden = 0 AND created_at >= $2 ORDER BY created_at DESC LIMIT 30', [e.id, todayMs]),
    // 同じ人か違う人か（運営者の依頼 2026-12-28）：ブラウザごとの匿名IDを、そのイベントの今日の投稿が早い順に A・B・C… と読みかえる（ID そのものは出さない）
    who: await q<{ c: string; n: number }>(`SELECT client_id AS c, COUNT(*)::int AS n FROM (SELECT client_id, event_id, ip_hash, hidden, created_at FROM reports UNION ALL SELECT client_id, event_id, ip_hash, hidden, created_at FROM goods_reports UNION ALL SELECT client_id, event_id, ip_hash, hidden, created_at FROM seat_views) r
      WHERE event_id = $1 AND hidden = 0 AND ip_hash <> 'seed' AND created_at >= $2 GROUP BY client_id ORDER BY MIN(created_at), client_id`, [e.id, todayMs]),
    x: await manualLiveText(e.id).catch(() => null),
    onX: await lastLiveOnX(e.id, todayMs).catch(() => null),
  })));
  const who = (e: (typeof list)[number], c: string) => {
    const i = e.who.findIndex((x) => x.c === c);
    return i < 0 ? null : <i className="am-who" style={{ background: WHO[i % WHO.length] }}>{letter(i)}さん</i>;
  };
  /** X に出したあとに届いた投稿の数（直近2時間の、文面に使うもの） */
  const fresh = (e: (typeof list)[number]) => (e.x && e.onX ? e.x.times.filter((t) => t > e.onX!.seen).length : 0);
  return (
    <div className="admin-m">
      <MHead back />
      <h1 className="am-h1">✍️ 今日の投稿</h1>
      <p className="am-sub">新しい順。「X で投稿する」を押すと、文面入りの X の投稿画面が開き、投稿済みになります（0円）。新しい投稿が2件たまると、また出せます。同じ色・同じ文字は、同じ人の投稿です（スマホのブラウザごとに見分けています）。</p>
      {list.length === 0 && <p className="am-card">今日の投稿はまだありません</p>}
      {list.map((e) => (
        <section key={e.id} className="am-card">
          <p className="am-iname">{e.name}</p>
          <p className="am-sub">{e.n}件・<b>{e.who.length}人</b>が投稿・最後 {hm(e.last)}</p>
          {e.who.some((w) => w.n > 1) && <p className="am-whos">{[...e.who].sort((a, b) => b.n - a.n).slice(0, 8).map((w) => <span key={w.c}>{who(e, w.c)}{w.n}件</span>)}{e.who.length > 8 && <span>ほか{e.who.length - 8}人</span>}</p>}
          <ul className="am-reps">{e.reps.map((r, i) => <li key={i}><span>{withSex(r.spot, r.sex)}</span><b>{r.label}</b><small>{who(e, r.client_id)}{hm(r.created_at)}</small></li>)}
            {e.goods.map((r) => <li key={`g${r.id}`} className="am-rep-g"><span>{isLockerShop(r.shop) ? `🔐 ロッカー ${lockerName(floorOf(e)?.key, r.shop)}` : queueOf(r.shop) ? `${queueOf(r.shop)!.icon} ${queueOf(r.shop)!.title}` : `🛍️ ${r.shop || 'グッズ売り場'}`}</span><b>{(isOut(r.shop) && OUT_LABELS[r.value]) || (r.value === 'none' && (queueOf(r.shop)?.none ?? (isPickup(r.shop) && PICKUP_NONE))) || [...GOODS_OPTIONS, ...ITEM_OPTIONS.slice(0, 2), GOODS_BAD, GOODS_SOLD, GOODS_END, ...LOCKER_OPTIONS].find((o) => o.value === r.value)?.label}{r.item && `：${r.item}`}{!r.item && r.size ? (r.size === 'up' ? '（さらに伸びた）' : '（いまも）') : r.size && `（${GOODS_SIZES.find((z) => z.value === r.size)?.short ?? r.size.split(',').join('・')}）`}{r.people ? `・${peopleShow(r.shop, scaleOf(e), r.people)}` : ''}</b><small>{who(e, r.client_id)}{hm(r.created_at)}</small>
              <form action={hideGoodsReport}><input type="hidden" name="id" value={r.id} /><button className="am-xmini am-mini-ghost" aria-label="この投稿を消す">×</button></form></li>)}
            {e.seats.map((r) => <li key={`s${r.id}`} className="am-rep-g"><span>👀 {[r.area, r.side, r.depth].filter(Boolean).join('・')}</span><b>{SEES.find((s) => s.value === r.see)?.label}</b><small>{who(e, r.client_id)}{hm(r.created_at)}</small>
              <form action={hideSeatView}><input type="hidden" name="id" value={r.id} /><button className="am-xmini am-mini-ghost" aria-label="この投稿を消す">×</button></form></li>)}</ul>
          {e.onX && <p className="am-sub"><b style={{ color: '#15803d' }}>✅ X に投稿済み {hm(e.onX.at)}</b>{e.x && (fresh(e) > 0 ? `・そのあと新しい投稿 ${fresh(e)}件` : '・新しい投稿はまだありません')}</p>}
          {e.x && e.onX && fresh(e) < X_AGAIN ? (
            <details className="am-xprev"><summary>もう一度出す ▼</summary><p className="am-live-text">{e.x.text}</p><a href={xIntent(e.x.text)} target="_blank" rel="noopener" className="am-link">X の投稿画面を開く ↗</a></details>
          ) : e.x ? (<>
            <details className="am-xprev"><summary>X に出す文面を見る ▼</summary><p className="am-live-text">{e.x.text}</p></details>
            <XPostLink event={e.id} seen={e.x.newest} text={e.x.text} className="am-btn am-btn-x">{e.onX ? '新しい投稿を X で投稿する' : 'X で投稿する'}</XPostLink>
          </>) : !e.onX && <p className="am-sub">直近2時間の投稿が無いか、意見が割れているため X の文面は作りません</p>}
          <a href={`/events/${e.slug}`} target="_blank" rel="noopener" className="am-link">ページを開く ›</a>
        </section>
      ))}
    </div>
  );
}
