import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { one, q } from '../db';
import { addDays, todayJST } from '../dates';
import { extractorReady } from './extract';
import { ROSTER_TRIES, rosterActive, rosterGapDays } from './roster';
import { notTarget } from './publish';
import { getSetting, setSetting } from './run';
import { addLog, addSpend, costYen, discoverSettings, listedNames, monthSpend, parseRanked, queuePage, searchOfficialPages, searchParams, METRO, themesFor, type Target } from './discover';

/**
 * まとめ探し（月1回・毎月16日）：対象の都道府県 × その地域・季節のテーマのグループ（`themeGroupsFor`・16日なので来月の分も・最大5つ）を、Message Batches API でまとめて検索する。
 * - バッチは AI の利用料が半額（Web検索の料金は同じ）。結果は最大24時間以内に返る → 次の定期実行で受け取る。
 * - 受け取った公式ページの URL は一覧（sweep_queue）に入れ、定期実行のたびに少しずつ取得して「AI整理待ち」へ（実行時間の上限に収めるため）。
 * - 月の上限金額（管理画面で設定）を超えそうなら送らない。
 */
const DRAIN_PER_CALL = 8; // 1回の呼び出しで取得する公式ページの数
const EST_YEN_PER_REQUEST = 5; // 1件あたりの見積もり（検索3回＋AI）

let client: Anthropic | null = null;

/** まとめ探しの回の印（例：2026-11-b＝11月の後半） */
// 月1回（運営者の判断・2026-11：大きいイベントはまとめサイトの名簿と警察の照合で見つけるので、AIの Web 検索のまとめ探しは抜けを補う程度）
// 2026-12 見直し（運営者の判断：イベントの前に登録し、当日に検索で上がっているように）：毎月16日に、今月の後半と来月いっぱいを探す。
// 月初めに今月だけを探すと、来月の初めのイベントが開催の直前まで見つからなかったため。各イベントは開催の2〜6週間前に見つかる
export const sweepKey = (d = todayJST()) => `${d.slice(0, 7)}h`;
const SWEEP_DAY = 16;
/** 来月の末日 */
const endOfNextMonth = (d: string) => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10); };

async function plan(): Promise<Target[]> {
  // 都道府県 × テーマのグループごとに1回（16日なので今月の分＋来月の分・最大5回）。期間は来月の末日まで
  // 大都市圏は1回で挙げる数を多く（12件・ほかは8件）。上限金額が足りず一部だけ送るときに備えて、大都市圏を先に並べる
  const today = todayJST(), to = endOfNextMonth(today);
  const { prefs } = await discoverSettings();
  const order = [...prefs.filter((p) => METRO.includes(p)), ...prefs.filter((p) => !METRO.includes(p))];
  // 祭り・イベントは大型のみ（運営者の判断 2027-01-01・v28.9：集めるのはライブ・コンサートが中心）。テーマはまとめて1県1回・5件（ほかは3件）まで＝47通り
  return order.map((pref) => ({ pref, theme: themesFor(pref, today).join('・'), from: today, to, max: METRO.includes(pref) ? 5 : 3 })).filter((t) => t.theme);
}

/** 毎日の処理（臨時駐車場の検索・公式サイトの読み直し・ガイドマップ）のために、まとめ探しでも使い切らずに残す金額 */
export const dailyFloorYen = (budgetYen: number) => Math.max(300, Math.round(budgetYen * 0.1));

/**
 * 今月のまとめ探しをまだ送っていなければ、その見積もり（円）。ほかの検索はこの分を残して使う（2026-12：16日のまとめ探しを優先）。
 * 16日以降は残さない（2026-12 修正：上限が足りず送れないままだと、名前からの検索まで止まり続け、新しいイベントが何日も0件になった。
 * 16日以降は、送れる分だけ一部ずつ送る＝submitMonthlySweep）
 */
export async function sweepReserveYen(): Promise<number> {
  if ((await getSetting('sweep_month', '')) === sweepKey()) return 0;
  if (Number(todayJST().slice(8, 10)) >= SWEEP_DAY) return 0;
  return ((await plan()).length + (await farPlan()).length) * EST_YEN_PER_REQUEST;
}

/** 今月のまとめ探しの進み具合（管理画面・点検用）。sent＝送った数、total＝全部の数（まだ一度も送っていなければ 0／0） */
export async function sweepProgress(): Promise<{ month: string; done: boolean; sent: number; total: number; due: boolean }> {
  const month = sweepKey();
  const done = (await getSetting('sweep_month', '')) === month;
  const saved = JSON.parse(await getSetting('sweep_plan', '{}')) as { month?: string; targets?: unknown[]; sent?: number };
  const due = Number(todayJST().slice(8, 10)) >= SWEEP_DAY;
  if (saved.month === month) return { month, done, sent: saved.sent ?? 0, total: saved.targets?.length ?? 0, due };
  return { month, done, sent: 0, total: done ? 0 : due ? (await plan()).length : 0, due };
}

/**
 * 今月のまとめ探しを送る（送っていなければ）。
 * 上限金額が全部の分に足りなければ、毎日の処理の分（dailyFloorYen）を残して送れる分だけ一部を送り（大都市圏が先）、
 * 残りは上限を上げたとき・次の月まで、定期実行のたびに送れるだけ送る（2026-12 修正：前は全部送れないと何も送らず、何日も新規が0件になった）
 */
export async function submitMonthlySweep(force = false): Promise<string | null> {
  const month = sweepKey();
  if (!force && (Number(todayJST().slice(8, 10)) < SWEEP_DAY || (await getSetting('sweep_month', '')) === month)) return null;
  if ((await getSetting('sweep_batch', '')) !== '') return null; // 前のバッチの受け取り待ち
  // 今月の計画（一部を送ったあとも同じ並びで続きから送るため、最初に送るときに保存する）
  const saved = JSON.parse(await getSetting('sweep_plan', '{}')) as { month?: string; targets?: Target[]; sent?: number };
  const again = force && saved.month === month && (saved.sent ?? 0) >= (saved.targets?.length ?? 0); // 管理画面から送り直す
  const targets = !again && saved.month === month && saved.targets?.length ? saved.targets : await plan();
  const sent = !again && saved.month === month ? saved.sent ?? 0 : 0;
  const rest = targets.slice(sent);
  if (!rest.length) { await setSetting('sweep_month', month); return null; }
  const { budgetYen } = await discoverSettings();
  const spend = await monthSpend();
  const est = rest.length * EST_YEN_PER_REQUEST;
  let send = rest;
  if (spend + est > budgetYen) {
    const n = Math.floor((budgetYen - dailyFloorYen(budgetYen) - spend) / EST_YEN_PER_REQUEST);
    if (n < 10) {
      // 送れる分がほとんど無い。1日1回だけ記録して、上限を上げたら次の定期実行で送る
      const key = `sweep_skip_${todayJST()}`;
      if (await getSetting(key, '')) return null;
      await setSetting(key, '1');
      const m = `まとめ探しを送れません：残り${rest.length}通り（見積もり約${est}円）に対して、今月の上限（${budgetYen}円）の残りが足りないため（上限を上げると次の定期実行で送ります）`;
      await addLog(m);
      return m;
    }
    send = rest.slice(0, n);
  }
  client ??= new Anthropic();
  // すでに掲載しているイベントは挙げないよう伝える（2026-12：同じものばかり返って新規が少なかったため）
  const ex = new Map<string, string[]>();
  for (const t of send) if (!ex.has(t.pref)) ex.set(t.pref, await listedNames(t.pref, t.from, t.to));
  const batch = await client.messages.batches.create({
    requests: send.map((t, i) => ({ custom_id: `s${i}`, params: searchParams({ ...t, exclude: ex.get(t.pref) }) })),
  });
  const nowSent = sent + send.length;
  await setSetting('sweep_plan', JSON.stringify({ month, targets, sent: nowSent }));
  if (nowSent >= targets.length) await setSetting('sweep_month', month);
  await setSetting('sweep_batch', batch.id);
  await setSetting('sweep_batch_at', String(Date.now()));
  await setSetting('sweep_targets', JSON.stringify(send.map((t) => [t.pref, t.theme])));
  const part = nowSent < targets.length ? `一部（${nowSent}／${targets.length}通りまで・残りは上限に余裕ができたら送ります）` : sent ? `残り` : '';
  const m = `まとめ探し${part ? `の${part}` : ''}を送りました（${send.length}通り・見積もり約${send.length * EST_YEN_PER_REQUEST}円・結果は24時間以内）`;
  await addLog(m);
  return m;
}

/**
 * 年末年始の先回り（運営者の判断・2026-12：初詣・カウントダウンは「○○ 駐車場」「○○ 初詣 混雑」の検索がいちばん多い時期。早めに拾う）。
 * 毎年2回：①12月1日以降に、参拝者の多い全国の寺社・初日の出・十日えびす・年末のカウントダウンライブと大都市圏のカウントダウンを名指しで探す（約70通り・約350円）
 * ②12月17日以降に、大都市圏のカウントダウンと、①でまだ掲載できていない寺社・行事を探し直す（全国の都道府県ごとの初詣は12月16日のまとめ探しで一斉に探す）。
 *   今年の案内が出そろうころで、なおかつ年末の検索が増える前に公開・登録が間に合う日（運営者の判断・2026-12）。
 * 見つけた公式ページは、ふつうのまとめ探しより先に読み取る。月の上限金額を超えそうなら送らない（余裕があるときだけ）。
 */
// [都道府県, 名前, 何を探すか（省略＝初詣）]
const NEW_YEAR_SPOTS: [string, string, string?][] = [
  ['北海道', '北海道神宮'], ['宮城県', '大崎八幡宮'], ['宮城県', '鹽竈神社'], ['茨城県', '笠間稲荷神社'], ['茨城県', '鹿島神宮'], ['栃木県', '日光東照宮'],
  ['栃木県', '佐野厄除け大師'], ['埼玉県', '武蔵一宮 氷川神社（大宮）'], ['埼玉県', '川越大師 喜多院'], ['千葉県', '成田山新勝寺'], ['千葉県', '香取神宮'],
  ['東京都', '明治神宮'], ['東京都', '浅草寺'], ['東京都', '西新井大師'], ['東京都', '高尾山薬王院'], ['東京都', '神田明神'], ['東京都', '柴又帝釈天'],
  ['神奈川県', '川崎大師'], ['神奈川県', '鶴岡八幡宮'], ['神奈川県', '寒川神社'], ['神奈川県', '箱根神社'], ['長野県', '善光寺'], ['静岡県', '三嶋大社'],
  ['愛知県', '熱田神宮'], ['愛知県', '豊川稲荷'], ['愛知県', '大須観音'], ['岐阜県', '千代保稲荷神社（おちょぼさん）'], ['三重県', '伊勢神宮'], ['三重県', '多度大社'],
  ['京都府', '伏見稲荷大社'], ['京都府', '八坂神社'], ['京都府', '平安神宮'], ['京都府', '北野天満宮'], ['大阪府', '住吉大社'], ['大阪府', '大阪天満宮'],
  ['大阪府', '四天王寺'], ['大阪府', '成田山不動尊（寝屋川）'], ['兵庫県', '生田神社'], ['兵庫県', '西宮神社'], ['兵庫県', '中山寺'], ['奈良県', '春日大社'],
  ['奈良県', '大神神社'], ['和歌山県', '熊野那智大社'], ['岡山県', '最上稲荷'], ['島根県', '出雲大社'], ['広島県', '厳島神社'], ['香川県', '金刀比羅宮'],
  ['福岡県', '太宰府天満宮'], ['福岡県', '宮地嶽神社'], ['福岡県', '筥崎宮'], ['大分県', '宇佐神宮'], ['熊本県', '加藤神社'], ['鹿児島県', '霧島神宮'], ['沖縄県', '波上宮'],
  // 初日の出（交通規制・臨時駐車場が出る名所）
  ['千葉県', '犬吠埼', '初日の出（交通規制・臨時駐車場）'], ['神奈川県', '江の島', '初日の出（交通規制・臨時駐車場）'], ['東京都', '高尾山', '初日の出（臨時のケーブルカー・駐車場）'],
  // 十日えびす（1月9〜11日・数十万人）
  ['大阪府', '今宮戎神社', '十日戎'], ['兵庫県', '西宮神社', '十日えびす・開門神事'], ['京都府', '京都ゑびす神社', '十日ゑびす'], ['福岡県', '十日恵比須神社', '正月大祭'],
];
// 年末のカウントダウンライブ・年越しフェス（屋内の大きな会場も対象・運営者の依頼 2026-12）
const COUNTDOWN_LIVES: [string, string][] = [
  ['千葉県', 'COUNTDOWN JAPAN（幕張メッセ）'], ['大阪府', 'FM802 RADIO CRAZY（インテックス大阪）'],
];
const coreName = (n: string) => n.replace(/（.*?）/g, '').trim().split(/\s+/).pop() ?? n;
/** 年末年始の名所が掲載済みか（同じ都道府県で名前・会場名に含まれ、年末年始に開かれる。公開・非公開を問わない） */
async function newYearListed(pref: string, name: string, year: string): Promise<boolean> {
  return !!(await one(`SELECT 1 FROM events WHERE prefecture = $1 AND (name LIKE $2 OR venue_name LIKE $2)
    AND end_date >= $3 AND start_date <= $4 LIMIT 1`, [pref, `%${coreName(name)}%`, `${year}-12-20`, `${Number(year) + 1}-01-15`]));
}
/** 年末年始の名所の検索の言葉 */
export const newYearTheme = (name: string, what?: string) => `${name}の${what ?? '初詣（交通規制・臨時駐車場・参拝の案内）'}`;
// 冬（12月下旬〜2月）の大きな行事で、必ず載せたいもの（運営者の依頼 2026-12「ほかに抜けている大きいイベント」）。
// [都道府県, 表示名, イベント名に含まれる言葉, 何を探すか]。初詣の名所と同じく、見つかれば大型扱い・無ければ名前で探す
const WINTER_BIG: [string, string, string, string][] = [
  ['千葉県', 'COUNTDOWN JAPAN（幕張メッセ）', 'COUNTDOWN JAPAN', '年末の開催（駐車場・シャトルバス・アクセスの案内）'],
  ['東京都', '皇居 新年一般参賀', '一般参賀', '新年一般参賀（1月2日・交通・入場の案内）'],
  ['千葉県', '有馬記念（中山競馬場）', '有馬記念', '開催日の駐車場・臨時バス・交通の案内'],
  ['千葉県', '東京オートサロン（幕張メッセ）', 'オートサロン', '開催の駐車場・シャトルバス・交通の案内'],
  ['福岡県', '太宰府天満宮 鷽替え神事', '鷽替', '鷽替え・鬼すべ神事（1月7日・駐車場・交通規制）'],
  ['東京都', '世田谷ボロ市', 'ボロ市', '1月の開催（交通規制・アクセスの案内）'],
  ['奈良県', '若草山焼き', '山焼き', '開催（交通規制・臨時駐車場・観覧場所）'],
  ['長崎県', '長崎ランタンフェスティバル', 'ランタンフェスティバル', '開催（交通規制・駐車場の案内）'],
  ['北海道', 'さっぽろ雪まつり', 'さっぽろ雪まつり', '開催（会場・駐車場・交通の案内）'],
  ['北海道', '旭川冬まつり', '旭川冬まつり', '開催（駐車場・シャトルバスの案内）'],
  ['北海道', '小樽雪あかりの路', '雪あかりの路', '開催（駐車場・交通の案内）'],
  ['京都府', '吉田神社 節分祭', '吉田神社', '節分祭（交通規制・駐車場の案内）'],
];
type MustSpot = {
  pref: string; name: string; key: string; what?: string; ny: boolean;
  from: string; to: string; // 探す・照らし合わせる期間（年月日）
  roster?: boolean; // 全国の有名なイベントの名簿（lib/collect/roster.ts）のもの
};
const ROSTER_WHAT = '開催日・駐車場・シャトルバス・交通規制の案内';
/**
 * 必ず載せたい名所・行事の一覧：初詣（12/1〜1/10）・冬の大きな行事（12/1〜2/15）・
 * 季節を問わない全国の有名なイベントの名簿（例年の時期の90日前から・運営者の依頼 2026-12・lib/collect/roster.ts）
 */
function mustSpots(today: string): MustSpot[] {
  const md = today.slice(5), nySeason = md >= '12-01' || md <= '01-10';
  const out: MustSpot[] = [];
  if (inSeason(today)) {
    const year = nyYear(today), from = `${year}-12-20`;
    if (nySeason) out.push(...NEW_YEAR_SPOTS.map(([pref, name, what]) => ({ pref, name, key: coreName(name), what, ny: true, from, to: `${Number(year) + 1}-01-15` })));
    out.push(...WINTER_BIG.map(([pref, name, key, what]) => ({ pref, name, key, what, ny: false, from, to: `${Number(year) + 1}-02-28` })));
  }
  // 例年の時期は年によって動くので、前後20日まで広げて照らし合わせる
  out.push(...rosterActive(today).map((r) => ({ pref: r.pref, name: r.name, key: r.key, what: ROSTER_WHAT, ny: false, from: addDays(r.from, -20), to: addDays(r.to, 20), roster: true })));
  return out;
}
const nyYear = (today: string) => String(Number(today.slice(0, 4)) - (today.slice(5) <= '02-15' ? 1 : 0));
const inSeason = (today: string) => today.slice(5) >= '12-01' || today.slice(5) <= '02-15';

/** 検索の記録の鍵（手で押した分）。名簿のものは年ごとに分ける（来年もまた探せるように） */
export const mustKey = (m: { pref: string; name: string; what?: string; roster?: boolean; to: string }) =>
  m.roster ? `名簿:${m.to.slice(0, 4)}:${m.pref}:${m.name}` : `初詣:${m.pref}:${m.name}:${m.what ?? ''}`;
/** 自動で探した分の鍵（うしろに「:回数」が付く） */
export const mustAutoKey = (m: Parameters<typeof mustKey>[0]) => mustKey(m).replace(/^(初詣|名簿):/, '$1自動:');
/** 名前・都道府県から、いま探す時期の名所・行事を1つ取り出す（管理画面の「探して掲載」用） */
export const findMust = (pref: string, name: string, what: string, today = todayJST()): MustSpot | undefined =>
  mustSpots(today).find((m) => m.pref === pref && m.name === name && (m.what ?? '') === what);

/**
 * まだ掲載していない名所・有名なイベント（管理画面のホーム・運営者の依頼 2026-12）。押すと公式サイトを探して自動収集へ（`lookupNewYear`）。
 */
export async function newYearMissing(today = todayJST()): Promise<MustSpot[]> {
  const find = await mustFinder(today);
  return mustSpots(today).filter((m) => !find(m).length);
}

// 年末年始の行事らしい名前（名所の名前が会場名だけに合うイベント＝イルミネーションなどを、初詣のイベントとまちがえないため）
const NY_WORD_RE = /(初詣|初詣で|初日の出|十日|えびす|戎|ゑびす|恵比須|歳旦|除夜|元旦|元日|正月|新春|三が日|年越|年末年始|カウントダウン|COUNTDOWN|大晦日|迎春|初春)/i;
type MustEvent = { id: number; name: string; venue_name: string | null; prefecture: string; start_date: string; end_date: string; published: number; special: number; loc_src: string; automap_at: number };
const flat = (s: string | null) => (s ?? '').normalize('NFKC').toLowerCase();
/**
 * 名所・行事のイベントを探す関数（イベントは1回だけまとめて読む）。同じ都道府県・期間が重なり、
 * 初詣は名前か会場名に名所の名前＋年末年始の行事らしい名前、ほかは名前に決めた言葉（| 区切り）が入るもの
 */
async function mustFinder(today: string) {
  const all = await q<MustEvent>(`SELECT id, name, venue_name, prefecture, start_date, end_date, published, special, loc_src, automap_at FROM events
    WHERE is_sample = 0 AND end_date >= $1`, [addDays(today, -60)]);
  const rows = all.filter((r) => !notTarget(r.name, r.venue_name)).map((r) => ({ r, n: flat(r.name), v: flat(r.venue_name) }));
  return (m: MustSpot): MustEvent[] => {
    const keys = flat(m.key).split('|');
    return rows.filter(({ r, n, v }) => r.prefecture === m.pref && r.end_date >= m.from && r.start_date <= m.to
      && keys.some((k) => n.includes(k) || (m.ny && v.includes(k) && NY_WORD_RE.test(r.name)))).map((x) => x.r);
  };
}

/**
 * 年末年始の名所・冬の大きな行事・全国の有名なイベントを必ず載せる（運営者の依頼 2026-12「本当に必要なものは必ず入れる」・tick の newyear_fix・30分ごと）。
 * ①イベントが見つかっていれば「特別（広く探す）」にして大型扱い（駐車場・トイレを広く探す・臨時駐車場の Web 検索・5か所以下でも公開）にし、地図を作り直す（0円）
 * ②まだイベントが無いものは、1回に1つだけ名前を指定して公式サイトを探し、自動収集の「AI整理待ち」へ（約5円・月の上限の内側）
 *   初詣・冬の行事は3回まで・2日おき。名簿は5回まで・例年の時期の90日前から21日おき（30日を切ったら7日おき）
 */
export async function newYearFixStep(): Promise<string | null> {
  const today = todayJST();
  const spots = mustSpots(today);
  if (!spots.length) return null;
  const find = await mustFinder(today);
  const out: string[] = [];
  let marked = 0;
  const missing: MustSpot[] = [];
  const done = new Set<number>();
  for (const m of spots) {
    const evs = find(m);
    if (!evs.length) { missing.push(m); continue; }
    for (const e of evs) {
      if (e.special || e.end_date < today || done.has(e.id)) continue;
      done.add(e.id);
      await q('UPDATE events SET special = 1, automap_at = 0, updated_at = $1 WHERE id = $2', [Date.now(), e.id]);
      marked++;
    }
  }
  if (marked) { out.push(`名所のイベント${marked}件を大型扱いにして地図を作り直します`); await addLog(`必ず載せたい名所・有名なイベント：${marked}件を「特別（広く探す）」にしました（駐車場・トイレを広く探し、5か所以下でも公開）`); }
  // まとめ探しの結果待ちのあいだは、同じ名所を二重に探さない
  if (missing.length && extractorReady() && (await getSetting('sweep_batch', '')) === '') {
    const now = Date.now();
    // 半年より前の記録は見ない（初詣は去年の分を数えると、2年目から探さなくなるため）
    const log = await q<{ query: string; at: number }>("SELECT query, at FROM search_lookups WHERE at > $1 AND (query LIKE '初詣%' OR query LIKE '名簿%')", [now - 180 * 86400_000]);
    const { budgetYen } = await discoverSettings();
    for (const m of missing) {
      const base = `${mustAutoKey(m)}:`, hand = mustKey(m);
      const tries = log.filter((t) => t.query.startsWith(base) || t.query === hand);
      const gap = m.roster ? rosterGapDays(addDays(m.from, 20), today) : 2;
      if (tries.length >= (m.roster ? ROSTER_TRIES : 3) || tries.some((t) => now - Number(t.at) < gap * 86400_000)) continue;
      // 名簿の検索は、まとめ探し・毎日の処理の分を残して使う
      const keep = m.roster ? (await sweepReserveYen()) + dailyFloorYen(budgetYen) : 0;
      if ((await monthSpend()) + 8 + keep > budgetYen) { out.push('上限金額に近いため名所の検索は休み'); break; }
      const key = `${base}${tries.length + 1}`;
      await q('INSERT INTO search_lookups (query, at, found) VALUES ($1, $2, 0) ON CONFLICT (query) DO UPDATE SET at = $2, found = 0', [key, now]);
      try {
        const { urls, usage } = await searchOfficialPages({ pref: m.pref, theme: newYearTheme(m.name, m.what), from: m.from > today ? m.from : today, to: m.to, max: 2 });
        await addSpend(costYen(usage));
        let queued = 0;
        for (const url of urls.slice(0, 3)) if ((await queuePage(url, true)) === 'queued') queued++;
        await q('UPDATE search_lookups SET found = $1 WHERE query = $2', [urls.length, key]);
        await addLog(`必ず載せたい名所・行事「${m.name}」（${m.pref}）を自動で探しました（${tries.length + 1}回目）：公式ページ ${urls.length}件 → ${queued}件をAI整理待ちへ・約${Math.round(costYen(usage))}円`);
        out.push(`「${m.name}」を探した：${urls.length}件`);
      } catch (e) {
        out.push(`「${m.name}」を探せなかった：${e instanceof Error ? e.message : e}`);
      }
      break; // 1回に1か所だけ
    }
  }
  return out.length ? out.join('／') : `まだ無い名所・行事 ${missing.length}か所`;
}

/** 名所・行事で、イベントはあるのに公開できていないもの（管理画面のホーム・理由つき） */
export async function newYearHidden(today = todayJST()): Promise<{ pref: string; name: string; eventId: number; eventName: string; reason: string }[]> {
  const find = await mustFinder(today);
  const out: { pref: string; name: string; eventId: number; eventName: string; reason: string }[] = [];
  for (const m of mustSpots(today)) {
    const evs = find(m).filter((e) => e.end_date >= today);
    if (!evs.length || evs.some((e) => e.published)) continue;
    const e = evs[0];
    const reason = e.loc_src === 'none' ? '会場の場所が分からないため非公開'
      : !Number(e.automap_at) ? '地図づくり待ち（大型扱いにしたので自動で進みます）'
      : '駐車場・トイレの場所が見つからないため非公開';
    out.push({ pref: m.pref, name: m.name, eventId: e.id, eventName: e.name, reason });
  }
  return out;
}

async function newYearTargets(today: string, to: string, onlyMissing: boolean): Promise<Target[]> {
  const year = today.slice(0, 4);
  const spots = NEW_YEAR_SPOTS.map(([pref, name, what]) => ({ pref, name, theme: newYearTheme(name, what), indoor: false }))
    .concat(COUNTDOWN_LIVES.map(([pref, name]) => ({ pref, name, theme: `${name} ${year}年末の開催（駐車場・シャトルバス・アクセスの案内）`, indoor: true })));
  const out: Target[] = [];
  for (const s of spots) {
    // すでに掲載している（同じ都道府県で名前・会場名に含まれ、年末年始に開かれる）ものは探さない
    if (onlyMissing && (await newYearListed(s.pref, s.name, year))) continue;
    out.push({ pref: s.pref, theme: s.theme, from: today, to, max: 2, indoor: s.indoor });
  }
  out.push(...METRO.map((pref) => ({ pref, theme: '大きなカウントダウン・年越しイベント・カウントダウンライブ', from: today, to, max: 4, indoor: true })));
  // 全国の都道府県ごとの初詣は、12月16日のまとめ探し（来月＝1月の初詣も探す）で一斉に探す
  return out;
}

export async function submitNewYearSweep(): Promise<string | null> {
  const today = todayJST(), year = today.slice(0, 4), md = today.slice(5);
  if (md < '12-01') return null;
  const round = md >= '12-17' ? `${year}-2` : year; // ①12/1〜 ②12/17〜（全国の初詣・カウントダウンをもう一度＋まだ掲載できていない寺社）
  const done = await getSetting('sweep_newyear', '');
  if (done === round || done === `${year}-2`) return null;
  if ((await getSetting('sweep_batch', '')) !== '') return null; // ほかのまとめ探しの受け取り待ち
  const targets = await newYearTargets(today, `${Number(year) + 1}-01-15`, round !== year && done === year); // 1回目を送れていなければ全部
  if (!targets.length) { await setSetting('sweep_newyear', round); return null; }
  const { budgetYen } = await discoverSettings();
  const est = targets.length * EST_YEN_PER_REQUEST;
  if ((await monthSpend()) + est > budgetYen) {
    // 余裕が無ければ送らない。1日1回だけ記録して、上限を上げたら次の定期実行で送る
    const key = `newyear_skip_${today}`;
    if (!(await getSetting(key, ''))) { await setSetting(key, '1'); await addLog(`年末年始の先回りを送れません：見積もり約${est}円が今月の上限（${budgetYen}円）を超えるため（上限を上げると次の定期実行で送ります）`); }
    return null;
  }
  client ??= new Anthropic();
  const batch = await client.messages.batches.create({ requests: targets.map((t, i) => ({ custom_id: `s${i}`, params: searchParams(t) })) });
  await setSetting('sweep_newyear', round);
  await setSetting('sweep_batch', batch.id);
  await setSetting('sweep_batch_at', String(Date.now()));
  await setSetting('sweep_bonus', '-1000'); // 見つけたものは、ふつうのまとめ探しより先に読み取る
  await setSetting('sweep_targets', JSON.stringify(targets.map((t) => [t.pref, t.theme])));
  const m = `年末年始（初詣・カウントダウン・カウントダウンライブ）の先回り${round === year ? '' : '（2回目：まだ掲載できていないもの）'}を送りました（${targets.length}通り・見積もり約${est}円・結果は24時間以内）`;
  await addLog(m);
  return m;
}

/** 2か月先（再来月の1か月）の大きいイベントだけ：都道府県ごとに1回（テーマはその月の分をまとめて） */
export async function farPlan(today = todayJST()): Promise<Target[]> {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  const from = new Date(Date.UTC(y, m + 1, 1)).toISOString().slice(0, 10), to = new Date(Date.UTC(y, m + 2, 0)).toISOString().slice(0, 10);
  const { prefs } = await discoverSettings();
  return [...prefs.filter((p) => METRO.includes(p)), ...prefs.filter((p) => !METRO.includes(p))]
    .map((pref) => ({ pref, theme: themesFor(pref, from).join('・'), from, to, max: 3 })).filter((t) => t.theme);
}

/**
 * 2か月先のまとめ探し（運営者の判断 2026-12「もっと早めに Google に登録」）：毎月16日のまとめ探しを送り終えたあとに、
 * 再来月の大きいイベントを都道府県ごとに1回だけ探す（47通り・約235〜330円・月1回）。毎日の処理の分を残し、足りなければ送らない（上限に余裕ができたら送る）。
 */
export async function submitFarSweep(): Promise<string | null> {
  const month = sweepKey();
  if (Number(todayJST().slice(8, 10)) < SWEEP_DAY || (await getSetting('sweep_far', '')) === month) return null;
  if ((await getSetting('sweep_month', '')) !== month || (await getSetting('sweep_batch', '')) !== '') return null; // ふつうのまとめ探しが先
  const targets = await farPlan();
  if (!targets.length) { await setSetting('sweep_far', month); return null; }
  const { budgetYen } = await discoverSettings();
  const est = targets.length * EST_YEN_PER_REQUEST;
  if ((await monthSpend()) + est + dailyFloorYen(budgetYen) > budgetYen) {
    const key = `far_skip_${todayJST()}`;
    if (!(await getSetting(key, ''))) { await setSetting(key, '1'); await addLog(`2か月先のまとめ探しを送れません：見積もり約${est}円に対して、今月の上限（${budgetYen}円）の残りが足りないため`); }
    return null;
  }
  client ??= new Anthropic();
  const requests = [];
  for (const [i, t] of targets.entries()) requests.push({ custom_id: `s${i}`, params: searchParams({ ...t, exclude: await listedNames(t.pref, t.from, t.to) }) });
  const batch = await client.messages.batches.create({ requests });
  await setSetting('sweep_far', month);
  await setSetting('sweep_batch', batch.id);
  await setSetting('sweep_batch_at', String(Date.now()));
  await setSetting('sweep_targets', JSON.stringify(targets.map((t) => [t.pref, t.theme])));
  const m = `2か月先（${Number(targets[0].from.slice(5, 7))}月）の大きいイベントのまとめ探しを送りました（${targets.length}通り・見積もり約${est}円・結果は24時間以内）`;
  await addLog(m);
  return m;
}

/** 送ったまとめ探しが終わっていれば受け取り、見つけた URL を一覧に入れる */
export async function collectSweepResults(): Promise<string | null> {
  const id = await getSetting('sweep_batch', '');
  if (!id) return null;
  client ??= new Anthropic();
  // 受け取れないまま残ると、ほかのまとめ探し・名前からの検索までずっと待ち続けるので、3日たっても受け取れなければ諦める（2026-12）
  const at = Number(await getSetting('sweep_batch_at', '0')) || 0;
  if (!at) await setSetting('sweep_batch_at', String(Date.now())); // 前の版で送ったもの：いまから数える
  const giveUp = async (why: string) => {
    await setSetting('sweep_batch', ''); await setSetting('sweep_bonus', '0');
    const m = `まとめ探しの結果を受け取れなかったため、待つのをやめました（${why}）`;
    await addLog(m);
    return m;
  };
  let b: Awaited<ReturnType<Anthropic['messages']['batches']['retrieve']>>;
  try { b = await client.messages.batches.retrieve(id); } catch (e) {
    if (at && Date.now() - at > 3 * 86400_000) return giveUp(e instanceof Error ? e.message.slice(0, 80) : String(e));
    throw e;
  }
  if (b.processing_status !== 'ended') {
    if (at && Date.now() - at > 3 * 86400_000) return giveUp('3日たっても終わらない');
    return `まとめ探しの結果待ち（処理中 ${b.request_counts.processing}件）`;
  }
  const targets = JSON.parse(await getSetting('sweep_targets', '[]')) as [string, string][];
  const bonus = Number(await getSetting('sweep_bonus', '0')) || 0; // 年末年始の先回りは先に読み取る
  const usage = { searches: 0, input: 0, output: 0 };
  let found = 0, failed = 0;
  for await (const r of await client.messages.batches.results(id)) {
    if (r.result.type !== 'succeeded') { failed++; continue; }
    const msg = r.result.message;
    usage.input += msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0);
    usage.output += msg.usage.output_tokens;
    usage.searches += (msg.usage as { server_tool_use?: { web_search_requests?: number } }).server_tool_use?.web_search_requests ?? 0;
    const [pref, theme] = targets[Number(r.custom_id.slice(1))] ?? ['', ''];
    // AI は大きい順に挙げる → 「大」は順位のまま、「中」は100を足して、全国の「大」をすべて取得してから「中」へ
    for (const [rank, { url, big }] of parseRanked(msg.content).entries()) {
      if (!big && !bonus) continue; // 祭りは大型のみ（運営者の判断 2027-01-01）：「中」は読まない。年末年始の名所の先回りは今までどおり
      const ins = await q(`INSERT INTO sweep_queue (url, pref, theme, status, found_at, rank) VALUES ($1, $2, $3, 'new', $4, $5) ON CONFLICT (url) DO NOTHING RETURNING url`,
        [url, pref, theme, Date.now(), rank + (big ? 0 : 100) + bonus]);
      found += ins.length;
    }
  }
  const yen = costYen(usage, true);
  await addSpend(yen);
  await setSetting('sweep_batch', '');
  await setSetting('sweep_bonus', '0');
  const m = `まとめ探しの結果：公式ページ ${found}件を発見${failed ? `（失敗 ${failed}件）` : ''}・検索${usage.searches}回・約${Math.round(yen)}円`;
  await addLog(m);
  return m;
}

/** 一覧の URL を少しずつ取得して「AI整理待ち」へ。残りがあれば false */
export async function drainSweepQueue(): Promise<{ done: boolean; queued: number }> {
  // 大きい順（rank）→ 同じなら大都市圏から
  const rows = await q<{ url: string; rank: number }>(`SELECT url, rank FROM sweep_queue WHERE status = 'new'
    ORDER BY rank, (pref IN (${METRO.map((_, i) => `$${i + 2}`).join(', ')})) DESC, found_at LIMIT $1`, [DRAIN_PER_CALL, ...METRO]);
  let queued = 0;
  for (const r of rows) {
    // 「大」（順位100未満）は、前に読んだページでも読み直す（大きいイベントを取りこぼさない・2026-12）
    const res = await queuePage(r.url, Number(r.rank) < 100).catch(() => 'blocked' as const);
    if (res === 'queued') queued++;
    await q('UPDATE sweep_queue SET status = $1 WHERE url = $2', [res, r.url]);
  }
  const left = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM sweep_queue WHERE status = 'new'");
  return { done: (left?.n ?? 0) === 0, queued };
}

/** 定期実行の1回分：①今月分を送る ②終わっていれば受け取る ③一覧を少しずつ取得。まだ作業があれば done:false */
export async function runSweepStep() {
  if (!extractorReady()) return { done: true, message: 'ANTHROPIC_API_KEY が未設定' };
  const msgs = [await submitMonthlySweep(), await submitNewYearSweep(), await submitFarSweep(), await collectSweepResults()].filter(Boolean) as string[];
  const d = await drainSweepQueue();
  if (d.queued) msgs.push(`公式ページ ${d.queued}件をAI整理待ちへ`);
  return { done: d.done, message: msgs.join(' ／ ') || '作業なし' };
}

export async function sweepStatus() {
  const [counts] = await q<{ new: number; queued: number; other: number }>(`SELECT
    COUNT(*) FILTER (WHERE status = 'new')::int AS new, COUNT(*) FILTER (WHERE status = 'queued')::int AS queued,
    COUNT(*) FILTER (WHERE status NOT IN ('new', 'queued'))::int AS other FROM sweep_queue`);
  return { month: await getSetting('sweep_month', ''), pending: !!(await getSetting('sweep_batch', '')), ...counts, spend: await monthSpend() };
}
