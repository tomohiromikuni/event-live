import { queueOf } from '@/lib/queues';
import { isLockerShop, LOCKER_OPTIONS, lockerName } from '@/lib/lockers';
import { floorOf } from '@/lib/hall';
import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { GOODS_OPTIONS, peopleShow, scaleOf, GOODS_SIZES, GOODS_SOLD, ITEM_OPTIONS } from '@/lib/goods';
import { hideGoodsReport } from '@/app/admin/actions';
import MHead from '../MHead';
import { manualLiveText } from '@/lib/sns/compose';
import { withSex } from '@/lib/toiletSex';
import { xIntent } from '@/lib/share';

export const dynamic = 'force-dynamic';

const hm = (ms: number) => new Date(Number(ms)).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });

/**
 * スマホ：今日の投稿をイベントごとに。そのまま X にもっていける（運営者の依頼 2026-12）。
 * 文面は直近2時間の投稿から作る（地点ごとに最新1件・意見が割れている地点は出さない・「公式発表ではありません」）。X の投稿画面を開くだけで、自動では投稿しない（0円）。
 */
export default async function MobilePosts() {
  const todayMs = Date.parse(`${todayJST()}T00:00:00+09:00`);
  const evs = await q<{ id: number; slug: string; name: string; venue_name: string; prefecture: string; n: number; last: number }>(`SELECT e.id, e.slug, e.name, e.venue_name, e.prefecture, COUNT(*)::int AS n, MAX(r.created_at) AS last
    FROM (SELECT event_id, ip_hash, hidden, created_at FROM reports UNION ALL SELECT event_id, ip_hash, hidden, created_at FROM goods_reports) r JOIN events e ON e.id = r.event_id WHERE r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $1
    GROUP BY e.id ORDER BY last DESC LIMIT 30`, [todayMs]);
  const list = await Promise.all(evs.map(async (e) => ({
    ...e,
    goods: await q<{ id: number; shop: string; item: string; size: string; value: string; people: number; created_at: number }>('SELECT id, shop, item, size, value, people, created_at FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND created_at >= $2 ORDER BY created_at DESC LIMIT 40', [e.id, todayMs]),
    reps: await q<{ spot: string; sex: string; label: string; created_at: number }>(`SELECT s.name AS spot, r.sex, r.label, r.created_at FROM reports r JOIN spots s ON s.id = r.spot_id
      WHERE r.event_id = $1 AND r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $2 ORDER BY r.created_at DESC LIMIT 8`, [e.id, todayMs]),
    x: await manualLiveText(e.id).catch(() => null),
  })));
  return (
    <div className="admin-m">
      <MHead back />
      <h1 className="am-h1">✍️ 今日の投稿</h1>
      <p className="am-sub">新しい順。「X で投稿する」を押すと、文面入りの X の投稿画面が開きます（0円）。</p>
      {list.length === 0 && <p className="am-card">今日の投稿はまだありません</p>}
      {list.map((e) => (
        <section key={e.id} className="am-card">
          <p className="am-iname">{e.name}</p>
          <p className="am-sub">{e.n}件・最後 {hm(e.last)}</p>
          <ul className="am-reps">{e.reps.map((r, i) => <li key={i}><span>{withSex(r.spot, r.sex)}</span><b>{r.label}</b><small>{hm(r.created_at)}</small></li>)}
            {e.goods.map((r) => <li key={`g${r.id}`} className="am-rep-g"><span>{isLockerShop(r.shop) ? `🔐 ロッカー ${lockerName(floorOf(e)?.key, r.shop)}` : queueOf(r.shop) ? `${queueOf(r.shop)!.icon} ${queueOf(r.shop)!.title}` : `🛍️ ${r.shop || 'グッズ売り場'}`}</span><b>{(r.value === 'none' && queueOf(r.shop)?.none) || [...GOODS_OPTIONS, ...ITEM_OPTIONS.slice(0, 2), GOODS_SOLD, ...LOCKER_OPTIONS].find((o) => o.value === r.value)?.label}{r.item && `：${r.item}`}{r.size && `（${GOODS_SIZES.find((z) => z.value === r.size)?.short ?? r.size.split(',').join('・')}）`}{r.people ? `・${peopleShow(r.shop, scaleOf(e), r.people)}` : ''}</b><small>{hm(r.created_at)}</small>
              <form action={hideGoodsReport}><input type="hidden" name="id" value={r.id} /><button className="am-xmini am-mini-ghost" aria-label="この投稿を消す">×</button></form></li>)}</ul>
          {e.x ? (<>
            <details className="am-xprev"><summary>X に出す文面を見る ▼</summary><p className="am-live-text">{e.x.text}</p></details>
            <a href={xIntent(e.x.text)} target="_blank" rel="noopener" className="am-btn am-btn-x">X で投稿する</a>
          </>) : <p className="am-sub">直近2時間の投稿が無いか、意見が割れているため X の文面は作りません</p>}
          <a href={`/events/${e.slug}`} target="_blank" rel="noopener" className="am-link">ページを開く ›</a>
        </section>
      ))}
    </div>
  );
}
