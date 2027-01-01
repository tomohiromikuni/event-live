/**
 * 「Google に登録をお願いするページ」の順番（運営者の指摘 2026-12：年越しまで続くイルミネーションばかりが先に出ていた）。
 * 期間だけでは年越しの行事と見分けられないため、名前で決める。
 * 1＝初詣・カウントダウンなど年越しの行事 / 2＝これから始まるもの / 3＝もう始まっているもの / null＝出さない（12/20〜1/10のクリスマス・イルミネーション）
 */
export const NY_NAME_RE = /(初詣|初もうで|元朝|初日の出|歳旦|除夜|二年まいり|二年参り|元旦|元日|正月|新春|三が日|年越|年末年始|カウントダウン|COUNT ?DOWN|大晦日|New ?Year|RADIO CRAZY|十日.{0,3}(?:戎|えびす|ゑびす|恵比須)|初(?:えびす|ゑびす|戎))/i;
export const XMAS_NAME_RE = /(クリスマス|Christmas|X'?mas|イルミ|ライトアップ|ドリミネーション|ルミナリエ|光の祭典)/i;

/** 冬に人が大勢集まる、全国で知られた行事（名簿 ROSTER に無いもの）。Google への申請を先に出す（運営者の依頼 2026-12-25「最新の大事なもの」） */
export const WINTER_FAMOUS_RE = /(一般参賀|今宮戎|十日恵比須神社|京都ゑびす|京都えびす|西宮神社|オートサロン|白川郷|山焼き|ルミナリエ|さっぽろ雪まつり|ランタンフェスティバル|旭川冬まつり|雪あかりの路|氷濤まつり|十日町雪まつり|上杉雪灯篭|瑠璃絵|灯明まつり|糸川桜|湯河原梅林|大須観音節分|吉田神社.*節分|鷽替|ボロ市)/;

type Rankable = { name: string; start_date: string; big: boolean; famous?: boolean ; live?: boolean };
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

/** 参拝者がとくに多い・全国で有名な寺社（検索も多い）。全国で知られた所を先に（運営者の依頼 2026-12-25）。年末の申請はこの順に先に出す */
const TOP_SHRINES = [/明治神宮/, /成田山/, /川崎大師/, /浅草寺/, /伏見稲荷/, /住吉大社/, /鶴岡八幡/, /熱田神宮/, /太宰府/, /出雲大社/, /伊勢神宮/, /厳島神社/, /春日大社/, /八坂神社/, /善光寺/, /氷川神社/, /生田神社/, /西新井大師/, /宮地嶽/, /豊川稲荷/, /金刀比羅宮/, /北海道神宮/, /寒川神社/, /三嶋大社/];
export const RUSH_FIRST = /駅伝|GREEN×EXPO|（国立競技場）|ブルーノ・マーズ/; // 国立の1月の試合も日にちが決まっているので先に（2026-12-26）
const topShrine = (name: string) => { if (RUSH_FIRST.test(name)) return -1; // 正月の駅伝（日にちが決まっていて検索も多い）・国際園芸博は先に
  const i = TOP_SHRINES.findIndex((re) => re.test(name)); return i < 0 || !/初詣|初もうで/.test(name) ? 99 : i; };
/** 参拝者の多い寺社の初詣の順（0がいちばん・無ければ99） */
export const shrineRank = (name: string) => { const i = /初詣|初もうで/.test(name) ? TOP_SHRINES.findIndex((re) => re.test(name)) : -1; return i < 0 ? 99 : i; };
/**
 * トップに置く「有名な初詣」（運営者の了承 2026-12-25：トップからの直接のリンクが1件しか無く、Google に見つけてもらいにくかった）。
 * 上の順に1つの寺社につき1件・n 件まで。label＝リンクの文字（寺社の名前だけ）
 */
export function topHatsumode<T extends { name: string }>(events: T[], n = 10): { e: T; label: string }[] {
  const out: { e: T; label: string }[] = [];
  for (const re of TOP_SHRINES) {
    if (out.length >= n) break;
    const hit = events.filter((e) => /初詣|初もうで/.test(e.name) && re.test(e.name));
    const e = hit.find((x) => /\s初詣$/.test(x.name)) ?? hit[0]; // 「○○ 初詣」の形のページを先に
    if (!e) continue;
    const m = e.name.match(/^(.+?)\s初詣$/);
    out.push({ e, label: m ? m[1].split(/\s/).pop()! : e.name.match(re)![0] });
  }
  return out;
}
/** 12/20〜12/30は、年越し・初詣（1/3までに始まるもの）を先に使う（運営者の了承 2026-12-24）。12/31からはもう間に合わないので、1月のイベントへ切り替える（2026-12-31） */
export const newYearRush = (today: string) => today.slice(5) >= '12-20' && today.slice(5) <= '12-30';

/** 年末年始の行事か（1/3までに始まる、初詣・カウントダウン・初日の出・除夜の鐘など） */
const NY_MAIN_RE = /(初詣|初もうで|カウントダウン|COUNT ?DOWN|初日の出|二年まいり|二年参り|一般参賀)/i;
/** 全国から人が集まる大型のカウントダウン（運営者の依頼 2026-12-26）。もう始まっていても大晦日までは先に出す */
const COUNTDOWN_BIG_RE = /COUNTDOWN JAPAN|ハウステンボス カウントダウン|芝山カウントダウン花火|カウントダウン花火.*UBE|GREENLAND COUNTDOWN|徳島カウントダウン|Kobe New Year Countdown|RADIO CRAZY|RAMPAGE COUNTDOWN/i;
const bigCountdown = (e: { name: string; start_date: string }, today: string) => COUNTDOWN_BIG_RE.test(e.name) && e.start_date >= `${today.slice(0, 4)}-12-20`;
export const isNewYearEvent = (e: { name: string; start_date: string }, today: string) =>
  bigCountdown(e, today) || (NY_NAME_RE.test(e.name) || NY_MAIN_RE.test(e.name)) && e.start_date >= today && e.start_date <= `${Number(today.slice(0, 4)) + 1}-01-03`;

/**
 * 申請をお願いする順番（運営者の依頼 2026-12：もっと早めに登録・開催の1週間前には必ず申請が済んでいるように）。untilStart＝開催まであと何日。
 * ①開催の1週間以上前のもの：3週間前の目標を過ぎた・もうすぐのもの（4週間以内）を先に → 年越しの行事 → 大きいイベント → 開催が近い順
 * ②開催まで1週間を切った年越しの行事（いちばん検索されるので、①と2件に1件の割合で混ぜる＝どちらも止まらないように）
 * ③1週間を切ったほかのもの ④もう始まっているもの
 */
export function orderForIndex<T extends Rankable>(rows: T[], today: string, yearEnd: [string, string]): (T & { rank: number; untilStart: number })[] {
  const all = rows.map((r) => ({ ...r, rank: indexRank(r, today, yearEnd) as number, untilStart: dayDiff(today, r.start_date) })).filter((r) => r.rank !== null);
  // ふだん（年末以外）：開催まで7〜21日のものを、日付の近い順に全部先に（運営者の依頼 2026-12-31：10日前のイベントが Google に入っていないことがある）。
  // 大型ライブ・日本代表・全国の行事・大きいイベント → そのほか → 22日より先の大きいもの → 7日を切ったもの → 残り
  if (!newYearRush(today)) {
    const main = (r: typeof all[number]) => !!(r.live || r.famous || r.big), d = (r: typeof all[number]) => r.untilStart;
    const tier = (r: typeof all[number]) => (d(r) >= INDEX_LATE && d(r) <= INDEX_GOAL ? (main(r) ? 0 : 1) : d(r) > INDEX_GOAL ? (main(r) ? 2 : 4) : d(r) >= 0 && main(r) ? 3 : 5);
    return all.sort((a, b) => tier(a) - tier(b) || a.start_date.localeCompare(b.start_date) || Number(b.big) - Number(a.big));
  }
  const by = (a: typeof all[number], b: typeof all[number]) => a.rank - b.rank || Number(b.big) - Number(a.big) || a.start_date.localeCompare(b.start_date);
  const far = (r: typeof all[number]) => Number(r.untilStart > INDEX_GOAL + 7);
  const ontime = all.filter((r) => r.untilStart >= INDEX_LATE).sort((a, b) => far(a) - far(b) || by(a, b));
  const lateNy = all.filter((r) => r.untilStart < INDEX_LATE && r.rank === 1).sort(by);
  const rest = all.filter((r) => r.untilStart < INDEX_LATE && r.rank !== 1).sort(by);
  // 年末（12/20〜12/31）：正月の駅伝・国際園芸博 → 年末年始（1/3までに始まる初詣・カウントダウンなど）2件ごとに、全国で知られた行事を1件（運営者の指摘 2026-12-25：
  // 有名な寺社をコピーし終えると、残りの年末年始が1〜2月の行事の後ろに回って出なくなっていた）。年末以外は、全国で知られた行事 → そのほか
  const rush = newYearRush(today);
  const soon = all.filter((r) => r.untilStart >= 0 || (rush && bigCountdown(r, today)));
  // 大型のカウントダウンは大晦日までしか検索されないので、駅伝・園芸博のすぐあと、残りの初詣より先に（2026-12-26）
  const top = rush ? [...soon.filter((r) => RUSH_FIRST.test(r.name)), ...soon.filter((r) => bigCountdown(r, today)).sort((a, b) => Number(!!b.big) - Number(!!a.big))] : [];
  const ny = rush ? soon.filter((r) => !top.includes(r) && isNewYearEvent(r, today)).sort((a, b) => topShrine(a.name) - topShrine(b.name)
    || Number(!!b.famous) - Number(!!a.famous) || Number(NY_MAIN_RE.test(b.name)) - Number(NY_MAIN_RE.test(a.name)) || by(a, b)) : [];
  const famous = soon.filter((r) => r.famous && !top.includes(r) && !ny.includes(r)).sort((a, b) => Number(a.untilStart < 5) - Number(b.untilStart < 5) || a.start_date.localeCompare(b.start_date));
  // 大型ライブ・サッカー日本代表戦を最優先に（運営者の判断 2026-12-28）：まだ登録が間に合うもの（5日以上先）から近い順に2件、年末年始を1件、全国の行事を1件ずつ
  const lives = [...ny, ...famous, ...soon].filter((r, i, l) => r.live && !top.includes(r) && !isNewYearEvent(r, today) && l.indexOf(r) === i).sort((a, b) => Number(a.untilStart < 5) - Number(b.untilStart < 5) || a.start_date.localeCompare(b.start_date));
  const ny1 = ny.filter((r) => !lives.includes(r)), fam1 = famous.filter((r) => !lives.includes(r));
  const used = new Set([...top, ...lives, ...ny1, ...fam1]);
  while (lives.length || ny1.length || fam1.length) top.push(...lives.splice(0, 2), ...ny1.splice(0, lives.length ? 1 : 2), ...fam1.splice(0, 1));
  const mixed: typeof all = [];
  while (ontime.length || lateNy.length) { const a = ontime.shift(), b = lateNy.shift(); if (a) mixed.push(a); if (b) mixed.push(b); }
  const others = [...mixed, ...rest].filter((r) => !used.has(r));
  // そのほかは大きいものを先に（小さな行事は最後）
  return [...top, ...others.filter((r) => r.big), ...others.filter((r) => !r.big)];
}

/** 行に出す「開催まで○日」（null＝特集のページなど） */
export const untilLabel = (d: number | null): string => (d === null ? '' : d < 0 ? '開催中' : d === 0 ? '今日から' : `開催まで${d}日`);
/** 目標（3週間前）を過ぎていれば赤、近ければオレンジ、余裕があれば灰色 */
export const untilColor = (d: number) => (d < 0 ? '#6b7280' : d <= INDEX_GOAL ? '#b91c1c' : d <= INDEX_GOAL + 7 ? '#b45309' : '#6b7280');
