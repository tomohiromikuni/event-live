/**
 * 会場の最寄り駅のコインロッカーの場所（運営者の依頼 2027-01-01・v33.3）。
 * 鉄道会社の公式の駅構内図・駅の案内で確かめたものだけ（2027-01-01 確認・位置の事実だけを自分の言葉で。図は載せない）。
 * 入れていない駅：東京メトロ・都営地下鉄・JR東日本・JR西日本・JR九州・みなとみらい線（公式サイトが自動の読み取りを断っている）、甲子園・ドーム前・唐人町（あることは公式に書かれているが、場所が分からない）。
 * 駅を足したら lib/homeward.ts の STATIONS と同じ書き方（「駅」まで）で。年1回、館内図と一緒に見直す。
 */
export type StationLocker = { at: string; src: string };
const yu = (n: number) => `https://www.yurikamome.co.jp/station-timetable/u-${n}.html`, om = (k: string) => `https://subway.osakametro.co.jp/station_guide/${k}/index.php`;
const ng = (n: string) => `https://www.kotsu.city.nagoya.jp/rp/subway/station_campus.html?name=${encodeURIComponent(n)}`;

export const STATION_LOCKERS: Record<string, StationLocker> = {
  新豊洲駅: { at: '改札の外2か所・改札の中2か所', src: yu(15) }, 有明テニスの森駅: { at: '改札の外（改札のすぐ前）', src: yu(13) }, 有明駅: { at: '改札の外（改札の横）', src: yu(12) },
  東京ビッグサイト駅: { at: '改札の中2か所', src: yu(11) }, 青海駅: { at: '改札の近くと改札の中', src: yu(10) },
  国際展示場駅: { at: '改札の外・大31 中51 小113個', src: 'https://www.twr.co.jp/route/tabid/110/Default.aspx' },
  東京テレポート駅: { at: '改札の外 大28 中28 小31個／改札の中 大20 中20 小22個', src: 'https://www.twr.co.jp/route/tabid/112/Default.aspx' },
  ナゴヤドーム前矢田駅: { at: '改札の外・東改札口と3番出入口の間', src: ng('ナゴヤドーム前矢田') }, 大曽根駅: { at: '地下鉄の改札の外・東改札口の近く', src: ng('大曽根') }, 名城公園駅: { at: '改札の外・1番出入口の近く', src: ng('名城公園') },
  ドーム前千代崎駅: { at: '改札の外・2号出口へ向かう通路', src: om('N/n12') }, 大阪ビジネスパーク駅: { at: '改札の外・2、3号出口へ向かう通路', src: om('N/n21') }, コスモスクエア駅: { at: '改札の外・西改札の近く', src: om('C/c10') },
  朝潮橋駅: { at: '西改札の外・3、4号出口へ向かう通路', src: om('C/c12') },
  福住駅: { at: '中央改札の近く・大4 小25個', src: 'https://www.sapporo-dome.co.jp/guide/service/' },
};
