/**
 * 会場のコインロッカーの場所（運営者の依頼 2026-12-28「場所まで出したい」・v23.72）。
 * 会場の公式サイト（2026-12-28 に確認）に書かれた場所・数・料金だけ。確かめられない会場（東京ドーム・PayPayドーム・日産・横浜スタジアム・インテックス大阪・GLION）は入れない＝推測しない。
 * 運営者の判断（同日）：場所がはっきり分かる所だけ。あいまいなもの（ビッグサイト＝棟までしか分からない・館外の場所が分からない分）は入れない。ロッカーが無い会場（places が空）は枠を出さない（よくある質問に「ありません（公式）」とだけ書く）。
 * x・y は館内図の点（公式の図の印の位置から計算した目安）。図に場所が無いものは入れない。
 * 年1回、館内図と一緒に見直す。
 */
export type Locker = { k: string; name: string; note?: string; at?: [level: number, x: number, y: number] };
export type LockerVenue = { src: string; info: string; places: Locker[] };

const l = (k: string, name: string, note = '', at?: Locker['at']): Locker => ({ k, name, note, at });

export const LOCKERS: Record<string, LockerVenue> = {
  makuhari: { src: 'https://www.m-messe.co.jp/facility/', info: '8:00〜20:00・小400円 中500円 大700円（一部300円）', places: [
    l('m-ent', '2階 中央モール・中央エントランス', '大64・中153・小265個'), l('m-6', '2階 中央モール・ホール6の前', '大5・中20・小105個', [2, 359, 205]), l('m-2', '2階 中央モール・ホール2の前', '大11・中26・小55個', [2, 759, 205]),
    l('m-1', '2階 中央モール・ホール1の前', '大8・中20・小38個', [2, 880, 205]), l('m-8', '2階 中央モール・ホール8の前', '大10・中10・小35個', [2, 154, 205]), l('m-7', '2階 中央モール・ホール7の前', '大2・中2・小13個', [2, 247, 205]),
    l('m-5', '2階 中央モール・ホール5のあたり', '大4・中4・小35個', [2, 452, 205]), l('m-h', '2階 中央モール・イベントホール入口寄り', '小66個'), l('n-10', '2階 エスプラナード・ホール10の前', '大10・中39・小137個'), l('n-11', '2階 エスプラナード・ホール11の前', '大10・小47個'),
    l('out', '屋外1階・中央ロータリーのバス乗り場前', '大16・中33・小182個'), l('conf', '屋外・国際会議場の外側', '小90個・現金のみ'), l('eh1', '幕張イベントホールの中 1階', '中42・小6個・来場者だけ・キャッシュレス'), l('eh2', '幕張イベントホールの中 2階', '大4・中4・小25個・来場者だけ・キャッシュレス')] },
  pia: { src: 'https://pia-arena-mm.jp/floor/index.html', info: '全部で666個・400円／大700円／特大800円', places: [l('p', '1階 Gate P側のロッカー室', '', [1, 81, 709]), l('mc', '1階 モーションコリドーの奥（新高島駅側）', '大型だけ', [1, 883, 739])] },
  osakajo: { src: 'https://www.osaka-johall.com/floorguide/coinlocker/', info: '全部で160台・小300円 中500円 大700円・100円硬貨だけ・両替機なし', places: [
    l('1f', '1階 柱08番の近く', '', [1, 635, 565]), l('02', '2階 柱02番の近く', '', [2, 393, 611]), l('06', '2階 柱06番の近く', '', [2, 599, 622]), l('09', '2階 柱09番の近く', '', [2, 743, 556]), l('11', '2階 柱11番の近く', '', [2, 812, 491]), l('14', '2階 柱14番の近く', '', [2, 852, 369])] },
  igarena: { src: 'https://www.ig-arena.jp/faq/', info: '開催日だけ・交通系ICか、アプリの予約', places: [
    l('1g', '1階 GATE Gの近く（チケット売場の横）', '', [1, 648, 343]), l('2c', '2階 GATE Cの外', '', [2, 629, 293]), l('2a', '2階 GATE Aの外', '', [2, 629, 809]), l('1s', '1階 南東の階段の近く', '', [1, 630, 803])] },
  yokoari: { src: 'https://www.yokohama-arena.co.jp/floormap', info: '料金は公式の案内で', places: [
    l('1w', '1階 エントランス横（西側）', '', [1, 272, 638]), l('1s', '1階 エントランス横（南側）', '', [1, 655, 625]), l('2w', '2階 西スタンド口の近く', '', [2, 253, 660]), l('2s', '2階 南スタンド口の近く', '', [2, 685, 660]), l('2n', '2階 北スタンド口の近く', '', [2, 167, 255]), l('2e', '2階 東スタンド口の近く', '', [2, 775, 255])] },
  karena: { src: 'https://k-arena.com/faq', info: '小400円・現金だけ', places: [
    l('1a', 'Level 1・1A', '', [1, 204, 296]), l('1b', 'Level 1・1B', '', [1, 331, 385]), l('1c', 'Level 1・1C', '', [1, 398, 374]), l('1d', 'Level 1・1D', '', [1, 519, 374]), l('1e', 'Level 1・1E', '', [1, 586, 385]),
    l('1f', 'Level 1・1F', '', [1, 716, 294]), l('1g', 'Level 1・1G', '', [1, 670, 220]), l('4a', 'Level 4・4A', '', [4, 255, 338]), l('4b', 'Level 4・4B', '', [4, 676, 338])] },
  ariake: { src: 'https://ariake-arena.tokyo/floor/', info: '小400円 中500円・現金か交通系IC', places: [l('n', '2階 北側メインエントランス', '大8・中8・小75個', [2, 119, 328]), l('s', '2階 南側ロッカールーム', '大6・中6・小42個', [2, 828, 585])] },
  ssa: { src: 'https://arena.gmo/', info: '料金は公式の案内で', places: [l('info', '1階 インフォメーションの横（S1ゲートの近く）', '', [1, 760, 194])] },
  vantelin: { src: 'https://www.nagoya-dome.co.jp/aboutus/faq.php', info: '料金は公式の案内で', places: [
    l('46', '2階 46通路の近く', '', [2, 353, 219]), l('26', '2階 26通路の近く', '', [2, 580, 219]), l('40', '2階 40通路の近く', '', [2, 218, 418]), l('20', '2階 20通路の近く', '', [2, 713, 419]), l('g23', '2階 2ゲートと3ゲートの間', '', [2, 186, 478])] },
  toyota: { src: 'https://www.toyota-arena-tokyo.jp/about-the-arena/main-arena/guide/', info: '小500円 大800〜1,000円', places: [l('main', '3階 屋外・メインゲートの横', '小23・大30個')] },
  sapporo: { src: 'https://www.sapporo-dome.co.jp/guide/service/', info: '小300円 中400円 大500円・100円硬貨だけ', places: [
    l('info', '入場前：総合案内（北ゲート3の横）', '大4・中6・小8個'), l('out', '入場前：館外・北（歩道橋と北ゲートの間）', '大24・小8個'), l('n', '1階 北', '大4・中12・小16個'), l('s', '1階 南', '大4・中12・小16個'),
    l('n2', '1階 北の奥', '大8・中12・小32個'), l('s2', '1階 南の奥', '中6・小16個'), l('sg', '1階 南ゲート', '大8・中6・小8個')] },
  portmesse: { src: 'https://portmesse.com/service', info: '料金は公式の案内で', places: [l('h1', '第1展示館 2階'), l('center', '交流センター 1階', '大16・中30・小104個')] },
  kitamesse: { src: 'https://hello-kitakyushu.or.jp/facility/', info: '100円（あとで戻ります）', places: [l('ent', 'エントランス', '26個'), l('a', 'A展示場 レストスペース', '48個'), l('b', 'B展示場 レストスペース', '48個'), l('c', 'C展示場 レストスペース', '48個')] },
  escon: { src: 'https://www.hkdballpark.com/visitguide/service/', info: '中400円 大500円 特大700円・キャッシュレスだけ・球場の外にもあります', places: [l('t11', '1階 TOWER 11 GATEの近く', '', [1, 200, 187]), l('lipo', '1階 リポビタンGATEの近く', '', [1, 772, 258])] },
  ajinomoto: { src: 'https://www.ajinomotostadium.com/qa/overview.php', info: '小300円 大500円・100円硬貨だけ', places: [
    l('n42', 'N42扉の前', '大6・小30個', [99, 107, 205]), l('n52', 'N52扉の前', '大12・小20個', [99, 107, 595]), l('b32', 'B32扉の前', '大6・小30個', [99, 600, 88]), l('m4', 'M4付近のトイレの前', '小20個', [99, 300, 690]), l('m13', 'M13付近のトイレの前', '小20個', [99, 600, 715]),
    l('n46', 'N46付近のトイレの前', '小10個', [99, 52, 330]), l('n49', 'N49付近のトイレの前', '小10個', [99, 52, 467]), l('s20', 'S20付近のトイレの前', '小10個', [99, 874, 467]), l('s23', 'S23付近のトイレの前', '小10個', [99, 876, 330])] },
  kokugikan: { src: 'https://www.sumo.or.jp/pdf/honbasho/kansen/tokyo/kannai_map.pdf', info: '大相撲のときは、1階にクロークもあります（有料）', places: [l('e', '1階 東側（東2の近く）', '', [1, 95, 378]), l('w', '1階 西側（西2の近く）', '', [1, 820, 378])] },
  marinemesse: { src: 'https://www.marinemesse.or.jp/messe/facilities', info: '料金は公式の案内で', places: [l('l', '1階 エントランスロビー（入口から見て左）', '', [1, 272, 772]), l('r', '1階 エントランスロビー（入口から見て右）', '', [1, 692, 772])] },
  skyexpo: { src: 'https://www.aichiskyexpo.com/visitors/floormap/', info: '料金は公式の案内で', places: [
    l('b', '展示ホールBの手前', '', [1, 103, 354]), l('e', '展示ホールEの手前', '', [1, 694, 354]), l('f', '展示ホールFの手前', '', [1, 829, 390]), l('a1', '展示ホールAの角（通路の側）', '', [1, 314, 432]), l('shop', 'ショップの横', '', [1, 403, 438]), l('a2', '展示ホールAの横・総合案内の近く', '', [1, 330, 517]), l('main', '展示ホールAの横・メインエントランスの近く', '', [1, 331, 663])] },
  gardent: { src: 'https://www.shopping-sumitomo-rd.com/tokyo_garden_theater/visitor/floor/', info: '料金は公式の案内で', places: [
    l('2f', '2階 右側・男子トイレの近く', '', [2, 718, 391]), l('3f', '3階 モール側（バルコニーゲートの外）', '', [3, 805, 280]), l('4f', '4階 右側のいちばん外', '', [4, 887, 256]), l('5f', '5階 右側のいちばん外', '', [5, 811, 169])] },
  budokan: { src: 'https://www.nipponbudokan.or.jp/qa/', info: '', places: [] },
  kokuritsu: { src: 'https://jns-e.com/guide/', info: '手荷物の預かりもありません', places: [] },
  koshien: { src: 'https://koshien.hanshin.co.jp/qa/answer01.html', info: '手荷物の預かりもありません', places: [] },
};

/** 空きの投稿（グッズの列と同じ表 goods_reports に、shop を「lk:場所」にして入れる） */
export const LOCKER_OPTIONS = [
  { value: 'lk_free', label: '空きあり', level: 0 },
  { value: 'lk_few', label: '残りわずか', level: 1 },
  { value: 'lk_full', label: '空きなし', level: 3 },
] as const;
export const lockerShop = (k: string) => `lk:${k}`;
export const isLockerShop = (shop: string) => shop.startsWith('lk:');
/** 投稿の場所の名前（会場の鍵が分からないときは、ただ「コインロッカー」） */
export const lockerName = (floorKey: string | undefined, shop: string) => LOCKERS[floorKey ?? '']?.places.find((p) => lockerShop(p.k) === shop)?.name ?? '';
