/**
 * 過去の公演の終わった時刻：ファン向けの非公式サイト「終演レーダー」（shuen.anosaka.com）の、同じ出演者のページへのリンクだけ（2026-12-31・v28.5）。
 * 記録を集めたのは相手のサイトなので、時刻は写さない（席からの見え方＝lib/seatView.ts と同じ考え方）。
 * 載せているのは、終演の記録が1公演以上ある出演者だけ（2026-12-31 確認）。ほかの出演者とまぎれる短い名前は入れない。増えたらここに足す。
 */
const ACTS: [string, string][] = [
  ['三代目 J SOUL BROTHERS', 'jsb3'], ['Little Glee Monster', 'little-glee-monster'], ['TOMORROW X TOGETHER', 'tomorrow-x-together'], ['Mrs. GREEN APPLE', 'mrs-green-apple'], ['BUMP OF CHICKEN', 'bump-of-chicken'], ['FONTAINES D.C.', 'fontaines-dc'],
  ['Hello! Project', 'hello-project'], ['Hey! Say! JUMP', 'hey-say-jump'], ['My Hair is Bad', 'my-hair-is-bad'], ['Official髭男dism', 'official-higedan-dism'], ['FRUITS ZIPPER', 'fruits-zipper'], ['King & Prince', 'king-prince'],
  ['L’Arc-en-Ciel', 'larc-en-ciel'], ['CUTIE STREET', 'cutie-street'], ['SWEET STEADY', 'sweet-steady'], ['Travis Japan', 'travis-japan'], ['BABYMONSTER', 'babymonster'], ['back number', 'back-number'],
  ['BEYOOOOONDS', 'beyooooonds'], ['BOYNEXTDOOR', 'boynextdoor'], ['GENERATIONS', 'generations'], ['Juice=Juice', 'juice-juice'], ['LE SSERAFIM', 'le-sserafim'], ['Mr.Children', 'mr-children'],
  ['Novelbright', 'novelbright'], ['ONE N’ ONLY', 'one-n-only'], ['ONE OK ROCK', 'one-ok-rock'], ['SUPER EIGHT', 'super-eight'], ['THE RAMPAGE', 'the-rampage'], ['ZEROBASEONE', 'zerobaseone'],
  ['Bruno Mars', 'bruno-mars'], ['CANDY TUNE', 'candy-tune'], ['FANTASTICS', 'fantastics'], ['Kis-My-Ft2', 'kis-my-ft2'], ['ももいろクローバーZ', 'momoiro-clover-z'], ['moonriders', 'moonriders'],
  ["モーニング娘。'26", "morning-musume"], ['OCHA NORMA', 'ocha-norma'], ['サザンオールスターズ', 'southern-all-stars'], ['Stray Kids', 'stray-kids'], ['Aぇ! group', 'ae-group'], ['BLACKPINK', 'blackpink'],
  ['超ときめき♡宣伝部', 'cho-tokimeki-sendenbu'], ['INCOGNITO', 'incognito'], ['NCT DREAM', 'nct-dream'], ['NEO EXILE', 'neo-exile'], ['ポルノグラフィティ', 'porno-graffitti'], ['SEVENTEEN', 'seventeen'],
  ['THE ALFEE', 'the-alfee'], ['つばきファクトリー', 'tsubaki-factory'], ['BE:FIRST', 'befirst'], ['ブルーノ・マーズ', 'bruno-mars'], ['King Gnu', 'king-gnu'], ['NCT WISH', 'nct-wish'],
  ['乃木坂スター誕生', 'nogizaka46'], ['Number_i', 'number-i'], ['RADWIMPS', 'radwimps'], ['SixTONES', 'sixtones'], ['Snow Man', 'snow-man'], ['timelesz', 'timelesz'],
  ['TREASURE', 'treasure'], ['A.B.C-Z', 'abc-z'], ['AND2BLE', 'and2ble'], ['BIGBANG', 'bigbang'], ['BUDDiiS', 'buddiis'], ['ENHYPEN', 'enhypen'],
  ['いぎなり東北産', 'iginari-tohokusan'], ['LAPOSTA', 'laposta'], ['モーニング娘。', 'morning-musume'], ['NCT 127', 'nct-127'], ['サカナクション', 'sakanaction'], ['私立恵比寿中学', 'shiritsu-ebisu-chugaku'],
  ['打首獄門同好会', 'uchikubi'], ['YOASOBI', 'yoasobi'], ['アンジュルム', 'angerme'], ['Da-iCE', 'da-ice'], ['DOMOTO', 'domoto'], ['宇多田ヒカル', 'hikaru-utada'],
  ['レミオロメン', 'remioromen'], ['スガ シカオ', 'shikao-suga'], ['SHINee', 'shinee'], ['sumika', 'sumika'], ['Vaundy', 'vaundy'], ['aespa', 'aespa'],
  ['あいみょん', 'aimyon'], ['AKB48', 'akb48'], ['&TEAM', 'andteam'], ['ちゃんみな', 'chanmina'], ['＝LOVE', 'equal-love'], ['日向坂46', 'hinatazaka46'],
  ['HKT48', 'hkt48'], ['ILLIT', 'illit'], ['なにわ男子', 'naniwa-danshi'], ['NGT48', 'ngt48'], ['Nissy', 'nissy'], ['NiziU', 'niziu'],
  ['NMB48', 'nmb48'], ['NMIXX', 'nmixx'], ['乃木坂46', 'nogizaka46'], ['RIIZE', 'riize'], ['SKE48', 'ske48'], ['STU48', 'stu48'],
  ['TWICE', 'twice'], ['WEST.', 'west'], ['aiko', 'aiko'], ['三浦大知', 'daichi-miura'], ['藤井 風', 'fujii-kaze'], ['GLAY', 'glay'],
  ['HANA', 'hana'], ['IMP.', 'imp'], ['ITZY', 'itzy'], ['小田和正', 'kazumasa-oda'], ['桑田佳祐', 'keisuke-kuwata'], ['米津玄師', 'kenshi-yonezu'],
  ['中島健人', 'kento-nakajima'], ['玉置浩二', 'koji-tamaki'], ['稲葉浩志', 'koshi-inaba'], ['幾田りら', 'lilas-ikuta'], ['福山雅治', 'masaharu-fukuyama'], ['ME:I', 'me-i'],
  ['M!LK', 'milk'], ['≒JOY', 'nearly-equal-joy'], ['櫻坂46', 'sakurazaka46'], ['椎名林檎', 'sheena-ringo'], ['清水翔太', 'shota-shimizu'], ['スピッツ', 'spitz'],
  ['東方神起', 'tohoshinki'], ['ヨルシカ', 'yorushika'], ['Ado', 'ado'], ['BTS', 'bts'], ['超特急', 'bullet-train'], ['B’z', 'bz'],
  ['星野源', 'gen-hoshino'], ['INI', 'ini'], ['IVE', 'ive'], ['JO1', 'jo1'], ['≠ME', 'not-equal-me'], ['JX', 'jx'],
  ['優里', 'yuuri'],
];
/** 出演者のページが無いときは、同じ会場の過去の公演のページへ（運営者の依頼 2027-01-01・v29.5・終演の記録がある会場だけ＝2027-01-01 確認） */
const VENUES: [RegExp, string, string][] = [
  [/東京ドーム(?!シティ|ホテル)/, '東京ドーム', 'tokyo'],
  [/京セラドーム/, '京セラドーム大阪', 'osaka'],
  [/日本武道館/, '日本武道館', 'budokan'],
  [/バンテリンドーム|ナゴヤドーム/, 'バンテリンドーム ナゴヤ', 'nagoya'],
  [/PayPayドーム/, 'みずほPayPayドーム福岡', 'fukuoka'],
  [/プレミストドーム|札幌ドーム/, '札幌ドーム', 'sapporo'],
  [/ベルーナドーム/, 'ベルーナドーム', 'belluna'],
  [/横浜アリーナ/, '横浜アリーナ', 'yokohama'],
  [/Kアリーナ/, 'Kアリーナ横浜', 'k-arena'],
  [/ぴあアリーナ/, 'ぴあアリーナMM', 'pia'],
  [/GMOアリーナさいたま|さいたまスーパーアリーナ/, 'GMOアリーナさいたま', 'saitama'],
  [/有明アリーナ/, '有明アリーナ', 'aria'],
  [/TOYOTA ARENA TOKYO/, 'TOYOTA ARENA TOKYO', 'toyota-arena'],
  [/代々木/, '代々木第一体育館', 'yoyogi'],
  [/大阪城ホール/, '大阪城ホール', 'osakajo'],
  [/IGアリーナ/, 'IGアリーナ', 'ig'],
  [/GLION/, 'GLION ARENA KOBE', 'glion'],
  [/ワールド記念ホール/, '神戸ワールド記念ホール', 'kobe'],
  [/マリンメッセ福岡(?!.*B館)/, 'マリンメッセ福岡A館', 'marine'],
  [/幕張メッセ/, '幕張メッセ', 'makuhari'],
  [/北九州メッセ/, '北九州メッセ', 'kitakyushu-messe'],
  [/ポートメッセ/, 'ポートメッセなごや', 'portmesse'],
  [/Aichi Sky Expo/, 'Aichi Sky Expo', 'aichi'],
  [/日産スタジアム/, '日産スタジアム', 'nissan-stadium'],
  [/国立競技場/, '国立競技場', 'kokuritsu'],
  [/味の素スタジアム/, '味の素スタジアム', 'ajinomoto'],
  [/横浜スタジアム/, '横浜スタジアム', 'hamasta'],
  [/LaLa arena|ららアリーナ/, 'LaLa arena TOKYO-BAY', 'lalaport'],
  [/ガーデンシアター/, '東京ガーデンシアター', 'garden'],
  [/セキスイハイムスーパーアリーナ/, 'セキスイハイムスーパーアリーナ', 'miyagi'],
];
/** venue＝会場のページ（ほかの出演者の公演） */
export type EndLink = { name: string; url: string; venue?: boolean };
const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[’‘´]/g, "'").replace(/ /g, '');
const KEYS = ACTS.map(([n, slug]) => ({ key: flat(n), name: n, slug })).sort((a, b) => b.key.length - a.key.length);
/** イベント名の先頭が出演者の名前のときだけ（「LISANI！」を LiSA とまちがえないよう、英数字の名前は続きが英字なら使わない＝空白を消す前の文で見る） */
export function endLink(name: string, venue = ''): EndLink | undefined {
  const raw = name.normalize('NFKC').toLowerCase().replace(/[’‘´]/g, "'"), all = flat(name);
  const hit = KEYS.find(({ key }) => {
    if (!all.startsWith(key)) return false;
    let i = 0, k = 0; // 元の文で、名前が終わる位置
    while (k < key.length && i < raw.length) { if (raw[i] !== ' ') k++; i++; }
    return !(/[a-z0-9]$/.test(key) && /[a-z0-9_&-]/.test(raw[i] ?? ''));
  });
  if (hit) return { name: hit.name, url: `https://shuen.anosaka.com/artists/${hit.slug}/` };
  const v = VENUES.find(([re]) => re.test(venue.normalize('NFKC')));
  return v && { name: v[1], url: `https://shuen.anosaka.com/venue/${v[2]}/`, venue: true };
}
