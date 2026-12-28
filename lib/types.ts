export type ReportOption = { value: string; label: string; level: number };

export type Genre = {
  id: number; slug: string; name: string; icon: string; color: string; info_fields: string; sort: number;
};

export type Category = {
  id: number; slug: string; name: string; icon: string; color: string;
  report_type_id: number | null; sort: number;
  options: ReportOption[]; // 投稿の選択肢（投稿対象外なら空）
};

export type EventRow = {
  id: number; slug: string; name: string; genre_id: number;
  prefecture: string; city: string; venue_name: string; address: string;
  lat: number; lng: number; zoom: number;
  start_date: string; end_date: string; time_text: string;
  summary: string; organizer: string; official_url: string; access: string;
  /** 公式サイトのトップに貼ってある公式 X のアカウント名（無ければ ''・lib/officialX.ts） */
  official_x?: string;
  /** 公式の大事なお知らせ（50字ほど・自分の言葉）と出典・確認した時刻（lib/tempFacilities.ts） */
  notice?: string; notice_src?: string; notice_at?: number;
  nearest_station: string; traffic_info: string; parking_info: string; ticket_info: string;
  shuttle_info: string; toilet_info: string; food_info: string;
  /** 公式に書かれた混みやすい時間帯・場所の案内（無ければ空） */
  crowd_info: string;
  extra_info: string; status: 'scheduled' | 'canceled' | 'postponed'; status_note: string;
  image_url: string; image_credit: string;
  is_sample: number; is_featured: number; published: number;
  source_url: string; source_checked_at: string;
  map_style: string;
  map_w: number; map_h: number;
  /** canvas=見取り図 / geo=地図（マイマップ） / simple=かんたん表示（地図なし・項目の一覧） */
  map_mode: 'canvas' | 'geo' | 'simple';
  hashtags: string;
  recurring: number;
  /** 公認ページ（主催者の申請・2026-12）。staff_ver＝現地スタッフ用リンクの版（0＝発行していない） */
  official?: number; staff_ver?: number; lead_ver?: number; loc_src?: string;
  /** 表示しない種類（'toilet,shuttle' など。主催者の要望で駐車場だけにする・2026-12） */
  hide_cats?: string;
  /** グッズ売り場の列（lib/goods.ts）：出す(1)・出さない(-1)・自動(0)／公式で分かった売り場の名前（「／」区切り）／販売時間／読んだページ／手で入れたか（自動で書きかえない） */
  goods_on?: number; goods_shops?: string; goods_note?: string; goods_src?: string; goods_manual?: number; goods_items?: string; goods_items_src?: string; goods_pick?: number; goods_tip?: number;
  created_at: number; updated_at: number;
};

export type EventCard = EventRow & { genre_name: string; genre_icon: string; genre_slug: string; genre_color: string; live_count?: number };

export type Spot = { id: number; event_id: number; category_id: number; name: string; note: string; lat: number; lng: number; sort: number; generic?: number;
  /** 出どころ：'' = 手で登録、'osm' = OpenStreetMap から自動取得 */
  source?: string; ext_id?: string;
  /** 公式の臨時・仮設の出典（読んだページ・PDFのURL）と確認した時刻（2026-12） */
  src_url?: string; src_at?: number };

export type Report = {
  id: number; event_id: number; spot_id: number; value: string; label: string; level: number;
  created_at: number; flag_count: number;
  /** この端末（閲覧者）自身の投稿か */
  mine?: boolean;
  /** 同じ人の投稿を見分けるための記号（匿名IDから作った短いハッシュ。IDそのものは返さない） */
  who: string;
  /** トイレの投稿がどちらの状況か（'f' 女性用・'m' 男性用・'' 分けない）。lib/toiletSex.ts */
  sex?: string;
};

/** トップのカードに出す「いまの状況」（地点ごとの最新の投稿） */
export type SpotStatus = {
  event_id: number; spot_id: number; spot_name: string; cat_slug: string; cat_icon: string;
  label: string; level: number; created_at: number;
};
