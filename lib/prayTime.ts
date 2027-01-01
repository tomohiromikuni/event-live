import { queueFor } from './queues';

/**
 * 参拝の混みやすい時間・狙いめ（運営者の依頼 2027-01-01・v29.1「空いている時間が知りたいらしい」）。
 * 出すもの：①公式の案内（events.crowd_info）②公式に時間が書かれていない初詣だけ、三が日までの一般的な目安（「一般的な目安」と必ず書く）③参拝の列の、前の時間・前の日の実際の投稿（goodsStore.ts の prayHours）。
 * 寺社ごとの「狙いめは○時」はイベナウでは決めない（外れることがあるため）
 */
type E = { name: string; genre_slug: string; venue_name: string | null; start_date: string; end_date: string; crowd_info?: string | null };
const TIME = /\d{1,2}(:\d\d|時(?!間))|正午|昼前後|早朝|午前中|夕方/, CROWD = /混|ピーク|賑わ|ゆったり|空いて|すいて|入場制限/, NOT = /受付|祈祷|祈願/;
/** 公式の案内のうち、時間が書かれている文だけ */
export const peakLines = (crowd: string | null | undefined) => (crowd ?? '').split('。').map((x) => x.trim()).filter((x) => x && TIME.test(x) && CROWD.test(x) && !NOT.test(x));
/** 一般的な目安を出すもの：初詣の行事で、12/25〜1/3のあいだ */
const isHatsu = (e: E, today: string) => /初詣|初もうで|初参り|元旦祭|歳旦祭|元朝/.test(e.name) && queueFor(e) === 'pray' && (today.slice(5) >= '12-25' || today.slice(5) <= '01-03') && e.end_date >= today;

export const GENERAL_TIME = { busy: '元日は0〜3時と11〜15時ごろ、2日・3日も昼前後', calm: '2日・3日の早朝か、夕方以降' };
export type PrayTime = { official: string; general: boolean };
/** ページに出す分（出すものが無ければ null） */
export function prayTime(e: E, today: string): PrayTime | null {
  if (queueFor(e) !== 'pray') return null;
  const official = e.crowd_info?.trim() ?? '', general = !peakLines(official).length && isHatsu(e, today);
  return official || general ? { official, general } : null;
}
/** X の文に入れる1〜2行の候補（長いほうから）。i＝言い回しの番号。無ければ空 */
export function prayTips(e: E, today: string, i: number): string[] {
  if (queueFor(e) !== 'pray') return [];
  const jan = today.slice(5, 7) === '01', lines = peakLines(e.crowd_info).filter((x) => !jan || !/大晦日|12月31日|12\/31|二年参り/.test(x) || /三が日の\d/.test(x));
  if (lines.length) return [...new Set([lines.join('。\n'), ...lines])].map((x) => `${x}。\n（公式の案内より）`);
  if (peakLines(e.crowd_info).length || !isHatsu(e, today)) return [];
  const two = today.slice(5) === '01-01' || !jan;
  return [[
    two ? '2日・3日は「早朝」か「夕方以降」が狙いめ。\n元日は11〜15時ごろが混みやすいです。' : '三が日は「早朝」か「夕方以降」が狙いめ。\n昼前後は混みやすいです。',
    two ? '混みやすいのは、元日の11〜15時ごろ。\n2日・3日は早朝か夕方以降が落ち着きやすいです。' : '昼前後は混みやすく、\n早朝か夕方以降が落ち着きやすいです。',
    two ? 'すいている時間をねらうなら、\n2日・3日の「早朝」か「夕方以降」！' : 'すいている時間をねらうなら、\n「早朝」か「夕方以降」！',
  ][i % 3] + '\n（一般的な目安）'];
}
