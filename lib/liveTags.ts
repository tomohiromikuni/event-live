/**
 * ライブのハッシュタグ：名前・略称・ファンの呼び名（運営者の依頼 2026-12-31「略称やファンの呼び方も網羅した投稿にしたい」）。
 * 並びは 名前 → 略称 → ファンの呼び名。確かめられたもの・広く定着しているものだけ（分からない公演は名前だけ＝作らない）。
 * ほかの意味で使われる言葉（MY・MINI・ポルノ・ウーバー・ビーバーなど）は入れない。上から最初に合ったものを使うので、細かい名前を先に。
 */
const T: [RegExp, string][] = [
  // 催し・舞台（出演者より先）
  [/ももいろ歌合戦/, '#ももいろ歌合戦 #ももクロ #モノノフ'],
  [/真剣乱舞祭2026/, '#刀ミュ #真剣乱舞祭2026'],
  [/ミュージカル.*刀剣乱舞/, '#刀ミュ #刀剣乱舞'],
  [/HEROINES/, '#HEROINES #ヒロインズ'],
  [/サッカー日本代表|SAMURAI BLUE/i, '#サッカー日本代表 #SAMURAIBLUE'],
  [/テニスの王子様/, '#テニミュ'],
  [/うたの.?プリンス|ST.RISH/, '#うたプリ #STARISH'],
  [/Liella/, '#Liella #ラブライブ #lovelive'],
  [/ラブライブ/, '#ラブライブ #lovelive'],
  [/ANISAMA/i, '#ANISAMAFUKUOKA #アニサマ'],
  [/LISANI/i, '#リスアニ #リスアニLIVE'],
  [/LAPOSTA/, '#LAPOSTA #LAPOSTA2027 #JO1 #INI'],
  [/KAWAII LAB/, '#KAWAIILAB #カワラボ'],
  [/VIVA LA ROCK/, '#VIVALAROCK #ビバラ'],
  [/乃木坂スター誕生/, '#乃木坂スター誕生 #乃木坂46'],
  [/乃木坂|15th YEAR BIRTHDAY LIVE/, '#乃木坂46'],
  // STARTO・TOBE
  [/Hey! Say! JUMP/i, '#HeySayJUMP #JUMP担'],
  [/Snow Man/i, '#SnowMan #スノ担'],
  [/なにわ男子/, '#なにわ男子 #なにふぁむ'],
  [/Travis Japan/i, '#TravisJapan #トラジャ #トラジャ担'],
  [/SixTONES/i, '#SixTONES #ストーンズ #スト担'],
  [/Kis-My-Ft2/i, '#KisMyFt2 #キスマイ'],
  [/関西ジュニア/, '#関西ジュニア #関ジュ'],
  [/Number_i/, '#Number_i #iLYs'],
  // 男性グループ・BMSG・LDH ほか
  [/BE:FIRST/, '#BEFIRST #ビーファ #BESTY'],
  [/MAZZEL/, '#MAZZEL #MUZE'],
  [/THE RAMPAGE/, '#THERAMPAGE #RAVERS'],
  [/Da-iCE/, '#DaiCE'],
  [/M!LK/, '#MILK #みるきーず'],
  [/＆TEAM|&TEAM/, '#andTEAM #LUNÉ'],
  [/^INI /, '#INI'],
  // K-POP
  [/BTS/, '#BTS #BTSARMY #방탄소년단'],
  [/TOMORROW X TOGETHER/, '#TOMORROW_X_TOGETHER #TXT #MOA'],
  [/ENHYPEN/, '#ENHYPEN #ENGENE'],
  [/ATEEZ/, '#ATEEZ #ATINY'],
  [/aespa/, '#aespa #エスパ'],
  [/ZEROBASEONE/, '#ZEROBASEONE #ZB1 #ZEROSE'],
  [/NCT WISH/, '#NCTWISH #NCTzen'],
  [/BABYMONSTER/, '#BABYMONSTER #ベビモン #MONSTIEZ'],
  [/^IU /, '#IU #アイユー #UAENA'],
  [/SUPER JUNIOR/, '#SUPERJUNIOR_DnE #SUPERJUNIOR'],
  [/JEONGHAN X JOSHUA/, '#JEONGHAN #JOSHUA #SEVENTEEN #CARAT'],
  [/MISAMO/, '#MISAMO #TWICE'],
  [/^XG /, '#XG #ALPHAZ'],
  // 女性アイドル
  [/[＝=]LOVE/, '#イコラブ #イコールラブ'],
  [/日向坂46/, '#日向坂46 #おひさま'],
  [/櫻坂46/, '#櫻坂46 #Buddies'],
  [/ももいろクローバーZ/, '#ももクロ #momoclo #モノノフ'],
  // アニメ・声優・VTuber
  [/Roselia/, '#Roselia #バンドリ'],
  [/Morfonica/, '#Morfonica #バンドリ'],
  [/hololive|ホロライブ/i, '#hololive #ホロライブ'],
  [/にじさんじ|VOLTACTION/, '#にじさんじ #NIJISANJI'],
  [/浦島坂田船/, '#浦島坂田船 #うらさか'],
  [/カラフルピーチ/, '#カラフルピーチ #からぴち'],
  // バンド・ソロ
  [/Mrs\. ?GREEN APPLE/i, '#MrsGREENAPPLE #ミセス #JAMS'],
  [/Mr\.Children/i, '#MrChildren #ミスチル'],
  [/BUMP OF CHICKEN/i, '#BUMPOFCHICKEN #BUMP #バンプ'],
  [/ポルノグラフィティ/, '#ポルノグラフィティ #ロマンスポルノ'],
  [/SUPER BEAVER/i, '#SUPERBEAVER'],
  [/King Gnu/i, '#KingGnu #キングヌー'],
  [/サカナクション/, '#サカナクション #魚民'],
  [/ケツメイシ/, '#ケツメイシ #ケツメ'],
  [/T\.?M\.?Revolution/i, '#TMRevolution #TMR #西川貴教'],
  [/東京スカパラダイスオーケストラ/, '#東京スカパラダイスオーケストラ #スカパラ'],
  [/稲葉浩志/, '#稲葉浩志 #Bz'],
  [/布袋寅泰/, '#布袋寅泰 #HOTEI'],
  [/福山雅治/, '#福山雅治 #冬の大感謝祭'],
  [/THE YELLOW MONKEY/i, '#THEYELLOWMONKEY #イエモン'],
  [/UVERworld/i, '#UVERworld'],
  [/^aiko /, '#aiko'],
  [/^LiSA /, '#LiSA'],
  // 海外
  [/ブルーノ・マーズ/, '#ブルーノマーズ #BrunoMars'],
  [/音楽中心/, '#音楽中心 #KPOP'],
  [/マルーン5/, '#マルーン5 #Maroon5'],
  [/メガデス/, '#メガデス #MEGADETH'],
  [/ボン・ジョヴィ/, '#ボンジョヴィ #BonJovi'],
  [/チャーリー・プース/, '#チャーリープース #CharliePuth'],
];
/** にじさんじ・ホロライブのライバーの名前（「にじさんじ 星川サラ Kanadevia Hall公演」→ #星川サラ） */
const LIVER = /^(?:にじさんじ|ホロライブ) (.+?) \S+(?: Hall)?公演$/;
const VENUE_TAIL = /[ 　](京セラドーム大阪|ベルーナドーム|みずほPayPayドーム(福岡)?|バンテリンドーム( ナゴヤ)?|札幌ドーム|東京ドーム|国立競技場|マリンメッセ福岡|ポートメッセなごや|Kanadevia Hall|東京ガーデンシアター|GMOアリーナさいたま|日産スタジアム|味の素スタジアム)$/;
/** 名前の後ろの短い会場名を外す（「#ENHYPENみずほPayPayドーム」のようなだれも使わないタグを防ぐ） */
export const cutVenue = (n: string) => n.replace(VENUE_TAIL, '').trim();
/** 出演者・催しの名前から：名前・略称・ファンの呼び名（無ければ空） */
export function liveTags(name: string): string[] {
  const hit = T.find(([re]) => re.test(name))?.[1].split(' ') ?? [];
  const who = name.match(LIVER)?.[1].replace(/[^\p{L}\p{N}_]/gu, '');
  return who ? [`#${who}`, ...hit] : hit;
}
