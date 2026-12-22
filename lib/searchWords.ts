/**
 * 検索の言葉の整え方（運営者の依頼 2026-12：「イベント名や会場名の一部＋混雑／駐車場／トイレ」で幅広く拾う）。
 * ①「駐車場」「トイレ」「混雑」などの“何を知りたいか”の言葉と年・回数は、名前の照合から外す（どのイベントのページにも載っているため）
 * ② それで見つからないときは、2文字ずつの切れ端の6割以上が合うものを探す（「湾岸花火」→「湾岸ナイト花火」に当たる）
 */
const TOPIC_RE = /(臨時|仮設|特設)?(駐車場|ちゅうしゃじょう|パーキング|駐車|トイレ|といれ|お手洗い)|混雑(状況|予想|具合)?|混み具合|こんざつ|渋滞|交通規制|通行止め|規制|シャトルバス|シャトル|臨時バス|乗り場|のりば|リアルタイム|ライブカメラ|空き(状況|情報|具合)?|空車|満車|何時から|何時|いつ|アクセス|行き方|場所|会場|情報|状況|今日|きょう|今|いま|最新|おすすめ|穴場|無料|有料|料金|第\s*\d+\s*回|令和\s*\d+\s*年?|20\d\d\s*年?/g;

/** 名前の照合に使う言葉（空白で分け、知りたいことの言葉を外す）。全部外れたら元の言葉を使う */
export function strictWords(input: string): string[] {
  const s = input.normalize('NFKC').slice(0, 60);
  const words = s.replace(TOPIC_RE, ' ').split(/[\s　]+/).map((w) => w.replace(/^[のをはがでにへと]+|[のをはがでにへと]+$/g, '')).filter((w) => w.length >= 1);
  return words.length ? words.slice(0, 5) : s.trim().split(/\s+/).filter(Boolean).slice(0, 5);
}

/** 2文字ずつの切れ端（重ねて取る）。見つからないときのゆるい照合に使う */
export function bigrams(w: string): string[] {
  const t = w.replace(/\s+/g, '');
  if (t.length < 2) return t ? [t] : [];
  const out: string[] = [];
  for (let k = 0; k < t.length - 1; k++) out.push(t.slice(k, k + 2));
  return [...new Set(out)];
}
/** ゆるい照合：言葉ごとに、2文字の切れ端の6割以上が含まれていれば一致（「湾岸花火」→「湾岸ナイト花火」） */
export function looseMatch(hay: string, words: string[]): boolean {
  return words.length > 0 && words.every((w) => {
    const bg = bigrams(w);
    if (bg.length < 2) return hay.includes(w);
    return bg.filter((b) => hay.includes(b)).length / bg.length >= 0.6;
  });
}

/** 名前の言い換え（「第48回 ○○花火大会2026」→「○○花火大会」「○○花火」）。構造化データの alternateName に使う */
export function nameVariants(name: string): string[] {
  const base = name.normalize('NFKC').replace(/[（(][^）)]*[）)]/g, '').replace(/第\s*\d+\s*回|令和\s*\d+\s*年度?|20\d\d\s*年?度?/g, '').replace(/\s+/g, ' ').trim();
  const out = new Set<string>();
  if (base && base !== name) out.add(base);
  const short = base.replace(/(大会|まつり大会|祭り大会)$/, '');
  if (short.length >= 3 && short !== base) out.add(short);
  return [...out].filter((x) => x.length >= 3 && x !== name);
}
