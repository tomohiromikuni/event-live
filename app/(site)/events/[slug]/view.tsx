import Ico from '@/components/Ico';
import { isBigVenue } from '@/lib/venueFloor';
import { dedupeSpots } from '@/lib/dedupe';
import PullRefresh from '@/components/PullRefresh';
import { nameVariants } from '@/lib/searchWords';
import { after } from 'next/server';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { eventI18n, translatedLangs, type EventEn } from '@/lib/translate';
import { fmtRangeL, LANG_META, lp, makeT, makeTx, prefName, type Lang } from '@/lib/i18n';
import type { Metadata } from 'next';
import KindIcon from '@/components/Icon';
import EventLive from '@/components/EventLive';
import { StatusBadges } from '@/components/EventCard';
import { cardFacts, prevEditionNow, eventCategories, eventShapes, eventSpots, getEventBySlug, latestSpotStatuses, listGenres, recentReports, redirectedSlug, searchEvents } from '@/lib/queries';
import { fmtRange } from '@/lib/dates';
import { levelColor } from '@/lib/freshness';
import EndedEvent, { endedSpots } from '@/components/EndedEvent';
import { eventDescription, eventTitle } from '@/lib/seo';
import { INFO_FIELDS, PREFECTURES } from '@/lib/prefectures';
import type { EventCard } from '@/lib/types';
import { noticeItems } from '@/lib/notice';
import { siteUrl } from '@/lib/site';
import ShareBlock from '@/components/ShareBlock';
import GoodsCard from '@/components/GoodsCard';
import { goodsItems, goodsShops, isPickup, isSoccer, goodsWord, goodsTags, scaleOf, hasGoods } from '@/lib/goods';
import { pastEnds, pastGoods, prayHours, recentGoods } from '@/lib/goodsStore';
import LockerCard from '@/components/LockerCard';
import { GoodsPlaceRow, LockerRow } from '@/components/PlaceRows';
import LiveBadge from '@/components/LiveBadge';
import { floorOf, hallPage, isHallGenre, lockersOf } from '@/lib/hall';
import LiveOrder from '@/components/LiveOrder';
import { gateWindows, goodsEndFrom, showTimes } from '@/lib/gateFirst';
import HomeCard from '@/components/HomeCard';
import { isExit } from '@/lib/homeShop';
import { homeShops, stationsOf, homeWindows, homeWindowsOf, showsOf, untimed, isOn, isOver, restDay, showDay } from '@/lib/homeward';
import QueueCard from '@/components/QueueCard';
import PrayTimeCard from '@/components/PrayTimeCard';
import { prayTime } from '@/lib/prayTime';
import PrayQueues from '@/components/PrayQueues';
import { QUEUES, queueFor } from '@/lib/queues';
import { seatLink } from '@/lib/seatView';
import { endLink } from '@/lib/endLink';
import LivePage from '@/components/LivePage';
import HallHero from '@/components/HallHero';
import { phaseAt, type PhaseInfo } from '@/lib/livePhase';
import WantBlock from '@/components/WantBlock';
import { wantsFor } from '@/lib/wantOptions';
import BowIllust from '@/components/BowIllust';
import OrganizerCard from '@/components/OrganizerCard';
import { FavButton } from '@/components/Favorites';
import MapThumb from '@/components/MapThumb';
import ThemeThumb from '@/components/ThemeThumb';
import { themeFor } from '@/lib/themes';
import { crowdSummary } from '@/lib/summary';
import { floorInside } from '@/lib/venueFloor';
import { eventFaq, hallFaq, facilitiesJsonLd, faqJsonLd, ldScript, webPageJsonLd } from '@/lib/structured';
import { goodVenueName, MIN_VENUE_SPOTS, venuePath } from '@/lib/venues';
import { areaPath, newYearSeason, NEWYEAR_PATH } from '@/lib/areas';
import { spanDays, yearEndWindow } from '@/lib/priority';
import { pinStats, pinVisible } from '@/lib/pins';
import ViewBeacon from '@/components/ViewBeacon';
import { eventTag, hashtagsFor, type TagContext } from '@/lib/hashtags';
import { composePost, shareUrl } from '@/lib/share';
import { q } from '@/lib/db';
import { latestStaff } from '@/lib/fieldStaff';
import { currentNotices, stopsToday } from '@/lib/orgNotice';
import OrgNoticeCard from '@/components/OrgNoticeCard';
import { noticeForeign } from '@/lib/noticeOptions';
import { hiddenCats } from '@/lib/hideCats';
import { areaWords, cityShort, stationArea } from '@/lib/areaWords';
import { currentClientId, MIN_VIEWS_TO_SHOW, myViewsInEvent, recordViewsFor, viewerOf } from '@/lib/contrib';
import { todayJST, weekendRange } from '@/lib/dates';


/** 公式のお知らせ。ライブ・試合のページでは1行に折りたたむ（中止・延期・変更は開いたまま・v25.5） */

/** 日本語版・外国語版のページの情報（タイトル・説明・言語の対応） */
export async function eventMetadata(slug: string, lang: Lang, d?: string | string[], n?: string | string[]): Promise<Metadata> {
  const e = await getEventBySlug(slug);
  if (!e) return {};
  // 訳がある言語どうしを hreflang で結ぶ（訳が無い言語のページは検索エンジンに出さない）
  // 訳のある言語と「いまの投稿があるか」を同時に読む
  const [has, latest] = await Promise.all([
    translatedLangs(e.id),
    lang === 'ja' && !isOver(e) && e.status !== 'canceled' ? latestSpotStatuses([e.id], 1).catch(() => ({} as Record<number, never[]>)) : Promise.resolve({} as Record<number, never[]>),
  ]);
  const languages = has.length ? Object.fromEntries([['ja', `/events/${e.slug}`], ...has.map((l) => [LANG_META[l].hreflang, `${lp(l)}/events/${e.slug}`])]) : undefined;
  if (lang !== 'ja') {
    const tr = await eventI18n(e.id, lang).catch(() => null);
    const tx = makeTx(lang);
    const name = tr?.name ?? e.name;
    const year = /20\d\d/.test(name) ? '' : ` ${e.start_date.slice(0, 4)}`;
    const title = tx('{name}{year}: parking, toilets & crowds now | EVENOW (unofficial)', { name, year });
    const place = `${tr?.city ?? prefName(e.prefecture, lang)}${tr?.venue_name ? `, ${tr.venue_name}` : ''}`;
    const description = tx('{d} · {place}. Live parking, shuttle and toilet status shared by visitors, plus official info and a venue map.', { d: fmtRangeL(e.start_date, e.end_date, lang), place });
    return {
      title: { absolute: title }, description,
      alternates: { canonical: `${lp(lang)}/events/${e.slug}`, languages },
      openGraph: { title, description, type: 'article', url: `${lp(lang)}/events/${e.slug}`, locale: LANG_META[lang].og, images: [e.image_url || { url: `/og/${e.slug}`, width: 1200, height: 630, alt: title }] },
      // 訳がまだ無い・終了・サンプル・非公開は検索エンジンに出さない
      robots: !tr || isOver(e) || e.is_sample || !e.published ? { index: false, follow: true } : undefined,
    };
  }
  if (isOver(e)) {
    const title = e.name;
    // 終了したイベント：一度きりのものは検索エンジンから外す。毎年開催のものは翌年に備えてURLの評価を残す
    // 毎年開催：「○○ 駐車場」で次回の前にも見つかるように、前回の駐車場・トイレの情報を残したページとして出す（2026-12）
    if (e.recurring && e.published && !e.is_sample) {
      const sp = await endedSpots(e).catch(() => []);
      const tp = sp.filter((s) => s.temp && s.slug === 'parking').length, tt = sp.filter((s) => s.temp && s.slug === 'toilet').length;
      const base = nameVariants(e.name)[0] ?? e.name;
      if (sp.length) return {
        title: `${base} 駐車場・トイレ（前回の情報）`,
        description: `${base}の駐車場・トイレ。前回（${fmtRange(e.start_date, e.end_date)}）の${[tp ? `臨時駐車場${tp}か所` : '', tt ? `仮設トイレ${tt}か所` : ''].filter(Boolean).join('・') || '周辺の駐車場・トイレ'}を参考に載せています。次回の日程が決まり次第、当日の混雑状況とあわせて更新します。`,
        alternates: { canonical: `/events/${e.slug}`, languages },
      };
    }
    return {
      title, description: `${e.name}（${fmtRange(e.start_date, e.end_date)}）は終了しました。`,
      alternates: { canonical: `/events/${e.slug}`, languages },
      robots: e.is_sample || !e.published || !e.recurring ? { index: false, follow: true } : undefined,
    };
  }
  // タイトルの末尾には「｜EVENOW【非公式】」が自動で付く（app/layout.tsx）
  // 載っている駐車場・トイレの数（タイトル・説明文に実際の数だけ入れる）
  const facts = (await cardFacts([e.id]).catch(() => null))?.get(e.id);
  const floorIn = isHallGenre(e) && !(e.hide_cats ?? '').includes('toilet') && (await q<{ x: number }>("SELECT 1 AS x FROM spots WHERE event_id = $1 AND source = 'venue' LIMIT 1", [e.id]).catch(() => [])).length > 0;
  const gate = queueFor(e) === 'gate';
  const hall = floorIn || (hallPage(e) && (hasGoods(e) || gate));
  const topics = hall ? { goods: goodsWord(e), gate, locker: !!lockersOf(e)?.places.length, only: !floorIn } : undefined; // 会場の中だけのページ（lib/hall.ts）
  const title = eventTitle(e, facts, topics);
  const description = eventDescription(e, facts, topics);
  // 現地の新しい投稿があるときは「いまの状況」入りの共有画像（URLを10分ごとに変えて、X・LINE の古い画像の使い回しを避ける）。無ければ写真か、名前入りの画像
  const fresh = (latest[e.id]?.length ?? 0) > 0;
  // ライブ・公演はいつも名前入りの絵（v33.4・v は前の絵の使い回しを避けるため。X・LINE に貼るリンクの &d=月日 が今日なら「明日開催！」「本日開催！」の札を付ける＝v33.6）
  const now = typeof n === 'string' && /^[0-9a-z]{5,7}$/.test(n) ? `&n=${n}` : ''; // X に現地の状況を出したときのリンク：その時刻の投稿入りの画像（v33.8）
  const ogImg = now && !(e.genre_slug !== 'sports' && hallPage(e)) ? { url: `/og/${e.slug}?v=b${now}`, width: 1200, height: 630, alt: title } : e.genre_slug !== 'sports' && hallPage(e) ? { url: `/og/${e.slug}?v=b${d === todayJST().slice(5).replace('-', '') ? `&day=${d}` : ''}${now}`, width: 1200, height: 630, alt: title } : fresh ? { url: `/og/${e.slug}?t=${Math.floor(Date.now() / 600_000)}`, width: 1200, height: 630, alt: title } : e.image_url;
  return {
    title, description,
    alternates: { canonical: `/events/${e.slug}`, languages },
    // イベント画像が無い場合は、イベント名・日付・会場入りの共有画像（app/og/[slug]）を使う
    openGraph: { title, description, type: 'article', url: `/events/${e.slug}`, images: [ogImg || { url: `/og/${e.slug}`, width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [ogImg || `/og/${e.slug}`] },
    // サンプル（架空）・非公開のイベントは検索エンジンに登録させない
    robots: e.is_sample || !e.published ? { index: false, follow: false } : undefined,
  };
}

/** Google のイベント検索向け構造化データ（schema.org/Event）。事実情報のみを出力し、不明な項目は出さない。 */
/** パンくずリスト（検索結果に「EVENOW › イベント名」と出るための構造化データ） */
function breadcrumbJsonLd(e: EventCard, url: string, venue?: { name: string; url: string } | null) {
  // 会場ページがあるときは「イベナウ！ › ○○の駐車場・トイレ（会場） › イベント」（2026-12）
  // 都道府県のページを間に入れる（サイトの中のリンクを増やす・2026-12）
  const items = [{ name: 'イベナウ！', item: `${siteUrl()}/` }, ...(PREFECTURES.includes(e.prefecture) ? [{ name: `${e.prefecture}のイベント`, item: `${siteUrl()}${areaPath(e.prefecture)}` }] : []), ...(venue ? [{ name: `${venue.name}の駐車場・トイレ`, item: venue.url }] : []), { name: e.name, item: url }];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })),
  };
}

function eventJsonLd(e: EventCard, url: string, o: { description: string; placeName: string; geo: boolean }) {
  const status = { canceled: 'https://schema.org/EventCancelled', postponed: 'https://schema.org/EventPostponed' }[e.status as string]
    ?? 'https://schema.org/EventScheduled';
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    '@id': `${url}#event`,
    name: e.name,
    // 名前の言い換え（回数・年・「大会」を外したもの）：一部の名前で調べた人・AI検索にも当たるように（2026-12）
    ...(nameVariants(e.name).length ? { alternateName: nameVariants(e.name) } : {}),
    startDate: e.start_date,
    endDate: e.end_date,
    eventStatus: status,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    description: e.summary || o.description,
    // 画像が無いときは、名前・日程入りの共有画像（Google のイベントの検索結果は画像があると出やすい）
    image: [e.image_url || `${siteUrl()}/og/${e.slug}`],
    url,
    location: {
      '@type': 'Place',
      name: o.placeName,
      address: { '@type': 'PostalAddress', addressRegion: e.prefecture, addressLocality: e.city, ...(e.address ? { streetAddress: e.address } : {}), addressCountry: 'JP' },
      ...(o.geo && (e.lat || e.lng) ? { geo: { '@type': 'GeoCoordinates', latitude: e.lat, longitude: e.lng } } : {}),
    },
    ...(e.organizer ? { organizer: { '@type': 'Organization', name: e.organizer, ...(e.official_url ? { url: e.official_url } : {}) } } : {}),
  };
}

const NONE = <span className="none">情報なし</span>;
const noneL = (lang: Lang) => <span className="none">{makeTx(lang)('No info')}</span>;
/** 開催概要の項目のアイコン（文字を減らして見やすく） */
const INFO_ICON: Record<string, string> = { time_text: '🕒', venue: '📍', access: '🚃', nearest_station: '🚉', ticket_info: '🎫', organizer: '🏢', official_url: '🔗' };
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
/** 上のカード（駐車場・シャトルバス・トイレ／交通規制は駐車場カード内）に出す項目は、開催概要の表には出さない（飲食エリアは扱わない） */
const CARD_FIELDS = ['parking_info', 'shuttle_info', 'traffic_info', 'toilet_info', 'food_info', 'crowd_info'];

function fieldValue(e: EventCard, key: string, lang: Lang = 'ja'): React.ReactNode {
  const none = lang !== 'ja' ? noneL(lang) : NONE;
  switch (key) {
    case 'venue':
      return e.venue_name || e.address ? <>{e.venue_name}{e.address && <><br /><span className="muted small">{e.address}</span></>}</> : none;

    case 'official_url':
      return e.official_url ? <a href={e.official_url} target="_blank" rel="noopener noreferrer">{lang !== 'ja' ? makeTx(lang)('Open official site ↗') : '公式サイトを開く ↗'}</a> : none;
    case 'extra_info':
      return null; // 個別の行として展開
    default: {
      const v = (e as unknown as Record<string, string>)[key];
      return v ? v : none; // 取得できない項目は推測で補わず「情報なし」
    }
  }
}

/** イベントページ（日本語版・英語版で共通）。英語版は AI で訳した中身（無ければ日本語のまま）と英語の画面の文字 */
export async function EventView({ slug, searchParams, lang }: { slug: string; searchParams: Promise<{ ref?: string }>; lang: Lang }) {
  const t = makeT(lang);
  const isEn = lang !== 'ja'; // 外国語版
  const tx = makeTx(lang);
  const prefix = lp(lang);
  const raw = await getEventBySlug(slug);
  // 英語版：訳した項目で置き換える（訳の無い項目は日本語のまま）
  const en: EventEn | null = isEn && raw ? await eventI18n(raw.id, lang).catch(() => null) : null;
  const e = raw && en ? ({ ...raw, ...Object.fromEntries(Object.entries(en).filter(([k, v]) => k !== 'spots' && typeof v === 'string' && v)) } as EventCard) : raw;
  if (!e) {
    // URLを変えたイベントの古いURL → いまのURLへ転送（?ref= などはそのまま引き継ぐ）
    const to = await redirectedSlug(slug);
    if (to) {
      const qs = new URLSearchParams(Object.entries(await searchParams).filter(([, v]) => typeof v === 'string') as [string, string][]).toString();
      permanentRedirect(`${prefix}/events/${to}${qs ? `?${qs}` : ''}`);
    }
  }
  if (!e || !e.published) notFound();
  // 終了したイベントは「終了しました」の案内だけ（マップ・投稿・混雑状況は見せない。データは管理画面に残る）
  if (isOver(raw!)) {
    if (isEn) return <div className="container" style={{ paddingTop: 16 }}><h1>{e.name}</h1><p>{tx('This event has ended ({d}).', { d: fmtRangeL(e.start_date, e.end_date, lang) })}</p></div>;
    return <EndedEvent e={e} />;
  }
  const cid = await currentClientId();
  // 閲覧数の記録（貢献実績用）は、ページを返したあとに書く（表示を待たせない・2026-12）
  const viewer = e.published ? await viewerOf().catch(() => null) : null; // Cookie・ヘッダーは先に読む（あとの処理の中では読めないため）
  if (viewer) after(() => recordViewsFor(e.id, viewer).catch(() => {}));
  // 読み取りはまとめて同時に（データベースとの往復を減らす）
  const hide = hiddenCats(raw?.hide_cats);
  const [genres, categoriesAll, allSpotsRaw, reports, shapes, pins, myViews, views, staffNow, notices] = await Promise.all([
    listGenres(), eventCategories(e.id, e.genre_id), eventSpots(e.id), recentReports(e.id, cid), eventShapes(e.id), pinStats(e.id).catch(() => ({})),
    // 前に投稿した人へ：その投稿が見られた回数（本人にだけ表示・実データのみ・少ないうちは出さない）
    cid && !e.is_sample ? myViewsInEvent(cid, e.id).catch(() => 0) : Promise.resolve(0),
    // このページを見た人の数（実データのみ。1人1日1回で数える。少ないうちは出さない）
    q<{ today: number; total: number }>(`SELECT
      COALESCE(SUM(visitors) FILTER (WHERE day = $2), 0)::int AS today, COALESCE(SUM(visitors), 0)::int AS total
    FROM event_views WHERE event_id = $1`, [e.id, todayJST()]).then((r) => r[0]).catch(() => undefined),
    // 公認ページの現地スタッフの入力（スタッフ用リンクを発行したイベントだけ）
    (raw?.staff_ver ?? 0) > 0 || (raw?.lead_ver ?? 0) > 0 ? latestStaff(e.id).catch(() => ({})) : Promise.resolve({}),
    // 主催者からのお知らせ（公認ページだけ・今日と明日の分）
    raw?.official && raw.lead_ver ? currentNotices(e.id).catch(() => []) : Promise.resolve([]),
  ]);
  // 主催者の要望で外した種類（トイレ・シャトルバス）は、地図・一覧・タブ・まとめに出さない（2026-12）
  const categories = categoriesAll.filter((c) => !hide.has(c.slug));
  const allSpots = allSpotsRaw.filter((s) => categories.some((c) => c.id === s.category_id));
  // いまの投稿がまだ無い開催中のページ：前回の開催の、いまと同じ時刻ごろの実際の投稿（毎年開催で同じURLのもの・日本語版のみ）
  const prev = lang === 'ja' && !reports.length && e.status === 'scheduled' && isOn(raw!)
    ? await prevEditionNow(e.id, e.start_date).catch(() => null) : null;
  // 来場者の報告（ピン）は「見つからない」が多いものを出さない
  // 同じ場所に重なった施設（臨時と常設など）は1つだけ。公式の臨時・仮設（前日の読み直しほど優先）＞ガイドマップ＞常設（投稿があるものは残す）
  const spots = dedupeSpots(allSpots.filter((s) => s.source !== 'user' || pinVisible((pins as Record<number, { yes: number; no: number; mine: number }>)[s.id])), new Set(reports.map((r) => r.spot_id)));
  const genre = genres.find((g) => g.id === e.genre_id)!;
  const nowMs = Date.now();
  // 共有リンク（?ref=x など）から来た訪問を記録（SNSからの流入の目安。個人情報は保存しない）
  const { ref } = await searchParams;
  if (ref && /^[a-z_]{1,20}$/.test(ref) && e.published) {
    const at = Date.now();
    after(() => q("INSERT INTO share_events (event_id, action, channel, context, created_at) VALUES ($1, 'visit', $2, $3, $4)",
      [e.id, ref, ref.endsWith('_live') ? 'live' : 'event', at]).catch(() => {}));
  }

  // ライブ・スポーツは「会場の中だけ」のページ（運営者の判断 2026-12-28・lib/hall.ts）。館内図を消している会場は、ふつうのページにもどる
  const floorOn = lang === 'ja' && !hide.has('toilet') && e.map_mode !== 'simple' && spots.some((s) => s.source === 'venue');
  const hallE = { name: raw!.name, venue_name: raw!.venue_name, prefecture: raw!.prefecture, genre_slug: genre.slug };
  const goodsOn = hasGoods(e), gWord = goodsWord(e), lineOnly = isSoccer({ name: raw!.name, genre_slug: genre.slug }); // サッカーは列だけ
  const queue = queueFor({ ...hallE, start_date: e.start_date, end_date: e.end_date }); // 入場の列・参拝の列（2026-12-28）
  const ongoing = isOn(raw!);
  const stopped = ongoing ? stopsToday(notices) : undefined; // 主催者が「今日は中止」「終了しました」を出している
  const goodsOnly = lang === 'ja' && !floorOn && (goodsOn || queue === 'gate') && !stopped && hallPage(hallE); // 館内図の無い会場（館内図がまだ入っていない新しいページも）はグッズの列だけ
  const hall = goodsOnly || (floorOn && isHallGenre(hallE));
  const lockers = floorOn && !e.is_sample ? lockersOf(hallE) : undefined;

  // SNS共有の文章（イベント名・日程・場所・URL・ハッシュタグ）
  const base = siteUrl();
  const today = showDay(raw!); // 年越しの公演は、0時をすぎても終わるまで前の日のまま
  const [wkStart, wkEnd] = weekendRange(today);
  const tagCtx: TagContext = e.start_date <= today && today <= e.end_date ? 'today'
    : e.start_date <= wkEnd && e.end_date >= wkStart ? 'weekend' : 'default';
  // ハッシュタグは日本語の名前から（日本の来場者と同じタグに集まるように）
  const tags = hashtagsFor({ ...raw!, genre_slug: genre.slug }, tagCtx);
  const fmt = (a: string, b: string) => (isEn ? fmtRangeL(a, b, lang) : fmtRange(a, b));
  const place = isEn ? `${e.city || prefName(raw!.prefecture, lang)}` : `${e.city || e.prefecture}`;
  // 上部の短い日程（日本語は「11/20〜12/25」。今年でなければ年も付ける）
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const thisYear = todayJST().slice(0, 4);
  const shortRange = isEn ? fmt(e.start_date, e.end_date)
    : `${e.start_date.slice(0, 4) !== thisYear ? `${e.start_date.slice(0, 4)}年 ` : ''}${md(e.start_date)}${e.end_date !== e.start_date ? `〜${md(e.end_date)}` : ''}`;
  const shareLines = isEn
    ? [e.name, `📅 ${fmt(e.start_date, e.end_date)}`, `📍 ${place}${lang === 'en' ? ', Japan' : ''}`, tx('Live parking & toilet status at the venue')]
    : [e.name, `📅 ${fmtRange(e.start_date, e.end_date)}`, `📍 ${e.prefecture}${e.city}`, hall ? `${[gWord || (queue === 'gate' && '入場の列'), lockers?.places.length && 'コインロッカー', !goodsOnly && 'トイレ'].filter(Boolean).join('・')}の「今」を、参加者どうしで知らせ合うサイト` : 'トイレ・駐車場の混み具合を、参加者どうしで知らせ合うサイト'];
  const eventPath = `${prefix}/events/${e.slug}`;
  const liveTags = hashtagsFor({ ...raw!, genre_slug: genre.slug }, 'live');
  const talkTag = eventTag(raw!); // X で会話するときのイベント名のタグ
  const postable = e.status === 'scheduled' && ongoing && !stopped;
  // グッズ売り場の列：中止・延期・主催者が「今日は中止・終了」を出しているときは出さない
  const goods = lang === 'ja' && !e.is_sample && e.published && e.status === 'scheduled' && !stopped && (goodsOn || lockers || queue) ? (ongoing ? await recentGoods(e.id).catch(() => []) : []) : null;
  // 帰りの混雑（終わるころだけ・ライブと試合と展示場の催し・lib/homeward.ts）
  const rest = ongoing ? restDay(raw!) : null; // 期間の途中の休演日
  const homeWin = ongoing && goods ? homeWindows(raw!, undefined, true) : [], homeOn = postable && homeWin.length > 0;
  // 帰りの時間帯の前：駅名と出口の名前だけ先に見せる（運営者の依頼 2026-12-31）。その日の時間帯が終わったあとは出さない
  const homeDay = !ongoing ? e.start_date : rest ? rest.next : today, homeSoon = hall && !!goods && !homeOn && (untimed(raw!, homeDay) || homeWindowsOf(raw!, homeDay).some(([, b]) => b > nowMs));
  // ライブ・試合のページの段階（入場前 → 公演中 → 帰り・v25.5）
  const phase: PhaseInfo = { on: postable && !rest, gate: ongoing ? gateWindows(raw!, today) : [], home: homeOn ? homeWin : [], over: ongoing && !rest ? Math.max(0, ...homeWindowsOf(raw!, today).map(([, b]) => b)) : 0, free: ongoing && !rest && untimed(raw!, today) };
  // 公式のお知らせ：ライブ・試合のページでは下の行に。中止・延期・変更だけは写真のすぐ下（運営者の相談 2026-12-31）
  const hasNotice = !isEn && !!e.notice?.trim(), noticeTop = hasNotice && (!hall || /中止|延期|変更/.test(e.notice!));
  const noticeLabel = <>公式のお知らせ{e.notice_at ? `（${new Date(Number(e.notice_at) + 9 * 3600_000).toISOString().slice(5, 10).replace('-', '/').replace(/^0/, '')} 確認）` : ''}</>, noticeN = hasNotice ? noticeItems(e.notice!).length + (e.crowd_info?.trim() ? 1 : 0) : 0;
  // 参拝の混みやすい時間（初詣・十日えびすなど・v29.1）。公式の混みやすい時間もこのカードにまとめる
  const prayOn = lang === 'ja' && queue === 'pray' && e.status === 'scheduled' && !stopped, prayT = prayOn ? prayTime({ ...hallE, start_date: e.start_date, end_date: e.end_date, crowd_info: e.crowd_info }, today) : null;
  const prayDays = prayOn && ongoing ? await prayHours(e.id).catch(() => []) : [], prayCard = prayT || prayDays.length ? <PrayTimeCard t={prayT} days={prayDays} /> : null;
  const noticeBody = hasNotice && <>
          {noticeItems(e.notice!).slice(0, -1).map((x) => <span key={x}>・{x}</span>)}
          <span>{noticeItems(e.notice!).length > 1 ? '・' : ''}{noticeItems(e.notice!).at(-1)}{(e.notice_src || e.official_url) && <> <a href={e.notice_src || e.official_url} target="_blank" rel="noopener noreferrer">公式で見る ↗</a></>}</span>
          {/* 混みやすい時間も同じ枠に（公式の案内は1つに・運営者の依頼 2026-12-29） */}
          {!prayCard && e.crowd_info?.trim() && <span className="on-crowd"><b>⏰ 混みやすい時間</b>{e.crowd_info}</span>}
  </>;
  // 写真の上の見出し：載っているものだけを、段階ごとに（グッズ・入場の列・トイレが無いページでは、その言葉を出さない）
  const colsOf = (...w: (string | false | undefined)[]) => { const x = w.filter(Boolean); return x.length ? `${x.join('と')}の列` : 'イベント'; };
  const seat = lang === 'ja' && !e.is_sample ? seatLink(hallE) : undefined;
  const items = lineOnly ? [] : goodsItems(e.goods_items);
  const toiletOk = !goodsOnly && !hide.has('toilet') && spots.some((s) => categories.find((c) => c.id === s.category_id)?.slug === 'toilet'); // グッズを投稿した人に、トイレの列もお願いする
  const past = goods && goodsOn && !lineOnly ? await pastGoods({ id: e.id, name: raw!.name, start_date: e.start_date }).catch(() => null) : null; // 前回の公演の売り切れ
  // 終わる時間（ライブ・試合で、始まる時刻が分かる日だけ・lib/showEnd.ts）
  const endShows = hall && goods ? showsOf(raw!, homeDay) : [], endPast = endShows.length ? await pastEnds({ id: e.id, name: raw!.name }, homeDay).catch(() => null) : null;
  const heroWords = { gate: colsOf(queue === 'gate' && '入場', goodsOn && 'グッズ'), show: colsOf(!goodsOnly && 'トイレ', goodsOn && 'グッズ'), home: endShows.length ? `終わった時間と${hall && homeShops(raw!).some((s) => s.startsWith('q:st:')) ? '駅' : '出口'}の混雑` : `${hall && homeShops(raw!).some((s) => s.startsWith('q:st:')) ? '駅と出口' : '会場の出口'}の混雑` };
  const blocked = isEn
    ? (e.status === 'canceled' ? tx('This event is canceled.') : e.status === 'postponed' ? tx('This event is postponed.') : !ongoing ? tx('Reports open during the event ({d})', { d: fmt(e.start_date, e.end_date) }) : stopped ? noticeForeign(stopped, today, lang).title : '')
    : e.status === 'canceled' ? 'このイベントは中止のため、投稿を受け付けていません。'
    : e.status === 'postponed' ? 'このイベントは延期のため、投稿を受け付けていません。'
    : !ongoing ? `投稿の受付は開催中（${fmtRange(e.start_date, e.end_date)}）だけです`
    : stopped ? `主催者から「${stopped.state === 'cancel' ? '今日は中止' : '今日は終了'}」のお知らせが出ているため、投稿を受け付けていません。` : '';

  // 駐車場・シャトルバス・交通・トイレ・飲食は「来場の情報」の見出しで出すので、開催概要の表からは外す
  const fieldKeys = (genre.info_fields || INFO_FIELDS.map((f) => f.key).join(',')).split(',').map((s) => s.trim())
    .filter((k) => k && !CARD_FIELDS.includes(k));
  const extras = e.extra_info.split('\n').map((l) => l.split(/[:：]/)).filter((p) => p.length >= 2 && p[0].trim())
    .map(([k, ...v]) => [k.trim(), v.join(':').trim()] as const);

  // 上部：テーマ写真（イベント名・ジャンルから自動）。時間は短いときだけ上に出し、細かい注意は開催概要へ
  const theme = themeFor({ name: raw!.name, genre_slug: genre.slug, slug: raw!.slug });
  const firstTime = (e.time_text || '').split(/[（(]/)[0].trim();
  const shortTime = firstTime.length <= 16 ? firstTime : '';

  // 「概要」タブの中身（開催概要）
  const outer = spots.filter((s) => !floorInside(s)); // まとめ・よくある質問には、館内図だけのトイレを入れない
  const summary = hall ? null : crowdSummary(e, outer, categories);
  const shuttleCat = categories.find((c) => c.slug === 'shuttle');
  const hasShuttle = !hide.has('shuttle') && !!e.shuttle_info?.trim() || (!!shuttleCat && spots.some((s) => s.category_id === shuttleCat.id && s.source !== 'user'));
  // 会場ページがある会場か（常設の施設が3件以上）
  // 会場の位置の確かさ（運営者の判断・2026-12）：
  //  sure＝会場の範囲（公園などの外形）があり、会場名が1か所の名前 ／ vague＝場所を並べた会場名・範囲が無く住所や会場名から推した位置 ／ none＝会場名も住所も無い（市町村の位置だけ）
  const venueLevel: 'sure' | 'vague' | 'none' = shapes.some((sh) => sh.style === 'venue') && goodVenueName(raw?.venue_name ?? '') ? 'sure'
    : (raw?.venue_name || raw?.address) && raw?.loc_src !== 'none' && (e.lat || e.lng) ? 'vague' : 'none';
  const venueOk = !isEn && !hall && goodVenueName(raw?.venue_name ?? '') && spots.filter((s) => s.source === 'osm' && !s.generic).length >= MIN_VENUE_SPOTS;
  // 年末年始の特集に載るイベントか（12/20〜1/10 に重なり、30日を超える長いものではない＝lib/areas.ts の newYearEvents と同じ）
  const inNewYear = (() => { const [a, b] = yearEndWindow(todayJST()); return e.start_date <= b && e.end_date >= a && spanDays(e.start_date, e.end_date) <= 31; })();
  // 検索エンジン・AI検索向け（2026-12）：よくある質問（日本語版・載っているデータだけ）と構造化データ
  const pageUrl = `${siteUrl()}${eventPath}`;
  // 開催エリアの言葉（名前の頭の地名・近くの駅・市区町村）。「大曲 臨時駐車場」のように地名で調べた人にも当たるように（運営者の依頼 2026-12）
  const areas = isEn ? [] : areaWords(e, stationArea(spots, venueLevel !== 'none' && (e.lat || e.lng) ? [e.lat, e.lng] : null));
  const areaLabel = areas[0] ? (areas[0] === cityShort(e.city) ? e.city : `${areas[0]}${e.city && !areas[0].includes(cityShort(e.city)) ? `（${e.city}）` : ''}`) : '';
  const faq = !isEn && !e.is_sample ? (hall ? hallFaq(e, { ends: endShows, past: endPast, sports: genre.slug === 'sports', goods: goodsOn, lockers, toilets: spots.filter((s) => s.source === 'venue').length }) : eventFaq(e, outer, categories, summary, hide, areaLabel)) : [];
  if (faq.length && queue) faq.push(queue === 'pray' ? { q: `${e.name}の参拝・お守りの列や、屋台の混雑はわかりますか？`, a: '開催日に、来場者が投稿した参拝・お守りの列（すぐ参拝できる／すぐ買える・少し並ぶ・長い列）と屋台の混雑（空いている・混んでいる・かなり混雑）を、このページで確認できます。投稿がまだ無いときは出ません。' } : { q: `${e.name}の${QUEUES[queue].title}・待ち具合はわかりますか？`, a: `開催日に、来場者が投稿した${QUEUES[queue].title}（${QUEUES[queue].none}・少し並ぶ・長い列）を、このページで確認できます。投稿がまだ無いときは出ません。` });
  const placeName = goodVenueName(e.venue_name) ? e.venue_name : `${e.prefecture}${e.city}`;
  const ldDesc = hall ? `${e.name}（${fmtRange(e.start_date, e.end_date)}・${e.venue_name}）の${[gWord || (queue === 'gate' && '入場の列'), lockers?.places.length && 'コインロッカーの場所と空き', !goodsOnly && '館内のトイレ'].filter(Boolean).join('、')}がわかる、来場者の投稿のページ。` : `${e.name}（${fmtRange(e.start_date, e.end_date)}・${e.prefecture}${e.city}）の駐車場・トイレ${hasShuttle ? '・シャトルバス' : ''}の場所と、来場者が投稿する当日の混雑状況。`;
  const ld = e.is_sample ? [] : [
    eventJsonLd(e, pageUrl, { description: ldDesc, placeName, geo: venueLevel !== 'none' }),
    breadcrumbJsonLd(e, pageUrl, venueOk ? { name: raw!.venue_name, url: `${siteUrl()}${venuePath(raw!.prefecture, raw!.venue_name)}` } : null),
    ...(isEn ? [] : [webPageJsonLd({ url: pageUrl, name: hall ? `${e.name}の${goodsOnly ? gWord || '入場の列' : `${gWord ? 'グッズ' : '入場の列'}・コインロッカー・トイレの混雑状況`}` : `${e.name}の駐車場・トイレ・混雑状況`, description: ldDesc, modified: Number(raw?.updated_at ?? 0), about: `${pageUrl}#event` })]),
    ...(faq.length ? [faqJsonLd(faq, pageUrl)] : []),
    ...(hall ? [] : (() => { const f = facilitiesJsonLd(e.name, pageUrl, outer, categories, venueLevel !== 'none' && (e.lat || e.lng) ? [e.lat, e.lng] : null); return f ? [f] : []; })()),
  ];
  const overview = (
    <>
        {e.summary && <p style={{ marginTop: 0, whiteSpace: 'pre-wrap' }}>{e.summary}</p>}
        {(() => {
          // 情報のある項目だけをアイコン付きで出し、確認できない項目は1行にまとめる（推測で埋めない）
          const rows: { key: string; icon: string; label: string; value: React.ReactNode }[] = [];
          const missing: string[] = [];
          for (const key of fieldKeys) {
            const def = INFO_FIELDS.find((f) => f.key === key);
            if (!def) continue;
            if (key === 'extra_info') {
              for (const [k, v] of extras) if (v) rows.push({ key: `x-${k}`, icon: '📝', label: k, value: v }); else missing.push(k);
              continue;
            }
            const has = key === 'venue' ? !!(e.venue_name || e.address) : !!(e as unknown as Record<string, string>)[key];
            if (has) rows.push({ key, icon: INFO_ICON[key] ?? '・', label: t(def.label), value: fieldValue(e, key, lang) });
            else missing.push(t(def.label));
          }
          // 呼び名（回数・年・「大会」を外した名前）を見える形で（運営者の依頼 2026-12：「名前の一部＋駐車場」の Google 検索にも当たるように・日本語版のみ）
          const aka = lang === 'ja' ? nameVariants(e.name) : [];
          if (aka.length) rows.push({ key: 'aka', icon: '🔖', label: '呼び名', value: aka.join('、') });
          // 「開催予定」（通常）の行は出さない（運営者の依頼 2026-12）。中止・延期のときだけ知らせる
          if (e.status !== 'scheduled') rows.push({ key: 'status', icon: '⚠️', label: t('開催状況'), value: <>{t(e.status === 'canceled' ? '中止' : e.status === 'postponed' ? '延期' : '開催予定')}{e.status_note && `（${e.status_note}）`}</> });
          return (
            <>
              <ul className="info-icons">
                {rows.map((r) => (
                  <li key={r.key}><span className="ii-icon" aria-hidden="true">{r.icon}</span><span className="ii-label">{r.label}</span><span className="ii-val">{r.value}</span></li>
                ))}
              </ul>
              {missing.length > 0 && <p className="muted small one-line" title={missing.join(isEn ? ', ' : '・')}>{t('未確認：')}{missing.join(isEn ? ', ' : '・')}</p>}
              {venueOk && <p className="small" style={{ margin: '4px 0 0' }}><Link href={venuePath(raw!.prefecture, raw!.venue_name)}>📍 {raw!.venue_name}の駐車場・トイレ</Link></p>}
            </>
          );
        })()}
        <p className="muted small one-line">
          {t('情報元：')}{e.source_url ? <a href={e.source_url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>{hostOf(e.source_url)}</a> : (e.is_sample ? 'サンプルデータ' : '情報なし')}
          {e.source_checked_at && (isEn ? ` (${tx('checked')} ${e.source_checked_at.slice(5).replace('-', '/')})` : `（${e.source_checked_at.slice(5).replace('-', '/')} 確認）`)}
          {isEn && <><br />{tx('Event information is machine-translated from Japanese.')}</>}
        </p>
    </>
  );

  const wantCard = lang === 'ja' && !e.is_sample && !!e.published && <WantBlock row={hall} eventId={e.id} options={wantsFor({ name: e.name, big: isBigVenue(e.venue_name), sports: genre.slug === 'sports', live: isHallGenre(hallE) }).filter((w) => !(goods && goodsOn && w === 'goods') && !(goods && lockers && w === 'locker') && !(w === 'seat' && seat) && !(goods && w === queue) && !(homeWin.length && ['home', 'station', 'exit'].includes(w)))} />;
  const shareCard = !e.is_sample && !!e.published && (
        <ShareBlock eventId={e.id} tag={talkTag} url={shareUrl(base, eventPath, 'copy')}
          xText={composePost(shareLines, shareUrl(base, eventPath, 'x'), tags)}
          lineText={composePost(shareLines, shareUrl(base, eventPath, 'line'), tags, 1000)} lang={lang} />
  );
  const organizer = <OrganizerCard url={`${base}/events/${e.slug}`} name={e.name} slug={e.slug} official={!!raw?.official} />;

  // 下の1行ずつのカード（ライブ・試合のページでは LivePage の「くわしく」の中・v32.9）
  const share = { event: e.name, base, path: eventPath, tags: goodsTags(e), scale: scaleOf(e) };
  const lockerCard = goods && !!lockers?.places.length && <LockerCard eventId={e.id} floor={lockers.floor} places={lockers.places} info={lockers.info} src={lockers.src} share={share} initial={goods} serverNow={nowMs} open={postable} />;
  // 下の一覧の「コインロッカー」「グッズ売り場の場所」（運営者の依頼 2027-01-01・v33.2）
  const lk = lockers ?? (hall ? lockersOf(hallE) : undefined); // 館内図がまだ入っていない新しいページでも、公式で分かる場所は出す
  const places = hall && lang === 'ja' && !e.is_sample, goodsPlaces = goodsOn ? goodsShops(e.goods_shops).filter((s) => !isPickup(s) && !/^当日/.test(s) && !(e.venue_name ?? '').includes(s) && !/アプリ|\bApp\b|通販|オンライン/i.test(s) && !/^(物販|グッズ)(特設)?(ブース|売り?場|会場|コーナー|販売所?)$/.test(s)) : [];
  // ライブ・試合のページは「会場の情報」と「そのほか」の2枚に分ける（運営者の依頼 2027-01-01・v33.3）
  const infoRows = (<>
        {/* ライブ・試合のページ：下の情報はここに1行ずつ（v25.5） */}
        {hasNotice && !noticeTop && <details className="mc-row"><summary><span className="mc-ic" style={{ background: '#fff1e6' }} aria-hidden><Ico n="notice" /></span><span className="mc-tx"><h2>公式のお知らせ</h2><small>{noticeN}件{e.notice_at ? `・${new Date(Number(e.notice_at) + 9 * 3600_000).toISOString().slice(5, 10).replace('-', '/').replace(/^0/, '')} 確認` : ''}</small></span><span className="mc-go" aria-hidden data-open="開く ▾" data-close="閉じる ▴" /></summary><div className="mc-body"><div className="official-notice">{noticeBody}</div></div></details>}
        {places && <LockerRow venue={e.venue_name ?? ''} pref={e.prefecture} count={lk?.places.length ?? 0} none={lk ? !lk.places.length : /ロッカーは(ありません|無い|なし)/.test(e.notice ?? '')} note={lk?.info} src={lk?.src ?? e.notice_src} stations={stationsOf(e.venue_name)}>
          {lockerCard || (lk && <><ul>{lk.places.map((p) => <li key={p.k}>{p.name}{p.note && <small>{p.note}</small>}</li>)}</ul><p className="pl-n">{lk.info}。<a href={lk.src} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a></p></>)}
        </LockerRow>}
        {places && <GoodsPlaceRow shops={goodsPlaces} time={(e.goods_note ?? '').trim()} src={[e.goods_src, e.goods_items_src].find((u) => /^https?:\/\/[^/]+\/./.test(u ?? '') && u !== e.official_url)} />}
        {hall && seat && <a className="mc-row mc-a" href={seat.url} target="_blank" rel="noopener noreferrer"><span className="mc-ic" style={{ background: '#e6f6f4' }} aria-hidden><Ico n="stage" /></span><span className="mc-tx"><b>席からの見え方（3D）</b><small>ファンが作った非公式サイト</small></span><span className="mc-go" aria-hidden>↗</span></a>}
        <details className="mc-row" id="info" style={{ scrollMarginTop: 70 }}>
          <summary>
            <span className="mc-ic" style={{ background: '#fde7ee' }} aria-hidden><Ico n="info" /></span>
            <span className="mc-tx"><h2>{t('開催概要')}</h2>{!hall && <small>{isEn ? tx('Dates, venue, access and source') : '日時・会場・アクセス・情報元'}</small>}</span>
            <span className="mc-go" aria-hidden data-open={isEn ? '▾' : '開く ▾'} data-close={isEn ? '▴' : '閉じる ▴'} />
          </summary>
          <div className="mc-body info-card" data-nosnippet="">{overview}</div>
        </details>
  </>);
  const otherRows = (<>
        {/* 駐車場・トイレのまとめ（日本語版だけ。載っているデータだけで作る文章＝「イベント名＋駐車場／トイレ」で調べた人への答え） */}
        {!isEn && (summary || faq.length > 0) && (
          <details className="mc-row">
            <summary>
              <span className="mc-ic" style={{ background: '#e8eefe' }} aria-hidden><Ico n={hall ? 'faq' : 'parking'} /></span>
              <span className="mc-tx"><h2>{hall ? 'よくある質問' : hide.has('toilet') ? '駐車場のまとめ' : '駐車場・トイレのまとめ'}</h2>{!hall && <small>{faq.length > 0 ? 'よくある質問も' : '載っている情報から'}</small>}</span>
              <span className="mc-go" aria-hidden data-open="開く ▾" data-close="閉じる ▴" />
            </summary>
            <div className="mc-body crowd-summary">
              <h3 className="cs-name">{e.name}{hall ? '' : hide.has('toilet') ? 'の駐車場' : 'の駐車場・トイレ'}</h3>
              {summary && summary.parking.length > 0 && <><h3><Ico n="parking" /> 駐車場</h3>{summary.parking.map((x) => <p key={x}>{x}</p>)}</>}
              {summary && summary.toilet.length > 0 && <><h3><Ico n="toilet" /> トイレ</h3>{summary.toilet.map((x) => <p key={x}>{x}</p>)}</>}
              {/* よくある質問（載っているデータだけ・構造化データ FAQPage と同じ中身・2026-12） */}
              {faq.length > 0 && (
                <section className="faq" id="faq">
                  <h3><Ico n="faq" /> よくある質問</h3>
                  <dl>{faq.map((f) => <div key={f.q}><dt>Q. {f.q}</dt><dd>A. {f.a}</dd></div>)}</dl>
                </section>
              )}
              {!hall && <p className="muted small">地図の施設は OpenStreetMap・公式の案内などからの情報で、イベント当日に使えるとは限りません。いまの混み具合は、上の地図と一覧で来場者の投稿を確認してください。</p>}
              {venueOk && <p><Link className="home-more" href={venuePath(raw!.prefecture, raw!.venue_name)}>{raw!.venue_name}の駐車場・トイレ→</Link></p>}
            </div>
          </details>
        )}
        {hall && shareCard && <details className="mc-row"><summary><span className="mc-ic" style={{ background: '#e8eefe' }} aria-hidden><Ico n="share" /></span><span className="mc-tx"><h2>みんなに伝える</h2></span><span className="mc-go" aria-hidden data-open="開く ▾" data-close="閉じる ▴" /></summary><div className="mc-body mc-share">{shareCard}</div></details>}
        {hall && wantCard}
  </>);
  const split = hall && !isEn; // ライブ・試合は2枚に分ける。「会場の情報」は「くわしく」の上にいつも出す（運営者の依頼 2027-01-02）
  const venueCard = split ? <><p className="mc-hd">会場の情報</p><div className="more-card">{infoRows}</div></> : null;
  const moreCard = split ? <><p className="mc-hd">そのほか</p><div className="more-card">{otherRows}</div></> : <div className="more-card">{infoRows}{otherRows}</div>;
  return (
    <div className="container event-page">
      {e.published ? <ViewBeacon eventId={e.id} /> : null}
      {ld.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(ld) }} />}
      {/* いまの混雑（最終更新）の行は、ヘッダーのすぐ下（いちばん上）に出す。中身は EventLive が作って、ここへ送る */}
      <div id="now-slot" className="now-slot" />
      {/* 画面のいちばん上で下に引っぱって離すと読み直す（運営者の依頼 2026-12：アプリの中のブラウザでは引っぱって更新できないことがあるため） */}
      <PullRefresh reload />
      {e.is_sample ? (
        <div className="banner sample"><span className="banner-label">サンプル</span><span>これは動作確認用の<strong>サンプルデータ</strong>です。実在のイベントではありません。</span></div>
      ) : null}
      {e.status === 'canceled' && <div className="banner canceled"><span className="banner-label">中止</span><span><strong>開催中止</strong>　{e.status_note}</span></div>}
      {e.status === 'postponed' && <div className="banner postponed"><span className="banner-label">延期</span><span><strong>延期</strong>　{e.status_note}</span></div>}

      <div className="event-head hero-b">
        {/* 上部（案B）：写真の上に、開催状況・イベント名・日程と場所の1行を重ねる。時間・会場の詳しい名前は開催概要へ */}
        {/* いちばん上：このページで何が分かるか（案A2・運営者の判断 2026-11）。検索から来た人が一瞬で「何のサービスか」「何のイベントか」を分かるように */}
        <div className="hero-band">
          {/* 日本語は2行（案②・運営者の判断 2026-12）：小さく「みんなの投稿で」、大きく「イベントの『今』がわかる」（「今」は黄色の札）。外国語は訳があるので今までの見出し */}
          {lang === 'ja'
            // 見出しではなく飾りの一文（見出しはイベント名の h1 から始める・SEOの見直し 2026-12）
            ? hall ? <HallHero words={heroWords} good={/相撲/.test(e.name) ? '一日' : genre.slug === 'sports' ? '試合' : /舞台|ミュージカル|歌劇|劇団/.test(e.name) ? '公演' : 'Live'} initial={phaseAt(nowMs, phase)} />
            : <p className="hb-h hb-two"><span className="hb-1">みんなの投稿で</span><span className="hb-2">イベントの「<span className="hb-ima">今</span>」がわかる</span></p>
            : <p className="hb-h">{t(hasShuttle ? '駐車場・バス・トイレの「今」がわかる' : '駐車場・トイレの「今」がわかる')}</p>}
        </div>
        <div className="hero-media">
          {/* お気に入り（この端末だけ・写真の右上） */}
          {/* 見た人の数（写真の右上・ハートの左。実データのみ・少ないうちは出さない） */}
          {!isEn && !e.is_sample && views && views.total >= MIN_VIEWS_TO_SHOW && (
            <span className="views-chip" title={`${views.today > 0 ? `今日${views.today.toLocaleString()}人・` : ''}これまでのべ${views.total.toLocaleString()}人が見ました`}
              aria-label={`${views.today > 0 ? `今日${views.today.toLocaleString()}人・` : ''}これまでのべ${views.total.toLocaleString()}人が見ました`}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
              {views.total.toLocaleString()}
            </span>
          )}
          {/* 写真の左上に「非公式」だけを小さく（独自掲載の札は出さない・運営者の依頼 2026-12） */}
          {/* 公認ページ（主催者の申請・2026-12）は「✓ 公認」に変える */}
          {lang === 'ja' && (raw?.official ? <span className="official-corner">✓ 公認</span> : <span className="nonofficial-corner">非公式</span>)}
          {!e.is_sample && <FavButton lang={lang} ev={{ slug: e.slug, name: e.name, start: e.start_date, end: e.end_date, place: `${fmt(e.start_date, e.end_date)}・${place}` }} />}
          {/* サムネイル：利用許諾済みの写真があればそれ、無ければテーマ写真・会場の地図・ジャンルの色（公式サイトの画像は転載しない） */}
          {e.image_url ? (
            <figure className="event-thumb theme-thumb venue-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.image_url} alt={isEn ? '' : `${e.venue_name || e.name}の写真`} fetchPriority="high" />
            </figure>
          ) : theme ? (
            <ThemeThumb theme={theme} mapLink={false} lang={lang} />
          ) : e.map_mode === 'geo' && (e.lat || e.lng) ? (
            <MapThumb center={[e.lat, e.lng]} spots={spots} categories={categories} genre={genre} hideGenre />
          ) : (
            <div className="event-thumb" style={{ background: genre.color }} aria-hidden>
              <span className="thumb-dot a" /><span className="thumb-dot b" />
              <span className="thumb-icon"><KindIcon kind="genre" slug={genre.slug} emoji={genre.icon} size={64} strokeWidth={2} /></span>
            </div>
          )}
          <div className="hero-ov">
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{hall && lang === 'ja' && phase.on ? <LiveBadge initial={phaseAt(nowMs, phase)} free={phase.free} /> : <StatusBadges e={e} lang={lang} />}</div>
            <h1>{e.name}{lang === 'ja' && raw?.official ? <span className="official-chip">公認</span> : null}</h1>
            {isEn && en?.name && <div className="hero-ja" lang="ja">{raw!.name}</div>}
            <div className="hero-meta one-line">📅 {shortRange}{place ? ` ・ 📍 ${place}` : ''}</div>
          </div>
        </div>
      </div>

      {/* 主催者からのお知らせ（公認ページ・責任者用リンクから・2026-12）：写真のすぐ下・自動で更新 */}
      {raw?.official && raw.lead_ver ? <OrgNoticeCard initial={notices} serverNow={nowMs} lang={lang} /> : null}

      {/* 公式の大事なお知らせ（中止・変更・駐車場の閉鎖など・運営者の依頼 2026-12）：公式サイトを読んだときの短いまとめと確認した日・公式へのリンク。日本語版のみ */}
      {noticeTop && <p className="official-notice"><span className="on-label"><Ico n="notice" /> {noticeLabel}</span>{noticeBody}</p>}
      {!isEn && myViews >= MIN_VIEWS_TO_SHOW && (
        <a className="my-views" href="/me">
          <span aria-hidden="true">🙌</span>
          <span>このイベントでのあなたの投稿が、これまで<strong>のべ{myViews.toLocaleString()}人</strong>が見ました。ありがとうございます！<small>（あなたにだけ表示）</small></span>
        </a>
      )}
      {/* お知らせが無いときだけ、混みやすい時間を独立した枠で（公式の案内だけ・推測しない・日本語版のみ） */}
      {prayCard}
      {!isEn && !prayCard && !e.notice?.trim() && e.crowd_info?.trim() && (
        <p className="crowd-official"><span className="co-label">⏰ 混みやすい時間（公式の案内）</span><span>{e.crowd_info}</span></p>
      )}
      {prev && (
        <section className="prev-edition" aria-label="前回の開催の投稿">
          <p className="pe-head">📅 前回（{Number(prev.day.slice(5, 7))}月{Number(prev.day.slice(8, 10))}日）の{prev.hour}時ごろの投稿</p>
          <ul>
            {prev.items.map((it) => (
              <li key={it.name + it.spotId}><span className="pe-name">{it.name}</span><span className="pe-pill" style={{ background: levelColor(it.level) }}>{it.label}</span><span className="pe-n">{it.n}件</span></li>
            ))}
          </ul>
          <p className="pe-note">前回の開催のときの投稿です。いまの状況ではありません。</p>
        </section>
      )}
      {/* 検索エンジン向けの見出し（画面には出さない。すぐ下の「いまの混雑」が同じ役目） */}
      {/* グッズ売り場の列（ライブ・フェス・展示場の催しだけ・運営者の判断 2026-12-28・日本語版のみ・地図には出さない） */}
      {/* 始まる前は入場の列、始まったらグッズが先・ライブとスポーツはそのあとにトイレ → コインロッカー（公式で場所が分かるものだけ）（運営者の依頼 2026-12-28）。前の日までと参拝の列は、グッズが先のまま */}
      {(() => {
        const gateCard = goods && queue === 'pray' ? <PrayQueues eventId={e.id} initial={goods} serverNow={nowMs} open={postable && !rest} share={share} /> : goods && queue && <QueueCard kind={queue} eventId={e.id} initial={goods} serverNow={nowMs} open={postable && !rest} share={share} ask={hall} />;
        const goodsCard = goods && goodsOn && <GoodsCard ask={hall} lineOnly={lineOnly} endFrom={ongoing ? goodsEndFrom({ ...e, genre_slug: genre.slug }, today) : 0} past={past} eventId={e.id} items={items} toilet={toiletOk} pickOnly={!!e.goods_pick} tip={Number(e.goods_tip ?? 0)} itemsLink={[e.goods_items_src, e.goods_src].find((u) => /^https?:/.test(u ?? '')) ?? ''} shops={goodsShops(e.goods_shops)} note={e.goods_note ?? ''} share={share} initial={goods} serverNow={nowMs} open={postable} link={[e.goods_src, e.goods_items_src].find((u) => /^https?:\/\/[^/]+\/./.test(u ?? '') && u !== e.official_url) ?? ''} />;
        const homeCard = (homeOn || homeSoon) && <HomeCard cards={hall} ahead={hall} eventId={e.id} floor={floorOf(raw!)?.key ?? ''} shops={homeShops(raw!)} windows={homeWin} initial={goods!} serverNow={nowMs} share={share} />;
        const main = <EventLive hall={hall} goodsOnly={goodsOnly} eventId={e.id} eventSlug={e.slug} eventName={e.name} canvas={{ w: e.map_w, h: e.map_h }} geo={e.map_mode === 'geo'} simple={e.map_mode === 'simple'} center={e.lat || e.lng ? [e.lat, e.lng] : undefined} venueLevel={venueLevel} venuePrev={raw?.loc_src === 'prev'} venueName={goodVenueName(e.venue_name) && e.venue_name.length <= 20 ? e.venue_name : undefined} areaName={areas[0] ? (areas[0] === cityShort(e.city) ? e.city : areas[0]) : undefined} categories={categories} spots={spots} shapes={shapes}
        initialReports={reports} serverNow={nowMs} postable={postable} soon={e.status === 'scheduled' && !ongoing} stopped={!!stopped} postBlockedReason={blocked}
        official={{ parking: e.parking_info, shuttle: hide.has('shuttle') ? '' : e.shuttle_info, traffic: e.traffic_info, toilet: hide.has('toilet') ? '' : e.toilet_info, food: e.food_info }} hide={[...hide]}
        share={!e.is_sample && e.published ? { eventName: e.name, base, path: eventPath, tags: liveTags } : undefined}
        pins={pins} lang={lang} spotNames={en?.spots} staff={staffNow} officialUrl={e.official_url} officialX={e.official_x ?? ''} area={`${e.prefecture}${e.city ?? ''}`} />;
        // ライブ・試合のページ：いま使うものだけ大きく（v25.5）
        if (hall) {
          // その日の開場（公演ごと）・グッズ販売の時刻は、公式の文に書かれているものだけ
          const at = (m: number) => Date.parse(`${homeDay}T00:00:00+09:00`) + m * 60_000, op = showTimes(raw!.time_text ?? '', homeDay).open.map(at), note = goodsOn ? (e.goods_note ?? '').trim() : '', sale = note ? showTimes(note, homeDay).start[0] : undefined;
          const times = { opens: !endShows.length ? op.slice(0, 1) : endShows.map((s, i) => op.filter((o) => o < s.start && o > (endShows[i - 1]?.start ?? 0)).pop() ?? 0), goods: sale === undefined ? 0 : at(sale), day: ongoing && !rest ? '' : md(homeDay), places: goodsPlaces };
          return <LivePage info={phase} rest={rest ? `きょうは公演がありません。次は ${md(rest.next)} です` : undefined} word={genre.slug === 'sports' ? '試合' : '公演'} scale={share.scale} soldItems={goodsOn ? items : []} soldOk={goodsOn && !lineOnly} times={times} homeShops={homeCard ? homeShops(raw!).filter((s) => !isExit(s)) : []} venue={venueCard} foot={moreCard}
            goodsMore={!!past || !!note || goodsShops(e.goods_shops).length > 0 || (!ongoing && items.length > 0) || [e.goods_src, e.goods_items_src].some((u) => /^https?:\/\/[^/]+\/./.test(u ?? '') && u !== e.official_url)}
            shops={goodsShops(e.goods_shops)} serverNow={nowMs} initial={goods ?? []} ends={{ eventId: e.id, event: e.name, shows: endShows, past: endPast, radar: genre.slug === 'sports' ? undefined : endLink(raw!.name, raw!.venue_name ?? '') }} items={{ home: homeCard || null, gate: gateCard || null, goods: goodsCard || null, live: main, bare: goodsOnly }} />;
        }
        return <>{homeCard}<LiveOrder serverNow={nowMs} windows={queue !== 'gate' ? [] : ongoing ? gateWindows(e, today) : [[0, 9e15]] /* 前の日までも入場の列が先（運営者の依頼 2026-12-28） */} gate={gateCard} goods={goodsCard} locker={lockerCard} live={main} /></>;
      })()}

      {/* ガイドマップの受け付け（案B・運営者の依頼 2026-12：独立させて「みんなに伝える」の上に。ガイドマップから置いた施設がまだ無いときだけ。スタジアム・ドームなどの会場では出さない） */}
      {lang === 'ja' && !e.is_sample && e.published && !spots.some((s) => s.source === 'guide') && !isBigVenue(e.venue_name) && (
        <a className="guide-ask-b" href={`/contact?${new URLSearchParams({ topic: 'ガイドマップ（会場図）を送る', event: e.slug, guide: '1' })}`}>
          <span className="gab-rib">お願い</span>
          <span className="gab-body">
            <BowIllust size={68} />
            <span><b>公式のガイドマップ（会場図）を<br />知っていたら教えてください</b><small className="gab-nosave">（画像は保存しません）</small></span>
          </span>
          <span className="gab-cta">写真・PDF・URLで送る ›</span>
          <span className="gab-thx">ご協力よろしくお願いいたします</span>
        </a>
      )}

      {/* 知りたい情報を聞く（運営者の判断 2026-12-28・日本語版のみ・答えは管理ページだけ）。ライブ・試合のページでは下の1行に */}
      {!hall && wantCard}

      {!hall && shareCard}

      {isEn && (
        <a className="jp-tips" href={`${prefix}/guide`}>
          <b>{tx('🇯🇵 First time at a Japanese event?')}</b>
          <span>{tx('Toilet etiquette, trash rules, IC cards and saving a spot for fireworks.')}</span>
          <span className="go">{tx('Read the tips →')}</span>
        </a>
      )}

      {/* 主催者・関係者向けの案内（「みんなに伝える」の下・開催概要の上＝運営者の依頼 2026-12）：QRはブラウザで作る。日本語版のみ */}
      {!hall && lang === 'ja' && !e.is_sample && e.published && organizer}
      {/* 開催概要・まとめ（案A1・運営者の判断 2026-12）：1枚のカードに折りたたみの行を2つ。中身はページの中に残るので検索エンジンには読まれる */}
      {!hall && moreCard}

      {/* このページに関するお問い合わせ（独立した1行のカード・案A1・2026-12。種類はお問い合わせページで選ぶ。日本語版のみ） */}
      {hall && lang === 'ja' && !e.is_sample && !!e.published && (
        <div className="lv-foot"><details><summary><Ico n="organizer" /> 主催者・関係者の方へ</summary>{organizer}</details><a href={`/contact?event=${encodeURIComponent(e.slug)}`} rel="nofollow">お問い合わせ（内容の誤り・掲載の停止）</a></div>
      )}
      {!hall && lang === 'ja' && !e.is_sample && (
        <a className="ask-card" href={`/contact?event=${encodeURIComponent(e.slug)}`} rel="nofollow">
          <span className="mc-ic" style={{ background: '#f1efe9' }} aria-hidden><Ico n="mail" /></span>
          <span className="mc-tx"><b>このページに関するお問い合わせ</b><small>開催場所の違い・内容の誤り・掲載の停止</small></span>
          <span className="mc-go" aria-hidden>›</span>
        </a>
      )}

      {/* 注意書き・連絡先（いちばん下に小さく） */}
      <footer className="page-note">
        {/* 上部の写真の出典（ライセンスで作者の表示が必要なため。写真の上には重ねない・運営者の判断 2026-12） */}
        {e.image_url && e.image_credit ? (
          <p className="photo-credit">{isEn ? tx('Top photo: venue (not on the event day) · ') : '上部の写真：会場の写真（イベント当日ではありません）・'}{(e as { image_page?: string }).image_page
            ? <a href={(e as { image_page?: string }).image_page} target="_blank" rel="noopener noreferrer">{e.image_credit}</a> : e.image_credit}</p>
        ) : !e.image_url && theme?.credit ? (
          <p className="photo-credit">{isEn ? tx('Top photo is for illustration only · ') : '上部の写真はイメージです・'}<a href={theme.credit.page} target="_blank" rel="noopener noreferrer">{theme.credit.artist}</a>／{theme.credit.license}</p>
        ) : null}
        {/* 都道府県のページへのリンク（パンくずと同じ並び・日本語版だけ・2026-12） */}
        {!isEn && PREFECTURES.includes(e.prefecture) && (
          <p className="crumbs"><Link href="/">イベナウ！</Link> ＞ <Link href={areaPath(e.prefecture)}>{e.prefecture}のイベント</Link>
            {venueOk && <> ＞ <Link href={venuePath(raw!.prefecture, raw!.venue_name)}>{raw!.venue_name}</Link></>}
            {newYearSeason() && inNewYear && <> ・ <Link href={`${NEWYEAR_PATH}#${encodeURIComponent(e.prefecture)}`}>年末年始の特集</Link></>}</p>
        )}
        {!isEn && Number(raw?.updated_at) > 0 && <p>このページの情報の更新：{new Date(Number(raw!.updated_at) + 9 * 3600_000).toISOString().slice(0, 10).replaceAll('-', '/')}</p>}
        {lang !== 'ja' && (
        <p>
          <a href={`/contact?event=${encodeURIComponent(e.slug)}`} rel="nofollow">{t('訂正・お問い合わせ')}</a>
          {'　・　'}<a href={`/contact?type=removal&event=${encodeURIComponent(e.slug)}`} rel="nofollow">{t('掲載停止の申請')}</a>
        </p>
        )}
      </footer>
    </div>
  );
}
