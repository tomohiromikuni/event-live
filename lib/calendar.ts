import { addDays } from './dates';
import { shareUrl } from './share';

/**
 * 「カレンダーに追加」：イベント当日に、駐車場・トイレの状況をすぐ見返してもらうため（会員登録なし・サーバーには何も送らない）。
 * 予定の説明にイベナウのページのURLを入れる。終日の予定として入れる（時間の書き方がイベントごとにまちまちなため）。
 */
type Ev = { name: string; slug: string; start_date: string; end_date: string; venue_name: string; prefecture: string; city: string; address: string };

const ymd = (d: string) => d.replace(/-/g, '');
const place = (e: Ev) => [e.venue_name, e.address || `${e.prefecture}${e.city}`].filter(Boolean).join(' ');
const details = (e: Ev, base: string) =>
  `当日の駐車場・トイレの混み具合（来場者の投稿）と地図は、イベナウ！で確認できます。\n${shareUrl(base, `/events/${e.slug}`, 'calendar')}\n\n※イベナウ！は非公式の情報共有サービスです。最新の情報は公式サイトでご確認ください。`;

/** Google カレンダーの予定作成画面 */
export function googleCalendarUrl(e: Ev, base: string): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: e.name, dates: `${ymd(e.start_date)}/${ymd(addDays(e.end_date, 1))}`,
    details: details(e, base), location: place(e), ctz: 'Asia/Tokyo',
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** 1行75文字（バイト）ごとに折り返す（iCalendar の決まり） */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = ' ' + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

/** iPhone などのカレンダー用（.ics）。当日の朝8時に知らせる */
export function icsText(e: Ev, base: string): string {
  const url = shareUrl(base, `/events/${e.slug}`, 'calendar');
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EVENOW//evenow.jp//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${e.slug}@evenow.jp`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${ymd(e.start_date)}`, `DTEND;VALUE=DATE:${ymd(addDays(e.end_date, 1))}`,
    `SUMMARY:${esc(e.name)}`, `LOCATION:${esc(place(e))}`, `DESCRIPTION:${esc(details(e, base))}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`今日は${e.name}。駐車場・トイレの状況はイベナウ！で`)}`, 'TRIGGER:PT8H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
