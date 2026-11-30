import { addDays } from './dates';

/**
 * 公式の臨時駐車場・交通規制などを調べるタイミング（運営者の判断・2026-11）：
 * 「集めたとき（まだ一度も調べていない）」と「開催の前日（その日まだ調べていない）」の2回だけ。
 * 中身が前と同じなら AI には読ませない（ページの指紋＝ハッシュで判定）ので、前日の調べ直しも変わっていなければ0円。
 */
const dayStartMs = (day: string) => Date.parse(`${day}T00:00:00+09:00`);

/** 調べる番か（lastAt＝前に調べた時刻。0＝まだ） */
export function tempDue(start: string, lastAt: number, today: string): boolean {
  if (!lastAt) return true;
  return isFinalWindow(start, today) && lastAt < dayStartMs(today);
}

/** 開催の前日か（すでに臨時の情報があっても、追加・変更を探す日） */
export const isFinalWindow = (start: string, today: string) => start === addDays(today, 1);
