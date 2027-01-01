'use client';
import Ico, { IcoText, LineIco } from '@/components/Ico';
import UndoPost, { deletePost, isUndone, tellUndone, undoneText, useUndone } from './UndoPost';
import { Confetti, useSwipeClose } from './sheetBits';
import { cleanNote } from '@/lib/noteClean';
import { useCallback, useEffect, useMemo, useRef, useState, useContext } from 'react';
import { LiveMain } from '@/lib/liveMain';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import KindIcon from '@/components/Icon';
import { iconHtml } from '@/lib/icons';
import { ageMinutes, clockTime, FEED_HOURS, FRESH_MIN, LAST_HOURS, freshness, levelColor, relTime } from '@/lib/freshness';
import { fixedSex, sexSees, withSex, type VoteSex } from '@/lib/toiletSex';
import { consensus, consensusNote, type Consensus } from '@/lib/consensus';
import { makeT, makeTx, relTimeL, trAuto, trLabel, type Lang, type T } from '@/lib/i18n';
import type { Category, Report, Spot } from '@/lib/types';
import type { MapMarker } from './LeafletMap';
import ShareButtons from './ShareButtons';
import { composePost, shareUrl } from '@/lib/share';
import { distM, fromMeText, nameFromMe, type Geo } from '@/lib/fromMe';
import { PUBLIC_SPOT_CATS, simplifyShapes, type MapShape } from '@/lib/shapes';
import { venueDive } from '@/lib/venueDive';
import VenueFloor, { FloorMini, FloorBadge, FloorFacts, FloorOnly, SexMark, floorTitle, type FloorPin } from './VenueFloor';
import { floorFit, floorIcon, floorInside, floorName, floorSex, floorPart, floorToilet, FT, type FloorSex } from '@/lib/venueFloor';
import { STAFF_SHOW_MS, STAFF_STALE_MS, staffLevel, staffQueueText, type StaffNow } from '@/lib/staffOptions';

const LeafletMap = dynamic(() => import('./LeafletMap'), {
  ssr: false,
  loading: () => <div className="map"><div className="map-fallback">…</div></div>,
});

type Props = {
  eventId: number;
  /** URL用ID（「ガイドマップを教えて」の問い合わせに使う） */
  eventSlug?: string;
  eventName: string;
  canvas: { w: number; h: number };
  geo?: boolean;
  /** かんたん表示（会場マップなし。項目の一覧だけで状況を共有） */
  simple?: boolean;
  center?: [number, number];
  /** 会場の位置の確かさ（sure＝旗と範囲／vague＝ぼかした円「会場のあたり」／none＝印も距離も出さない） */
  venueLevel?: 'sure' | 'vague' | 'none';
  /** 会場の位置を前回の開催から参考にしたとき（2026-12） */
  venuePrev?: boolean;
  /** 一覧の見出し「○○周辺の駐車場」に使う会場名（1か所の名前のときだけ・2026-12） */
  venueName?: string;
  /** 開催エリアの地名（「大曲」など・日本語版のみ）。一覧の見出し「大曲の臨時駐車場」に使う（運営者の依頼 2026-12） */
  areaName?: string;
  categories: Category[];
  spots: Spot[];
  shapes: MapShape[];
  initialReports: Report[];
  serverNow: number;
  postable: boolean;
  /** 予定どおりで、まだ始まっていない（投稿は当日から） */
  soon?: boolean;
  postBlockedReason: string;
  /** 公式情報（管理者が情報元で確認した内容）。カードの「公式情報」に出す。空なら「未確認」 */
  official?: { parking?: string; shuttle?: string; traffic?: string; toilet?: string; food?: string };
  /** 表示の言語（英語版は 'en'） */
  lang?: Lang;
  /** 施設名の訳（英語版：日本語の名前 → 英語） */
  spotNames?: Record<string, string>;
  /** 来場者の報告（ピン）の確認人数（spot_id → ある／見つからない／この端末の票） */
  pins?: Record<number, { yes: number; no: number; mine: number }>;
  /** 「概要」タブの中身（開催概要。サーバーで作って渡す） */
  overview?: React.ReactNode;
  /** 表示しない種類（主催者の要望で駐車場だけにする等・'toilet' 'shuttle'） */
  hide?: string[];
  /** ライブ・スポーツの「会場の中だけ」のページ（lib/hall.ts）：館内のトイレは1行に折りたたみ・会場の外は出さない */
  hall?: boolean;
  /** 館内図の無い会場のライブ・試合：地図・一覧は出さない（自動更新だけ動かす＝グッズの列が届く） */
  goodsOnly?: boolean;
  /** 公認ページの現地スタッフの入力（地点ごとの最新・3時間以内） */
  staff?: Record<number, StaffNow>;
  /** 主催者のお知らせ（今日は中止・終了）で投稿を止めている */
  stopped?: boolean;
  /** イベントの公式サイト（臨時・仮設の出典が公式サイトなら「公式サイト」と書くため） */
  officialUrl?: string;
  /** 公式 X のアカウント名（公式サイトに貼ってあるものだけ） */
  officialX?: string;
  /** 都道府県＋市区町村（位置の分からない施設を Google マップで探すボタンの検索語に使う） */
  area?: string;
  /** 現地情報を投稿した直後に出す共有（サンプル・非公開イベントでは出さない） */
  share?: { eventName: string; base: string; path: string; tags: string[] };
};

const POLL_MS = 20_000;
/** 電波が弱くて送れなかった投稿を端末に置いておく（電波が戻ったら送る）。10分を過ぎたものは「いまの状況」ではないので送らない */
const OUTBOX = 'evenow_outbox';
const OUTBOX_MAX_MS = 10 * 60_000;
/** 名前で男女が決まっているトイレ（投稿はどちらのタブでも同じもの） */
const hasFixedSex = (s: Spot | undefined) => !!s && fixedSex(s) !== null;
type OutItem = { eventId: number; spotId: number; value: string; at: number; sex?: VoteSex };
const readOutbox = (): OutItem[] => { try { const v = JSON.parse(localStorage.getItem(OUTBOX) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeOutbox = (v: OutItem[]) => { try { if (v.length) localStorage.setItem(OUTBOX, JSON.stringify(v)); else localStorage.removeItem(OUTBOX); } catch { /* 保存できない端末では再送しない */ } };
/** サーバーの時刻と端末の時刻がこれ以上ずれていたら、端末に控えたページ（public/sw.js）を見ていると判断する */
const CACHED_PAGE_MS = 3 * 60_000;

/**
 * 詳細ページのカード（方針：駐車場・シャトルバス・トイレの3つ。交通規制は駐車場カードの中に1行。飲食・屋台の混雑は運営者の判断で扱わない）。
 * 1カードに「いまの状況（来場者の投稿）」「公式情報」「投稿ボタン」をまとめる。場所が複数あれば1か所1行。
 * always: 公式情報も地点もないときでもカードを出す（「未確認」と分かるように）
 */
const TOPICS = [
  { id: 'parking', title: '駐車場', cats: ['parking'], always: true },
  { id: 'toilet', title: 'トイレ', cats: ['toilet'], always: true },
  { id: 'shuttle', title: 'シャトルバス', cats: ['shuttle'], always: false },
] as const;

/** 本当の臨時・仮設か（公式の案内でも「常設」と書かれたもの＝ふだんの駐車場などは、オレンジの臨時にしない・2026-12） */
const isTemp = (s: Spot) => s.source === 'official_temp' && !/常設/.test(s.note);

/** 公式の臨時・仮設、来場者の報告の目印（常設の施設と見分けるため） */
function originTag(s: Spot, catSlug: string | undefined, pin?: { yes: number }, t: T = makeT()): { text: string; cls: string } | null {
  if (s.source === 'venue') return { text: floorToilet(s.ext_id)?.floor ? t('館内') : t('公式案内'), cls: 'official' };
  if (s.source === 'official_temp' && !isTemp(s)) return { text: t('公式案内'), cls: 'official' };
  if (s.source === 'official_temp') {
    const txt = s.name + s.note;
    if (/仮設/.test(txt) && catSlug === 'toilet') return { text: t('仮設'), cls: 'temp' };
    if (/臨時|特設/.test(txt)) return { text: t('臨時'), cls: 'temp' };
    return { text: t('公式案内'), cls: 'temp official' };
  }
  if (s.source === 'user') return (pin?.yes ?? 1) >= 2 ? { text: t('{n}人が確認', { n: pin!.yes }), cls: 'user ok' } : { text: t('1人の報告'), cls: 'user' };
  return null;
}

/** 公式の臨時・仮設の出典（読んだページ・PDF）と確認した日（2026-12：名前だけでは不安なので出す） */
function srcOf(s: Spot, officialUrl = ''): { host: string; url: string; date: string; guide?: boolean; name?: string } | null {
  if (s.source === 'venue') { const d = new Date((Number(s.src_at) || 0) + 9 * 3600_000); return { host: s.src_url ? '会場の公式サイト' : '館内に掲示の案内図', url: s.src_url ?? '', date: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, name: '会場の公式サイト' }; }
  if (s.source !== 'official_temp') return null;
  const hostOf = (u: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
  // 出典のページが記録されていないもの（古いデータ）は、イベントの公式サイトを出典にする。それも無ければ取り込んだときの書き方（「公式・自治体・主催者のページ」）
  const guide = /ガイドマップ/.test(s.note);
  // ガイドマップは、地図が載っているページへのリンクだけ（記録が無ければリンクを付けない＝地図の無いページへ案内しない・運営者の依頼 2026-12）
  const url = s.src_url || (guide ? '' : officialUrl);
  const h = hostOf(url);
  const at = Number(s.src_at) || 0;
  const d = at ? new Date(at + 9 * 3600_000) : null;
  if (guide) return { host: 'ガイドマップ', url: h ? url : '', date: d ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : '', guide: true };
  if (!h) { const from = s.note.match(/（(?:常設・)?公式・([^）]+)）/)?.[1]; return from ? { host: from, url: '', date: '' } : null; }
  // 分かりやすい言葉を添える（ドメイン名だけでは分かりにくいため）
  const kind = !h ? '' : h === hostOf(officialUrl) ? '公式サイト' : /police|keishicho|kenkei/.test(h) ? '警察' : /\.lg\.jp$|^(www\.)?(city|town|vill|pref)\./.test(h) ? '自治体' : '';
  const host = !h ? 'ガイドマップ' : kind ? `${kind}（${h}）` : h;
  return { host, url: h ? url : '', date: d ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : '', name: kind || h };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export default function EventLive(p: Props) {
  const lang: Lang = p.lang ?? 'ja';
  const t = useMemo(() => makeT(lang), [lang]);
  // Google マップのリンク：iPhone・iPad は同じタブで開く（新しいタブだとアプリに渡らず、Google の「アプリを開く」画面が出るため・2026-12）
  const [ios, setIos] = useState(false);
  useEffect(() => { setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)); }, []);
  const gmapTarget = ios ? {} : { target: '_blank' };
  const rel = (ts: number, n: number) => (lang !== 'ja' ? relTimeL(ts, n, lang) : relTime(ts, n));
  const lab = (l: string) => trLabel(l, lang);
  const nm = (x: string) => floorName(x, lang) ?? trAuto(p.spotNames?.[x] ?? x, lang);
  const [reports, setReports] = useState<Report[]>(p.initialReports);
  const [staff, setStaff] = useState<Record<number, StaffNow>>(p.staff ?? {});
  // 端末時計のずれを補正。ただし大きくずれているのは、電波が弱くて端末に控えたページを出しているとき（そのときは補正しない）
  const [skew] = useState(() => { const d = p.serverNow - Date.now(); return Math.abs(d) > CACHED_PAGE_MS ? 0 : d; });
  /** 控えたページ・控えた状況を見ているとき、その時刻（画面の上に案内を出す）。ネットから新しい状況が取れたら消す */
  const [offlineAt, setOfflineAt] = useState<number | null>(null);
  useEffect(() => {
    if (Date.now() - p.serverNow > CACHED_PAGE_MS) setOfflineAt(p.serverNow);
    // 電波が弱くて、端末に控えたページを出したか（public/sw.js に聞く）
    const sw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    if (!sw?.controller) return;
    const onMsg = (ev: MessageEvent) => { if (ev.data?.type === 'saved' && ev.data.value) setOfflineAt(p.serverNow); };
    sw.addEventListener('message', onMsg);
    sw.controller.postMessage({ type: 'was-saved' });
    return () => sw.removeEventListener('message', onMsg);
  }, [p.serverNow]);
  const [now, setNow] = useState(p.serverNow);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [posting, setPosting] = useState(false);
  // 投稿完了パネル（お礼・投稿内容・共有）
  const [thanks, setThanks] = useState<{ id: number; spotId: number; spot: string; label: string; level: number; at: number; sex?: string } | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);

  const catById = useMemo(() => new Map(p.categories.map((c) => [c.id, c])), [p.categories]);
  // 来場者の報告（この画面で追加したピンと、確認人数）
  const [addedSpots, setAddedSpots] = useState<Spot[]>([]);
  const [pins, setPins] = useState(p.pins ?? {});
  const visibleSpots = useMemo(() => [...p.spots, ...addedSpots].filter((s) => catById.has(s.category_id)), [p.spots, addedSpots, catById]);
  const spotById = useMemo(() => new Map(visibleSpots.map((s) => [s.id, s])), [visibleSpots]);

  // 現在地（「📍 自分の位置」を押したときだけ。端末の画面の中で距離を計算するだけで、送信・保存しない）
  const [meRaw, setMeRaw] = useState<Geo | null>(null);
  useEffect(() => {
    const onMe = (e: Event) => setMeRaw((e as CustomEvent<Geo | null>).detail);
    window.addEventListener('evenow:me', onMe);
    // 位置情報がすでに許可されていれば、自動で「自分から近い順」にする（許可を求める画面は出さない・地図は会場のまま）
    if (p.geo && !p.simple && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((st) => {
        if (st.state !== 'granted') return;
        const W = window as unknown as { __evenowWantLocate?: boolean; __evenowQuiet?: boolean };
        W.__evenowWantLocate = true; W.__evenowQuiet = true;
        window.dispatchEvent(new Event('evenow:locate'));
      }).catch(() => { /* 使えない端末は会場からの順のまま */ });
    }
    return () => window.removeEventListener('evenow:me', onMe);
  }, []);
  // 「地図にないトイレ・駐車場を報告」は現在地で報告するため、位置情報を使えない人には出さない：
  // 端末が非対応・このサイトの位置情報を拒否している・現在地が会場から遠い（1.5km超＝報告できない）とき。
  // まだ聞かれていない人（初めての人）には出す（押したときに許可を聞く）
  const [geoDenied, setGeoDenied] = useState(false);
  useEffect(() => {
    if (!('geolocation' in navigator)) { setGeoDenied(true); return; }
    navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then((st) => {
      setGeoDenied(st.state === 'denied');
      st.onchange = () => setGeoDenied(st.state === 'denied');
    }).catch(() => { /* 分からないときは出す */ });
  }, []);
  const placed = (s: Spot) => !s.generic && !!(s.lat || s.lng);
  // 会場から遠い（いちばん近い施設まで3km超）ときは「自分から」の表示にしない（会場からの表示のまま）
  const meFar = useMemo(() => {
    if (!meRaw || !p.geo) return false;
    const pts = visibleSpots.filter(placed).map((s) => [s.lat, s.lng] as Geo);
    return pts.length ? Math.min(...pts.map((x) => distM(meRaw, x))) > 3000 : true;
  }, [meRaw, p.geo, visibleSpots]);
  const me = meRaw && p.geo && !meFar ? meRaw : null;
  /** 名前（現在地があれば「（会場から…）」を「（あなたから…）」に） */
  /** 自動の名前「駐車場（会場から北へ約300m）」を、名前「駐車場」と場所「会場から北へ約300m」に分ける（場所は小さく下に出す） */
  const nameParts = (s: Spot): { title: string; place: string } => {
    const full = (me && placed(s) && nameFromMe(s.name, me, [s.lat, s.lng])) || s.name;
    const m = full.match(/^(.+?)（((?:会場|あなた)から[^）]*|あなたのすぐ近く)）$/);
    if (m) return { title: nm(m[1]), place: trAuto(m[2], lang) };
    return { title: nm(s.name), place: fromMe(s) };
  };
  /** 名前に方角が入っていない施設は、説明の行の先頭に「あなたから…」 */
  const fromMe = (s: Spot) => (me && placed(s) && !/（会場から[^）]*）/.test(s.name) ? trAuto(fromMeText(me, [s.lat, s.lng]), lang) : '');
  // 現在地が無いときは会場（地図の中心）から近い順
  const venueAt: Geo | null = p.geo && p.center && (p.center[0] || p.center[1]) ? p.center : null;
  // 会場の位置の確かさ（運営者の判断・2026-12）：あいまいなら「会場付近から」、不明なら会場からの距離も並べ替えも使わない
  const level = p.venueLevel ?? 'sure';
  const distBase: Geo | null = level === 'none' ? null : venueAt;
  // 現地（開催中・会場から1km以内）にいる人には、最初にトイレのタブを開く（来る前は駐車場、現地ではトイレを探す人が多いため）
  useEffect(() => {
    if (indoor || !me || !venueAt || !p.postable || tabChosen.current || tab !== topics[0]?.id) return;
    if (distM(me, venueAt) <= 1000 && !(p.hide ?? []).includes('toilet')) { tabChosen.current = true; setTab('toilet'); }
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  const pinUsable = !geoDenied && !(meRaw && venueAt && distM(meRaw, venueAt) > 1500);
  /**
   * 施設の説明を丸枠（チップ）で：距離（方角は出さない。現在地が会場の近くにあれば「あなたから」、無ければ「会場から」）＋ 有料・台数などの説明。
   * 臨時・仮設などの出どころは名前の前の印で示すので、ここには出さない
   */
  const fmtD = (m: number) => (m < 1000 ? `${Math.max(100, Math.round(m / 50) * 50)}m` : `${(m / 1000).toFixed(1)}km`);
  /**
   * 施設の種類（どんなトイレ・駐車場か）。臨時・仮設・来場者の報告は名前の前の印で示すので、ここではそれ以外だけ。
   * - トイレ：OpenStreetMap の常設トイレ＝公共トイレ
   * - 駐車場：名前・運営者からコインパーキング／公共駐車場を見分ける（分からなければ出さない）
   */
  const kindOf = (s: Spot): string => {
    const slug = catById.get(s.category_id)?.slug;
    if (s.source !== 'osm') return '';
    if (slug === 'toilet') return /^コンビニのトイレ/.test(s.note) ? t('コンビニ') : /^駅のトイレ/.test(s.note) ? t('駅のトイレ')
      : /^スーパーのトイレ/.test(s.note) ? t('スーパー') : /^デパート・商業施設のトイレ/.test(s.note) ? t('商業施設')
      : /^道の駅・SA\/PAのトイレ/.test(s.note) ? t('道の駅') : /^公共施設のトイレ/.test(s.note) ? t('公共施設') : t('公共トイレ');
    if (slug !== 'parking') return '';
    const txt = `${s.name} ${s.note}`;
    if (/タイムズ|リパーク|パーク24|名鉄協商|NPC|コインパ|パークネット|ナビパーク|エコロパーク|トラストパーク|ザ・パーク|フルーツパーク|ユアー?パーキング|パラカ|日本駐車場開発|コイン|akippa/i.test(txt)) return t('コインパーキング');
    if (/市営|町営|村営|県営|都営|区営|公営|市役所|区役所|町役場|村役場|道の駅|(市|町|村|県|都|区)(?=・|$|\s)/.test(txt)) return t('公共駐車場');
    return '';
  };
  const chipsOf = (s: Spot): { text: string; dist?: boolean; kind?: boolean }[] => {
    const out: { text: string; dist?: boolean; kind?: boolean }[] = [];
    const k = kindOf(s);
    if (k) out.push({ text: k, kind: true });
    if (s.source === 'venue' && floorToilet(s.ext_id)) { /* 会場の中のトイレに「会場から約450m」は変なので、距離は出さない */ }
    else if (placed(s) && me) { const d = distM(me, [s.lat, s.lng]); out.push({ text: d < 60 ? t('あなたのすぐ近く') : t('あなたから約{d}', { d: fmtD(d) }), dist: true }); }
    else if (placed(s) && distBase) { const d = distM(distBase, [s.lat, s.lng]); out.push({ text: level === 'vague' ? (d < 150 ? t('会場付近') : t('会場付近から約{d}', { d: fmtD(d) })) : d < 100 ? t('会場のすぐ近く') : t('会場から約{d}', { d: fmtD(d) }), dist: true }); }
    // 「・」で区切る（かっこの中の「・」では切らない）
    const parts: string[] = []; let cur = '', depth = 0;
    for (const ch of (s.source === 'official_temp' ? cleanNote(s.note) : s.note)) { if ('（('.includes(ch)) depth++; if ('）)'.includes(ch)) depth = Math.max(0, depth - 1); if (ch === '・' && !depth) { parts.push(cur.trim()); cur = ''; } else cur += ch; }
    parts.push(cur.trim());
    for (const part of parts) {
      if (!part || /^会場から/.test(part) || /（公式・/.test(part) || /^来場者が現地から/.test(part) || /^位置はガイドマップからの推定/.test(part)) continue;
      // 地図データの駐車場は、運営会社の名前（タイムズ24 など）を出さない（運営者の依頼 2026-12）。種類の札（コインパーキング）の見分けにだけ使う
      if (s.source === 'osm' && catById.get(s.category_id)?.slug === 'parking' && !/^(立体|地下|有料|無料|料金：|規模：|車いす|位置)/.test(part)) continue;
      const x = part.replace(/^位置は名前からの目安$/, '位置は目安').replace(/^規模：(大|中|小)（約(\d+)台）$/, '約$2台').replace(/^規模：(大|中|小)（目安）$/, '$1規模');
      // 車いす・おむつ替えは印を付けて見つけやすく（地図データに書かれているものだけ）
      const mark = x === '車いす対応' ? '♿ ' : /おむつ替え台$/.test(x) ? '🍼 ' : '';
      out.push({ text: mark + (floorPart(x, lang) ?? trAuto(x, lang)) });
    }
    return out;
  };
  const Chips = ({ s, className = '', none = false }: { s: Spot; className?: string; none?: boolean }) => {
    const cs = chipsOf(s);
    if (!cs.length && !none) return null;
    return <span className={`spot-chips ${className}`}>{cs.map((c) => <span key={c.text} className={`spot-chip ${c.dist ? 'dist' : ''} ${c.kind ? 'kind' : ''}`}>{c.text}</span>)}{none && <span className="spot-none">{t('投稿なし')}</span>}</span>;
  };
  const distOf = (s: Spot) => (!placed(s) ? Infinity : me ? distM(me, [s.lat, s.lng]) : distBase ? distM(distBase, [s.lat, s.lng]) : Infinity);

  // タブ：駐車場・（シャトルバス）・トイレ・地図・概要。最初は駐車場（検索でいちばん探される）。#toilet などで開くタブを指定できる
  const spotsOf = useCallback((cats: readonly string[]) => visibleSpots.filter((s) => cats.includes(catById.get(s.category_id)?.slug ?? '') && catById.get(s.category_id)!.options.length > 0), [visibleSpots, catById]);
  const hiddenSet = new Set(p.hide ?? []);
  const topics = TOPICS.filter((t) => !hiddenSet.has(t.id)).filter((t) => t.always || spotsOf(t.cats).length > 0 || !!p.official?.[t.id]?.trim());
  // 屋台：場所の案内だけ（混雑の投稿は受け付けない＝運営者の判断）。屋台の地点・エリア・公式情報のどれかがあるときだけタブを出す
  const foodSpots = visibleSpots.filter((s) => !s.generic && catById.get(s.category_id)?.slug === 'food');
  const foodAreas = p.shapes.filter((sh) => sh.kind === 'area' && sh.style === 'food');
  // 屋台のタブは出さない（運営者の判断・2026-12：駐車場・トイレ（＋運行があるときだけシャトルバス）に絞る）
  const hasFood = false && (foodSpots.length > 0 || foodAreas.length > 0 || !!p.official?.food?.trim());
  const tabIds = [...topics.map((t) => t.id as string), ...(hasFood ? ['food'] : [])];
  const [tabRaw, setTab] = useState<string>(topics[0]?.id ?? 'parking');
  // 館内図のある会場（幕張メッセなど）は、最初から会場の中のトイレだけを出す（運営者の判断 2026-12-26）。
  // タブは出さず、駐車場・シャトルバス・まわりの地図は下に折りたたむ（「会場名＋駐車場」で検索して来る人のために残す）
  const indoor = !p.simple && !hiddenSet.has('toilet') && p.spots.some((s) => s.source === 'venue' && !!floorToilet(s.ext_id));
  const tab = tabRaw; // 館内図のある会場では、折りたたみ「会場の外を見る」の中の切り替え（駐車場・バス・外のトイレ）
  const [parkOpen, setParkOpen] = useState(false);
  const liveMain = useContext(LiveMain);
  const [toiletOpen, setToiletOpen] = useState(false);
  useEffect(() => { setToiletOpen(false); }, [liveMain]); // 公演中は大きなカード・ほかの段階では1行に // hall のとき：館内のトイレを開いているか
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fromHash = () => {
      const h = decodeURIComponent(location.hash.replace(/^#(topic-)?/, ''));
      if (tabIds.includes(h) && !(indoor && h === 'toilet')) { tabChosen.current = true; setTab(h); }
      if (p.hall && h === 'toilet') setToiletOpen(true);
      if (indoor && !p.hall && h !== 'toilet' && tabIds.includes(h)) { setParkOpen(true); setTimeout(() => document.getElementById('around')?.scrollIntoView({ block: 'start' }), 120); }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    // グッズを投稿したあとの「トイレへ ›」（components/ToiletAsk.tsx）
    const toToilet = () => {
      if (p.hall) setToiletOpen(true); else if (!indoor) { tabChosen.current = true; setTab('toilet'); }
      setTimeout(() => (indoor ? document.getElementById('inside') : tabsRef.current)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120);
    };
    window.addEventListener('evenow:toilet', toToilet);
    return () => { window.removeEventListener('hashchange', fromHash); window.removeEventListener('evenow:toilet', toToilet); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 利用者がタブを自分で選んだ（または #toilet などで開いた）ら、自動では切り替えない
  const tabChosen = useRef(false);
  /** タブの札を押したら、投稿のある施設へ地図を寄せる（運営者の依頼 2026-12：まとめた丸の中だとどこが空いているか分からないため） */
  const [flyTo, setFlyTo] = useState<{ pts: [number, number][]; key: number } | null>(null);
  // 「どちらのトイレを見ますか？」のポップアップは、自分でトイレのタブを押したときだけ（運営者の依頼 2026-12-28：グッズを見に来た人が、開いてすぐトイレを聞かれるのは変）
  const [toiletTap, setToiletTap] = useState(false);
  function openTab(id: string) {
    setToiletTap(id === 'toilet');
    tabChosen.current = true;
    setTab(id);
    try { history.replaceState(null, '', `#${id}`); } catch { /* 無視 */ }
    // 下まで読み進めていたら、タブの位置まで戻す（切り替えた中身の先頭が見えるように）
    const el = tabsRef.current;
    if (el) { const top = el.getBoundingClientRect().top + scrollY - 64; if (scrollY > top) scrollTo({ top, behavior: 'smooth' }); }
  }

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${p.eventId}/live`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { now?: number; reports: Report[]; staff?: Record<number, StaffNow>; notices?: unknown[]; goods?: unknown[] };
      if (data.staff) setStaff(data.staff);
      if (data.notices) dispatchEvent(new CustomEvent('evenow:notices', { detail: { notices: data.notices, now: data.now ?? Date.now() } })); // 主催者からのお知らせ（OrgNoticeCard）
      if (data.goods) dispatchEvent(new CustomEvent('evenow:goods', { detail: { goods: (data.goods as { id: number }[]).filter((x) => !isUndone('goods', x.id)), now: data.now ?? Date.now() } })); // グッズ売り場の列（GoodsCard）
      // 端末の控え（public/sw.js が返したもの）なら案内を出したまま、ネットから取れたら案内を消す
      const savedAt = Number(res.headers.get('x-evenow-saved') || 0);
      setOfflineAt(savedAt ? (data.now ?? savedAt) : null);
      // サーバー側の短いキャッシュ（10秒）で直前の自分の投稿がまだ含まれない場合も、画面からは消さない
      setReports((prev) => {
        const ids = new Set(data.reports.map((r) => r.id));
        const keep = prev.filter((r) => r.mine && !ids.has(r.id) && Date.now() + skew - r.created_at < 60_000);
        return [...keep, ...data.reports.filter((r) => !isUndone('reports', r.id))];
      });
    } catch { /* オフライン時は前回の表示を維持 */ }
  }, [p.eventId]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now() + skew), 15_000);
    const poll = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') { setNow(Date.now() + skew); refresh(); } };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(tick); clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
  }, [refresh, skew]);

  // 投稿ありがとうのパネルは6秒で自動的に閉じ、自分の投稿の場所を光らせる（パネルを触ったら閉じない）
  const [thanksHold, setThanksHold] = useState(false);
  useEffect(() => {
    if (!thanks || thanksHold) return;
    const t = setTimeout(() => { setHighlight(thanks.spotId); setThanks(null); }, 6000);
    return () => clearTimeout(t);
  }, [thanks, thanksHold]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  /**
   * 地点ごとの「現在の状況」：1人の投稿で決めず、直近の投稿の多数決（同じ人は1票）。lib/consensus.ts
   * トイレは女性用と男性用を別々に数える（運営者の判断 2026-12-27）。分けていない投稿（多目的・分ける前のもの）は両方に数える
   */
  const statusOf = useCallback((sex: 'f' | 'm') => {
    const groups = new Map<number, Report[]>();
    for (const r of reports) if (sexSees(r.sex, sex) || hasFixedSex(spotById.get(r.spot_id))) (groups.get(r.spot_id) ?? groups.set(r.spot_id, []).get(r.spot_id)!).push({ ...r, who: r.who ?? (r.mine ? 'me' : `r${r.id}`) });
    const m = new Map<number, Consensus<Report>>();
    for (const [id, list] of groups) { const c = consensus(list, now); if (c) m.set(id, c); }
    return m;
  }, [reports, now, spotById]);
  const statusF = useMemo(() => statusOf('f'), [statusOf]), statusM = useMemo(() => statusOf('m'), [statusOf]);
  // トイレの男女の切り替え（案A・2026-12）：デフォルトは女性用。男女が分からないトイレは両方に出す。投稿も女性用と男性用で分ける（2026-12-27・lib/toiletSex.ts）
  const [toiletSex, setToiletSexState] = useState<'female' | 'male'>('female');
  // まだ選んでいない端末には、トイレを見るときに1回だけ「女性用・男性用のどちらを見ますか？」と聞く（運営者の依頼 2026-12-27）。端末に覚えられないときは毎回聞くことになるので聞かない
  const [sexAsk, setSexAsk] = useState(false);
  useEffect(() => { try { const v = localStorage.getItem('evenow_toilet_sex'); if (v === 'male' || v === 'female') setToiletSexState(v); else setSexAsk(true); } catch { /* 覚えられなくてもよい */ } }, []);
  const setToiletSex = (v: 'female' | 'male') => { setToiletSexState(v); setSexAsk(false); try { localStorage.setItem('evenow_toilet_sex', v); } catch { /* 覚えられなくてもよい */ } };
  const statusBySpot = toiletSex === 'male' ? statusM : statusF;
  const latestBySpot = useMemo(() => new Map([...statusBySpot].map(([id, c]) => [id, c.report])), [statusBySpot]);
  /** 1時間をすぎたトイレの「最後の投稿」（選んでいる女性用／男性用のほう）。いまの状況には使わず、薄い字で出す（グッズの列と同じ・運営者の依頼 2026-12-31） */
  const lastToilet = useMemo(() => {
    const m = new Map<number, Report>();
    for (const r of reports) {
      const s = spotById.get(r.spot_id);
      if (!s || catById.get(s.category_id)?.slug !== 'toilet' || now - r.created_at >= LAST_HOURS * 3600_000 || !(sexSees(r.sex, toiletSex === 'male' ? 'm' : 'f') || hasFixedSex(s))) continue;
      if ((m.get(s.id)?.created_at ?? 0) < r.created_at) m.set(s.id, r);
    }
    for (const [id, r] of m) if (ageMinutes(r.created_at, now) < 60) m.delete(id);
    return m;
  }, [reports, now, spotById, catById, toiletSex]);

  // 公開マップは簡易表示：施設は決まった種類だけ、エリアは四角に簡略化、線は出さない（lib/shapes.ts）
  // 屋台・飲食のエリアも地図に出さない（屋台は扱わない）
  const mapShapes = useMemo(() => simplifyShapes(p.shapes.filter((sh) => sh.style !== 'food')), [p.shapes]);
  const tabCats = (tab === 'food' ? ['food'] : TOPICS.find((t) => t.id === tab)?.cats ?? null) as readonly string[] | null;
  const sexOk = (s: Spot) => (toiletSex === 'female' ? !/男性用のみ/.test(s.note) : !/女性用のみ/.test(s.note));
  // 男女それぞれの「いまの混雑」（切り替えのボタンに小さく出す）。そのトイレだけで計算する。古い投稿・投稿なしは「投稿なし」
  const sexStatus = (sex: 'female' | 'male') => {
    const list = spotsOf(['toilet']).filter((s) => !(indoor && s.source === 'venue') /* 「会場の外を見る」では館内の投稿を数えない */ && (sex === 'female' ? !/男性用のみ/.test(s.note) : !/女性用のみ/.test(s.note)));
    const best = list.map((s) => (sex === 'female' ? statusF : statusM).get(s.id)?.report).filter((r): r is Report => !!r && freshness(r.created_at, now) !== 'stale').sort((a, b) => b.created_at - a.created_at)[0];
    return best
      ? <small className="sx-st"><i style={{ background: levelColor(best.level) }} />{lab(best.label).split(/[・（(]/)[0]} <b>{rel(best.created_at, now)}</b></small>
      : null; // 「投稿なし」は出さない（くり返しで読みにくい）
  };
  // 凡例：いまのタブの投稿の選択肢（色の意味をそのまま見せる）
  const legendOpts = p.categories.find((c) => tabCats?.includes(c.slug) && c.options.length > 0)?.options ?? [];
  // いま選んでいるタブの公式の臨時・仮設（地図に出せないもの＝位置が未確認は、地図の下で知らせる）
  // コンビニ・スーパー・デパートのトイレ（案C2・運営者の判断 2026-12：お店の絵＋小さなトイレの印・青緑）
  // お店・駅のトイレ（案D2・運営者の判断 2026-12：トイレの絵のまま、下に「コンビニ」「スーパー」などの青緑の札。投稿が無いときは枠も青緑）
  const storeTag = (s: Spot) => {
    if (s.source !== 'osm') return '';
    const m = s.note.match(/^(コンビニ|スーパー|デパート・商業施設|駅|道の駅・SA\/PA|公共施設)のトイレ/);
    return m ? t(m[1] === 'デパート・商業施設' ? '商業施設' : m[1] === '道の駅・SA/PA' ? '道の駅' : m[1]) : '';
  };
  const isStoreToilet = (s: Spot) => !!storeTag(s);
  const tabTemps = visibleSpots.filter((s) => isTemp(s) && (!tabCats || tabCats.includes(catById.get(s.category_id)?.slug ?? '')));
  const markers: MapMarker[] = useMemo(() => visibleSpots.filter((s) => !s.generic && !(indoor && s.source === 'venue') && (!floorInside(s) || (!!latestBySpot.get(s.id) && freshness(latestBySpot.get(s.id)!.created_at, now) !== 'stale')) && (PUBLIC_SPOT_CATS.includes(catById.get(s.category_id)?.slug ?? '') || tab === 'food')
    && (!tabCats || tabCats.includes(catById.get(s.category_id)?.slug ?? '')) && (tab !== 'toilet' || catById.get(s.category_id)?.slug !== 'toilet' || sexOk(s))).map((s) => {
    const c = catById.get(s.category_id)!;
    const wc: FloorSex = tab === 'toilet' && c.slug === 'toilet' ? (toiletSex === 'male' ? 'm' : 'f') : ''; // トイレの印は、選んでいるタブ（女性用／男性用）の絵と色
    const latest = latestBySpot.get(s.id);
    const stale = latest && freshness(latest.created_at, now) === 'stale';
    const border = c.options.length ? levelColor(latest?.level) : c.color;
    const badge = latest && !stale ? `<span class="mk-badge" style="background:${levelColor(latest.level)}">${escapeHtml(lab(latest.label))}<em class="mk-time">${escapeHtml(rel(latest.created_at, now))}</em></span>` : ''; // 状況の札（空きあり）とは別に、その札の右上に小さな丸い札で何分前（タブの札と同じ見せ方・運営者の依頼 2026-12）。古い投稿は白地に⚠️
    const oldBadge = latest && stale && ageMinutes(latest.created_at, now) < 60 ? `<span class="mk-badge old">⚠️ ${escapeHtml(rel(latest.created_at, now))}</span>` : '';
    return {
      id: s.id, lat: s.lat, lng: s.lng, title: nm(s.name), live: !!latest && !stale,
      html: `<div class="mk${wc ? ` s-${wc}` : ''}${selected === s.id ? ' selected' : ''}${stale ? ' stale' : ''}${s.source === 'guide' ? ' est' : ''}${isTemp(s) ? ' temp' : ''}${s.source === 'user' ? ` userpin${(pins[s.id]?.yes ?? 1) < 2 ? ' faint' : ''}` : ''}" style="border-color:${isStoreToilet(s) && !latest ? '#0d9488' : border}">${wc ? floorIcon(wc, 18) : iconHtml('category', c.slug, c.icon, 18)}${badge || oldBadge || (isStoreToilet(s) ? `<span class="mk-tag shop">${escapeHtml(storeTag(s))}</span>` : '') || (originTag(s, c.slug, pins[s.id], t) ? `<span class="mk-tag ${originTag(s, c.slug, pins[s.id], t)!.cls}">${originTag(s, c.slug, pins[s.id], t)!.text}</span>` : '')}</div>`,
    };
  }), [visibleSpots, catById, latestBySpot, selected, now, tabCats, tab, pins, toiletSex]);

  // 館内図（会場をタップすると開く・運営者の依頼 2026-12-26。まず幕張メッセ＝lib/venueFloor.ts）
  const [floorOpen, setFloorOpen] = useState(false);
  /** 女性用・男性用・多目的の絞り込み（館内図と、下の一覧の両方・運営者の依頼 2026-12-27） */
  //  全部の会場で「女性用／男性用」のタブ（最初は女性用・外の地図の切り替えと同じ選び方を使う）。多目的は ♿ を押したときだけ
  const [floorU, setFloorU] = useState(false);
  const floorKind: FloorSex = floorU ? 'u' : toiletSex === 'male' ? 'm' : 'f';
  const setFloorKind = (k: FloorSex) => { setFloorU(k === 'u'); if (k === 'f' || k === 'm') setToiletSex(k === 'm' ? 'male' : 'female'); };
  /** 館内図の出方：dive＝吸い込まれて開いた / leave＝外へ戻る途中 */
  const [floorMove, setFloorMove] = useState<'' | 'dive' | 'leave'>('');
  const closeFloor = () => {
    if (venueDive(document.getElementById('map'), 'out', () => { setFloorOpen(false); setFloorMove(''); })) setFloorMove('leave');
    else { setFloorOpen(false); setFloorMove(''); }
  };
  const swipeFloor = useSwipeClose(() => { setFloorOpen(false); setFloorMove(''); window.dispatchEvent(new CustomEvent('evenow:home', { detail: { still: true } })); });
  const floorSpots = (p.hide ?? []).includes('toilet') || p.simple ? [] : visibleSpots.filter((s) => s.source === 'venue' && floorToilet(s.ext_id));
  const floor = floorToilet(floorSpots[0]?.ext_id)?.fl;
  const floorPins: FloorPin[] = floorSpots.map((s) => {
    const x = floorToilet(s.ext_id)!, r = latestBySpot.get(s.id);
    const old = r && freshness(r.created_at, now) === 'stale';
    const badge = !r || (old && ageMinutes(r.created_at, now) >= 60) ? (p.postable ? `<span class="mk-badge ask">${escapeHtml(FT.askLine[lang])}</span>` : '') : old ? `<span class="mk-badge old">⚠️ ${escapeHtml(rel(r.created_at, now))}</span>`
      : `<span class="mk-badge" style="background:${levelColor(r.level)}">${escapeHtml(lab(r.label))}<em class="mk-time">${escapeHtml(rel(r.created_at, now))}</em></span>`;
    return { id: s.id, x: x.x, y: x.y, side: x.side, level: x.floor, sex: floorSex(x), title: nm(s.name), label: lang === 'ja' ? x.short : x.shortEn, lv: r && !old ? r.level : undefined,
      html: `<span class="mk${old ? ' stale' : ''} s-${floorSex(x) || floorKind}" style="border-color:${levelColor(r?.level)}">${floorIcon(floorSex(x) || floorKind)}${badge}</span>` };
  });
  // 館内図の上の呼びかけ（運営者の判断 2026-12-29）。中止・延期・「今日は終了」の日は出さない。投稿の数は手元にある分＝3時間以内（lib/freshness.ts の FEED_HOURS）
  const floorIds = new Set(floorSpots.map((s) => s.id)), floorAll = reports.filter((r) => floorIds.has(r.spot_id)), floorReports = floorAll.filter((r) => now - r.created_at < FEED_HOURS * 3600_000);
  const floorLast = floorAll.reduce((m, r) => Math.max(m, r.created_at), 0);
  // 公演中は館内のトイレを大きく（運営者の判断・見本で決定 2027-01-01・v31.5）：図のトイレを押すと、すぐ下に3つのボタン
  const [mainSel, setMainSel] = useState<number | null>(null), [mainAll, setMainAll] = useState(false);
  const mainSpot = mainSel ? floorSpots.find((s) => s.id === mainSel && floorFit(floorSex(floorToilet(s.ext_id)!), floorKind)) : undefined;
  const mainPick = (id: number) => { if (!p.postable) { setSelected(id); return; } setMainSel(id); setTimeout(() => document.getElementById('tl-q')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }), 80); };
  const freeNow = floorSpots.flatMap((s) => { const x = floorToilet(s.ext_id)!, r = latestBySpot.get(s.id); return r && r.level === 0 && freshness(r.created_at, now) === 'fresh' && floorFit(floorSex(x), floorKind) ? [{ s, x, r }] : []; }).sort((a, b) => b.r.created_at - a.r.created_at).slice(0, 3);
  const floorShare = p.postable ? { main: FT.share[lang], sub: floorReports.length ? FT.shareNow[lang].replace('{n}', String(floorReports.length)).replace('{t}', rel(floorLast, now)) : FT.shareHow[lang] }
    : p.soon ? { main: FT.shareSoon[lang], sub: FT.shareSoonHow[lang] } : undefined;
  const openFloor = () => {
    if (!venueDive(document.getElementById('map'), 'in', () => { setFloorMove('dive'); setFloorOpen(true); })) { setFloorMove(''); setFloorOpen(true); }
  };

  async function post(spotId: number, value: string) {
    if (posting) return;
    const target = spotById.get(spotId);
    const sex: VoteSex = target && catById.get(target.category_id)?.slug === 'toilet' ? fixedSex(target) ?? (toiletSex === 'male' ? 'm' : 'f') : '';
    setPosting(true);
    try {
      const res = await fetch('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotId, value, sex }) });
      const data = await res.json();
      if (data.ok) {
        setReports((rs) => [{ ...data.report, event_id: p.eventId, mine: true, who: rs.find((x) => x.mine)?.who ?? 'me' }, ...rs]);
        setNow(Date.now() + skew);
        setSelected(null); setMainSel(null);
        const sp = spotById.get(spotId);
        setThanksHold(false);
        setThanks({ id: data.report.id, spotId, spot: sp?.name ?? '', label: data.report.label, level: data.report.level, at: data.report.created_at, sex: data.report.sex });
      } else {
        // 制限のときは2行（1行目＝理由、2行目＝あと何秒・何分）。改行は文の切れ目で入れる
        const w = typeof data.wait === 'number' ? data.wait : 0;
        const left = w < 60 ? t('あと約{s}秒', { s: Math.max(5, Math.ceil(w / 5) * 5) }) : t('あと約{m}分', { m: Math.ceil(w / 60) });
        const head = data.code === 'same_spot' ? t('同じ場所への投稿は1分あけてください') : data.code === 'same_value' ? t('同じ内容の投稿は30秒あけてください')
          : data.code === 'too_many' ? t('短時間の投稿が多すぎます') : '';
        setToast({ msg: head ? `${head}\n${left}` : t(data.error ?? '投稿できませんでした'), error: true });
      }
    } catch {
      // 電波が弱くて届かなかった：端末に置いておき、電波が戻ったら送る（同じ場所は新しいほうだけ）
      const at = Date.now();
      writeOutbox([...readOutbox().filter((o) => at - o.at < OUTBOX_MAX_MS && !(o.eventId === p.eventId && o.spotId === spotId && (o.sex ?? '') === sex)), { eventId: p.eventId, spotId, value, at, sex }].slice(-5));
      setSelected(null);
      setToast({ msg: t('電波が弱く、まだ送れていません。\n電波が戻ったら自動で送ります'), error: true });
    } finally {
      setPosting(false);
    }
  }

  // お礼の画面で取り消したとき（トイレ・駐車場・列・売り切れなど全部）
  useUndone((d) => { if (d.kind === 'reports') setReports((rs) => rs.filter((r) => r.id !== d.id)); setToast({ msg: undoneText(lang) }); });

  // 送れなかった投稿を、電波が戻ったら送る（ページを開いたとき・電波が戻ったとき・20秒ごと）
  const flushing = useRef(false);
  const flushOutbox = useCallback(async () => {
    if (flushing.current) return;
    const at = Date.now();
    const all = readOutbox().filter((o) => at - o.at < OUTBOX_MAX_MS);
    const mine = all.filter((o) => o.eventId === p.eventId);
    if (!mine.length) { writeOutbox(all); return; }
    flushing.current = true;
    let left = all.filter((o) => o.eventId !== p.eventId);
    let sent = 0;
    try {
      for (const o of mine) {
        try {
          const res = await fetch('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotId: o.spotId, value: o.value, sex: o.sex ?? '' }) });
          const data = await res.json().catch(() => ({}));
          if (data.ok) {
            sent++;
            setReports((rs) => [{ ...data.report, event_id: p.eventId, mine: true, who: rs.find((x) => x.mine)?.who ?? 'me' }, ...rs]);
          }
          // 制限などで受け付けられなかったものは、もう送らない
        } catch {
          left = [...left, o]; // まだ電波が弱い：置いたまま
        }
      }
    } finally {
      writeOutbox(left);
      flushing.current = false;
    }
    if (sent) { setNow(Date.now() + skew); setToast({ msg: t('電波が戻ったので、投稿を送りました') }); }
  }, [p.eventId, skew, t]);
  useEffect(() => {
    flushOutbox();
    const onOnline = () => flushOutbox();
    window.addEventListener('online', onOnline);
    const iv = setInterval(flushOutbox, POLL_MS);
    return () => { window.removeEventListener('online', onOnline); clearInterval(iv); };
  }, [flushOutbox]);

  // 開催中のイベントは、電波が弱くなっても開けるように端末に控えておく（public/sw.js）
  useEffect(() => {
    if (!p.postable || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'warm', page: location.href, live: `/api/events/${p.eventId}/live` })).catch(() => {});
  }, [p.postable, p.eventId]);


  // 下から出る画面（地点の投稿・お礼）を開いている間は、後ろのページをスクロールさせない。
  // iPhone の Safari は overflow:hidden だけでは止まらないので、body を固定して、閉じたら元の位置に戻す
  // 地図の全画面表示（後ろのページは動かさない）
  const [mapFull, setMapFull] = useState(false);
  useEffect(() => {
    if (!mapFull) return;
    const b = document.body.style, prev = b.overflow;
    b.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapFull(false); };
    window.addEventListener('keydown', esc);
    return () => { b.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [mapFull]);
  const sheetOpen = selected != null || !!thanks;
  // 下にスワイプして閉じる
  const swipeSel = useSwipeClose(() => setSelected(null));
  const swipeThanks = useSwipeClose(() => setThanks(null));
  useEffect(() => {
    if (!sheetOpen) return;
    const y = window.scrollY;
    const b = document.body.style;
    const prev = { position: b.position, top: b.top, left: b.left, right: b.right, width: b.width, overflow: b.overflow };
    Object.assign(b, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' });
    return () => {
      Object.assign(b, prev);
      window.scrollTo(0, y);
    };
  }, [sheetOpen]);

  async function votePin(spotId: number, vote: number) {
    try {
      const res = await fetch('/api/pins/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spotId, vote }) });
      const d = await res.json();
      if (d.ok) { setPins((x) => ({ ...x, [spotId]: d.stat })); setToast({ msg: vote === 1 ? t('確認ありがとうございます') : t('「見つからない」を受け付けました') }); }
      else setToast({ msg: t(d.error ?? '送れませんでした'), error: true });
    } catch { setToast({ msg: t('通信エラーが発生しました'), error: true }); }
  }
  async function reportPin(kind: 'toilet' | 'parking') {
    setPinMenu(false);
    if (!('geolocation' in navigator)) { setToast({ msg: t('この端末では現在地を使えません'), error: true }); return; }
    setToast({ msg: t('現在地を確認しています…') });
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const res = await fetch('/api/pins', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventId: p.eventId, kind, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }) });
        const d = await res.json();
        if (!d.ok) { setToast({ msg: t(d.error ?? '報告できませんでした'), error: true }); return; }
        setPins((x) => ({ ...x, [d.spotId]: d.stat }));
        if (d.spot) setAddedSpots((x) => [...x, d.spot as Spot]);
        const cat = p.categories.find((c) => c.slug === kind);
        if (cat && TOPICS.some((t) => t.id === kind)) setTab(kind);
        setToast({ msg: d.merged ? t('すでに報告がある場所でした。確認として受け付けました') : t('報告しました。ほかの人が確認すると、地図にはっきり出ます') });
      } catch { setToast({ msg: t('通信エラーが発生しました'), error: true }); }
    }, (err) => setToast({ msg: err.code === 1 ? '位置情報が許可されていません（上の「自分の位置を地図に表示する」で直し方を表示できます）' : t('現在地を取得できませんでした'), error: true }),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }
  const [pinMenu, setPinMenu] = useState(false);

  const sel = selected != null ? spotById.get(selected) : undefined;
  const selCat = sel ? catById.get(sel.category_id) : undefined;
  const selFloor = sel?.source === 'venue' ? floorToilet(sel.ext_id) : undefined; // 館内図のトイレ
  const selSplit = !!sel && selCat?.slug === 'toilet' && fixedSex(sel) === null; // 女性用と男性用の両方があるトイレ
  const selLast = sel ? lastToilet.get(sel.id) : undefined; // 1時間をすぎた最後の投稿（トイレ）
  const selLatest = sel ? selLast ?? latestBySpot.get(sel.id) : undefined;
  const selPosts = sel ? reports.filter((r) => r.spot_id === sel.id && (sexSees(r.sex, toiletSex === 'male' ? 'm' : 'f') || hasFixedSex(sel))).slice(0, 5) : [];
  const fresh = reports.filter((r) => spotById.has(r.spot_id) && freshness(r.created_at, now) === 'fresh');
  const newest = reports.find((r) => spotById.has(r.spot_id));

  /** 状況のピル（投稿なし・古い情報も同じ見た目で） */
  const pill = (latest: Report | undefined) => latest
    ? <span className={`status-pill ${freshness(latest.created_at, now) !== 'fresh' ? 'stale' : ''}`} style={{ background: levelColor(latest.level) }}>{latest.label}</span>
    : <span className="status-pill none">{t('投稿なし')}</span>;
  const when = (s: Spot, latest: Report | undefined) => {
    const c = statusBySpot.get(s.id);
    if (latest && lastToilet.get(s.id) === latest) return <>{FT.lastPost[lang]} {rel(latest.created_at, now)}</>;
    if (!latest || !c) return '';
    // 何分前かを太字で目立たせる（古い情報はオレンジ＋⚠️）
    if (c.stale) return lang !== 'ja' ? <strong className="ago old">{makeTx(lang)('⚠️ from {t}', { t: rel(latest.created_at, now) })}</strong> : <><strong className="ago old">⚠️ {rel(latest.created_at, now)}</strong>の情報</>;
    return <><strong className="ago">{rel(latest.created_at, now)}</strong>・{consensusNote(c, lang, lab)}</>;
  };

  /** 公認ページの「現地スタッフ」の札（来場者の投稿とは分けて出す。30分を過ぎたら薄く・3時間で消える・日本語版だけ） */
  const staffBadge = (spotId: number) => {
    const st = staff[spotId];
    if (!st || lang !== 'ja' || now - st.created_at > STAFF_SHOW_MS) return null;
    const lv = staffLevel(st.kind, st.level);
    if (!lv) return null;
    const old = now - st.created_at > STAFF_STALE_MS;
    const to = st.guide === 'shuttle' ? 'シャトルバス' : st.guide ? spotById.get(Number(st.guide))?.name : '';
    const q = staffQueueText(st.queue);
    return (
      <span className={`staff-badge ${old ? 'old' : ''}`}>
        <span className="sb-who"><b>現地スタッフ</b>更新：{rel(st.created_at, now)}</span>
        <span className="sb-big"><span className={`sb-lv tone-${lv.tone}`}>{lv.label}</span>{lv.sub && lv.tone !== 'off' ? lv.sub : ''}</span>
        {old && <span className="sb-sub">30分以上前の情報です</span>}
        {!old && q && <span className="sb-sub">入口の車の列：<b>{q}</b></span>}
        {!old && to && <span className="sb-sub">→ <b>{to}</b>へご案内中</span>}
      </span>
    );
  };

  // 「いまの混雑」の行は、ページのいちばん上（ヘッダーの下）の置き場所へ送る（描画はブラウザに着いてから）
  const [nowSlot, setNowSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setNowSlot(document.getElementById('now-slot')); }, []);
  // 投稿を促す帯の「ぽよん」（案A・運営者の判断 2026-12）：毎回だとうるさいので、このページで最初にシートを開いたときだけ。
  // このページで投稿したことがある人には出さない（動きを減らす設定の人には CSS で止める）
  const ctaShown = useRef(false);
  const [ctaPop, setCtaPop] = useState(false);
  useEffect(() => {
    if (selected == null) return;
    if (!ctaShown.current && !reports.some((r) => r.mine)) { ctaShown.current = true; setCtaPop(true); } else setCtaPop(false);
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  // 地図（タブのすぐ下・選んだ種類だけ）。最初から指で動かせる（運営者の依頼 2026-12-26） 
      // 会場の位置も、位置の分かる施設も無いとき（会場が市区町村までしか分からない・2026-12）は地図を出さない（一覧だけ）
  const mapCard = !p.simple && !(p.geo && !p.center && !p.spots.some((s) => !s.generic && (s.lat || s.lng))) && (
        <div className={`topic-card map-card map-top ${mapFull ? 'full' : ''}`} id="map" style={{ scrollMarginTop: 70 }}>
          <div className="live-map">
            {/* 地図を大きく（全画面）／元に戻す */}
            <button type="button" className="map-full-btn" onClick={() => setMapFull((v) => { if (!v) window.dispatchEvent(new Event('evenow:map-full')); return !v; })}
              aria-label={t(mapFull ? '地図を閉じる' : '地図を大きく見る')}>{mapFull ? `✕ ${t('閉じる')}` : `⤢ ${t('大きく')}`}</button>
            <LeafletMap canvas={p.canvas} geo={p.geo} center={p.center} venueLevel={level} markers={markers} shapes={level === 'sure' ? mapShapes : mapShapes.filter((sh) => sh.style !== 'venue')} wheelAfterTouch
              onMarkerClick={setSelected} focus={sel && !sel.generic && !floorInside(sel) ? { lat: sel.lat, lng: sel.lng } : null} flyTo={flyTo} locate={p.geo} lang={lang} onVenueClick={floor ? openFloor : undefined} />
            {/* 会場の中へ（案C・運営者の判断 2026-12-26）：旗の「中へ ›」と、地図の下の黄色い帯。どちらも1回押すと館内図が開く。帯はトイレのタブだけ */}
            {floor && tab === 'toilet' && (
              <button type="button" className="floor-bar" onClick={openFloor}>
                <span className="fb-ic" aria-hidden>🚪</span>
                <span className="fb-tx">{lang === 'ja' ? `${(floor.title ?? floor.venue)}${FT.inside.ja}` : `${FT.inside[lang]}: ${floor.en}`}<small>{FT.sub[lang].replace('{n}', String(floorPins.length))}</small></span>
                <b aria-hidden>›</b>
              </button>
            )}
            <div className="legend">
              {/* 色の意味は、いま選んでいるタブの投稿の選択肢そのもの（駐車場なら 空きあり／残りわずか／満車）。1行に収めるため短い言い方 */}
              {legendOpts.map((o) => { const full = lab(o.label); return <span key={o.value} title={full}><i style={{ background: levelColor(o.level) }} />{full.split(/[・（(]/)[0]}</span>; })}
              <span title={t('情報なし')}><i style={{ background: '#94a3b8' }} />{lang === 'ja' ? 'なし' : t('情報なし')}</span>
              <span title={t('点線＝{n}分以上前', { n: FRESH_MIN })}><i className="stale-i" />{lang === 'ja' ? `${FRESH_MIN}分前〜` : t('{n}分以上前', { n: FRESH_MIN })}</span>
              {visibleSpots.some((s) => s.source === 'guide') && <span><i className="est-i" />{t('破線の枠＝位置は目安')}</span>}
              {tab === 'toilet' && visibleSpots.some((x) => isStoreToilet(x) && !x.generic) && <span title={t('お店・駅・公共施設のトイレ')}><i className="shop-i" />{t('お店・駅など')}</span>}
              {tabTemps.some(placed) && <span title={t('臨時・仮設（公式）')}><i className="temp-i" />{lang === 'ja' ? (tab === 'toilet' ? '仮設' : '臨時') : t('臨時・仮設（公式）')}</span>}
            </div>
            {tabTemps.some((s) => !placed(s)) && (
              <a className="temp-unplaced" href={`#topic-${tab}`} onClick={(e) => { e.preventDefault(); document.getElementById(`topic-${tab}`)?.scrollIntoView({ behavior: 'smooth' }); }}>
                🟧 {t(tab === 'toilet' ? '仮設トイレ {n}か所は位置が未確認です（下の一覧へ）' : tab === 'shuttle' ? 'シャトルバス乗り場 {n}か所は位置が未確認です（下の一覧へ）' : '臨時駐車場 {n}か所は位置が未確認です（下の一覧へ）', { n: tabTemps.filter((s) => !placed(s)).length })} ›
              </a>
            )}
            {p.venuePrev && <p className="muted small" style={{ margin: '6px 0 0' }}>📍 {t('会場の位置は前回の開催を参考にしています。今年の会場は公式サイトでご確認ください')}</p>}
            {(visibleSpots.some((s) => s.source === 'osm') || p.shapes.some((sh) => sh.style === 'venue')) && (
              <div className="legend-credit">{t('施設・会場の範囲の一部：')}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a></div>
            )}
          </div>
          {p.geo && <LocateNote t={t} />}
          {/* 来場者の場所の報告（地図のすぐ下） */}
          {p.geo && p.postable && pinUsable && (
            <div className="pin-report">
              {!pinMenu ? (
                <button type="button" className="pin-cta" onClick={() => setPinMenu(true)}>
                  <span className="pin-cta-plus" aria-hidden>＋</span>
                  <span className="pin-cta-txt">{t('地図にないトイレ・駐車場を報告')}<small>{t('いる場所で押すだけ・位置はこの1回だけ送信')}</small></span>
                </button>
              ) : (
                <div className="pin-menu">
                  <div className="small">{t('いる場所に何がありますか？（位置はこの1回だけ送ります）')}</div>
                  <div className="pin-btns">
                    {!(p.hide ?? []).includes('toilet') && <button type="button" className="chip-btn" onClick={() => reportPin('toilet')}><IcoText t={t('🚻 トイレ')} /></button>}
                    <button type="button" className="chip-btn" onClick={() => reportPin('parking')}><IcoText t={t('🅿️ 駐車場')} /></button>
                    <button type="button" className="chip-btn ghost" onClick={() => setPinMenu(false)}>{t('やめる')}</button>
                  </div>
                </div>
              )}
                </div>
              )}
        </div>
      );
  // ポップアップは、ふつうのイベントで自分でトイレのタブを押したときだけ。館内図のある会場や自動で開いたときは、女性用・男性用のタブの上で1行聞く（画面をふさがない）
  const askSex = sexAsk && !indoor && toiletTap && tab === 'toilet' && spotsOf(['toilet']).length > 0;
  /** 外の地図のトイレの「女性用／男性用」（館内図のタブと同じ見た目） */
  const sexTabs = (
    <div className="sex-tabs" role="group" aria-label={t('トイレの種類')}>
      {sexAsk && <p className="vf-ask">{FT.askSex[lang]}</p>}
      <div className="vf-kinds">{(['f', 'm'] as const).map((k) => { const v = k === 'f' ? 'female' : 'male'; return <button key={k} type="button" className={`k-${k}${toiletSex === v ? ' on' : ''}`} aria-pressed={toiletSex === v} onClick={() => setToiletSex(v)}><SexMark sex={k} lang={lang} />{sexStatus(v)}</button>; })}</div>
      <p className="vf-unsplit">{FT.unsplit[lang]}</p>
    </div>
  );
  // 会場の外（折りたたみの中）：駐車場・バスと、外のトイレがあるときだけトイレ
  const outTopics = topics.filter((x) => x.id !== 'toilet' || spotsOf(x.cats).some((sp) => sp.source !== 'venue' && !isTemp(sp)));
  /** 種類ごとのカード（駐車場・シャトルバス・トイレ） */
  const topicCard = (tp: (typeof TOPICS)[number], out = false) => {
        const inside = indoor && tp.id === 'toilet' && !out; // 会場の中のトイレ（と公式の仮設）だけ
        const spots = visibleSpots.filter((s) => (inside ? (s.source === 'venue' && !!floorToilet(s.ext_id)) || isTemp(s) : out ? s.source !== 'venue' && !(tp.id === 'toilet' && isTemp(s)) : !floorInside(s)) && (tp.cats as readonly string[]).includes(catById.get(s.category_id)?.slug ?? '') && catById.get(s.category_id)!.options.length > 0 && (tp.id !== 'toilet' || inside || sexOk(s)));
        const official = p.official?.[tp.id]?.trim() ?? '';
        if (hiddenSet.has(tp.id) || (!spots.length && !official && !tp.always)) return null;
        const cat = p.categories.find((c) => (tp.cats as readonly string[]).includes(c.slug));
        const postAt = (s: Spot) => (latestBySpot.get(s.id) ?? lastToilet.get(s.id))?.created_at ?? 0;
        // 並び：投稿がある場所（新しい順）→ 投稿がない場所（登録順）。多いときは3か所まで出して残りは畳む
        // 現在地があれば、自分から近い順（位置が分からないものは最後）
        const all = !inside && (me || distBase) ? [...spots].sort((a, b) => distOf(a) - distOf(b) || a.sort - b.sort)
          : [...spots].sort((a, b) => (postAt(b) - postAt(a)) || a.sort - b.sort);
        // 案T3（運営者の判断・2026-11）：公式の臨時・仮設を一番上にまとめて全部出し、その下に「ふだんの〜」（近い順・多ければ畳む）
        const temps = all.filter(isTemp);
        const sorted = all.filter((s) => !isTemp(s) && (!inside || floorFit(floorSex(floorToilet(s.ext_id) ?? { name: '' }), floorKind)));
        // 館内図を女性用などでしぼったときは、空いている所から（30分以内の投稿：空いている → 少し並ぶ → 長い列。そのあとに古い投稿・投稿なし・運営者の依頼 2026-12-27）
        const freeRank = (s: Spot) => { const r = latestBySpot.get(s.id); return r && freshness(r.created_at, now) === 'fresh' ? r.level ?? 5 : 9; };
        const byFree = inside && sorted.some((s) => freeRank(s) < 9);
        if (byFree) sorted.sort((a, b) => freeRank(a) - freeRank(b)); // 同じ状況のなかは投稿の新しい順のまま
        const nearestId = me && sorted[0] && placed(sorted[0]) ? sorted[0].id : null;
        const open = expanded.has(tp.id) || sorted.length <= 4;
        const shown = open ? sorted : sorted.slice(0, 3);
        const tempTitle = tp.id === 'toilet' ? '仮設トイレ（公式の案内）' : tp.id === 'shuttle' ? 'シャトルバス乗り場（公式の案内）' : '臨時駐車場（公式の案内）';
        const usualTitle = tp.id === 'toilet' ? 'ふだんのトイレ' : tp.id === 'shuttle' ? 'そのほかの乗り場' : 'ふだんの駐車場';
        // 「会場名＋駐車場」で引っかかるよう、日本語版は「○○周辺の駐車場」と書く（運営者の依頼 2026-12）
        const near = p.venueName && level !== 'none' ? p.venueName : p.areaName;
        const usualLabel = inside ? t('会場の中のトイレ') : lang === 'ja' && near && tp.id !== 'shuttle' ? `${near}周辺の${tp.id === 'toilet' ? 'トイレ' : '駐車場'}` : t(usualTitle);
        // 公式の臨時・仮設の見出しも、日本語版は地名つき（「大曲の臨時駐車場（公式の案内）」）
        //（長くて折り返さないよう、地名つきのときは「公式の案内」を下の小さな文字へ移す）
        const areaHead = lang === 'ja' && p.areaName && p.areaName.length <= 8 && tp.id !== 'shuttle';
        const tempLabel = areaHead ? `${p.areaName}の${tp.id === 'toilet' ? '仮設トイレ' : '臨時駐車場'}` : t(tempTitle);
        const row = (s: Spot, temp = false) => {
          const last = lastToilet.get(s.id), latest = last ? undefined : latestBySpot.get(s.id);
          return (
            <button key={s.id} id={`spot-${s.id}`} className={`tc-row spot-item ${inside ? 'in-row' : ''} ${temp ? 'temp-row' : ''} ${highlight === s.id ? 'highlight' : ''}`} onClick={() => setSelected(s.id)}>
              <span className="tc-name"><span className="spot-name">{!temp && !inside && (() => { const tg = originTag(s, catById.get(s.category_id)?.slug, pins[s.id], t); return tg ? <span className={`origin-tag ${tg.cls}`}>{tg.text}</span> : null; })()}{nearestId === s.id && <span className="origin-tag nearest">{t('いちばん近い')}</span>}{inside ? floorTitle(nameParts(s).title) : nameParts(s).title}</span>
                {inside && floorToilet(s.ext_id) ? <FloorFacts toilet={floorToilet(s.ext_id)!} lang={lang} list /> : <Chips s={s} />}{/* 「投稿なし」は出さない（運営者の依頼 2026-12：くり返しで読みにくい） */}{staffBadge(s.id)}
                {temp && (() => { const src = srcOf(s, p.officialUrl); return src ? <span className="src-line">{lang === 'ja' ? `出典：${src.host}${src.date ? `・${src.date} 確認` : ''}` : `Source: ${src.host}${src.date ? ` (${src.date})` : ''}`}</span> : null; })()}</span>
              {/* 投稿があっても行の高さを変えない（運営者の依頼 2026-12）：状況の札の下に小さく「何分前」だけ。「1人の投稿」「あなたの投稿」はシートで */}
              {latest && <span className="tc-st">{pill(latest)}<small className={`tc-ago ${statusBySpot.get(s.id)?.stale ? 'old' : ''}`}>{statusBySpot.get(s.id)?.stale ? '⚠️ ' : ''}{rel(latest.created_at, now)}</small></span>}{last && <span className="tc-st last"><b>{lab(last.label)}</b><small>{FT.lastPost[lang]}</small><small>{rel(last.created_at, now)}</small></span>}<span className="tc-arrow" aria-hidden>›</span>
            </button>
          );
        };
        const single = spots.length === 1 ? spots[0] : undefined;
        const singleLatest = single ? lastToilet.get(single.id) ?? latestBySpot.get(single.id) : undefined;
        return (
          <div key={tp.id} className={`topic-card colored ${inside || tab === tp.id ? '' : 'tab-off'}`} role={inside ? undefined : 'tabpanel'} id={`topic-${tp.id}${out && tp.id === 'toilet' ? '-out' : ''}`} style={{ ['--c' as string]: cat?.color ?? '#64748b', scrollMarginTop: 70 }}>
            <div className="tc-head">
              <span className="tc-icon">{cat && <KindIcon kind="category" slug={cat.slug} emoji={cat.icon} size={20} />}</span>
              {/* 「イベント名＋駐車場」「イベント名＋トイレ」で検索に引っかかるよう、見出しにイベント名を小さく入れる（運営者の依頼 2026-12） */}
              <h2 className="tc-h">{lang === 'ja' && <small className="tc-ev">{p.eventName}の</small>}{out && tp.id === 'toilet' ? t('会場の外のトイレ') : t(tp.title)}{lang === 'ja' && tp.id !== 'shuttle' && <small className="tc-ev2">{tp.id === 'parking' ? '・空き情報・混雑状況' : '・混雑状況'}</small>}</h2>
              {single ? (singleLatest ? pill(singleLatest) : null) : spots.length > 1 ? <span className="muted small" style={{ fontWeight: 800 }}>{t('{n}か所', { n: inside ? sorted.length + temps.length : spots.length })}</span> : null}
            </div>
            {single && staff[single.id] && <div style={{ padding: '0 10px' }}>{staffBadge(single.id)}</div>}
            {single && singleLatest && (
              <div className={`tc-when ${highlight === single.id ? 'highlight' : ''}`} id={`spot-${single.id}`}>
                {t('現地の投稿')}・{when(single, singleLatest)}{singleLatest.mine && <span className="mine-tag">{t('あなたの投稿')}</span>}
              </div>
            )}
            {tp.id === 'toilet' && (() => {
              // 会場まわりのトイレの「多い・少ない」（地図上の数から。仮設・常設を合わせて、来場者の報告は数えない）
              const n = visibleSpots.filter((s) => catById.get(s.category_id)?.slug === 'toilet' && !s.generic && s.source !== 'user').length;
              if (!n || p.simple || indoor) return null;
              const level = n >= 9 ? '多め' : n >= 4 ? 'ふつう' : '少なめ';
              return <div className={`tc-amount ${level === '少なめ' ? 'few' : ''}`}>{t('会場まわりのトイレ：')}<strong>{t(level)}</strong>{t('（地図上で{n}か所）', { n })}</div>;
            })()}
            {!inside && spots.length > 1 && (me || distBase) && spots.some(placed) && (
              <div className="near-bar">
                {me ? <span className="near-on">{t('📍 自分から近い順')}</span> : <span className="near-on venue"><IcoText t={t(level === 'vague' ? '🚩 会場付近から近い順' : '🚩 会場から近い順')} /></span>}
                {!me && meFar && <span className="muted small">{t('会場から離れているので、会場からの方角で表示しています')}</span>}
              </div>
            )}
            {spots.length > 1 && (
              <div className="tc-rows">
                {temps.length > 0 && (
                  <>
                    <div className="tc-sec temp">🟧 {tempLabel} {t('{n}か所', { n: temps.length })}<small>{areaHead ? '公式の案内・当日だけ' : t('イベント当日だけ')}</small></div>
                    {temps.map((s) => row(s, true))}
                    {sorted.length > 0 && <div className="tc-sec">{usualLabel} {t('{n}か所', { n: sorted.length })}{!inside && (me || distBase) && <small>{t('（近い順）')}</small>}</div>}
                  </>
                )}
                {inside && <FloorOnly kind={floorKind} n={sorted.length} lang={lang} free={byFree} />}
                {shown.map((s) => row(s))}
                {!open && <button className="tc-more" onClick={() => setExpanded((x) => new Set(x).add(tp.id))}>{t('ほかの{n}か所を表示', { n: sorted.length - 3 })} ▾</button>}
                {/* 開いたあとも閉じられるように（閉じたらカードの先頭へ戻す） */}
                {open && sorted.length > 4 && (
                  <button className="tc-more" onClick={() => {
                    setExpanded((x) => { const n = new Set(x); n.delete(tp.id); return n; });
                    const el = document.getElementById(`topic-${tp.id}`);
                    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
                  }}>{t('閉じる')} ▴</button>
                )}
              </div>
            )}
            {(() => {
              const traffic = tp.id === 'parking' ? p.official?.traffic?.trim() ?? '' : '';
              // 「臨時駐車場あり」のような一言だけの案内は、上のオレンジの一覧と同じ内容なので出さない（2026-12）
              const trivial = temps.length > 0 && official.replace(/[\s。、・]/g, '').length <= 12 && /臨時|仮設|特設|シャトル|あり|有り|あります/.test(official);
              const officialText = trivial ? '' : official;
              if (!officialText && !traffic) return null; // 公式の案内が無いときは枠ごと出さない
              const long = officialText.length + traffic.length > 70;
              const body = (
                <>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{officialText || <span className="none">{t('未確認')}</span>}</div>
                  {traffic && <div className="tc-traffic"><IcoText t={t('🚧 交通規制：')} />{traffic}</div>}
                </>
              );
              return long ? (
                <details className="tc-off">
                  <summary><span className="src-tag official">{t('公式情報')}</span><span className="tc-off-preview">{officialText.slice(0, 34)}…</span><span className="tc-off-more">{t('続きを見る')}</span></summary>
                  {body}
                </details>
              ) : (
                <div className="tc-off"><span className="src-tag official">{t('公式情報')}</span>{body}</div>
              );
            })()}
            {tp.id === 'shuttle' && p.officialUrl && (
              /* シャトルバスの時刻は公式で確かめてもらう（運営者の依頼 2026-12：時刻は変わりやすい。ここには書かれている要点だけ） */
              <div className="tc-links">
                <div className="tc-links-row"><a className="tc-link" href={p.officialUrl} target="_blank" rel="noopener noreferrer">{t('🕒 時刻表は公式サイトで')}</a></div>
                <p className="tc-links-note">{t('運行時間・時刻の変更は公式の案内でご確認ください')}</p>
              </div>
            )}
            {tp.id === 'parking' && (p.officialUrl || p.officialX) && (
              /* 案A（運営者の判断 2026-12）：公式の最新情報へのリンク。公式 X は公式サイトに貼ってあるものだけ・埋め込みはしない */
              <div className="tc-links">
                <div className="tc-links-row">
                  {p.officialUrl && <a className="tc-link" href={p.officialUrl} target="_blank" rel="noopener noreferrer">🔗 {t('公式サイト')}</a>}
                  {p.officialX && <a className="tc-link x" href={`https://x.com/${p.officialX}`} target="_blank" rel="noopener noreferrer">𝕏 {t('公式X')}</a>}
                </div>
                <p className="tc-links-note">{t('当日の変更は公式の案内でご確認ください')}</p>
              </div>
            )}
            {single && (
              <button className={`tc-btn spot-item ${p.postable ? 'primary' : ''}`} onClick={() => setSelected(single.id)}>
                {t(p.postable ? '{x}のいまを投稿する' : '{x}の状況を見る', { x: t(tp.title) })}
              </button>
            )}
          </div>
        );
      };

  if (p.goodsOnly) return offlineAt ? <p className="offline-bar">📶 電波が弱いため、{clockTime(offlineAt)}に端末に控えた内容を表示しています</p> : null;

  return (
    <section id="live" className="live-cards" style={{ scrollMarginTop: 70 }}>
      {offlineAt && (
        <div className="offline-bar" role="status">
          <span aria-hidden="true">📶</span>
          <span>{t('電波が弱いため、{time}に端末に控えた内容を表示しています。地図・一覧は使えます', { time: clockTime(offlineAt) })}</span>
        </div>
      )}
      {/* タブの上は1行だけ：「いまの混雑」と、最終更新（または投稿の受付について） */}
      {/* いちばん目立つ見出し：このページで何が分かるか（「駐車場・トイレの『今』がわかる」）と、最終更新 */}
      {/* ページのいちばん上の「最終更新 ○分前」「⚠️ ○分前の情報」は出さない（運営者の判断 2026-12：タブ・地図の札に何分前を出すようにしたため重なる）。
          投稿の受付外（開催前など）の理由だけ出す */}
      {nowSlot && !p.postable && newest && createPortal(<div className="now-bar"><span className="nb-sub one-line">{t(p.postBlockedReason)}</span></div>, nowSlot)}
      {!newest && !p.postable && (p.stopped || !p.hall) && (p.stopped ? <p className="nb-how">{p.postBlockedReason}</p> :
        <p className="nb-how">👥 {t('当日は、来場者の「空いてる・混んでる」がここに出ます。いまは地図で駐車場・トイレの場所を確認できます')}</p>
      )}

      {!indoor && <div className={`ev-tabs seg ${tabIds.length === 2 ? 'two' : ''}`} role="tablist" aria-label={t('表示の切り替え')} ref={tabsRef} style={{ ['--n' as string]: tabIds.length }}>
        {topics.map((tp) => {
          // トイレのタブは、いま選んでいる女性用・男性用の施設だけで数えて状況を出す（男女の混雑を分けて出す・2026-12）
          const spots = spotsOf(tp.cats).filter((s) => tp.id !== 'toilet' || sexOk(s));
          const cat = p.categories.find((c) => (tp.cats as readonly string[]).includes(c.slug));
          // 最新の状況（複数か所なら一番新しく投稿があった場所）
          const best = spots.map((s) => latestBySpot.get(s.id)).filter(Boolean).sort((a, b) => b!.created_at - a!.created_at)[0];
          const stale = best && freshness(best.created_at, now) === 'stale';
          // タブは「何か所載っているか（臨時・仮設は別に）」と「どんな状況が混ざっているか（色の点）」「最新の投稿が何分前か」
          const freshR = spots.map((s) => latestBySpot.get(s.id)).filter((r): r is Report => !!r && freshness(r.created_at, now) !== 'stale');
          const kinds = [...new Map(freshR.map((r) => [r.label, r.level] as const)).entries()].sort((x, y) => x[1] - y[1]);
          // 近くの駐車場が満車の投稿があり、公式の臨時駐車場があるときは、タブを押すと臨時駐車場の一覧へ（次の行き先へ案内する・2026-12）
          // 言い切るのは2人以上の投稿で意見がそろっているときだけ。1人だけなら「空き情報 1件」と弱めて出す（運営者の判断 2026-12）
          const agree = spots.reduce((n, sp) => { const c = statusBySpot.get(sp.id); return n + (c && !c.stale && !c.split ? c.count : 0); }, 0);
          const firm = kinds.length === 1 && agree >= 2;
          const weakText = kinds.length === 1 ? (kinds[0][1] <= 0 ? t('空き情報') : tp.id === 'parking' && kinds[0][1] >= 3 ? t('満車情報') : t('混雑情報')) : '';
          const livePts = spots.filter((sp) => !sp.generic && freshR.some((r) => r.spot_id === sp.id)).map((sp) => [sp.lat, sp.lng] as [number, number]);
          const toTemp = tp.id === 'parking' && kinds.some(([, lv]) => lv >= 3) && spots.some(isTemp);
          return (
            <button key={tp.id} type="button" role="tab" aria-selected={tab === tp.id} aria-controls={`topic-${tp.id}`}
              className={`ev-tab ${tab === tp.id ? 'on' : ''}`} style={{ ['--c' as string]: cat?.color ?? '#64748b' }}
              onClick={(e) => {
                openTab(tp.id);
                if (toTemp) { setTimeout(() => document.getElementById('topic-parking')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); return; }
                // 札を押したときは、投稿のある施設へ地図を寄せる
                if ((e.target as HTMLElement).closest('.et-badge') && livePts.length) {
                  setFlyTo({ pts: livePts, key: Date.now() });
                  setTimeout(() => document.getElementById('map')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
                }
              }}>
              <span className="et-head"><span className="et-icon">{cat && <KindIcon kind="category" slug={cat.slug} emoji={cat.icon} size={16} />}</span>
              <span className="et-name">{tp.id === 'shuttle' ? t('バス') : t(tp.title)}</span></span>
              {/* 何か所載っているか（臨時・仮設は別に）。ファーストビューで「何が得られるか」が一目で分かるように */}
              {(() => {
                const temp = spots.filter(isTemp).length, count = spots.filter((s) => !floorInside(s)).length; // 館内図だけのトイレは数えない（下の一覧と同じ数に）
                if (!spots.length) return <span className="et-count">{t('公式の案内')}</span>;
                return <span className="et-count">{tp.id === 'shuttle' ? t('乗り場 {n}', { n: count }) : t('{n}か所', { n: count })}
                  {temp && tp.id !== 'shuttle' ? <em>{t(tp.id === 'toilet' ? '（仮設{n}）' : '（臨時{n}）', { n: temp })}</em> : null}</span>;
              })()}
              {/* 投稿があるときだけ、タブの右上の角に札（案B・運営者の判断 2026-12：タブの高さをそろえ、投稿があることを目立たせる）。
                  駐車場は「近隣空きあり」のように「近隣」を付ける（会場まわりの駐車場の状況のため・運営者の依頼 2026-12） */}
              {best && !stale ? (
                <span className="et-badge" title={kinds.map(([l]) => lab(l)).join(' / ')}
                  style={{ background: kinds.length === 1 ? levelColor(kinds[0][1]) : '#fff', color: kinds.length === 1 ? '#fff' : 'var(--ink)' }}>
                  {kinds.length > 1 && kinds.map(([label, level]) => <i key={label} style={{ background: levelColor(level) }} />)}
                  {kinds.length === 1 && (firm
                    ? <span>{tp.id === 'parking' ? t('近隣') : ''}{lab(kinds[0][0]).split(/[・（(]/)[0]}</span>
                    : <span>{weakText}{t(' {n}件', { n: Math.max(agree, 1) })}</span>)}
                  {!toTemp && (tabIds.length === 2 || kinds.length > 1) && <b>{rel(best.created_at, now)}</b>}
                  {toTemp && <b className="to-temp">{t('臨時へ ›')}</b>}
                </span>
              ) : best && ageMinutes(best.created_at, now) < 60 ? <span className="et-badge old"><b>⚠️ {rel(best.created_at, now)}</b></span>
                : null /* タブの「投稿なし」も出さない（2026-12：投稿があるときだけ状況を出す） */}
            </button>
          );
        })}
        {hasFood && (
          <button type="button" role="tab" aria-selected={tab === 'food'} aria-controls="topic-food" className={`ev-tab ${tab === 'food' ? 'on' : ''}`} style={{ ['--c' as string]: '#ea580c' }} onClick={() => openTab('food')}>
            <span className="et-head"><span className="et-icon" aria-hidden>🍢</span><span className="et-name">{t('屋台')}</span></span>
            <span className="et-val none">{foodSpots.length + foodAreas.length ? t('{n}か所', { n: foodSpots.length + foodAreas.length }) : t('場所の案内')}</span>
          </button>
        )}
      </div>}

      {!indoor && tab === 'toilet' && sexTabs}
      {indoor && floor ? (
        <>
          {p.hall && liveMain && (
            <div className="tl" id="inside" style={{ scrollMarginTop: 70 }}>
              <div className="tl-h"><i aria-hidden><Ico n="toilet" /></i><div><h2>{p.postable ? 'いまのトイレの列' : '館内のトイレ'}</h2><small>{p.postable ? '色で混み具合がわかります' : p.soon ? '当日は、ここに列の様子が出ます' : `${floorPins.length}か所`}</small></div></div>
              <div className="tl-in">
                <VenueFloor floor={floor} pins={floorPins} lang={lang} ask={sexAsk} kind={floorKind} onKind={(k) => { setMainSel(null); setFloorKind(k); }} onPick={mainPick} noTitle main={{ sel: mainSel }} onBig={() => { setFloorMove(''); setFloorOpen(true); }}>
                  {p.postable && (mainSpot ? (
                    <div className="tl-q" id="tl-q" style={{ scrollMarginBottom: 14 }}>
                      <p className="n"><FloorBadge toilet={floorToilet(mainSpot.ext_id)!} lang={lang} /><b>{floorTitle(mainSpot.name)}</b></p>
                      <h3>ここの列は、いまどうですか？</h3>
                      <div className="option-band ppl" role="group" aria-label="列の様子">{(catById.get(mainSpot.category_id)?.options ?? []).map((o) => <button key={o.value} type="button" className="band-btn" disabled={posting} onClick={() => void post(mainSpot.id, o.value)}><LineIco v={o.value} />{o.label.split(/[・（(]/)[0]}</button>)}</div>
                      <p className="tl-x"><button type="button" onClick={() => setSelected(mainSpot.id)}>このトイレのくわしい情報 ›</button><button type="button" onClick={() => setMainSel(null)}>やめる</button></p>
                    </div>
                  ) : <p className="tl-tap">👆 使ったトイレを押して、列を教える</p>)}
                  {freeNow.length > 0 && <div className="tl-f"><h3>いま空いているトイレ</h3>{freeNow.map(({ s, x, r }) => <button key={s.id} type="button" onClick={() => { setMainSel(s.id); setTimeout(() => document.querySelector('.tl .vf-lv')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); }}><span><FloorBadge toilet={x} lang={lang} /><b>{floorTitle(s.name)}</b></span><strong style={{ background: levelColor(0) }}>{lab(r.label)}<small>{rel(r.created_at, now)}</small></strong></button>)}</div>}
                  <button type="button" className="tl-all" aria-expanded={mainAll} onClick={() => setMainAll(!mainAll)}>{mainAll ? '一覧を閉じる ▴' : `全部のトイレの一覧 ▾`}</button>
                </VenueFloor>
              </div>
            </div>
          )}
          {p.hall && !liveMain && (() => {
            // いま分かっている混み具合（30分以内の投稿の、いちばん新しいもの）を1行に
            const r = p.spots.filter((s) => s.source === 'venue').map((s) => latestBySpot.get(s.id)).filter((x): x is Report => !!x && freshness(x.created_at, now) === 'fresh').sort((a, b) => b.created_at - a.created_at)[0];
            const n = p.spots.filter((s) => s.source === 'venue').length;
            return (
              <button type="button" className="hall-t" aria-expanded={toiletOpen} aria-controls="inside" onClick={() => setToiletOpen(!toiletOpen)}>
                <i aria-hidden><Ico n="toilet" /></i><span><b>{p.postable ? 'いまのトイレの列' : '館内のトイレ'}</b><small>{r ? `${floorTitle(p.spots.find((s) => s.id === r.spot_id)?.name ?? '')}` : !p.postable ? `${n}か所・館内図で見る${p.soon ? '・当日は列の様子も' : ''}` : floorLast ? `最後の投稿 ${rel(floorLast, now)}・${lab(floorAll.find((x) => x.created_at === floorLast)?.label ?? '')}` : 'まだ投稿なし・最初の1人になりませんか？'}</small></span>
                {r && <span className="gd-v"><b style={{ background: levelColor(r.level) }}>{lab(r.label)}</b><small>{rel(r.created_at, now)}</small></span>}<em aria-hidden style={{ fontStyle: 'normal' }}>{toiletOpen ? '▴' : '▾'}</em>
              </button>
            );
          })()}
          {(!p.hall || (toiletOpen && !liveMain)) && <div className="topic-card map-card indoor-card" id="inside" style={{ scrollMarginTop: 70 }}>
            <VenueFloor floor={floor} pins={floorPins} lang={lang} ask={sexAsk} kind={floorKind} onKind={setFloorKind} onPick={setSelected} share={floorShare} noTitle={p.hall && !!floorShare} onBig={() => { setFloorMove(''); setFloorOpen(true); }} />
          </div>}
          {/* 閉じているときも一覧は HTML に残す（検索エンジンのため） */}
          <div hidden={p.hall && !(liveMain ? mainAll : toiletOpen)}>{TOPICS.filter((x) => x.id === 'toilet').map((x) => topicCard(x))}</div>
          {!p.hall && <details className="topic-card around-card" id="around" open={parkOpen} onToggle={(e) => setParkOpen(e.currentTarget.open)} style={{ scrollMarginTop: 70 }}>
            <summary><span aria-hidden>🗺️</span><b>{t('会場の外を見る')}</b>
              <small>{outTopics.map((x) => (x.id === 'shuttle' ? t('バス') : t(x.title))).join(lang === 'ja' ? '・' : ' / ')}</small></summary>
            {outTopics.length > 1 && (
              <div className="vf-lv around-seg" role="tablist" aria-label={t('表示の切り替え')}>
                {outTopics.map((x) => <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} className={tab === x.id ? 'on' : ''} onClick={() => { tabChosen.current = true; setTab(x.id); }}>{x.id === 'shuttle' ? t('バス') : t(x.title)}</button>)}
              </div>
            )}
            {tab === 'toilet' && sexTabs}
            {parkOpen && mapCard}
            {outTopics.map((x) => topicCard(x, true))}
          </details>}
        </>
      ) : <>{mapCard}{TOPICS.map((x) => topicCard(x))}</>}

      {hasFood && (
        <div className={`topic-card colored ${tab === 'food' ? '' : 'tab-off'}`} role="tabpanel" id="topic-food" style={{ ['--c' as string]: '#ea580c', scrollMarginTop: 70 }}>
          <div className="tc-head">
            <span className="tc-icon" aria-hidden>🍢</span>
            <h3>{t('屋台・飲食エリア')}</h3>
            {foodSpots.length + foodAreas.length > 0 && <span className="muted small" style={{ fontWeight: 800 }}>{t('{n}か所', { n: foodSpots.length + foodAreas.length })}</span>}
          </div>
          {foodSpots.length > 0 && (
            <div className="tc-rows">
              {foodSpots.map((s) => (
                <button key={s.id} className="tc-row spot-item" onClick={() => setSelected(s.id)}>
                  <span className="tc-name"><span className="spot-name">{nm(s.name)}</span><span className="tc-sub">{t('場所の案内のみ')}</span></span>
                  <span className="tc-go">{t('地図で見る ›')}</span>
                </button>
              ))}
            </div>
          )}
          {foodAreas.length > 0 && <div className="tc-when">{t('地図のオレンジの範囲が、屋台・飲食エリアです')}</div>}
          {p.official?.food?.trim() && <div className="tc-off"><span className="src-tag official">{t('公式情報')}</span><div style={{ whiteSpace: 'pre-wrap' }}>{p.official.food.trim()}</div></div>}
        </div>
      )}

      {p.overview && (
        <div className="topic-card info-card" id="info" style={{ scrollMarginTop: 70 }}>
          {p.overview}
        </div>
      )}

      {floor && floorOpen && (
        <>
          <div className={`sheet-backdrop ${floorMove}`} onClick={closeFloor} />
          <div className={`sheet floor-sheet ${floorMove}`} role="dialog" aria-label={`${lang === 'ja' ? (floor.title ?? floor.venue) : floor.en}${FT.title[lang]}`} {...swipeFloor}>
            <VenueFloor floor={floor} pins={floorPins} lang={lang} ask={sexAsk} kind={floorKind} onKind={setFloorKind} onPick={setSelected} onClose={closeFloor} />
          </div>
        </>
      )}

      {sel && selCat && (
        <>
          <div className="sheet-backdrop" onClick={() => setSelected(null)} />
          <div className="sheet" role="dialog" aria-label={t('{x}の状況', { x: nm(sel.name) })} {...swipeSel}>
            {/* 右上の閉じる（スクロールしても見えるように上に貼りつける） */}
            <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label={t('閉じる')} onClick={() => setSelected(null)}>✕</button></div>
            <div className="sheet-grip" />
            {/* 上：地図（施設と現在地が一緒に入る）、その下に名前・説明と丸い「行く」ボタン */}
            {sel.source === 'venue' && floorToilet(sel.ext_id) ? <FloorMini floor={floorToilet(sel.ext_id)!.fl} toilet={floorToilet(sel.ext_id)!} lang={lang} /> : placed(sel) && !p.simple && (
              <div className="sheet-map">
                {/* 会場の印は本当の会場の位置に（施設の位置を渡すと「会場」が施設に重なっていた・2026-12 修正） */}
                <LeafletMap key={sel.id} mini canvas={p.canvas} geo={p.geo} center={p.center} venueLevel={level} me={me}
                  markers={markers.filter((m) => m.id === sel.id)} shapes={level === 'sure' ? mapShapes.filter((sh) => sh.style === 'venue') : []} className="map mini-map" lang={lang} />
                {me && <span className="sheet-map-note">{t('青い点があなた')}</span>}
              </div>
            )}
            <div className="sheet-top">
              <div className="sheet-info">
                {/* 種類（駐車場など）。名前が種類と同じ「駐車場」なら重ねて出さず、名前にアイコンを付ける */}
                {selFloor && <div className="fl-kind"><FloorBadge toilet={selFloor} lang={lang} />{!floorSex(selFloor) && <span className="muted small sheet-kind"><KindIcon kind="category" slug={selCat.slug} emoji={selCat.icon} size={15} strokeWidth={2.4} />{t(selCat.name)}</span>}</div>}
                {!selFloor && nameParts(sel).title !== t(selCat.name) && <div className="muted small sheet-kind"><KindIcon kind="category" slug={selCat.slug} emoji={selCat.icon} size={15} strokeWidth={2.4} />{t(selCat.name)}</div>}
                <h3>{nameParts(sel).title === t(selCat.name) && <KindIcon kind="category" slug={selCat.slug} emoji={selCat.icon} size={20} strokeWidth={2.4} />}{selFloor ? floorTitle(nameParts(sel).title) : nameParts(sel).title}</h3>
                {selFloor ? <FloorFacts toilet={selFloor} lang={lang} /> : <Chips s={sel} className="in-sheet" />}
                {(() => {
                  const src = srcOf(sel, p.officialUrl);
                  if (!src) return null;
                  // 出典は「出典：公式サイト🔗」のように文字そのものをリンクに（運営者の依頼 2026-12）
                  const word = src.guide ? t('ガイドマップ') : src.url ? (src.name && /[^\x00-\x7f]/.test(src.name) ? (sel.source === 'venue' ? FT.site[lang] : t(src.name)) : src.name || src.host) : sel.source === 'venue' ? FT.posted[lang] : src.host;
                  return <div className="src-line in-sheet">{lang === 'ja' ? '出典：' : 'Source: '}{src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer">{word}🔗</a> : word}{src.date ? (lang === 'ja' ? `・${src.date} 確認` : ` (${src.date})`) : ''}
                    {lang === 'ja' && <span className="src-hint">{selFloor?.approx ? '位置は目安です。' : ''}当日の変更は公式の案内でご確認ください</span>}</div>;
                })()}
              </div>
              {sel.source === 'venue' && !!floorToilet(sel.ext_id)?.floor ? null /* 館内のトイレは館内図で足りる（運営者の依頼 2026-12-26） */ : p.geo && !sel.generic && (sel.lat || sel.lng) ? (
                <a className="go-round" href={`https://www.google.com/maps/dir/?api=1&destination=${sel.lat.toFixed(6)}%2C${sel.lng.toFixed(6)}`} {...gmapTarget} rel="noopener noreferrer"
                  aria-label={t(sel.source === 'guide' ? '📍 この辺りへ行く' : '📍 ここへ行く')}>
                  <span className="go-round-i" aria-hidden>
                    {/* 一般的な「道順」の形（Google のロゴは使わない：非公式のため・ブランドの利用ルール） */}
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round"><path d="M12 2.5 21.5 12 12 21.5 2.5 12z" fill="currentColor" stroke="none" /><path d="M9 15v-3.5a1.5 1.5 0 0 1 1.5-1.5H15m-2.2-2.3L15 10l-2.2 2.3" stroke="var(--park, #4f46e5)" /></svg>
                  </span><span className="go-round-l">{t('Googleマップ')}</span>
                </a>
              ) : sel.source === 'official_temp' ? (
                // 位置が未確認の公式の臨時・仮設・乗り場：同じ丸いボタンで、名前と市町村を Google マップで検索（リンクのみ・0円・位置は保存しない）。
                // 上に地図が無いので、閉じる×と重ならないよう少し下げる（運営者の依頼 2026-12）
                <a className="go-round nomap" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${sel.name} ${p.area ?? ''}`.trim())}`} {...gmapTarget} rel="noopener noreferrer"
                  aria-label={t('Googleマップで場所を確認')}>
                  <span className="go-round-i" aria-hidden>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round"><path d="M12 2.5 21.5 12 12 21.5 2.5 12z" fill="currentColor" stroke="none" /><path d="M9 15v-3.5a1.5 1.5 0 0 1 1.5-1.5H15m-2.2-2.3L15 10l-2.2 2.3" stroke="var(--park, #4f46e5)" /></svg>
                  </span><span className="go-round-l">{t('Googleマップ')}</span>
                </a>
              ) : null}
            </div>
            {sel.source === 'user' && (
              <div className="pin-check">
                <div className="small"><strong>{t('来場者の報告')}</strong>{t('（公式の情報ではありません）')}・{(pins[sel.id]?.yes ?? 1) >= 2 ? t('{n}人が「ここにある」と確認', { n: pins[sel.id]!.yes }) : t('まだ1人の報告です')}{(pins[sel.id]?.no ?? 0) > 0 && `・${t('見つからない {n}人', { n: pins[sel.id]!.no })}`}</div>
                {p.postable && (
                  <div className="pin-btns">
                    <button type="button" className={`chip-btn ${pins[sel.id]?.mine === 1 ? 'on' : ''}`} onClick={() => votePin(sel.id, 1)}>{t('✓ ここにある')}</button>
                    <button type="button" className={`chip-btn ${pins[sel.id]?.mine === -1 ? 'on' : ''}`} onClick={() => votePin(sel.id, -1)}>{t('✗ 見つからない')}</button>
                  </div>
                )}
              </div>
            )}
            {selCat.options.length > 0 && selCat.slug !== 'food' ? (
              <>
                {/* いまの状況と「何分前の投稿か」を大きく（古い情報で動かないように、時間をいちばん目立たせる） */}
                {(() => {
                  const c = statusBySpot.get(sel.id);
                  if (!selLatest) return <div className="now-card none">{t('まだ投稿はありません')}</div>;
                  const old = freshness(selLatest.created_at, now) !== 'fresh';
                  return (
                    <div className={`now-card ${old ? 'old' : ''}`}>
                      <span className="now-pill" style={{ background: old ? '#94a3b8' : levelColor(selLatest.level) }}>{lab(selLatest.label)}</span>
                      <span className="now-ago"><strong>{old && !selLast && '⚠️ '}{rel(selLatest.created_at, now)}</strong>
                        <small>{selLast ? FT.lastPost[lang] : old ? t('古い情報') : c ? consensusNote(c, lang, lab) : ''}</small></span>
                    </div>
                  );
                })()}
                {/* 投稿を促す一言（案C・黄色い帯）：「いま見た状況をタップ」の上に目立つように */}
                {p.postable && (
                  <div className={`sheet-cta ${ctaPop ? 'pop' : ''}`}>
                    <span className="sheet-cta-ic" aria-hidden>💬</span>
                    <span className="sheet-cta-tx">{lang === 'ja' ? <>あなたのワンタップが、<br />同じ会場にいる誰かの役に立ちます。</> : t('あなたのワンタップが、同じ会場にいる誰かの役に立ちます。')}</span>
                  </div>
                )}
                {p.postable ? (
                  <>
                    {/* 投稿のボタンは、開いた瞬間に必ず見えるように画面の下に貼りつける（運営者の依頼 2026-12-26） */}
                    <div className="sheet-post">
                    {/* 開いたタブ（女性用／男性用）のほうに投稿する。切り替えは置かず、どちらかの印だけ（運営者の判断 2026-12-27） */}
                    <div className="sheet-now"><span className="sn-l">{selSplit && <SexMark sex={toiletSex === 'male' ? 'm' : 'f'} lang={lang} />}{t('いま見た状況をタップ')}</span>
                      {selLatest && !selLast && <span className="sheet-now-val">{freshness(selLatest.created_at, now) === 'stale' ? '⚠️ ' : <i style={{ background: levelColor(selLatest.level) }} />}{lab(selLatest.label).split(/[・（(]/)[0]} {rel(selLatest.created_at, now)}</span>}</div>
                    {/* 信号機の帯：色だけで分かるように横一列（緑→オレンジ→赤） */}
                    <div className={selCat.slug === 'toilet' ? 'option-band ppl' : 'option-band'} role="group" aria-label={t('あなたが見た、いまの状況は？')}>
                      {selCat.options.map((o) => {
                        const [main, ...rest] = lab(o.label).split(/[・（(]/);
                        const sub = rest.join(' ').replace(/[）)]$/, '');
                        return (
                          <button key={o.value} className="band-btn" disabled={posting} style={selCat.slug === 'toilet' ? undefined : { background: levelColor(o.level) }}
                            onClick={() => post(sel.id, o.value)}>
                            {selCat.slug === 'toilet' && <LineIco v={o.value} />}{main}{sub && <small>{sub}</small>}
                          </button>
                        );
                      })}
                    </div>
                    </div>
                    <p className="muted small band-note">{t('実際に見た状況を選んでください・匿名で時刻とともに公開')}</p>
                  </>
                ) : <p className="muted small">{t(p.postBlockedReason)}</p>}
                {selPosts.length > 0 && (
                  <div className="sheet-posts">
                    <div className="small" style={{ fontWeight: 800 }}>{t('この場所への最近の投稿')}</div>
                    {selPosts.map((r) => (
                      <div key={r.id} className={`feed-item ${freshness(r.created_at, now) !== 'fresh' ? 'stale' : ''}`}>
                        <span className="time">{clockTime(r.created_at)}</span>
                        <span className="what"><strong style={{ color: levelColor(r.level) }}>{lab(r.label)}</strong>{r.mine && <span className="mine-tag">{t('あなたの投稿')}</span>}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : <p className="muted small">{t(selCat.slug === 'food' ? '屋台・飲食エリアは場所の案内のみです（混雑の投稿は受け付けていません）。' : 'この地点は施設の位置情報のみ掲載しています。')}</p>}
            <button className="btn ghost" style={{ width: '100%', marginTop: 12 }} onClick={() => setSelected(null)}>{t('閉じる')}</button>
          </div>
        </>
      )}
      {askSex && (
        <>
          <div className="sheet-backdrop" onClick={() => setSexAsk(false)} />
          <div className="ask-sex" role="dialog" aria-modal="true" aria-labelledby="ask-sex-h">
            <button type="button" className="sheet-x" aria-label={t('閉じる')} onClick={() => setSexAsk(false)}>✕</button>
            <p id="ask-sex-h">{FT.askSex[lang]}</p>
            <div className="vf-kinds">{(['f', 'm'] as const).map((k) => <button key={k} type="button" className={`k-${k}`} onClick={() => setToiletSex(k === 'm' ? 'male' : 'female')}><SexMark sex={k} lang={lang} /></button>)}</div>
            <small>{FT.askSexNote[lang]}</small>
          </div>
        </>
      )}
      {toast && <div className={`toast ${toast.error ? 'error' : ''}`} role="status">{toast.msg}</div>}
      {thanks && (() => {
        const s = p.share;
        const lines = [`${p.eventName}の${withSex(thanks.spot, thanks.sex)}、いま「${thanks.label}」です！（${clockTime(thanks.at)}時点）`, 'トイレ・駐車場など現地の最新状況はこちら'];
        const live = (ref: string) => (s ? shareUrl(s.base, s.path, ref) + '#live' : '');
        const d = new Date(thanks.at);
        const whenText = `${d.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short' })} ${clockTime(thanks.at)}`;
        return (
          <>
            <div className="sheet-backdrop" onClick={() => setThanks(null)} />
            <Confetti key={thanks.id} />
            <div className="sheet thanks" role="dialog" aria-label="投稿ありがとうございます" onPointerDown={() => setThanksHold(true)} {...swipeThanks}>
              <div className="sheet-grip" />
              {/* 右上の ✕ ですぐ閉じられるように（運営者の依頼 2026-12・施設のシートと同じ） */}
              <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label={t('閉じる')} onClick={(e) => { e.stopPropagation(); setThanks(null); }}>✕</button></div>
              {!thanksHold && <div className="thanks-timer" aria-hidden />}
              <h3><span className="pop"><Ico n="thanks" /></span>{t('ありがとうございます！')}</h3>
              <p className="thanks-lead">{t('あなたの投稿で、みんなが助かります。')}</p>
              <dl className="thanks-detail">
                <div><dt>{t('イベント')}</dt><dd>{p.eventName}</dd></div>
                <div><dt>{t('投稿内容')}</dt><dd>{nm(thanks.spot)}{withSex(thanks.spot, thanks.sex) !== thanks.spot && `（${FT[thanks.sex === 'f' ? 'women' : 'men'][lang]}）`}：<strong style={{ color: levelColor(thanks.level) }}>{lab(thanks.label)}</strong></dd></div>
                <div><dt>{t('投稿日時')}</dt><dd>{whenText}</dd></div>
              </dl>
              <UndoPost key={thanks.id} lang={lang} run={async () => { if (!(await deletePost('reports', thanks.id))) return false; setThanks(null); tellUndone({ kind: 'reports', id: thanks.id }); return true; }} />
              <div className="thanks-actions">
                <button className="btn" onClick={() => {
                  const inside = floorInside(spotById.get(thanks.spotId) ?? {});
                  setHighlight(thanks.spotId); setThanks(null); setFloorOpen(inside);
                  if (inside) return;
                  setTimeout(() => document.getElementById(`spot-${thanks.spotId}`)?.closest('.topic-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
                }}>{t('自分の投稿を見る')}</button>
                <a className="btn ghost" href="/me">{t('この端末の貢献実績を見る')}</a>
                <button className="btn ghost" onClick={() => setThanks(null)}>{t('閉じる')}</button>
              </div>
              {s && (
                <ShareButtons eventId={p.eventId} context="live" compact title={t('この情報をみんなにも（任意）')} url={live('copy_live')}
                  xText={composePost(lines, live('x_live'), s.tags)} lineText={composePost(lines, live('line_live'), s.tags, 1000)} />
              )}
            </div>
          </>
        );
      })()}
    </section>
  );
}

/** 現在地の案内（地図の右上の「📍 現在地」を押したときだけ）：使えないときの理由を知らせる。位置は送信・保存しない */
function LocateNote({ t }: { t: T }) {
  const [state, setState] = useState<{ on: boolean; error: string; far: number }>({ on: false, error: '', far: 0 });
  useEffect(() => {
    const h = (e: Event) => setState({ far: 0, ...(e as CustomEvent<{ on: boolean; error: string; far?: number }>).detail } as { on: boolean; error: string; far: number });
    window.addEventListener('evenow:locate-state', h);
    return () => window.removeEventListener('evenow:locate-state', h);
  }, []);
  if (state.error) return <div className="locate-err" role="alert">{state.error}</div>;
  // 会場から遠いときの案内は、地図の上の吹き出し（5秒・LeafletMap の farToast）だけにした（運営者の判断 2026-12：地図の下の枠は重なるうえ途中で切れていた）
  return null;
}
