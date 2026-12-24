/**
 * 公認ページの「主催者からのお知らせ」（2026-12・運営者の判断）。責任者用リンクからだけ出せる。
 * 状態は選ぶだけ＋ひとこと（60字まで・任意・責任者だけ）。サーバー・画面の両方で使う。
 */
export type NoticeState = 'on' | 'delay' | 'pause' | 'cancel' | 'resume' | 'end';
export type OrgNotice = { id: number; state: NoticeState; delay: string; reason: string; extras: string; note: string; day: string; created_at: number };

export const NOTICE_STATES: { value: NoticeState; label: string; icon: string; title: string; tone: 'ok' | 'wait' | 'ng'; tomorrow?: boolean }[] = [
  { value: 'on', label: '予定どおり開催', icon: '⭕', title: '予定どおり開催します', tone: 'ok', tomorrow: true },
  { value: 'delay', label: '開始が遅れます', icon: '🕒', title: '開始が遅れます', tone: 'wait', tomorrow: true },
  { value: 'pause', label: '一時中断', icon: '⏸️', title: '一時中断しています', tone: 'wait' },
  { value: 'cancel', label: '中止', icon: '❌', title: '中止です', tone: 'ng', tomorrow: true },
  { value: 'resume', label: '再開しました', icon: '▶️', title: '再開しました', tone: 'ok' },
  { value: 'end', label: '終了しました', icon: '🏁', title: '終了しました', tone: 'ng' },
];
export const NOTICE_DELAY = [{ value: '30', label: '30分' }, { value: '60', label: '1時間' }, { value: 'tbd', label: '未定' }];
export const NOTICE_REASON = [{ value: 'rain', label: '雨' }, { value: 'wind', label: '強風' }, { value: 'thunder', label: '雷' }, { value: 'snow', label: '雪' }];
export const NOTICE_EXTRA = [
  { value: 'parking_full', label: '駐車場はすべて満車', sub: '車での来場はお控えを', text: '🅿️ 駐車場はすべて満車です' },
  { value: 'entry_limit', label: '入場を制限中', sub: '混雑のため', text: '🚧 混雑のため入場を制限しています' },
];
export const NOTE_MAX = 60;
/** 「すべて満車」「入場を制限中」は変わりやすいので、3時間たったら出さない（スタッフの入力と同じ） */
export const EXTRA_SHOW_MS = 3 * 3600_000;

/** ひとことの整え・点検。URL・メール・電話番号は受け付けない（いたずら・個人情報の対策） */
export function checkNote(raw: string): { note: string; error?: string } {
  const note = raw.normalize('NFC').replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ' ').trim();
  if ([...note].length > NOTE_MAX) return { note, error: `ひとことは${NOTE_MAX}字までです` };
  const half = note.normalize('NFKC');
  if (/https?:|www\.|[\w-]+\.(?:com|net|jp|org|info|io|me|co|gl|ly|link|site|xyz)\b|@/i.test(half)) return { note, error: 'URL・メールアドレス・SNSのIDは書けません' };
  if (/0\d{1,4}[-ー‐−–() ]?\d{1,4}[-ー‐−–() ]?\d{3,4}/.test(half)) return { note, error: '電話番号は書けません' };
  return { note };
}

const WD = '日月火水木金土';
export const noticeDay = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}（${WD[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;

/** 見出し（日本語）。今日の分は「今日は」、明日の分は日付も書く */
export function noticeTitle(n: Pick<OrgNotice, 'state' | 'delay' | 'day'>, today: string): string {
  const head = n.day === today ? (n.state === 'on' || n.state === 'cancel' ? '今日は' : '') : `明日 ${noticeDay(n.day)}は`;
  if (n.state === 'delay') return `${head}開始が${n.delay === '30' ? '約30分' : n.delay === '60' ? '約1時間' : ''}遅れます${n.delay === 'tbd' ? '（時間は未定）' : ''}`;
  return head + (NOTICE_STATES.find((s) => s.value === n.state)?.title ?? '');
}

// 外国語版は状態だけ（理由・ひとことは日本語版のみ）
const L: Record<string, Record<NoticeState | 'head' | 'today' | 'tomorrow', string>> = {
  en: { head: 'From the organizer', today: 'Today', tomorrow: 'Tomorrow', on: 'Held as scheduled', delay: 'Start is delayed', pause: 'Temporarily suspended', cancel: 'Canceled', resume: 'Resumed', end: 'Ended' },
  zh: { head: '主办方通知', today: '今天', tomorrow: '明天', on: '按计划举行', delay: '推迟开始', pause: '暂时中断', cancel: '取消', resume: '已恢复', end: '已结束' },
  'zh-tw': { head: '主辦方通知', today: '今天', tomorrow: '明天', on: '按計畫舉行', delay: '延後開始', pause: '暫時中斷', cancel: '取消', resume: '已恢復', end: '已結束' },
  ko: { head: '주최자 공지', today: '오늘', tomorrow: '내일', on: '예정대로 개최', delay: '시작 지연', pause: '일시 중단', cancel: '취소', resume: '재개', end: '종료' },
  vi: { head: 'Thông báo từ ban tổ chức', today: 'Hôm nay', tomorrow: 'Ngày mai', on: 'Diễn ra đúng kế hoạch', delay: 'Bắt đầu muộn', pause: 'Tạm dừng', cancel: 'Đã hủy', resume: 'Đã tiếp tục', end: 'Đã kết thúc' },
};
export function noticeForeign(n: OrgNotice, today: string, lang: string) {
  const d = L[lang] ?? L.en;
  return { head: d.head, title: `${n.day === today ? d.today : `${d.tomorrow} (${Number(n.day.slice(5, 7))}/${Number(n.day.slice(8, 10))})`}: ${d[n.state]}` };
}
