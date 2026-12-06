/** 掲載停止の申請・問い合わせの選択肢（フォームと管理画面で共通） */
export const REMOVAL_REASONS = [
  '主催者・関係者として掲載を希望しない',
  '掲載内容に誤りがある',
  'イベントが中止・終了した',
  '会場マップや情報の権利に関する問題',
  'その他',
] as const;

export const RELATIONS = ['主催者・運営団体', '会場・施設の関係者', '出演者・出店者', '一般の方', 'その他'] as const;

export const CONTACT_TOPICS = ['掲載内容の訂正', '開催場所の修正', '掲載してほしいイベント', 'ガイドマップ（会場図）を送る', 'スポンサー・協賛のご相談', '公認ページのご相談（運営からの申請）', 'サイトの不具合', 'その他'] as const;

/** 開催場所の修正（正しい住所か、地図で選んだ場所を送ってもらう・運営がボタンで直す・2026-12） */
export const VENUE_TOPIC = '開催場所の修正';

/** 公認ページのご相談（/contact?official=1 から来たときは、この1つだけを出す） */
export const OFFICIAL_TOPIC = '公認ページのご相談（運営からの申請）';

export const KIND_LABEL: Record<string, string> = { removal: '掲載停止の申請', contact: '運営への問い合わせ' };
