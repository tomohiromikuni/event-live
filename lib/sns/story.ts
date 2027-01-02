import 'server-only';
import { closedOn, noCar, type SnsKind } from './compose';
import { fmtRange, addDays } from '@/lib/dates';
import { showTimes } from '@/lib/gateFirst';
import { goodsTags, goodsWord } from '@/lib/goods';
import { cleanTag, hashtagsFor } from '@/lib/hashtags';
import { floorOf, hallPage } from '@/lib/hall';
import { hiddenCats } from '@/lib/hideCats';
import { homeShops } from '@/lib/homeward';
import { queueFor } from '@/lib/queues';
import { siteUrl } from '@/lib/site';
import { themeFor } from '@/lib/themes';

/**
 * インスタのストーリーズ用の画像の中身（運営者の依頼 2026-12-31・v25.9）。画像は端末の中で描く（lib/storyImage.ts）＝保存しない・0円。
 * 背景に使う絵は、イベナウで描いたライブの絵と、作者の表示が要らない写真（パブリックドメイン・CC0）だけ。ほかは色の背景（画像だけが広まると作者の表示が外れるため）。
 */
export type StoryRow = { slug: string; name: string; kind: SnsKind; text: string; status: string; time_text: string; start_date: string; end_date: string; genre_slug: string; venue_name: string; prefecture: string; city: string; notice: string; parking_info: string; hide_cats: string; goods_on: number; goods_shops: string };
export type Story = { name: string; chip: string; place: string; url: string; /** ふつうの投稿の文 */ caption: string; art: string; title: string; items: [icon: string, text: string][]; live: { name: string; label: string; time: string }[] };
/** 画像に使う項目を取る SELECT の列（events e・genres g） */
export const STORY_COLS = `e.slug, e.name, e.status, e.time_text, e.start_date, e.end_date, g.slug AS genre_slug, COALESCE(e.venue_name, '') AS venue_name, e.prefecture, e.city, e.notice, e.parking_info, e.hide_cats, e.goods_on, e.goods_shops`;

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

export function storyOf(e: StoryRow, today: string): Story | null {
  if (e.status !== 'scheduled') return null; // 中止・延期は画像にしない（公式の案内を見てもらう）
  const day = e.kind === 'pre' ? addDays(today, 1) : today, on = e.start_date <= day && e.end_date >= day && !closedOn(e.time_text, day);
  const queue = queueFor(e);
  const t = on && queue === 'gate' ? showTimes(e.time_text ?? '', day) : { open: [], start: [] };
  const clock = t.open[0] !== undefined && (t.start[0] === undefined || t.open[0] <= t.start[0]) ? `${hm(t.open[0])}開場` : t.start[0] !== undefined ? `${hm(t.start[0])}開始` : '';
  // ストーリーズは24時間残るので「きょう」と書かず、日付で書く
  const chip = `${on ? fmtRange(day, day).replace(/^\d{4}年\s*/, '') : fmtRange(e.start_date, e.end_date).replace(/^\d{4}年\s*/, '')}${clock ? `　${clock}` : ''}`;
  const hall = hallPage(e), word = goodsWord(e), wc = !hiddenCats(e.hide_cats).has('toilet') && (!hall || !!floorOf(e));
  const home = homeShops(e);
  const items = ([
    queue === 'gate' && ['🚪', '入場の列'], queue === 'pray' && ['⛩️', '参拝・お守りの列・屋台の混雑'],
    word && ['🛍️', word],
    !hall && !noCar(e) && ['🅿️', '駐車場の空き'],
    wc && ['🚻', 'トイレの列'],
    hall && home.length > 0 && ['🚶', home.some((s) => s.startsWith('q:st:')) ? '帰りの駅と出口の混雑' : '帰りの出口の混雑'],
  ].filter(Boolean) as [string, string][]).slice(0, 4);
  // 現地の投稿の下書き：文面の「・場所：様子（時刻）」をそのまま使う
  const live = e.kind !== 'live' ? [] : e.text.split('\n').flatMap((l, i, a) => { const h = l.match(/^いま、(.+?)[がは](.+?)(?:になっている|している|の|出ている)?ようです。$/), t = h && a[i + 1]?.match(/(\d{1,2}:\d\d)時点/); if (h && t) return [{ name: h[1], label: h[2].replace(/[「」]/g, ''), time: t[1] }]; const m = l.match(/^・(.+)：(.+)（(\d{1,2}:\d\d)）$/); return m ? [{ name: m[1], label: m[2], time: m[3] }] : []; }).slice(0, 4);
  if (!items.length && !live.length) return null;
  // 名前の最後の「（会場名）」は、下の場所の行にあるので外す
  const paren = e.name.match(/（([^）]+)）$/)?.[1], name = paren && e.venue_name.includes(paren) ? e.name.replace(/\s*（[^）]+）$/, '') : e.name;
  const th = themeFor(e);
  // 投稿の文（運営者の依頼 2026-12-31）。インスタは文の中のURLを押せないので、プロフィールのリンクへ案内する。タグは5個まで
  const who = queue === 'pray' ? '参拝する人' : '参加者', where = e.venue_name && e.venue_name.length <= 22 ? e.venue_name : `${e.prefecture}${e.city}`;
  const intro = [`会場の「今」を、${who}どうしで知らせ合うサイトです📣`, `いま会場にいる人が、これから行く人に知らせる。\n${who}どうしの知らせ合いサイトです📣`, `「いま、どれくらい並んでる？」を\n${who}どうしで知らせ合えます📣`][[...e.slug].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 3];
  const tags = [...new Set([...(word ? goodsTags(e) : hashtagsFor({ ...e }, 'default')), queue === 'gate' && where === e.venue_name ? cleanTag(where) : null].filter((x): x is string => !!x))].slice(0, 5);
  const caption = [`【${name}】`, `📅 ${chip.replace('　', ' ')}`, `📍 ${where}`, '',
    ...(live.length ? ['現地の投稿が届いています📣', ...live.map((l) => `・${l.name}：${l.label}（${l.time}）`), '※来場者の投稿です（公式発表ではありません）', '', `${who}どうしで、会場の「今」を知らせ合うサイトです。`] : [intro, '', ...items.map(([i, x]) => `${i} ${x}`)]), '',
    '登録不要・無料。見て、押すだけです。', '👉 プロフィールのリンクから「イベナウ！」を開いて、イベント名で検索してください', '', '※主催者・会場とは関係のない非公式サイトです', '', tags.join(' ')].join('\n');
  return {
    name, chip, items, live, title: live.length ? '現地の投稿' : queue === 'pray' ? '参拝する人どうしで知らせ合う' : '参加者どうしで知らせ合う',
    place: `📍 ${e.venue_name && e.venue_name.length <= 22 && !name.includes(e.venue_name) ? e.venue_name : `${e.prefecture}${e.city}`}`,
    caption, url: `${siteUrl()}/events/${e.slug}?ref=insta`, art: th && !th.credit ? `/themes/${th.key}.webp` : '',
  };
}
