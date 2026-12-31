import Link from 'next/link';
import { fmtRange } from '@/lib/dates';
import { q } from '@/lib/db';
import { hiddenCats } from '@/lib/hideCats';
import { cleanNote } from '@/lib/noteClean';
import { goodVenueName } from '@/lib/venues';
import type { EventCard } from '@/lib/types';

/**
 * 終了したイベントのページ。会場マップ・現地の投稿・混雑状況は表示しない（古い情報での誤解を防ぐ）。
 * URLは残す：共有リンクや貢献実績の履歴が壊れず、毎年開催のイベントは翌年の日程登録で同じURLのまま復活する。
 * 毎年開催のものは「前回の情報（参考）」として、臨時駐車場・仮設トイレ（公式の案内）と周辺の駐車場・トイレの名前を残す
 * （運営者の判断・2026-12：「○○ 駐車場」は開催の数週間前から検索されるため。中身の無いページだと順位も落ちる）。
 */
type Row = { name: string; note: string; slug: string; temp: boolean; src_url: string; d: number };

export async function endedSpots(e: Pick<EventCard, 'id' | 'lat' | 'lng' | 'hide_cats'>): Promise<Row[]> {
  const hide = hiddenCats(e.hide_cats);
  const has = !!(e.lat || e.lng);
  const rows = await q<Row>(`SELECT s.name, s.note, c.slug, (s.source = 'official_temp' AND s.note NOT LIKE '%常設%') AS temp, COALESCE(s.src_url, '') AS src_url,
      ${has ? `sqrt(power((s.lat - $2) * 111000, 2) + power((s.lng - $3) * 111000 * cos(radians($2)), 2))` : '0'}::int AS d
    FROM spots s JOIN spot_categories c ON c.id = s.category_id
    WHERE s.event_id = $1 AND c.slug IN ('parking', 'toilet', 'shuttle') AND s.source NOT IN ('user', 'venue_off') AND (s.generic = 0 OR s.source = 'official_temp')
    ORDER BY temp DESC, d LIMIT 200`, has ? [e.id, e.lat, e.lng] : [e.id]).catch(() => []);
  return rows.filter((r) => !hide.has(r.slug)).map((r) => ({ ...r, d: r.temp && (r.d > 30000 || !has) ? -1 : r.d }));
}

const KIND = { parking: '駐車場', toilet: 'トイレ', shuttle: 'シャトルバス乗り場' } as const;
const TEMP_KIND = { parking: '臨時駐車場', toilet: '仮設トイレ', shuttle: 'シャトルバス乗り場' } as const;
// 補足から、地図の話（位置は未確認・目安）と先頭の種類・出典の書き出しを外す（地図を出さないページのため）
const prevNote = (n: string) => cleanNote(n).replace(/^[^（・]*（[^）]*）・?/, '').replace(/・?(地図の)?位置は[^・]*/g, '').replace(/^・|・$/g, '').trim();
const dist = (m: number) => (m < 0 ? '' : m >= 1000 ? `約${(m / 1000).toFixed(1)}km` : `約${Math.max(10, Math.round(m / 10) * 10)}m`);

export default async function EndedEvent({ e, children }: { e: EventCard; children?: React.ReactNode }) {
  const spots = e.recurring ? await endedSpots(e) : [];
  const venue = goodVenueName(e.venue_name) ? e.venue_name : '';
  const temps = spots.filter((s) => s.temp);
  const usual = (slug: 'parking' | 'toilet') => spots.filter((s) => !s.temp && s.slug === slug && s.d >= 0).slice(0, 5);
  const sections = [
    ...(['parking', 'shuttle', 'toilet'] as const).map((k) => ({ title: `${TEMP_KIND[k]}（前回の公式の案内）`, items: temps.filter((s) => s.slug === k), temp: true })),
    { title: `${venue || '会場'}周辺の駐車場`, items: usual('parking'), temp: false },
    { title: `${venue || '会場'}周辺のトイレ`, items: usual('toilet'), temp: false },
  ].filter((s) => s.items.length);
  return (
    <div className="container" style={{ maxWidth: 720, paddingTop: 16 }}>
      <div className="event-head ended-head">
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <span className="badge genre" style={{ background: e.genre_color }}>{e.genre_name}</span>
          <span className="badge ended">終了</span>
        </div>
        <h1>{e.name}</h1>
        <div className="meta">
          <span>{fmtRange(e.start_date, e.end_date)}</span>
          <span>{e.prefecture}{e.city}{e.venue_name ? `・${e.venue_name}` : ''}</span>
        </div>
      </div>
      <div className="panel ended-panel">
        <h2>このイベントは終了しました</h2>
        <p>
          会場マップや当日の混雑状況は、古い情報で誤解が生じないよう、開催期間の終了とともに非公開にしています。
          {e.recurring ? ' 次回の開催日程が確認でき次第、このページで改めてお知らせします。' : ''}
        </p>
        <div className="ended-actions">
          <Link className="btn" href="/">開催中・近日開催のイベントを見る</Link>
          <Link className="btn ghost" href="/search">イベントを探す</Link>
        </div>
      </div>
      {children}
      {sections.length > 0 && (
        <section className="panel ended-prev">
          <h2>{e.name}の駐車場・トイレ<small>（前回の情報）</small></h2>
          <p className="ended-note">前回（{fmtRange(e.start_date, e.end_date)}）の情報です。次回は場所や台数が変わることがあります。最新の情報は公式の案内でご確認ください。</p>
          {sections.map((s) => (
            <div key={s.title} className="ended-sec">
              <h3>{s.temp && <span className="ended-tmp">前回</span>}{s.title}<small>{s.items.length}か所</small></h3>
              <ul>
                {s.items.slice(0, s.temp ? 30 : 5).map((it, i) => (
                  <li key={i}>
                    <span className="nm">{it.name || (s.temp ? TEMP_KIND : KIND)[it.slug as keyof typeof KIND]}</span>
                    {it.d >= 0 && !s.temp && <span className="ds">会場から{dist(it.d)}</span>}
                    {s.temp && prevNote(it.note) && <span className="nt">{prevNote(it.note).slice(0, 60)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
