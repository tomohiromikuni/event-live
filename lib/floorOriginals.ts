/**
 * 館内図の「元の図」の住所（会場の公式サイト）。管理画面の「館内図の見くらべ」だけで使う（運営者の依頼 2026-12-27）。
 * 図は会場のもの：イベナウには保存しない・公開ページには出さない。ログインした管理画面を開いたときだけ、公式サイトから出す。
 * via：公式サイトが別のサイトからの表示を断っている画像と PDF は、ログイン中だけ使える中継（app/admin/m/floors/src）を通す（控えは取らない）。
 * levels を書かないものは、どの階でも出す。会場が図を差し替えて開けなくなったら「公式サイトで見る」から確かめ、住所を直す。
 */
export type FloorOriginal = { url: string; label?: string; levels?: number[]; pdf?: number; via?: boolean; /** 図がのっている上のほうだけ出す（0〜1） */ crop?: number; /** 右に90度回して、イベナウの図と向きをそろえる */ turn?: boolean };

const KA = 'https://k-arena.com/wp-content/themes/k-arena/assets/images/floor/img_floor_map_lv';
const JN = 'https://jns-e.com/assets/img/map/img_floor_0';
const SP = 'https://www.sapporo-dome.co.jp/cms/wp-content/themes/dome/img/guide/';
const VD = 'https://www.nagoya-dome.co.jp/dbook/guidemap/data/268/';
const YO = 'https://www.yokohama-arena.co.jp/common/img/floormap/img_';
const PM = 'https://portmesse.com/wp-content/uploads/';
const AR = 'https://ariake-arena.tokyo/wp-content/';
const MM = 'https://storage.googleapis.com/studio-design-asset-files/projects/YPqr7Q7ka5/s-1160x';
const ESCON = 'https://www.hkdballpark.com/pdf/floormap.pdf';

export const FLOOR_ORIGINALS: Record<string, FloorOriginal[]> = {
  makuhari: [{ url: 'https://www.m-messe.co.jp/docs/facility/messe_facilityguide.pdf', pdf: 1, via: true }],
  // インテックス大阪は自動の読み取りを断っているので、図は出さず公式のページへのリンクだけ
  intex: [],
  // 日本武道館は公式サイトに図が無い（館内に掲示の案内図をもとにした）
  budokan: [],
  // 東京ドームも、館内に掲示の案内図の写真から（公式サイトの図は使っていない）
  tdome: [],
  // 公式のデジタルマップは自動の読み取りを断っているので、図は出さずリンクだけ
  paypay: [],
  // 花園の公式サイトも自動の読み取りを断っている（運営者が送った画面から作った）
  hanazono: [],
  skyexpo: [{ url: 'https://www.aichiskyexpo.com/wp-content/uploads/2025/09/floamap.jpg', levels: [1] }],
  gardent: [2, 3, 4, 5].map((n) => ({ url: `https://www.shopping-sumitomo-rd.com/tokyo_garden_theater/wp-content/themes/event-hole/images/visitor/floor/floor_${n}f.webp`, levels: [n] })),
  pia: [1, 2, 3, 4].map((n) => ({ url: `https://pia-arena-mm.jp/assets/images/floor/floor_img0${n}_pc.jpg`, levels: [n] })),
  glion: ([[1, 1], [2, 2], [5, 3]] as const).map(([n, pdf]) => ({ url: 'https://www.totteikobe.jp/pdf/map/map_floor.pdf', pdf, via: true, levels: [n] })),
  igarena: [1, 2, 4].map((n) => ({ url: `https://www.ig-arena.jp/assets/img/floor/floor-${n}f-map.png`, levels: [n] })),
  kokugikan: [{ url: 'https://www.sumo.or.jp/pdf/honbasho/kansen/tokyo/kannai_map.pdf', pdf: 1, via: true }],
  // 住所の最後の文字は、公式サイトが図を差し替えると変わる
  toyota: ([[3, '33d7735d'], [4, '76b18bfa'], [5, '4264683d']] as const).map(([n, h]) => ({ url: `https://www.toyota-arena-tokyo.jp/_next/static/media/img_floormap_${n}f.${h}.jpg`, levels: [n] })),
  sapporo: [{ url: `${SP}map-soccer-1f.jpg`, levels: [1] }, { url: `${SP}map-soccer-2f.jpg`, levels: [2] }, { url: `${SP}map-3f4f.jpg`, levels: [3] }, { url: `${SP}map-b2f.jpg`, levels: [-2] }],
  nissan: [4, 5, 6].map((n) => ({ url: `https://www.nissan-stadium.jp/floor/img/${n}f.png`, levels: [n] })),
  kokuritsu: [1, 2, 4].map((n) => ({ url: `${JN}${n}-01.webp`, levels: [n] })),
  vantelin: [{ url: `${VD}4/oi6Fcw.jpg`, label: 'コンコース', levels: [2], crop: 0.5 }, { url: `${VD}2/InDems.jpg`, label: 'オープンデッキ', levels: [2], crop: 0.5 },
    { url: `${VD}5/fPKUBp.jpg`, levels: [3], crop: 0.5 }, { url: `${VD}6/i1sw0b.jpg`, levels: [4], crop: 0.5 }, { url: `${VD}7/7vHvlx.jpg`, levels: [5], crop: 0.5 }],
  yokoari: [{ url: `${YO}1f_01.png`, label: '図1', levels: [1] }, { url: `${YO}1f_02.png`, label: '図2', levels: [1] }, { url: `${YO}2f_01.png`, levels: [2] }, { url: `${YO}3f_01.png`, levels: [3] }],
  karena: [1, 3, 4, 5, 7].map((n) => ({ url: `${KA}${n}.jpg`, levels: [n] })),
  osakajo: [1, 2].map((n) => ({ url: `https://www.osaka-johall.com/floorguide/img/img_floor_${n}f.png`, levels: [n] })),
  escon: [{ url: ESCON, pdf: 1, via: true, levels: [1] }, { url: ESCON, pdf: 2, via: true, levels: [2, 3] }],
  ajinomoto: [{ url: 'https://www.ajinomotostadium.com/seat/img/area_map.jpg' }],
  bigsight: [{ url: 'https://www.bigsight.jp/download/pdf/bigsight_map_color_j.pdf', pdf: 1, via: true }],
  ariake: [{ url: `${AR}uploads/2022/08/floor_img_new01.png`, levels: [1] }, { url: `${AR}themes/ariake-arena/assets/images/page/floor_img_new02.png`, levels: [2] },
    { url: `${AR}uploads/2022/08/floor_img_new03.png`, levels: [3] }, { url: `${AR}uploads/2022/08/floor_img_new04.png`, levels: [4] }],
  portmesse: [{ url: `${PM}no1_haichizu-1-1.png`, label: '第1展示館' }, { url: `${PM}no2_haichizu.png`, label: '第2展示館' }, { url: `${PM}no3_haichizu.png`, label: '第3展示館' }, { url: `${PM}zentaihaichizu.png`, label: '全体' }],
  kitamesse: [{ url: 'https://hello-kitakyushu.or.jp/wp2023/wp-content/uploads/2023/03/shinkan_floormap_01_L.gif', via: true, turn: true }],
  koshien: [{ url: 'https://koshien.hanshin.co.jp/img/stadium_guide/season/stadiuminfo_infield.jpg', label: '内野・アルプス' }, { url: 'https://koshien.hanshin.co.jp/img/stadium_guide/season/stadiuminfo_outfield.jpg', label: '外野' }],
  hamasta: [1, 2, 3, 4].map((n) => ({ url: `https://www.yokohama-stadium.co.jp/assets/images/sta-map/maps/map-${n}.webp`, levels: [n] })),
  ssa: [1, 2, 3, 4, 5].flatMap((n) => (['stadium', 'arena'] as const).map((m) => ({ url: `https://arena.gmo/wp-content/themes/saitamaarena/floor_map/img/${m}/img-floor_map_${n}f.jpg`, label: m === 'stadium' ? 'スタジアム' : 'メインアリーナ', levels: [n] }))),
  marinemesse: [{ url: `${MM}1376_da2984fc-e9b9-4ffd-bd09-2ac22a90eaec.svg`, levels: [1] }, { url: `${MM}1320_b8eda26b-1ed4-4464-8df2-11eec1348470.svg`, levels: [2] }],
};
