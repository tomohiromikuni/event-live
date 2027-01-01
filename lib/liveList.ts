import { q } from './db';
import { addDays, todayJST } from './dates';
import { noShow, showTimes } from './gateFirst';
import { getSetting } from './collect/run';
import { gscRows } from './gscIndex';
import { goodsItems, hasGoods, isSoccer } from './goods';
import { isOver } from './homeward';
import { actName, hallName, isLive } from './topLive';
import type { EventCard } from './types';

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
export const wd = (d: string) => '日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()];

/** start は「17:00／21:00」。公式に未確認なら空 */
export type LiveRow = { id: number; slug: string; name: string; hall: string; pref: string; day: string; end: string; start: string; goods: boolean; sent: boolean; inGoogle: boolean };

/** 管理画面のライブ一覧（スマホ・パソコン共通）：公開中の大きな会場のライブ・公演を日付順に。トップページの「ライブ」と同じ決まり */
export async function liveList(): Promise<LiveRow[]> {
  const t = todayJST();
  const [rows, req, gsc] = await Promise.all([
    q<EventCard>(`SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color FROM events e JOIN genres g ON g.id = e.genre_id
      WHERE e.published = 1 AND e.is_sample = 0 AND e.status = 'scheduled' AND e.end_date >= $1 ORDER BY e.start_date, e.id`, [addDays(t, -1)]),
    getSetting('gsc_requested', '{}'), gscRows(),
  ]);
  const done = JSON.parse(req) as Record<string, string>;
  return rows.filter((e) => isLive(e) && !isOver(e)).map((e) => {
    // 期間の途中のものは、次に公演のある日で並べる
    let d = e.start_date > t ? e.start_date : e.end_date < t ? e.end_date : t;
    while (d < e.end_date && noShow(e, d)) d = addDays(d, 1);
    return { id: e.id, slug: e.slug, name: actName(e), hall: hallName(e), pref: e.prefecture, day: d, end: e.end_date, start: showTimes(e.time_text ?? '', d).start.map(hm).join('／'),
      goods: hasGoods(e) && !isSoccer(e) && goodsItems(e.goods_items).length > 0, sent: !!done[e.slug], inGoogle: !!gsc.get(e.slug)?.indexed };
  }).sort((a, b) => a.day.localeCompare(b.day) || a.end.localeCompare(b.end) || a.id - b.id);
}
