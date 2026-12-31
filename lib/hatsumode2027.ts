import type { Q } from './db';
import { hatsumodeEnd } from './dates';
import { mergeEvents } from './mergeEvents';

/** 同じ寺社の「初詣」のページがあるもの：大晦日だけの行事のページは、そちらへ転送する */
const TO: [from: string, to: string][] = [
  ['ev-mx5g98d89m9', 'hatsumode-tsurugaoka-hachimangu'], ['ev-mx6ax029v7k', 'hatsumode-sensoji'], ['ev-mx6axwtswzp', 'hatsumode-zenkoji'], ['ev-mxevzv8hn8o', 'hatsumode-takaosan-yakuoin'],
  ['ev-mxlf6s02s5x', 'ev-mxlf6ryvjap'],
];
/** 初詣のページが無い寺社：大晦日・元日だけの行事のページを「初詣」にして三が日まで出す */
const GROW: [slug: string, name: string][] = [
  ['ev-mxlf6ryvjap', '氣比神宮 初詣'], ['ev-mxlk7k5fdeo', '津観音 初詣（除夜の鐘・特別参拝）'], ['ev-mxlkcs7c76j', '西大寺 初詣（除夜の鐘）'], ['ev-mx6as8dauqd', '鵜戸神宮 初詣（初日供祭）'],
];

/** 初詣を三が日まで出す（運営者の依頼 2027-01-01：12/31だけ・1/1だけの日付のページが、三が日の途中で終わっていた） */
export async function hatsumodeTo3(q: Q) {
  const now = Date.now();
  for (const [slug, name] of GROW) await q('UPDATE events SET name = $2, updated_at = $3 WHERE slug = $1', [slug, name, now]);
  for (const [a, b] of TO) await mergeEvents(q, a, b);
  const rows = await q<{ id: number; name: string; start_date: string; end_date: string; time_text: string | null }>("SELECT id, name, start_date, end_date, time_text FROM events WHERE published = 1 AND is_sample = 0 AND end_date BETWEEN '2026-12-31' AND '2027-01-02'");
  for (const e of rows) {
    const end = hatsumodeEnd(e.name, e.start_date, e.end_date);
    if (end === e.end_date) continue;
    // 時刻はその日だけの行事のもの。毎日の時刻に見えないように、日付を頭に付ける
    const t = (e.time_text ?? '').trim(), d = `${Number(e.start_date.slice(5, 7))}/${Number(e.start_date.slice(8))}`;
    await q('UPDATE events SET end_date = $2, time_text = $3, updated_at = $4 WHERE id = $1', [e.id, end, t && e.start_date === e.end_date && !/\d+\s*[/月]\s*\d+/.test(t) ? `${d}：${t}` : t, now]);
  }
}
