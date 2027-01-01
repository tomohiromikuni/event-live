import { q } from '@/lib/db';
import { siteUrl } from '@/lib/site';
import { todayJST } from '@/lib/dates';

export const dynamic = 'force-dynamic';

/**
 * /llms.txt：AI検索・AIアシスタント向けのサイトの案内（2026-12・SEOの見直し）。
 * 何のサイトか・情報の出どころ・主なページと、公開中で開催中・これからのイベントのページを並べる（アクセスのたびにデータベースから作る）。
 * 書くのは実際の作りと載っているデータだけ（推測は書かない）。
 */
export async function GET() {
  const base = siteUrl();
  const today = todayJST();
  // 会場名と、公式の臨時駐車場・仮設トイレの数も書く（AI検索が「○○の駐車場は？」に答えやすいように・2026-12）
  const evs = await q<{ slug: string; name: string; start_date: string; end_date: string; prefecture: string; city: string; venue_name: string; tp: number; tt: number }>(
    `SELECT slug, name, start_date, end_date, prefecture, city, venue_name,
       (SELECT COUNT(*)::int FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = events.id AND s.source = 'official_temp' AND c.slug = 'parking' AND s.note NOT LIKE '%常設%') AS tp,
       (SELECT COUNT(*)::int FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = events.id AND s.source = 'official_temp' AND c.slug = 'toilet' AND s.note NOT LIKE '%常設%') AS tt
     FROM events
     WHERE published = 1 AND is_sample = 0 AND end_date >= $1 ORDER BY start_date ASC, id ASC LIMIT 300`, [today]).catch(() => []);
  const d = (s: string) => s.replaceAll('-', '/');
  const lines = [
    '# イベナウ！（EVENOW）',
    '',
    '> 全国のイベント会場の駐車場・トイレ・シャトルバスの場所と、来場者が投稿する当日の混雑状況（空いている・混んでいる）がわかる非公式の情報サービスです。運営：Wide Link株式会社（秋田県北秋田市・https://wide-link.net）。',
    '',
    '- イベントごとのページに、公式の案内にある臨時駐車場・仮設トイレ・シャトルバス乗り場、会場の近くの常設の駐車場・トイレ（OpenStreetMap）、交通規制の公式の案内を載せています。',
    '- ドーム・アリーナなどのライブのページでは、入場の列・グッズの列と売り切れ・館内のトイレの列・終演後の駅と出口の混雑を、参加者の投稿で見られます。',
    '- 開催中は、来場者がワンタップで投稿した駐車場・トイレの混み具合が、投稿の時刻つきで表示されます（登録不要）。',
    '- 主催者の公式サイトではありません（主催者の申請による公認ページを除く）。確認できない項目は推測で埋めず「未確認」と表示します。最新・正確な情報は各イベントの公式サイトをご確認ください。',
    '',
    '## 主なページ',
    `- [トップ](${base}/): イベント名で検索`,
    `- [イベナウについて](${base}/about): サービスの説明・運営情報`,
    `- [主催者・関係者の方へ](${base}/organizers): 掲載・公認ページ・訂正と掲載停止`,
    `- [利用規約](${base}/terms) / [プライバシーポリシー](${base}/privacy)`,
    '',
    `## 開催中・これからのイベント（${evs.length}件）`,
    ...evs.map((e) => {
      const v = e.venue_name && e.venue_name.length <= 25 && !/[、,，/／]|ほか|各所|市内|町内|一帯|など/.test(e.venue_name) ? `・会場：${e.venue_name}` : '';
      const temp = [e.tp && `公式の臨時駐車場${e.tp}か所`, e.tt && `仮設トイレ${e.tt}か所`].filter(Boolean).join('・');
      return `- [${e.name}](${base}/events/${e.slug}): ${d(e.start_date)}${e.end_date !== e.start_date ? `〜${d(e.end_date)}` : ''}・${e.prefecture}${e.city}${v}。駐車場・トイレの場所と当日の混雑状況${temp ? `（${temp}）` : ''}`;
    }),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
