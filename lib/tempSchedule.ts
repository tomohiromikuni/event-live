import { addDays } from './dates';

/**
 * 公式の臨時駐車場・交通規制などを調べ直す間隔（時間）。イベナウは当日に使うサービスなので、開催が近いほどこまめに
 * （運営者の判断・2026-11：案内は直前に出る・変わることが多い）。
 * 前日・当日・開催中＝12時間ごと／1週間前から＝毎日／2週間前から＝2日ごと／それより前＝7日ごと（Web検索は21日ごと）
 */
export function tempIntervalHours(start: string, today: string, search = false): number {
  if (start <= addDays(today, 1)) return 12;
  if (start <= addDays(today, 7)) return 24;
  if (start <= addDays(today, 14)) return 48;
  return search ? 21 * 24 : 7 * 24;
}
/** 前日・当日・開催中か（すでに臨時の情報があっても、追加・変更を探す） */
export const isFinalWindow = (start: string, today: string) => start <= addDays(today, 1);
