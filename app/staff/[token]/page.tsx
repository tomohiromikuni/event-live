import type { Metadata } from 'next';
import { eventForToken, latestStaff } from '@/lib/fieldStaff';
import { q } from '@/lib/db';
import { isStaffKind } from '@/lib/staffOptions';
import StaffForm, { type StaffSpot } from './StaffForm';
import { one } from '@/lib/db';
import { hiddenCats } from '@/lib/hideCats';

export const dynamic = 'force-dynamic';
// スタッフ用リンクは検索エンジンに出さず、ほかのサイトへリンクの文字列を渡さない
export const metadata: Metadata = { title: '現地スタッフ入力', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function StaffPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await eventForToken(token);
  if (!e) {
    return (
      <div className="staff-page">
        <div className="staff-top"><b>現地スタッフ入力</b></div>
        <p className="staff-msg">このリンクは使えません。作り直されたか、イベントが終了しています。主催者の担当の方に、新しいQRコードをもらってください。</p>
      </div>
    );
  }
  const rows = await q<{ id: number; name: string; slug: string; source: string }>(`SELECT s.id, s.name, c.slug, s.source FROM spots s JOIN spot_categories c ON c.id = s.category_id
    WHERE s.event_id = $1 AND s.source <> 'user' AND c.slug IN ('parking', 'toilet', 'shuttle')
    ORDER BY CASE c.slug WHEN 'parking' THEN 0 WHEN 'shuttle' THEN 1 ELSE 2 END, (s.source = 'official_temp') DESC, s.sort, s.id`, [e.id]);
  const hide = hiddenCats((await one<{ hide_cats: string }>('SELECT hide_cats FROM events WHERE id = $1', [e.id]))?.hide_cats);
  const spots: StaffSpot[] = rows.filter((r) => isStaffKind(r.slug) && !hide.has(r.slug)).map((r) => ({ id: r.id, name: r.name || '（名前なし）', kind: r.slug as StaffSpot['kind'], temp: r.source === 'official_temp' }));
  const latest = await latestStaff(e.id);
  const end = `${Number(e.end_date.slice(5, 7))}/${Number(e.end_date.slice(8, 10))}`;
  return (
    <div className="staff-page">
      <div className="staff-top"><b>現地スタッフ入力</b><span>{e.name}・このリンクは {end} まで使えます</span></div>
      {spots.length ? <StaffForm token={token} spots={spots} latest={latest} /> : <p className="staff-msg">入力できる場所（駐車場・トイレ・乗り場）がまだありません。運営にご連絡ください。</p>}
      <p className="staff-note">
        ・選ぶだけで、すぐイベントのページに「現地スタッフ」の印つきで出ます（自由に書く欄はありません）<br />
        ・30分たつと薄く表示され、3時間たつと消えます。状況が変わったら、また押してください<br />
        ・このリンクは関係者だけに配ってください（漏れたときは運営が作り直せます）<br />
        <a href={`/events/${e.slug}`} target="_blank" rel="noopener">イベントのページで見る ↗</a>
      </p>
    </div>
  );
}
