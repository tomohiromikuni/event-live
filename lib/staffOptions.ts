/**
 * 公認ページの「現地スタッフ」の入力の選択肢（2026-12・docs/FUTURE_VISION.md）。
 * スタッフは現地で見て分かる立場なので、来場者の3〜4択より細かくしてよい（目安の数字も可）。自由に書く欄は作らない。
 * サーバー・画面の両方で使う（中身は文言だけ）。
 */
export type StaffTone = 'ok' | 'few' | 'full' | 'off';
export type StaffLevel = { value: string; label: string; sub?: string; tone: StaffTone };
export type StaffKind = 'parking' | 'toilet' | 'shuttle';

export const STAFF_LEVELS: Record<StaffKind, StaffLevel[]> = {
  parking: [
    { value: 'empty', label: '空きあり', sub: 'ほぼ空', tone: 'ok' },
    { value: 'half', label: '空きあり', sub: '半分くらい', tone: 'ok' },
    { value: 'few', label: '残りわずか', sub: '約1割', tone: 'few' },
    { value: 'full', label: '満車', sub: '入れない', tone: 'full' },
    { value: 'closed', label: '閉鎖', sub: '今日は終了', tone: 'off' },
    { value: 'before', label: '開場前', sub: 'まだ', tone: 'off' },
  ],
  toilet: [
    { value: 'none', label: '待ちなし', tone: 'ok' },
    { value: 'short', label: '少し待つ', sub: '5分くらい', tone: 'ok' },
    { value: 'mid', label: '並んでいる', sub: '10〜15分', tone: 'few' },
    { value: 'long', label: '長い列', sub: '20分以上', tone: 'full' },
    { value: 'closed', label: '使用中止', tone: 'off' },
  ],
  shuttle: [
    { value: 'ok', label: 'すぐ乗れる', tone: 'ok' },
    { value: 'wait1', label: '1〜2本待ち', tone: 'few' },
    { value: 'wait3', label: '3本以上待ち', tone: 'full' },
    { value: 'before', label: '運行前', tone: 'off' },
    { value: 'stop', label: '運行終了・休止', tone: 'off' },
  ],
};

/** 臨時駐車場の入口の車の列（駐車場だけ） */
export const STAFF_QUEUE = [
  { value: 'none', label: 'なし' },
  { value: 'some', label: '少し', sub: '5台くらい' },
  { value: 'long', label: '長い', sub: '20台以上' },
];

/** いまの情報として出すのは3時間まで。30分を過ぎたら薄くして「前の情報」と分かるようにする */
export const STAFF_SHOW_MS = 3 * 3600_000;
export const STAFF_STALE_MS = 30 * 60_000;

export type StaffNow = { spot_id: number; kind: StaffKind; level: string; queue: string; guide: string; created_at: number };

export function staffLevel(kind: StaffKind, value: string): StaffLevel | undefined {
  return STAFF_LEVELS[kind]?.find((l) => l.value === value);
}
export function staffQueueText(q: string): string {
  const o = STAFF_QUEUE.find((x) => x.value === q);
  return o ? `${o.label}${o.sub ? `（${o.sub}）` : ''}` : '';
}
export function isStaffKind(slug: string | undefined): slug is StaffKind {
  return slug === 'parking' || slug === 'toilet' || slug === 'shuttle';
}
