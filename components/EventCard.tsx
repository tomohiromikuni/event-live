import { isHallGenre } from '@/lib/hall';
import Link from 'next/link';
import { fmtRange, isOngoing } from '@/lib/dates';
import KindIcon from '@/components/Icon';
import { themeFor } from '@/lib/themes';
import { levelColor } from '@/lib/freshness';
import type { EventCard as EventCardT, SpotStatus } from '@/lib/types';
import type { CardFacts } from '@/lib/queries';
import { relTime } from '@/lib/freshness';
import { fmtRangeL, lp, makeTx, prefName, type Lang } from '@/lib/i18n';

const GENRE_EN: Record<string, string> = { fireworks: 'Fireworks', festival: 'Festival', music: 'Music', marche: 'Market', food: 'Food', expo: 'Expo', anime_game: 'Anime & games', sports: 'Sports', local: 'Local event', seasonal: 'Seasonal', other: 'Event' };

export function StatusBadges({ e, lang = 'ja' }: { e: EventCardT; lang?: Lang }) {
  const en = lang !== 'ja';
  const tx = makeTx(lang);
  return (
    <>
      {e.is_sample ? <span className="badge sample">{en ? tx('Sample') : 'サンプル'}</span> : null}
      {e.status === 'canceled' && <span className="badge canceled">{en ? tx('Canceled') : '中止'}</span>}
      {e.status === 'postponed' && <span className="badge postponed">{en ? tx('Postponed') : '延期'}</span>}
      {e.status === 'scheduled' && isOngoing(e.start_date, e.end_date) && <span className="badge live">{en ? tx('● Happening now') : '● 開催中'}</span>}
    </>
  );
}

function thumbStyle(e: EventCardT, small = false) {
  // 画像は利用権限が確認できたもののみ登録する前提。無ければテーマ写真（イメージ・詳細ページと同じ）、それも無ければジャンルの配色。
  if (e.image_url) return { backgroundImage: `url(${small ? e.image_url.replace(/\/1200px-/, '/400px-') : e.image_url})`, backgroundSize: 'cover', backgroundPosition: 'center' };
  const t = themeFor({ name: e.name, genre_slug: e.genre_slug, slug: e.slug });
  if (t) return { backgroundImage: `url(/themes/${small ? 'sm/' : ''}${t.key}.webp)`, backgroundSize: 'cover', backgroundPosition: 'center' };
  return { background: `linear-gradient(135deg, ${e.genre_color}33, ${e.genre_color}77)` };
}
/** 写真（登録した写真かテーマ写真）があるか。あればジャンルのアイコンは出さない */
const hasPhoto = (e: EventCardT) => !!e.image_url || !!themeFor({ name: e.name, genre_slug: e.genre_slug, slug: e.slug });

/** 地点ごとのいまの状況（トップの大きなカード用） */
function LiveStatusList({ items, now }: { items: SpotStatus[]; now: number }) {
  return (
    <ul className="live-status" aria-label="いまの状況">
      {items.map((st) => {
        const min = Math.max(0, Math.floor((now - Number(st.created_at)) / 60000));
        return (
          <li key={st.spot_name + st.spot_id}>
            <KindIcon kind="category" slug={st.cat_slug} emoji={st.cat_icon} size={16} strokeWidth={2.4} />
            <span className="ls-name">{st.spot_name}</span>
            <span className="ls-pill" style={{ background: levelColor(st.level) }}>{st.label}</span>
            <span className="ls-ago">{min < 1 ? 'たった今' : `${min}分前`}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function EventCard({ e, hero = false, statuses, now = 0 }: { e: EventCardT; hero?: boolean; statuses?: SpotStatus[]; now?: number }) {
  return (
    <Link href={`/events/${e.slug}`} className={`event-card${hero ? ' hero-card' : ''}`}>
      <div className="thumb" style={thumbStyle(e)}>
        <div className="badges">
          <span className="badge genre" style={{ background: e.genre_color }}><KindIcon kind="genre" slug={e.genre_slug} emoji={e.genre_icon} size={13} strokeWidth={2.6} />{e.genre_name}</span>
          <StatusBadges e={e} />
        </div>
        {hasPhoto(e) && <span className="thumb-note">{e.image_url ? '会場' : 'イメージ'}</span>}
        {!hasPhoto(e) && <span className="thumb-icon"><KindIcon kind="genre" slug={e.genre_slug} emoji={e.genre_icon} size={hero ? 64 : 44} strokeWidth={2} /></span>}
      </div>
      <div className="body">
        <h3>{e.name}</h3>
        <div className="meta">
          <span>{fmtRange(e.start_date, e.end_date)}</span>
          <span>{e.prefecture} {e.city}・{e.venue_name || '会場情報なし'}</span>
          {e.live_count ? <span className="live-count">直近1時間で {e.live_count}件の投稿</span> : null}
        </div>
        {statuses && statuses.length > 0 && <LiveStatusList items={statuses} now={now} />}
      </div>
    </Link>
  );
}

/** 行型のコンパクトなカード（トップの「今日開催」など） */
/** post を渡すと「現地投稿あり・最終投稿 ○分前／現地投稿なし」を出す（実際の投稿の時刻だけを使う） */
/** 1日以内の投稿だけ「現地投稿」として出す（前の回の古い投稿は出さない） */
const POST_SHOW_MS = 24 * 3600_000;

/**
 * 「このページで何が分かるか」の小さな札（日本語版のみ・実データだけ）：
 * 公式の臨時駐車場・仮設トイレ・シャトル乗り場（オレンジ）、載っている駐車場・トイレの数、直近の現地投稿。
 */
function FactChips({ f, now, hall }: { f: CardFacts; now: number; /** ライブ・スポーツの会場の中だけのページ（駐車場は出さない） */ hall?: boolean }) {
  const chips: { cls: string; text: string }[] = [];
  if (hall) {
    if (f.last && now - f.last < POST_SHOW_MS) chips.push({ cls: 'live', text: `● 現地投稿 ${relTime(f.last, now)}` });
    chips.push({ cls: '', text: 'グッズ・トイレ・館内図' });
    return <span className="fact-chips">{chips.map((c, i) => <span key={i} className={`fact-chip ${c.cls}`}>{c.text}</span>)}</span>;
  }
  if (f.last && now - f.last < POST_SHOW_MS) chips.push({ cls: 'live', text: `● 現地投稿 ${relTime(f.last, now)}` });
  if (f.tempParking) chips.push({ cls: 'temp', text: `臨時駐車場 ${f.tempParking}か所` });
  if (f.tempToilet) chips.push({ cls: 'temp', text: `仮設トイレ ${f.tempToilet}か所` });
  if (f.tempShuttle || f.shuttle) chips.push({ cls: f.tempShuttle ? 'temp' : '', text: 'シャトルバス' });
  const base = [f.parking && `駐車場 ${f.parking}か所`, f.toilet && `トイレ ${f.toilet}か所`].filter(Boolean).join('・');
  if (base) chips.push({ cls: '', text: base });
  if (!chips.length) return null;
  return <span className="fact-chips">{chips.map((c, i) => <span key={i} className={`fact-chip ${c.cls}`}>{c.text}</span>)}</span>;
}

export function EventItem({ e, lang = 'ja', post, facts, now = 0 }: { e: EventCardT; lang?: Lang; post?: { last: number | null; ago: string }; facts?: CardFacts; now?: number }) {
  const en = lang !== 'ja';
  const tx = makeTx(lang);
  return (
    <Link href={`${lp(lang)}/events/${e.slug}`} className="event-item">
      <span className="ico" style={thumbStyle(e, true)} aria-hidden>{!hasPhoto(e) && <KindIcon kind="genre" slug={e.genre_slug} emoji={e.genre_icon} size={34} strokeWidth={2.1} />}</span>
      <span className="txt">
        <span className="kicker" style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          {en ? tx(GENRE_EN[e.genre_slug] ?? 'Event') : e.genre_name}<StatusBadges e={e} lang={lang} />
        </span>
        <span className="name">{e.name}</span>
        <span className="sub">{en ? `${fmtRangeL(e.start_date, e.end_date, lang)} · ${e.city || prefName(e.prefecture, lang)}` : `${fmtRange(e.start_date, e.end_date)}・${e.prefecture} ${e.city}`}</span>
        {post ? (
          <span className={`sub post-state ${post.last ? 'has' : ''}`}>{post.last ? <>● 現地投稿あり・最終投稿 {post.ago}</> : '現地投稿なし'}</span>
        ) : e.live_count && !facts ? <span className="sub live-count">直近1時間で {e.live_count}件の投稿</span> : null}
        {facts && !en && <FactChips f={facts} now={now} hall={facts.inside && isHallGenre(e)} />}
      </span>
    </Link>
  );
}

export function ItemList({ events, empty, lang = 'ja', facts, now = 0 }: { events: EventCardT[]; empty: string; lang?: Lang; facts?: Map<number, CardFacts>; now?: number }) {
  if (events.length === 0) return <div className="empty">{empty}</div>;
  return <div className="event-list">{events.map((e) => <EventItem key={e.id} e={e} lang={lang} facts={facts?.get(e.id)} now={now} />)}</div>;
}

export function CardList({ events, empty }: { events: EventCardT[]; empty: string }) {
  if (events.length === 0) return <div className="empty">{empty}</div>;
  return <div className="card-list">{events.map((e) => <EventCard key={e.id} e={e} />)}</div>;
}

export function CardRow({ events, empty }: { events: EventCardT[]; empty: string }) {
  if (events.length === 0) return <div className="empty">{empty}</div>;
  return <div className="card-row">{events.map((e) => <EventCard key={e.id} e={e} />)}</div>;
}
