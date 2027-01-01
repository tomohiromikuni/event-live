import { FLOORS, type Floor } from './venueFloor';
import { LIVE_NAME } from './themes';
import { LOCKERS } from './lockers';

/**
 * ライブ・スポーツの「会場の中だけ」のページ（運営者の判断 2026-12-28・v23.72：「Live・スポーツ系は駐車場はいらない・施設内だけにする」「会場の外もいらない」）。
 * 館内図のある会場のライブとスポーツだけ。並びはグッズの列・売り切れ → コインロッカー → 館内のトイレ（1行に折りたたみ）。
 * 駐車場・シャトルバス・まわりの地図は出さない（データは残す）。展示場の催し・花火・祭り・館内図の無い会場のライブは今までどおり。日本語版のみ。
 */
type E = { name: string; venue_name?: string | null; prefecture: string; genre_slug?: string };
const NOT_IN = /けやきひろば|TOIRO|東京ドーム(シティ|ホテル)/;
/** そのイベントの会場の館内図（lib/venueFloor.ts の syncVenueFloors と同じ決まり） */
export const floorOf = (e: E): Floor | undefined => (e.venue_name && !NOT_IN.test(e.venue_name) ? FLOORS.find((f) => f.prefecture === e.prefecture && e.venue_name!.includes(f.venue)) : undefined);
/** 車で来る人が多い会場：館内図は出すが、「会場の外を見る」（駐車場・バス・外のトイレ）も残す（運営者の了承 2026-12-29・花園ラグビー場） */
const BY_CAR = /花園ラグビー場/;
export const isHallGenre = (e: E) => !BY_CAR.test(e.venue_name ?? '') && (e.genre_slug === 'music' || e.genre_slug === 'sports' || LIVE_NAME.test(e.name));
/** 館内図の無い大きな会場のライブ・試合（京セラドーム・パナソニックスタジアム吹田など）：グッズの列だけのページにする。サーキット・ラグビー場・屋外の音楽フェスは今までどおり */
export const hallNoFloor = (e: E) => !floorOf(e) && isHallGenre(e) && !NOT_IN.test(e.venue_name ?? '') && /ドーム|アリーナ|スタジアム|武道館|国技館|城ホール|ガイシホール|ワールド記念ホール|朱鷺メッセ|ピースウイング|Kanadevia Hall|ガーデンシアター|Sky Expo|代々木.*第[一1]体育館/.test(e.venue_name ?? '') && !/マラソン|駅伝|花火|(?<!乱舞)祭/.test(e.name) && !/サーキット|スピードウェイ|公園|広場|周辺/.test(e.venue_name ?? '');
export const lockersOf = (e: E) => { const f = floorOf(e); return f && LOCKERS[f.key] ? { floor: f, ...LOCKERS[f.key] } : undefined; };
/** 会場の中だけのページになるライブ・試合か（駐車場・臨時駐車場を出さない） */
export const hallPage = (e: E) => isHallGenre(e) && (!!floorOf(e) || hallNoFloor(e));
