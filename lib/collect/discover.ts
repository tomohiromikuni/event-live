import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { one, q } from '../db';
import { addDays, todayJST } from '../dates';
import { PREFECTURES, REGIONS } from '../prefectures';
import { fetchPage } from './web';
import { collectModel, extractorReady } from './extract';
import { getSetting, setSetting } from './run';

/**
 * 「AIで探す」：情報源を登録しなくても、季節ごとに 都道府県 × テーマ（花火大会・夏祭り など）で
 * AI が Web を検索し、イベントの**公式サイト**（主催者・自治体・観光協会）を見つける。
 * 見つけたページは robots.txt を守って取得し、ふだんの自動収集と同じ流れ（AIで整理 → 候補 → 確認して承認）に乗せる。
 * まとめサイト・ポータル・ブログ・SNS は使わない（他社の掲載情報を使わない／公式の情報だけ）。
 * 費用：1回あたり 検索3回まで（約$0.03）＋ AI（Haiku）の利用料。1日の回数は管理画面で変えられる（初期 3回）。
 */
const MAX_SEARCHES = 3;      // 1回の探索での Web 検索の上限
const MAX_PAGES = 6;         // 1回の探索で取得する公式ページの上限
const RECHECK_DAYS = 30;     // 同じページを取り直すまでの日数

/** 他社の掲載情報（まとめ・ポータル・予約サイト・SNS など）は検索結果から外す */
export const BLOCKED_DOMAINS = [
  'walkerplus.com', 'jalan.net', 'rurubu.jp', 'enjoytokyo.jp', 'iko-yo.net', 'jorudan.co.jp', 'tripadvisor.jp', 'tripadvisor.com',
  'travel.rakuten.co.jp', 'asoview.com', 'gurutabi.gnavi.co.jp', 'navitime.co.jp', 'mapion.co.jp', 'hanabi-navi.com', 'omatsurijapan.com',
  'mapple.net', 'tabiiro.jp', 'retrip.jp', 'linetrip.jp', 'kanko-pro.com', 'eventernote.com', 'peatix.com', 'passmarket.yahoo.co.jp',
  'eplus.jp', 'pia.jp', 'ticket.pia.jp', 'l-tike.com', 'ameblo.jp', 'note.com', 'hatenablog.com', 'fc2.com', 'livedoor.jp', 'goo.ne.jp',
  'x.com', 'twitter.com', 'instagram.com', 'facebook.com', 'tiktok.com', 'youtube.com', 'wikipedia.org', 'yahoo.co.jp', 'google.com',
];

/**
 * 探すテーマの年間カレンダー（運営者の判断・2026-11）：「駐車場・トイレで困るほど混む行事」を、月 × 地域で決める。
 * テーマは「グループ」に分け、グループごとに1回検索する（1回の検索で挙げられる数に上限があるため、まとめると漏れる）。
 * 例：12月＝クリスマス／年の瀬（歳の市・除夜の鐘・カウントダウン）／初詣 の3回。
 * 紅葉・桜・雪は地域で時期がずれる（紅葉は北から南へ、桜は南から北へ）。
 * 地域：north＝北海道・東北／east＝関東・中部／west＝近畿・中国・四国／south＝九州・沖縄
 */
type Area = 'north' | 'east' | 'west' | 'south';
const AREA_OF: Record<string, Area> = {};
for (const r of REGIONS) for (const p of r.prefs) AREA_OF[p] = r.name.startsWith('北海道') ? 'north' : r.name === '関東' || r.name === '中部' ? 'east' : r.name === '九州・沖縄' ? 'south' : 'west';
type Groups = string[][];
const ALL = (g: Groups): Record<Area, Groups> => ({ north: g, east: g, west: g, south: g });
const XMAS = ['クリスマスマーケット', 'クリスマスイベント', 'イルミネーション'];
const YEAR_END = ['年の瀬の行事（歳の市・羽子板市・除夜の鐘）', 'カウントダウン', '年越しイベント'];
const HATSUMODE = ['初詣（参拝者の多い有名な寺社）'];
// 野外フェス・モータースポーツ（運営者の判断・2026-12：駐車場・トイレ・シャトルバスで困るのは祭りと同じ。屋内のドーム・アリーナのコンサートは対象外）
const SETSUBUN = ['節分（豆まきで有名な寺社）'];
const SHICHIGOSAN = ['七五三（参拝者の多い有名な神社）'];
const FES = ['野外フェス（屋外の音楽フェス）'];
const MOTOR = ['モータースポーツ（F1・MotoGP・SUPER GT など大きなレース）'];
const CALENDAR: Record<number, Record<Area, Groups>> = {
  1: { ...ALL([HATSUMODE, ['どんど焼き', '冬の花火', '梅まつり'], SETSUBUN]), north: [HATSUMODE, ['雪まつり', '氷まつり', '冬の花火'], SETSUBUN] }, // 節分は2/3なので1月から探す
  2: { ...ALL([SETSUBUN, ['梅まつり'], ['冬の花火', 'ランタンまつり', 'イルミネーション']]), north: [SETSUBUN, ['雪まつり', '氷まつり'], ['冬の花火', 'イルミネーション']], south: [SETSUBUN, ['梅まつり', '早咲きの桜まつり'], ['ランタンまつり', 'イルミネーション']] },
  3: { ...ALL([['桜まつり'], ['梅まつり', '春祭り'], MOTOR]), north: [['梅まつり', '春祭り'], MOTOR] },
  4: { ...ALL([['桜まつり'], ['春祭り', 'チューリップまつり', 'ネモフィラ'], MOTOR]), north: [['桜まつり'], ['春祭り'], MOTOR] },
  5: { ...ALL([['藤まつり', 'バラまつり', 'つつじまつり'], ['ゴールデンウィークの祭り', '春祭り'], MOTOR]), north: [['桜まつり'], ['春祭り', 'ゴールデンウィークの祭り'], MOTOR] },
  6: ALL([['あじさいまつり', 'ほたる祭り'], ['夏祭り', '花火大会'], FES]),
  7: ALL([['花火大会'], ['夏祭り', '七夕まつり'], FES]),
  8: ALL([['花火大会'], ['夏祭り', '盆踊り'], FES, MOTOR]),
  9: ALL([['秋祭り', 'だんじり'], ['花火大会', 'お月見'], FES, MOTOR]),
  10: { ...ALL([['秋祭り'], ['ハロウィン', '花火大会'], MOTOR]), north: [['紅葉まつり', '紅葉ライトアップ'], ['秋祭り'], MOTOR], east: [['紅葉まつり', '紅葉ライトアップ'], ['秋祭り'], ['ハロウィン', '花火大会'], MOTOR] },
  11: { ...ALL([['紅葉まつり', '紅葉ライトアップ'], SHICHIGOSAN, ['イルミネーション'], ['秋祭り', '酉の市'], MOTOR]), north: [['イルミネーション', '冬のまつり'], SHICHIGOSAN, ['紅葉ライトアップ'], MOTOR] },
  12: { ...ALL([XMAS, YEAR_END, HATSUMODE]), north: [[...XMAS, '雪まつり'], YEAR_END, HATSUMODE], south: [[...XMAS, '紅葉ライトアップ'], YEAR_END, HATSUMODE] },
};
/** 大きなレースのあるサーキットの県だけでモータースポーツを探す（富士・もてぎ・鈴鹿・SUGO・岡山・オートポリス・十勝。ほかの県で探すのは費用のむだ） */
const CIRCUIT_PREFS = ['静岡県', '栃木県', '三重県', '宮城県', '岡山県', '大分県', '北海道'];
/** 沖縄は紅葉・雪・氷が無いので外す */
const fit = (pref: string, g: string[]) => g.filter((t) => !(pref === '沖縄県' && /紅葉|雪|氷/.test(t)) && !(t.startsWith('モータースポーツ') && !CIRCUIT_PREFS.includes(pref)));
/**
 * 都道府県と日付から、探すテーマのグループ（1グループ＝1回の検索）。
 * 6週間先までを探すので、月の後半は来月のグループも足す（最大5グループ）。
 */
export function themeGroupsFor(pref: string, date: string): string[][] {
  const area = AREA_OF[pref] ?? 'east';
  const m = Number(date.slice(5, 7)), next = (m % 12) + 1;
  const late = Number(date.slice(8, 10)) > 15;
  // 月の後半は「今月のいちばん上 → 来月の分 → 今月の残り」の順（例：11月後半＝紅葉・クリスマス・年の瀬・初詣、12月後半＝クリスマス・初詣・どんど焼き等・年の瀬）
  const cur = CALENDAR[m][area];
  const list = (late ? [cur[0], ...CALENDAR[next][area], ...cur.slice(1)] : cur).map((g) => fit(pref, g)).filter((g) => g.length);
  const seen = new Set<string>();
  return list.filter((g) => { const k = g.join('・'); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5);
}
/** 1行で見せる用（テーマをすべてつなげる） */
export function themesFor(pref: string, date: string): string[] {
  return [...new Set(themeGroupsFor(pref, date).flat())];
}
/** 管理画面の表示用：その月の全国のテーマ（地域の分をまとめたもの） */
export function seasonThemes(month: number): string[] {
  const c = CALENDAR[month] ?? CALENDAR[1];
  return [...new Set([...c.east, ...c.west, ...c.north, ...c.south].flat())];
}
/**
 * 人が多く集まる大都市圏（運営者の判断・2026-11：関東・関西の中心などは探す頻度を上げる）。
 * METRO：1回の検索で挙げる数を多く（12件。ほかは8件）＋毎日の追加分で順に探す。
 * NEAR_METRO：毎日の追加分で順に探す（関東・関西のまわり）。
 */
export const METRO = ['東京都', '神奈川県', '埼玉県', '千葉県', '大阪府', '京都府', '兵庫県', '愛知県', '福岡県'];
export const NEAR_METRO = ['茨城県', '栃木県', '群馬県', '奈良県', '滋賀県'];

/** 探す期間：今日から6週間（いま開催中・もうすぐ始まるものを先に） */
export const SEARCH_DAYS = 42;

export async function discoverSettings() {
  const prefs = (await getSetting('discover_prefs', '')).split(/[,、\s]+/).filter((p) => PREFECTURES.includes(p));
  return {
    perDay: Math.min(Math.max(Number(await getSetting('discover_per_day', '0')) || 0, 0), 20),
    budgetYen: Math.min(Math.max(Number(await getSetting('discover_budget_yen', '1000')) || 0, 0), 100000),
    prefs: prefs.length ? prefs : PREFECTURES,
  };
}

/** 次に探す「都道府県 × テーマ」と期間（今日から60日先まで） */
export async function nextTarget() {
  // 毎日の追加分は大都市圏とそのまわりを順に（全国はまとめ探しで月2回）
  const today = todayJST(), to = addDays(today, SEARCH_DAYS);
  const { prefs } = await discoverSettings();
  const targets = [...METRO, ...NEAR_METRO].filter((p) => prefs.includes(p));
  const plan = (targets.length ? targets : prefs).flatMap((p) => themeGroupsFor(p, today).map((g) => ({ pref: p, theme: g.join('・'), max: METRO.includes(p) ? 12 : 8 })));
  const cursor = Number(await getSetting('discover_cursor', '0')) || 0;
  return { ...plan[cursor % plan.length], from: today, to, index: cursor % plan.length, total: plan.length, cursor };
}

/**
 * 材料切れのときの AIで探す の順番（2026-12）：全国の都道府県を、掲載の少ない県から順に回る（大都市圏だけを回ると同じものばかりになるため）。
 * 一周するたびに掲載の数を数え直す
 */
async function nextTargetAll() {
  const today = todayJST(), to = addDays(today, SEARCH_DAYS);
  const { prefs } = await discoverSettings();
  const counts = new Map((await q<{ prefecture: string; n: number }>(`SELECT prefecture, COUNT(*)::int AS n FROM events
    WHERE is_sample = 0 AND end_date >= $1 AND start_date <= $2 GROUP BY prefecture`, [today, to])).map((r) => [r.prefecture, r.n]));
  const order = [...prefs].sort((a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0) || (METRO.includes(b) ? 1 : 0) - (METRO.includes(a) ? 1 : 0));
  const plan = order.flatMap((p) => themeGroupsFor(p, today).map((g) => ({ pref: p, theme: g.join('・'), max: METRO.includes(p) ? 12 : 8 })));
  const cursor = Number(await getSetting('discover_fb_cursor', '0')) || 0;
  return { ...plan[cursor % plan.length], from: today, to, index: cursor % plan.length, total: plan.length, cursor } as Target & { cursor: number };
}

let client: Anthropic | null = null;

export async function ensureSource() {
  const s = await one<{ id: number }>("SELECT id FROM sources WHERE url = 'discover://ai'");
  if (s) return s.id;
  // ふだんの巡回（enabled=1 の情報源）には含めない専用の行
  const [r] = await q<{ id: number }>(`INSERT INTO sources (name, kind, url, trust, enabled, note, created_at)
    VALUES ('AIで探す（公式サイト）', 'discover', 'discover://ai', 'official', 0, 'AIがWeb検索で見つけた公式ページ', $1)
    ON CONFLICT (url) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [Date.now()]);
  return r.id;
}

export type Target = { pref: string; theme: string; from: string; to: string; max?: number; indoor?: boolean; exclude?: string[] };

/**
 * その都道府県・期間ですでに掲載している（公開・非公開を問わない）イベントの名前（最大80件）。
 * AI に「これは挙げない」と伝える（2026-12：毎回同じ有名なイベントばかり返り、ほとんどが掲載済みで新規が増えなかったため）
 */
export async function listedNames(pref: string, from: string, to: string): Promise<string[]> {
  const rows = await q<{ name: string }>(`SELECT name FROM events WHERE is_sample = 0 AND prefecture = $1 AND end_date >= $2 AND start_date <= $3
    ORDER BY start_date LIMIT 80`, [pref, from, to]);
  return [...new Set(rows.map((r) => r.name.replace(/\s+/g, ' ').slice(0, 40)))];
}

/** 検索の依頼（毎日の探索・まとめ探しで共通） */
export function searchParams(t: Target): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: collectModel(),
    max_tokens: 4000,
    tools: [{
      type: 'web_search_20250305', name: 'web_search', max_uses: MAX_SEARCHES, blocked_domains: BLOCKED_DOMAINS,
      user_location: { type: 'approximate', country: 'JP', timezone: 'Asia/Tokyo' },
    }],
    messages: [{
      role: 'user',
      content: `${t.pref}で ${t.from}〜${t.to} の間に開催される（今日すでに開催中のものも含む）「${t.theme}」を探し、それぞれの**公式サイト**のページを見つけてください。
- 公式サイト＝主催者・実行委員会・自治体・観光協会のページ。まとめサイト・ポータル・ブログ・SNS・ニュースは使わない。
- 今年（${t.from.slice(0, 4)}年）以降の開催情報が載っているページだけ。過去の開催報告は除く。
- **大きなイベントだけ・大きい順に**：目安は来場者がおおむね1万人以上、または県外からも人が集まる有名なもの（全国的に知られた花火大会・祭り・初詣の寺社、観光の目玉になっているもの）。それより小さいものは挙げない。
- **期間が1か月を超えるもの（長期のイルミネーション・展示・常設の催しなど）は挙げない**（初詣など年末年始の行事は除く）。
- **小さな地域の行事は挙げない**（町内会・自治会・公民館・学校・保育園の行事、地区の小さなお祭りなど、駐車場やトイレが混むほど人が集まらないもの）。
${t.indoor ? '- 年末のカウントダウンライブ・年越しフェスは、ドーム・アリーナ・展示場など屋内の大きな会場のものも挙げてよい（数万人が集まり、駐車場・シャトルバス・終演後の駅が混むもの）。' : '- **屋内のドーム・アリーナ・ホールのコンサートやライブは挙げない**（フェスを探すときも、屋外の会場で開かれるものだけ）。'}出演者・タイムテーブルの情報は不要（会場・日程・公式サイトだけ）。
${t.exclude?.length ? `- **次のイベントはすでに掲載しているので挙げない**（同じイベントの別のページも不要）。これ以外のものを探す：${t.exclude.join('／')}\n` : ''}- 最大${t.max ?? 8}件。見つからなければ「なし」とだけ答える。
最後に、大きい順に1行に1件ずつ「URL<タブ>イベント名<タブ>規模」の形で書いてください。規模は「大」（全国・地方で有名・来場者数万人以上）か「中」（県内で有名・1万人前後）のどちらか（説明は不要）。`,
    }],
  } as Anthropic.MessageCreateParamsNonStreaming;
}

/**
 * AI の答えから、URL と規模（「大」か）を順番どおりに取り出す。規模の書かれていないものは「中」扱い。
 * 大きいイベントを先に取得するために使う（運営者の判断・2026-11：大きいものを優先）。
 */
export function parseRanked(content: Anthropic.ContentBlock[]): { url: string; big: boolean }[] {
  const text = content.map((b) => (b.type === 'text' ? b.text : '')).join('\n');
  const lines = text.split('\n');
  return parseUrls(content).map((url) => {
    const line = lines.find((l) => l.includes(url)) ?? '';
    return { url, big: /(\t|\s|｜|\|)大\s*$/.test(line.trim()) || /規模[:：]\s*大/.test(line) };
  });
}

/** AI の答え（本文）から公式ページの URL だけを取り出す（除外ドメインは捨てる） */
export function parseUrls(content: Anthropic.ContentBlock[]): string[] {
  const text = content.map((b) => (b.type === 'text' ? b.text : '')).join('\n');
  const urls: string[] = [];
  for (const m of text.matchAll(/https?:\/\/[^\s<>"'）)\]]+/g)) {
    const u = m[0].replace(/[。、.,]+$/, '');
    let host: string;
    try { host = new URL(u).hostname; } catch { continue; }
    if (BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) continue;
    if (!urls.includes(u)) urls.push(u);
  }
  return urls.slice(0, 8);
}

/** 費用の見積もり（円）：Web検索 $10/1,000回 ＋ Haiku のトークン。batch=true は AI の利用料が半額 */
export const YEN_PER_USD = 150;
export function costYen(u: { searches: number; input: number; output: number }, batch = false) {
  const k = batch ? 0.5 : 1;
  return (u.searches * 0.01 + (u.input * 0.10 + u.output * 0.50) / 1e6 * k) * YEN_PER_USD;
}

/** 今月の使用額（円）に足す */
export async function addSpend(yen: number) {
  const key = `discover_spend_${todayJST().slice(0, 7)}`;
  await setSetting(key, String((Number(await getSetting(key, '0')) || 0) + yen));
}
export async function monthSpend() {
  return Number(await getSetting(`discover_spend_${todayJST().slice(0, 7)}`, '0')) || 0;
}

/** AI に検索させ、公式ページの URL を返してもらう（本文に書かれた URL だけを使う） */
export async function searchOfficialPages(t: Target) {
  client ??= new Anthropic();
  const params = searchParams(t);
  const messages = [...params.messages];
  const usage = { input: 0, output: 0, searches: 0 };
  let res: Anthropic.Message | null = null;
  for (let i = 0; i < 3; i++) {
    res = await client.messages.create({ ...params, messages });
    usage.input += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0);
    usage.output += res.usage.output_tokens;
    usage.searches += (res.usage as { server_tool_use?: { web_search_requests?: number } }).server_tool_use?.web_search_requests ?? 0;
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content }); // 長い検索が一時停止したら、そのまま続けてもらう
  }
  if (!res || res.stop_reason === 'refusal') throw new Error('AIが処理を断りました');
  return { urls: parseUrls(res.content), usage };
}

/** 見つけた公式ページを（robots.txt を守って）取得し、「AI整理待ち」に入れる。取得済み（30日以内）は飛ばす */
/**
 * 公式ページを「AI整理待ち」へ。force：最近読んだページでも読み直す（大きいイベントを名前で探して見つけたページ・2026-12：
 * 前に別の目的で読んだページだと「取得済み」で飛ばされ、大きいイベントがいつまでも入らないことがあったため）
 */
export async function queuePage(url: string, force = false): Promise<'queued' | 'known' | 'blocked'> {
  const sourceId = await ensureSource();
  const prev = await one<{ fetched_at: number }>('SELECT fetched_at FROM crawl_pages WHERE url = $1', [url]);
  if (!force && prev && Number(prev.fetched_at) > Date.now() - RECHECK_DAYS * 86400_000) return 'known';
  const page = await fetchPage(url).catch(() => null);
  if (!page) return 'blocked'; // robots.txt で禁止・取得失敗
  await q(`INSERT INTO crawl_pages (source_id, url, title, text_hash, text, links, status, attempts, error, fetched_at)
    VALUES ($1, $2, $3, $4, $5, $6, 'pending', 0, '', $7)
    ON CONFLICT (url) DO UPDATE SET title = $3, text_hash = $4, text = $5, links = $6, status = 'pending', attempts = 0, error = '', fetched_at = $7`,
    [sourceId, url, page.title.slice(0, 200), page.hash, page.text, JSON.stringify(page.links), Date.now()]);
  return 'queued';
}

export async function addLog(message: string) {
  const log = JSON.parse(await getSetting('discover_log', '[]')) as { at: number; message: string }[];
  await setSetting('discover_log', JSON.stringify([{ at: Date.now(), message }, ...log].slice(0, 30)));
}

/** 1回分の探索（毎日の追加分）：次の「都道府県 × テーマ」を探し、見つけた公式ページを「AI整理待ち」に入れる */
export async function runDiscover(opts: { allPrefs?: boolean } = {}) {
  if (!extractorReady()) return { ok: false, message: 'ANTHROPIC_API_KEY が未設定のため、AIで探すことはできません' };
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 6 > budgetYen) return { ok: false, message: `今月の上限（${budgetYen}円）に達したため、探していません` };
  const t: Target & { cursor: number } = opts.allPrefs ? await nextTargetAll() : await nextTarget();
  await setSetting(opts.allPrefs ? 'discover_fb_cursor' : 'discover_cursor', String(t.cursor + 1)); // 失敗しても次は別の組み合わせへ
  t.exclude = await listedNames(t.pref, t.from, t.to);
  const { urls, usage } = await searchOfficialPages(t);
  await addSpend(costYen(usage));
  let queued = 0, known = 0, blocked = 0;
  for (const url of urls) {
    if (queued >= MAX_PAGES) break;
    const r = await queuePage(url);
    if (r === 'queued') queued++; else if (r === 'known') known++; else blocked++;
  }
  const message = `${t.pref}の「${t.theme}」：公式ページ ${urls.length}件を発見 → ${queued}件をAI整理待ちへ`
    + `${known ? `（取得済み ${known}件）` : ''}${blocked ? `（取得できない ${blocked}件）` : ''}・検索${usage.searches}回・約${Math.round(costYen(usage))}円`;
  await addLog(message);
  return { ok: true, message, queued, usage };
}
