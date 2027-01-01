import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { addDays, todayJST } from '@/lib/dates';
import { noShow, showTimes } from '@/lib/gateFirst';
import { getSetting } from '@/lib/collect/run';
import { gscRows } from '@/lib/gscIndex';
import { goodsItems, hasGoods, isSoccer } from '@/lib/goods';
import { isOver } from '@/lib/homeward';
import { actName, hallName, isLive } from '@/lib/topLive';
import { siteUrl } from '@/lib/site';
import { SC_HOME } from '../../IndexRequests';
import type { EventCard } from '@/lib/types';
import MHead from '../MHead';
import LiveCopy from './LiveCopy';

export const dynamic = 'force-dynamic';

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
const wd = (d: string) => '日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()];

/** 公開中のライブの一覧・日付順（運営者の依頼 2027-01-01）。大きな会場のライブ・公演だけ＝トップページの「ライブ」と同じ決まり */
export default async function Lives({ searchParams }: { searchParams: Promise<{ m?: string; g?: string }> }) {
  await requireAdmin();
  const sp = await searchParams, todo = sp.g === 'yet', t = todayJST();
  const [rows, req, gsc] = await Promise.all([
    q<EventCard>(`SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color FROM events e JOIN genres g ON g.id = e.genre_id
      WHERE e.published = 1 AND e.is_sample = 0 AND e.status = 'scheduled' AND e.end_date >= $1 ORDER BY e.start_date, e.id`, [addDays(t, -1)]),
    getSetting('gsc_requested', '{}'), gscRows(),
  ]);
  const done = JSON.parse(req) as Record<string, string>;
  // 期間の途中のものは、次に公演のある日で並べる
  const all = rows.filter((e) => isLive(e) && !isOver(e)).map((e) => {
    let d = e.start_date > t ? e.start_date : e.end_date < t ? e.end_date : t;
    while (d < e.end_date && noShow(e, d)) d = addDays(d, 1);
    return { e, d, sent: !!done[e.slug], inGoogle: !!gsc.get(e.slug)?.indexed };
  }).sort((a, b) => a.d.localeCompare(b.d) || a.e.end_date.localeCompare(b.e.end_date) || a.e.id - b.e.id);
  const yet = all.filter((r) => !r.sent && !r.inGoogle), base = todo ? yet : all;
  const months = [...new Set(all.map((r) => r.d.slice(0, 7)))], m = months.includes(sp.m ?? '') ? sp.m! : '';
  const list = m ? base.filter((r) => r.d.startsWith(m)) : base;
  const to = (mm: string, y: boolean) => { const s = [mm && `m=${mm}`, y && 'g=yet'].filter(Boolean).join('&'); return `/admin/m/lives${s ? `?${s}` : ''}`; };
  const days = new Map<string, typeof list>();
  for (const r of list) days.set(r.d, [...(days.get(r.d) ?? []), r]);
  return (
    <div className="admin-m">
      <MHead back />
      <h1 className="am-h1">🎤 ライブ一覧</h1>
      <p className="am-sub">公開中の大きな会場のライブ・公演・日付順（全{all.length}件）</p>
      <p className="lv-ms"><a href={to('', todo)} className={m ? '' : 'on'}>すべて</a>{months.map((x) => <a key={x} href={to(x, todo)} className={m === x ? 'on' : ''}>{Number(x.slice(5))}月<small>{base.filter((r) => r.d.startsWith(x)).length}</small></a>)}</p>
      <p className="am-want-k"><a href={to(m, false)} className={todo ? '' : 'on'}>全部</a><a href={to(m, true)} className={todo ? 'on' : ''}>Google にまだ {yet.length}件</a></p>
      {list.length === 0 && <p className="am-card">あてはまるライブはありません</p>}
      {[...days].map(([d, items]) => (
        <section key={d} className="am-card lv-day">
          <p className="lv-d">{md(d)}<small>（{wd(d)}）</small>{d === t && <i>今日</i>}{d === addDays(t, 1) && <i>明日</i>}<small>{items.length}件</small></p>
          {items.map(({ e, sent, inGoogle }) => {
            const s = showTimes(e.time_text ?? '', d).start;
            return (
              <div key={e.id} className="lv-r">
                <a href={`/events/${e.slug}`}>
                  <b>{actName(e)}</b>
                  <span>{hallName(e)}・{e.prefecture}</span>
                  <span>{e.end_date > d ? `〜${md(e.end_date)}（${wd(e.end_date)}）・` : ''}{s.length ? `${s.map(hm).join('／')}開演` : <em>開演時刻は未確認</em>}{hasGoods(e) && !isSoccer(e) && goodsItems(e.goods_items).length > 0 ? '・🛍️商品名あり' : ''}</span>
                </a>
                {inGoogle ? <span className="lv-g ok">✅ 登録済み</span> : <LiveCopy slug={e.slug} url={`${siteUrl()}/events/${e.slug}`} home={SC_HOME} done={sent} />}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
