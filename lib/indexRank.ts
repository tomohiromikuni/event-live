/**
 * 「Google に登録をお願いするページ」の順番（運営者の指摘 2026-12：年越しまで続くイルミネーションばかりが先に出ていた）。
 * 期間だけでは年越しの行事と見分けられないため、名前で決める。
 * 1＝初詣・カウントダウンなど年越しの行事 / 2＝これから始まるもの / 3＝もう始まっているもの / null＝出さない（12/20〜1/10のクリスマス・イルミネーション）
 */
export const NY_NAME_RE = /(初詣|初もうで|元朝|初日の出|歳旦|除夜|二年まいり|二年参り|元旦|元日|正月|新春|三が日|年越|年末年始|カウントダウン|COUNT ?DOWN|大晦日|New ?Year|RADIO CRAZY|十日.{0,3}(?:戎|えびす|ゑびす|恵比須)|初(?:えびす|ゑびす|戎))/i;
export const XMAS_NAME_RE = /(クリスマス|Christmas|X'?mas|イルミ|ライトアップ|ドリミネーション|ルミナリエ|光の祭典)/i;

type Rankable = { name: string; start_date: string; big: boolean };
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
/** 申請の目標＝開催の3週間前（2026-12 に1週間前から早めた・運営者の依頼：登録まで数日〜数週間かかるため）。1週間前を過ぎたら後回し */
export const INDEX_GOAL = 21;
const INDEX_LATE = 7;

export function indexRank(e: { name: string; start_date: string }, today: string, yearEnd: [string, string]): 1 | 2 | 3 | null {
  if (NY_NAME_RE.test(e.name)) return 1;
  // 年末年始のあいだは、年始までに始まるクリスマス・イルミネーションは出さない（そのあとに始まるものは期限があるので出す）
  if (today >= yearEnd[0] && today <= yearEnd[1] && e.start_date <= yearEnd[1] && XMAS_NAME_RE.test(e.name)) return null;
  return e.start_date >= today ? 2 : 3;
}

/**
 * 申請をお願いする順番（運営者の依頼 2026-12：もっと早めに登録・開催の1週間前には必ず申請が済んでいるように）。untilStart＝開催まであと何日。
 * ①開催の1週間以上前のもの：3週間前の目標を過ぎた・もうすぐのもの（4週間以内）を先に → 年越しの行事 → 大きいイベント → 開催が近い順
 * ②開催まで1週間を切った年越しの行事（いちばん検索されるので、①と2件に1件の割合で混ぜる＝どちらも止まらないように）
 * ③1週間を切ったほかのもの ④もう始まっているもの
 */
export function orderForIndex<T extends Rankable>(rows: T[], today: string, yearEnd: [string, string]): (T & { rank: number; untilStart: number })[] {
  const all = rows.map((r) => ({ ...r, rank: indexRank(r, today, yearEnd) as number, untilStart: dayDiff(today, r.start_date) })).filter((r) => r.rank !== null);
  const by = (a: typeof all[number], b: typeof all[number]) => a.rank - b.rank || Number(b.big) - Number(a.big) || a.start_date.localeCompare(b.start_date);
  const far = (r: typeof all[number]) => Number(r.untilStart > INDEX_GOAL + 7);
  const ontime = all.filter((r) => r.untilStart >= INDEX_LATE).sort((a, b) => far(a) - far(b) || by(a, b));
  const lateNy = all.filter((r) => r.untilStart < INDEX_LATE && r.rank === 1).sort(by);
  const rest = all.filter((r) => r.untilStart < INDEX_LATE && r.rank !== 1).sort(by);
  const mixed: typeof all = [];
  while (ontime.length || lateNy.length) { const a = ontime.shift(), b = lateNy.shift(); if (a) mixed.push(a); if (b) mixed.push(b); }
  return [...mixed, ...rest];
}

/** 行に出す「開催まで○日」（null＝特集のページなど） */
export const untilLabel = (d: number | null): string => (d === null ? '' : d < 0 ? '開催中' : d === 0 ? '今日から' : `開催まで${d}日`);
/** 目標（3週間前）を過ぎていれば赤、近ければオレンジ、余裕があれば灰色 */
export const untilColor = (d: number) => (d < 0 ? '#6b7280' : d <= INDEX_GOAL ? '#b91c1c' : d <= INDEX_GOAL + 7 ? '#b45309' : '#6b7280');
