/**
 * トイレの投稿は女性用・男性用で分ける（運営者の判断 2026-12-27：列の長さが大きくちがうため）。reports.sex に入れる。
 * 'f'＝女性用・'m'＝男性用・''＝分けない（多目的・共用、トイレ以外、分ける前の投稿）。'' の投稿は女性用・男性用のどちらの画面にも出す。
 * 投稿した人の性別ではなく「どちらのトイレの状況か」だけ。サーバーと画面の両方で使う。
 */
export type VoteSex = 'f' | 'm' | '';

/** 名前・案内で男女が決まっているトイレ（'' ＝多目的・共用、null ＝女性用も男性用もある） */
export function fixedSex(s: { name: string; note?: string | null }): VoteSex | null {
  if (/女(?:子|性用?)トイレ/.test(s.name) || /女性用のみ/.test(s.note ?? '')) return 'f';
  if (/男(?:子|性用?)トイレ/.test(s.name) || /男性用のみ/.test(s.note ?? '')) return 'm';
  return /多目的トイレ|男女共用|男女兼用|バリアフリートイレ/.test(s.name) ? '' : null;
}

/** その投稿を、女性用（男性用）の画面で数えるか */
export const sexSees = (vote: string | undefined, pick: 'f' | 'm') => !vote || vote === pick;

/** 「北口のトイレ（女性用）」。名前から男女が分かるときは付けない */
export const withSex = (name: string, sex: string | undefined) => (!sex || /女子|女性|男子|男性/.test(name) ? name : `${name}（${sex === 'f' ? '女性用' : '男性用'}）`);
