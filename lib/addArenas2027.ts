import type { Q } from './db';

/**
 * 有名な会場の、近い大型の催し（運営者の依頼 2026-12-26「近い大型イベントがあったらだす」）。
 * 日付・時刻は会場の公式サイトのカレンダーで確かめたことだけ（2026-12-26 に確認）。分からない時刻は空欄のまま。
 * 館内のトイレは lib/venueFloorArenas.ts から定期実行が入れる。会場を増やすときは VENUES と EVENTS に1件ずつ足す
 */
type V = { venue: string; pref: string; city: string; address: string; lat: number; lng: number; src: string; parking: string; notice: string; toilet: string };
export const VENUES = {
  vantelin: { venue: 'バンテリンドーム ナゴヤ', pref: '愛知県', city: '名古屋市東区', address: '愛知県名古屋市東区大幸南1-1-1', lat: 35.185955, lng: 136.947395, src: 'https://www.nagoya-dome.co.jp/',
    parking: '駐車場に入れる時間は催しごとにちがいます。会場の公式サイトのカレンダーでご確認ください。最寄りの駅はナゴヤドーム前矢田駅。', notice: '',
    toilet: '館内のトイレは2階・3階・4階（プライム席の階）・5階。ゲートの外では、2階の2ゲート前・東チケット売場横・8ゲート前にもあります。多目的トイレにはベビーベッドがあります（公式）。' },
  karena: { venue: 'Kアリーナ横浜', pref: '神奈川県', city: '横浜市西区', address: '神奈川県横浜市西区みなとみらい6-2-14', lat: 35.46444, lng: 139.63056, src: 'https://k-arena.com/schedule/',
    parking: '公演の日、会場のミュージックテラス駐車場P1は予約した車だけが使えます（予約なしでは使えません・公式）。', notice: '公演の日の駐車場は予約した車だけ（予約なしでは使えません）',
    toilet: '館内のトイレは1階・3階・4階・7階（5階は多目的トイレだけ）。公式の案内では、4階の左右がいちばん個室の多い所です。男女の分け方は公演ごとに変わることがあります。' },
  yokoari: { venue: '横浜アリーナ', pref: '神奈川県', city: '横浜市港北区', address: '神奈川県横浜市港北区新横浜3-10', lat: 35.51227, lng: 139.62019, src: 'https://www.yokohama-arena.co.jp/event/',
    parking: '会場に来場者用の駐車場・駐輪場はありません。周辺の有料駐車場は、催しの日は混み合います（公式）。', notice: '会場に来場者用の駐車場はありません',
    toilet: '館内のトイレは、1階の西・南、2階と3階の四すみにあります。車いす対応は1階と2階の合計4か所（公式）。' },
  osakajo: { venue: '大阪城ホール', pref: '大阪府', city: '大阪市中央区', address: '大阪府大阪市中央区大阪城3-1', lat: 34.68944, lng: 135.52972, src: 'https://www.osaka-johall.com/event/',
    parking: '会場に駐車場はありません。大阪城公園の中は車で入れないので、周辺の有料駐車場へ。催しの日はとても混み合います（公式）。', notice: '会場に駐車場はありません',
    toilet: '館内のトイレは、ほとんどが1階（アリーナの入口1〜6の間）。2階は07・08番の扉の近く（女子）と、13番の扉の近く（多目的）です。' },
  ajinomoto: { venue: '味の素スタジアム', pref: '東京都', city: '調布市', address: '東京都調布市西町376-3', lat: 35.664185, lng: 139.52708, src: 'https://www.ajinomotostadium.com/schedule/',
    parking: '大型コンサートなどの日は、会場の駐車場は使えません（公式）。', notice: '会場の駐車場は使えません',
    toilet: '館内のトイレは、コンコースのまわりにあります。' },
  bigsight: { venue: '東京ビッグサイト', pref: '東京都', city: '江東区', address: '東京都江東区有明3-11-1', lat: 35.629763, lng: 139.793982, src: 'https://www.bigsight.jp/visitor/',
    parking: '会場には駐車場（P1〜P3）がありますが、催しの日に使えるかは未確認です。会場の公式サイトでご確認ください。', notice: '',
    toilet: '館内のトイレは、東・西・南の各展示棟と会議棟にあります。催しで使っていないホールのトイレは使えないことがあります。' },
  // PayPayドームの館内図は公式のデジタルマップの位置から（v23.53）
  paypay: { venue: 'みずほPayPayドーム福岡', pref: '福岡県', city: '福岡市中央区', address: '福岡県福岡市中央区地行浜2-2-2', lat: 33.59528, lng: 130.36222, src: 'https://www.softbankhawks.co.jp/stadium/event_schedule/2027/',
    parking: '会場の駐車場は約1,700台。土日祝のコンサートの日は、開場してすぐ満車になり入れないことがあります。コンサートの日の予約は受け付けていません。公式は地下鉄・臨時バスをすすめています。となりの商業施設の駐車場は使えません（公式）。', notice: '会場の駐車場はすぐ満車になる見込み（予約なし・公式は地下鉄や臨時バスをすすめています）', toilet: '' },
  ariake: { venue: '有明アリーナ', pref: '東京都', city: '江東区', address: '東京都江東区有明1-11-1', lat: 35.643429, lng: 139.794402, src: 'https://ariake-arena.tokyo/event/',
    parking: 'イベントに来る人のための駐車場はありません。公共交通機関をご利用ください（公式）。', notice: '会場に来場者用の駐車場はありません',
    toilet: '館内のトイレは1〜4階にあります（4階は車いす対応だけ）。3階がいちばん多く、女子は13〜15番・19番・24番のゲートの近くです。' },
  port1: { venue: 'ポートメッセなごや 第1展示館', pref: '愛知県', city: '名古屋市港区', address: '愛知県名古屋市港区金城ふ頭2-2', lat: 35.047177, lng: 136.848962, src: 'https://portmesse.com/',
    parking: '会場の立体駐車場は、一般の人は使えません。車のときは金城ふ頭駐車場へ（場所の指定はできません・車高の低い車は入れません・公式）。', notice: '会場の立体駐車場は使えません（車は金城ふ頭駐車場へ）',
    toilet: '第1展示館のトイレは、1階の入口側と奥、2階の通路にあります。' },
  port23: { venue: 'ポートメッセなごや 第2・第3展示館', pref: '愛知県', city: '名古屋市港区', address: '愛知県名古屋市港区金城ふ頭2-2', lat: 35.048, lng: 136.8449, src: 'https://portmesse.com/',
    parking: '会場の立体駐車場は、一般の人は使えません。車のときは金城ふ頭駐車場へ（場所の指定はできません・車高の低い車は入れません・公式）。', notice: '会場の立体駐車場は使えません（車は金城ふ頭駐車場へ）',
    toilet: '第2展示館のトイレは四すみ、第3展示館のトイレは北側の4か所です。' },
  marinemesse: { venue: 'マリンメッセ福岡A館', pref: '福岡県', city: '福岡市博多区', address: '福岡県福岡市博多区沖浜町7-1', lat: 33.607263, lng: 130.402104, src: 'https://www.marinemesse.or.jp/messe/event',
    parking: '駐車場の開く時間・料金は、会場の公式サイトの「駐車場」の案内でご確認ください。', notice: '',
    toilet: '館内のトイレは、1階の左右と、2階の通路（海のモール・山のモール・大会議室の横）。建物の外にも1か所あります。' },
  // 日本武道館の館内図は、館内に掲示の案内図から作った（v23.50）。TOYOTA ARENA TOKYO の館内図は公式のフロアマップの位置だけを使って作った（v23.51）
  budokan: { venue: '日本武道館', pref: '東京都', city: '千代田区', address: '東京都千代田区北の丸公園2-3', lat: 35.693274, lng: 139.749976, src: 'https://www.nipponbudokan.or.jp/event/',
    parking: '来館者用の駐車場はありません。北の丸公園の第三駐車場は、コンサートの日は開場時間の1時間前から普通車が入れます（それより前は第一・第二駐車場へ）。とても混み合うことがあります（公式）。', notice: '会場に駐車場はありません（北の丸公園の第三駐車場は開場の1時間前から）',
    toilet: '館内のトイレは、1階の北東・南東・南西と、2階の西・東・南のロビー。車いす対応は1階の北東です（館内に掲示の案内図）。入場前のトイレは、中道場棟の中・北の丸公園第三駐車場の中・北の丸公園の中（レストハウスの裏）を使うよう案内されています（公式）。' },
  pia: { venue: 'ぴあアリーナMM', pref: '神奈川県', city: '横浜市西区', address: '神奈川県横浜市西区みなとみらい3-2-2', lat: 35.455817, lng: 139.628431, src: 'https://pia-arena-mm.jp/event/index.html',
    parking: '公式は電車・バスでの来場をお願いしています。まわりの道での路上駐車はできません。最寄りの駅は、みなとみらい駅（徒歩7分）・桜木町駅（徒歩7分）。', notice: '公式は電車・バスでの来場をお願いしています',
    toilet: '館内のトイレは1階〜4階。個室がいちばん多いのは1階です（Gate Pの近くの女子23・L01扉の近くの女子18＝公式）。公演によって使えない所があります。開場前は、Gate Pの外の多目的トイレを使うよう案内されています。' },
  glion: { venue: 'GLION ARENA KOBE', pref: '兵庫県', city: '神戸市中央区', address: '兵庫県神戸市中央区新港町2-1', lat: 34.681815, lng: 135.196072, src: 'https://www.totteikobe.jp/event',
    parking: '会場に駐車場・駐輪場はありません。公式が案内している近くの有料駐車場：神戸みなと温泉 蓮・ラスイートルパンビル駐車場（徒歩約2分・約200台・温泉などの利用者が優先）、デビスパーキング2 海岸通（徒歩約9分・504台）、デビスパーキング1 元町（徒歩約15分・270台）。催しの日はとても混み合います。会場のまわりは路上駐車・送迎の停車も禁止です。', notice: '会場に駐車場はありません（送迎の停車も禁止）',
    toilet: '館内のトイレは1階・2階・5階。車いす対応は1階の扉101・102、2階の扉204・207、5階の扉501・514の近くです（公式のフロアマップ）。' },
  igarena: { venue: 'IGアリーナ', pref: '愛知県', city: '名古屋市北区', address: '愛知県名古屋市北区名城1-2-22', lat: 35.189942, lng: 136.902309, src: 'https://www.ig-arena.jp/events/',
    parking: '会場に駐車場はありません。会場のまわりの道や近くのお店に車をとめないよう、公式が案内しています。最寄りの駅は地下鉄の名城公園駅（すぐ）。', notice: '会場に駐車場はありません（最寄りは名城公園駅）',
    toilet: '館内のトイレは1階・2階・4階。車いす対応はどの階にもあります（公式のフロアマップ）。' },
  kokugikan: { venue: '両国国技館', pref: '東京都', city: '墨田区', address: '東京都墨田区横網1-3-28', lat: 35.696921, lng: 139.793479, src: 'https://www.sumo.or.jp/Admission/isolate/639/',
    parking: '車いす席の方の専用の駐車場だけがあり、予約が必要です（予約なしでは駐車できません・協会の五月場所の案内より）。最寄りの駅はJR両国駅。', notice: '',
    toilet: '館内のトイレは1階と2階の四すみと、1階の入口ホール、2階の向正面・東・西。多目的トイレは1階の四すみだけです。授乳室は地下1階で、場内のスタッフに声をかけてください（協会の館内図）。' },
  hanazono: { venue: '東大阪市花園ラグビー場', pref: '大阪府', city: '東大阪市', address: '大阪府東大阪市松原南1-1-1', lat: 34.669327, lng: 135.626569, src: 'https://www.rugby-japan.jp/news/54349',
    parking: '近くに花園中央公園の駐車場（有料）があります。大会の日は使えないことや、試合のあとに出るまで時間がかかることがあります。最寄りの駅は近鉄の東花園駅。', notice: '', toilet: '場内のトイレの場所は、まだ確認できていません。' },
  toyota: { venue: 'TOYOTA ARENA TOKYO', pref: '東京都', city: '江東区', address: '東京都江東区青海1-3-1', lat: 35.626398, lng: 139.780572, src: 'https://www.toyota-arena-tokyo.jp/events/',
    parking: '会場に一般の来場者用の駐車場はありません。公式が案内している近くの駐車場：青海東臨時駐車場（徒歩4分・普通車975台・1日1回2,000円・7:00〜22:00）、青海北臨時駐車場（徒歩7分・366台・24時間）、ダイバーシティ東京 プラザ（徒歩12分・約1,400台）。', notice: '会場に来場者用の駐車場はありません（近くの青海東臨時駐車場などへ）', toilet: '' },
  koshien: { venue: '阪神甲子園球場', pref: '兵庫県', city: '西宮市', address: '兵庫県西宮市甲子園町1-82', lat: 34.72125, lng: 135.36158, src: 'https://koshien.hanshin.co.jp/access/',
    parking: '球場に駐車場はありません。球場のまわりは全面駐車禁止です。電車・バスをご利用ください（公式）。', notice: '球場に駐車場はありません（まわりは全面駐車禁止）',
    toilet: '球場の中のトイレは1〜3階にあります。多目的トイレ（オストメイト対応）は、内野の2階に3か所・3階に2か所、外野に3か所。男女とも、全部のトイレにベビーベッドがあります（公式）。外野と内野・アルプスは、球場の中ではつながっていません。' },
  hamasta: { venue: '横浜スタジアム', pref: '神奈川県', city: '横浜市中区', address: '神奈川県横浜市中区横浜公園', lat: 35.44339, lng: 139.64006, src: 'https://www.yokohama-stadium.co.jp/access/',
    parking: '会場に駐車場はありません。周辺の駐車場をご利用ください。催しの日は周辺の道路が混み合います（公式）。', notice: '会場に駐車場はありません',
    toilet: '館内のトイレは1〜4階にあります（いちばん多いのは2階）。催しで使っていない階・席のトイレは使えないことがあります。' },
  ssa: { venue: 'GMOアリーナさいたま', pref: '埼玉県', city: 'さいたま市中央区', address: '埼玉県さいたま市中央区新都心8', lat: 35.895, lng: 139.6308, src: 'https://arena.gmo/access/',
    parking: '会場の駐車場は、改修工事のため使えません（2026年1月13日から最大18か月間）。となりの「けやきひろば駐車場」は24時間・最初の1時間400円、その後30分ごとに200円・当日最大2,200円（0〜7時は別）。機械式なので、大きい車（高さ2.0m・幅1.8m・長さ5.0mを超える車）の場所は限られます（公式）。', notice: '会場の駐車場は工事のため使えません（となりの けやきひろば駐車場は使えます）',
    toilet: '館内のトイレは1〜5階にあります。いちばん多いのは2階（A・B・Cゲートの階）。オストメイト対応は1〜4階にあります。' },
  // 館内図は、館内に掲示の案内図の写真から（v23.69・lib/venueFloorArenas.ts）。日時・駐車場は会場の公式サイトだけから（starto.jp は robots.txt で AI の読み取りを断っているので読まない・2026-12-28）
  tdome: { venue: '東京ドーム', pref: '東京都', city: '文京区', address: '東京都文京区後楽1-3-61', lat: 35.70564, lng: 139.75189, src: 'https://www.tokyo-dome.co.jp/dome/event/schedule.html',
    parking: '会場の駐車場（公式）：東京ドーム駐車場＝7:00〜23:00・400台、ラクーア駐車場＝24時間・170台、東京ドーム第2駐車場＝10:00〜23:00・100台（平日は休み・催しにより臨時営業）。どれも平日30分400円、土日祝と特定日は30分500円・車の高さ2.1mまで（一部2.0m）。イベントの日はとても混み合うので、公式は電車・バスをすすめています。', notice: '駐車場はイベントの日とても混み合います（公式は電車・バスをすすめています）',
    toilet: '館内のトイレは、1階・2階・3階・4階と外野にあります。多目的トイレは1階・2階・4階です（館内に掲示の案内図）。' },
  // 大型ライブ・サッカー日本代表戦（公式カレンダーから自動で足す＝lib/collect/liveCalendar.ts・2026-12-28）。館内図の無い会場は、グッズの列だけのページになる（lib/hall.ts）
  kyocera: { venue: '京セラドーム大阪', pref: '大阪府', city: '大阪市西区', address: '大阪府大阪市西区千代崎3-中2-1', lat: 34.66933, lng: 135.47611, src: 'https://www.kyoceradome-osaka.jp/schedule/',
    parking: '会場の駐車場はイベントの日 1日3,000円・11:00〜19:00（催しにより変わります）・乗用車は高さ1.53mまで。イベントの日は周辺の道路がとても混むため、公式は公共交通機関をすすめています。', notice: '',
    toilet: '' },
  // 旧 TOKYO DOME CITY HALL（最大約3,000人）。2.5次元の舞台・VTuber・声優・アイドルの公演が多い（運営者の判断 2026-12-28「Bもやっていきたい」）
  tdchall: { venue: 'Kanadevia Hall（旧 TOKYO DOME CITY HALL）', pref: '東京都', city: '文京区', address: '東京都文京区後楽1-3-61 ミーツポート1F', lat: 35.703364, lng: 139.754219, src: 'https://www.tokyo-dome.co.jp/tdc-hall/event',
    parking: '土日祝とイベントの日は、東京ドームシティの駐車場がとても混み合います。公式は公共交通機関をすすめています（JR水道橋駅 東口など）。', notice: '', toilet: '' },
  kokuritsu: { venue: '国立競技場（MUFGスタジアム）', pref: '東京都', city: '新宿区', address: '東京都新宿区霞ヶ丘町10-1', lat: 35.67777, lng: 139.71471, src: 'https://jns-e.com/access/',
    parking: '国立競技場に、一般のお客様が使える駐車場・駐輪場はありません（公式）。公式は公共交通機関か、近隣の駐車場などの利用を案内しています。駅からの徒歩：国立競技場駅（A2出口）1分、千駄ケ谷駅・信濃町駅 各5分、外苑前駅（2b出口）9分。', notice: '一般の人が使える駐車場・駐輪場はありません',
    toilet: 'スタジアムの中のトイレは、上の館内図の1階・2階・4階にあります。おむつ替えは、1階・2階・4階などのベビーケアルームで（使えるかは催しごとにちがいます）。スタジアムのまわり（北西・東・南東）に、だれでも使えるトイレが1か所ずつあります。男性用・女性用・車いす使用者用、7時〜21時（公式）。' },
  spdome: { venue: '大和ハウス プレミストドーム（札幌ドーム）', pref: '北海道', city: '札幌市豊平区', address: '北海道札幌市豊平区羊ケ丘1番地', lat: 43.01513, lng: 141.40972, src: 'https://www.sapporo-dome.co.jp/schedule/', parking: '', notice: '',
    toilet: '館内のトイレは、1階・2階・3階・地下2階などにあります。車いす・オストメイト対応、おむつ替えの場所も公式のフロアマップにのっています。' },
  // ベルーナドーム（運営者「ベルーナドームは？」2027-01-01・v32.5）：館内図は作らない（規約）。駐車場・ロッカー・バスは公式の「アクセス」「よくあるご質問」（2027-01-01 確認）
  belluna: { venue: 'ベルーナドーム', pref: '埼玉県', city: '所沢市', address: '埼玉県所沢市上山口2135', lat: 35.76861, lng: 139.42056, src: 'https://bellunadome.seibulions.co.jp/schedule/',
    parking: 'コンサートなどの大型イベントの日は駐車場に限りがあるため、公式は電車での来場をお願いしています。コンサートの日は路線バスの運行はありません。最寄りの駅は西武球場前駅。', notice: '公式は電車での来場をお願いしています（駐車場に限りがあります）／ドームの中にロッカーはありません（西武鉄道の駅のロッカーへ）', toilet: '' },
  suita: { venue: 'パナソニックスタジアム吹田', pref: '大阪府', city: '吹田市', address: '大阪府吹田市千里万博公園3-3', lat: 34.80261, lng: 135.53817, src: 'https://www.suitacityfootballstadium.jp/', parking: '', notice: '', toilet: '' },
  hiroshima: { venue: 'エディオンピースウイング広島', pref: '広島県', city: '広島市中区', address: '広島県広島市中区基町15-2-1', lat: 34.40156, lng: 132.45337, src: 'https://hiroshima-stadiumpark.jp/', parking: '', notice: '', toilet: '' },
  // 2026-12-28 に追加（VTuber・2.5次元の公式日程から・lib/collect/fanCalendar.ts）。lat が 0 のものは、ページを作るときに住所から探す
  garden: { venue: '東京ガーデンシアター', pref: '東京都', city: '江東区', address: '東京都江東区有明2-1-6', lat: 35.638543, lng: 139.792928, src: 'https://www.shopping-sumitomo-rd.com/tokyo_garden_theater/', parking: '', notice: '', toilet: '' },
  messe: { venue: '幕張メッセ', pref: '千葉県', city: '千葉市美浜区', address: '千葉県千葉市美浜区中瀬2-1', lat: 35.64717, lng: 140.03413, src: 'https://www.m-messe.co.jp/', parking: '', notice: '', toilet: '' },
  yoyogi: { venue: '国立代々木競技場 第一体育館', pref: '東京都', city: '渋谷区', address: '東京都渋谷区神南2-1-1', lat: 35.66753, lng: 139.70029, src: 'https://www.jpnsport.go.jp/yoyogi/event/', parking: '', notice: '', toilet: '' }, // 予定表から自動で（lib/collect/arenaCalendar.ts・2027-01-01）
  sundome: { venue: 'サンドーム福井', pref: '福井県', city: '越前市', address: '福井県越前市瓜生町5-1-1', lat: 0, lng: 0, src: '', parking: '', notice: '', toilet: '' },
  skyexpo: { venue: 'Aichi Sky Expo（愛知県国際展示場）', pref: '愛知県', city: '常滑市', address: '愛知県常滑市セントレア5-10-1', lat: 0, lng: 0, src: '', parking: '', notice: '', toilet: '' },
  // 2027-01-01 に追加（地方の大きなアリーナ・lib/collect/localArenas.ts・v31.9）
  miyagi: { venue: 'セキスイハイムスーパーアリーナ（グランディ・21）', pref: '宮城県', city: '利府町', address: '宮城県宮城郡利府町菅谷字舘40-1', lat: 0, lng: 0, src: 'https://www.mspf.jp/grande21/', parking: '', notice: '', toilet: '' },
  gaishi: { venue: 'クロコくんホール（日本ガイシホール）', pref: '愛知県', city: '名古屋市南区', address: '愛知県名古屋市南区東又兵ヱ町5-1-16', lat: 35.09575, lng: 136.92275, src: 'https://www.nespa.or.jp/hall/event/concert.html', parking: '', notice: '', toilet: '' },
  kobeworld: { venue: '神戸ワールド記念ホール', pref: '兵庫県', city: '神戸市中央区', address: '兵庫県神戸市中央区港島中町6-12-2', lat: 0, lng: 0, src: 'https://www.kobe-spokyo.jp/world-kobe/', parking: '', notice: '', toilet: '' },
  ecopa: { venue: 'エコパアリーナ', pref: '静岡県', city: '袋井市', address: '静岡県袋井市愛野2300-1', lat: 0, lng: 0, src: 'https://www.ecopa.jp/event_list/concert', parking: '', notice: '', toilet: '' },
  tokimesse: { venue: '朱鷺メッセ（新潟コンベンションセンター）', pref: '新潟県', city: '新潟市中央区', address: '新潟県新潟市中央区万代島6-1', lat: 37.92517, lng: 139.0598, src: 'https://www.tokimesse.com/visitor/event/index', parking: '', notice: '', toilet: '' },
  happiness: { venue: 'ハピネスアリーナ（長崎スタジアムシティ）', pref: '長崎県', city: '長崎市', address: '長崎県長崎市幸町7-1', lat: 32.75945, lng: 129.86462, src: 'https://www.nagasakistadiumcity.com/event/', parking: '', notice: '', toilet: '' },
  okinawa: { venue: '沖縄サントリーアリーナ（沖縄アリーナ）', pref: '沖縄県', city: '沖縄市', address: '沖縄県沖縄市山内1-16-1', lat: 26.33295, lng: 127.78323, src: 'https://okinawa-arena.jp/', parking: '', notice: '', toilet: '' },
  // 2027-01-01 に追加（大都市の大きな会場・v32.0）
  lala: { venue: 'ららアリーナ東京ベイ（LaLa arena TOKYO-BAY）', pref: '千葉県', city: '船橋市', address: '千葉県船橋市浜町2-5-15', lat: 0, lng: 0, src: 'https://lalaarenatokyo-bay.com/event/', parking: '会場に駐車場・駐輪場はありません（会場の公式サイトより）', notice: '会場に駐車場・駐輪場はありません。公共交通機関で', toilet: '' },
  asue: { venue: 'Asueアリーナ大阪（大阪市中央体育館）', pref: '大阪府', city: '大阪市港区', address: '大阪府大阪市港区田中3-1-40', lat: 34.65949, lng: 135.44488, src: 'https://www.yahataya-park.jp/osaka_arena/schedule/index.html', parking: '', notice: '', toilet: '' },
} satisfies Record<string, V>;
export type E = { v: keyof typeof VENUES; slug: string; /** 同じ催しがもうあるかを見る言葉 */ like: string; name: string; what: string; from: string; to: string; time: string; genre?: 'sports' | 'music' | 'marche'; url?: string; parking?: string; notice?: string; pos?: [number, number] };
const EVENTS: E[] = [
  { v: 'vantelin', slug: 'rizin-vantelin-dome', like: 'RIZIN', name: '超RIZIN.6 大晦日（バンテリンドーム ナゴヤ）', what: '超RIZIN.6', genre: 'sports', from: '2026-12-31', to: '2026-12-31', time: '11:00開場・13:00開始', url: 'https://www.nagoya-dome.co.jp/newstopics/event/2026/12/26-2176.php',
    parking: '会場の駐車場は8:00から入れます。入れるのは20:00まで。公式は電車・バスをすすめています。最寄りの駅はナゴヤドーム前矢田駅。', notice: '駐車場に入れるのは 8:00〜20:00（公式は電車・バスをすすめています）' },
  { v: 'vantelin', slug: 'bruno-mars-vantelin-dome', like: 'Bruno Mars|ブルーノ', name: 'ブルーノ・マーズ バンテリンドーム公演', what: 'Bruno Mars – The Romantic Tour の名古屋公演', from: '2027-01-04', to: '2027-01-05', time: '両日とも 16:00開場・18:00開演', url: 'https://www.nagoya-dome.co.jp/newstopics/event/2026/12/26-2175.php',
    parking: '会場の駐車場は11:00から入れます。入れるのは19:00まで。最寄りの駅はナゴヤドーム前矢田駅。', notice: '駐車場に入れるのは 11:00〜19:00' },
  { v: 'vantelin', slug: 'number-i-vantelin-dome', like: 'Number_i', name: 'Number_i バンテリンドーム公演', what: 'Number_i LIVE TOUR No.III の名古屋公演', from: '2027-01-09', to: '2027-01-11', time: '1/9 15:00開場・17:00開演、1/10 10:30開場・12:30開演／17:00開場・19:00開演、1/11 15:00開場・17:00開演',
    parking: '会場の駐車場：1/9は11:00〜18:00、1/10は8:00〜20:00、1/11は12:00〜18:00の間に入れます（公式）。最寄りの駅はナゴヤドーム前矢田駅。', notice: '駐車場に入れるのは 1/9 11:00〜18:00、1/10 8:00〜20:00、1/11 12:00〜18:00' },
  { v: 'vantelin', slug: 'wannyan-dome', like: 'わんにゃんドーム', name: 'わんにゃんドーム2027', what: 'わんにゃんドーム2027', from: '2027-02-13', to: '2027-02-14', time: '両日とも 10:00〜17:00（最終入場16:30）' },
  { v: 'vantelin', slug: 'txt-vantelin-dome', like: 'TOMORROW X TOGETHER', name: 'TOMORROW X TOGETHER バンテリンドーム公演', what: 'TOMORROW X TOGETHER WORLD TOUR ＜ACT : TOMORROW＞ IN JAPAN の名古屋公演', from: '2027-02-20', to: '2027-02-21', time: '両日とも 15:00開場・17:00開演' },
  { v: 'vantelin', slug: 'equal-love-vantelin-dome', like: '＝LOVE|=LOVE', name: '＝LOVE バンテリンドーム公演', what: '＝LOVE の名古屋公演', from: '2027-02-24', to: '2027-02-25', time: '両日とも 16:00開場・18:00開演' },
  { v: 'karena', slug: 'fukuyama-k-arena', like: '福山', name: '福山雅治 冬の大感謝祭（Kアリーナ横浜）', what: '福山☆冬の大感謝祭 其の二十四', from: '2026-12-26', to: '2026-12-31', time: '12/26・27・29・31 各日 14:30開場・16:00開演（12/28は休演日・12/30は休演日）' },
  { v: 'karena', slug: 'hololive-k-arena', like: 'hololive', name: 'hololive RECORDS MUSIC STAGE（Kアリーナ横浜）', what: 'hololive RECORDS MUSIC STAGE', from: '2027-01-09', to: '2027-01-10', time: '両日とも 17:00開場・18:30開演' },
  { v: 'karena', slug: 'jeonghan-joshua-k-arena', like: 'JEONGHAN', name: 'JEONGHAN X JOSHUA Kアリーナ横浜公演', what: 'JEONGHAN X JOSHUA の横浜公演', from: '2027-01-13', to: '2027-01-14', time: '' },
  { v: 'karena', slug: 'super-beaver-k-arena', like: 'SUPER BEAVER', name: 'SUPER BEAVER Kアリーナ横浜公演', what: 'SUPER BEAVER の横浜公演', from: '2027-01-16', to: '2027-01-17', time: '' },
  { v: 'karena', slug: 'starish-k-arena', like: 'ST☆RISH', name: 'ST☆RISH Kアリーナ横浜公演', what: 'ST☆RISH の横浜公演', from: '2027-01-23', to: '2027-01-24', time: '' },
  { v: 'karena', slug: 'inaba-k-arena', like: '稲葉浩志', name: '稲葉浩志 Kアリーナ横浜公演', what: '稲葉浩志の横浜公演', from: '2027-01-28', to: '2027-01-31', time: '1/28・30・31（1/29は休演日）' },
  { v: 'karena', slug: 'kawaii-lab-k-arena', like: 'KAWAII LAB', name: 'KAWAII LAB.（Kアリーナ横浜）', what: 'KAWAII LAB. の横浜公演', from: '2027-02-13', to: '2027-02-14', time: '' },
  { v: 'karena', slug: 'mrs-green-apple-k-arena', like: 'Mrs. GREEN APPLE', name: 'Mrs. GREEN APPLE Kアリーナ横浜公演', what: 'Mrs. GREEN APPLE の横浜公演', from: '2027-02-20', to: '2027-03-17', time: '2/20・21・27・28、3/6・7・10・11・16・17。土日 16:30開場・18:00開演、平日 17:30開場・19:00開演' },
  { v: 'yokoari', slug: 'travis-japan-yokohama-arena', like: 'Travis Japan', name: 'Travis Japan 横浜アリーナ公演', what: 'Travis Japan の横浜公演', from: '2027-01-04', to: '2027-01-07', time: '' },
  { v: 'yokoari', slug: 'yokohama-hatachi', like: '二十歳の市民', name: '横浜市 二十歳の市民を祝うつどい（横浜アリーナ）', what: '横浜市の「二十歳の市民を祝うつどい」', from: '2027-01-11', to: '2027-01-11', time: '9:30開場／13:30開場の2回', genre: 'sports' },
  { v: 'yokoari', slug: 'milk-yokohama-arena', like: 'M!LK', name: 'M!LK 横浜アリーナ公演', what: 'M!LK の横浜公演', from: '2027-01-15', to: '2027-01-17', time: '' },
  { v: 'yokoari', slug: 'choeiyusai-yokohama-arena', like: '超英雄祭', name: '超英雄祭（横浜アリーナ）', what: '超英雄祭', from: '2027-01-20', to: '2027-01-21', time: '' },
  { v: 'yokoari', slug: 'misia-yokohama-arena', like: 'MISIA', name: 'MISIA 横浜アリーナ公演', what: 'MISIA の横浜公演', from: '2027-02-06', to: '2027-02-07', time: '' },
  { v: 'yokoari', slug: 'momoclo-yokohama-arena', like: 'ももいろクローバー|ももクロ', name: 'ももいろクローバーZ 横浜アリーナ公演', what: 'ももいろクローバーZ の横浜公演', from: '2027-02-13', to: '2027-02-14', time: '' },
  { v: 'yokoari', slug: 'glay-yokohama-arena', like: 'GLAY', name: 'GLAY 横浜アリーナ公演', what: 'GLAY の横浜公演', from: '2027-02-20', to: '2027-02-21', time: '' },
  { v: 'yokoari', slug: 'spitz-yokohama-arena', like: 'スピッツ|SPITZ', name: 'スピッツ 横浜アリーナ公演', what: 'スピッツの横浜公演', from: '2027-03-06', to: '2027-03-07', time: '' },
  { v: 'yokoari', slug: 'hana-yokohama-arena', like: '^HANA ', name: 'HANA 横浜アリーナ公演', what: 'HANA の横浜公演', from: '2027-03-20', to: '2027-03-21', time: '' },
  { v: 'osakajo', slug: 'alfee-osakajo-hall', like: 'ALFEE', name: 'THE ALFEE 大阪城ホール公演', what: 'THE ALFEE の大阪公演', from: '2026-12-29', to: '2026-12-29', time: '16:00開場・17:00開演' },
  { v: 'osakajo', slug: 'aiko-countdown-osakajo-hall', like: 'aiko', name: 'aiko 大晦日ライブ（大阪城ホール）', what: 'aiko の大晦日のライブ', from: '2026-12-31', to: '2026-12-31', time: '20:30開場・22:00開演' },
  { v: 'osakajo', slug: 'kansai-junior-osakajo-hall', like: '関西ジュニア', name: '関西ジュニア 大阪城ホール公演', what: '関西ジュニアの大阪公演', from: '2027-01-03', to: '2027-01-05', time: '1/3 17:30開演、1/4・5 12:30開演／17:00開演' },
  { v: 'osakajo', slug: 'live-sdd-osakajo-hall', like: 'LIVE SDD', name: 'LIVE SDD（大阪城ホール）', what: 'LIVE SDD', from: '2027-01-10', to: '2027-01-11', time: '両日とも 15:00開場・16:00開演' },
  { v: 'osakajo', slug: 'misia-osakajo-hall', like: 'MISIA', name: 'MISIA 大阪城ホール公演', what: 'MISIA の大阪公演', from: '2027-03-13', to: '2027-03-14', time: '' },
  { v: 'osakajo', slug: 'sakurazaka46-osakajo-hall', like: '櫻坂', name: '櫻坂46 大阪城ホール公演', what: '櫻坂46 の大阪公演', from: '2027-03-20', to: '2027-03-21', time: '' },
  { v: 'ajinomoto', slug: 'ketsumeishi-ajinomoto-stadium', like: 'ケツメイシ', name: 'ケツメイシ 味の素スタジアム公演', what: 'ケツメイシの味の素スタジアム公演', from: '2027-04-17', to: '2027-04-18', time: '' },
  { v: 'bigsight', slug: 'haru-comic-city', like: 'HARU COMIC|COMIC CITY', name: 'HARU COMIC CITY 東京（東京ビッグサイト）', what: '同人誌即売会 HARU COMIC CITY', from: '2027-03-21', to: '2027-03-21', time: '' },
  { v: 'paypay', slug: 'tomica-paypay-dome', like: 'トミカ博', name: 'トミカ博 in FUKUOKA（みずほPayPayドーム福岡）', what: 'トミカ博 in FUKUOKA', from: '2027-01-01', to: '2027-01-04', time: '1/1〜3 9:00〜17:00（最終入場16:30）、1/4 9:00〜15:00（最終入場14:30）', genre: 'sports' },
  { v: 'paypay', slug: 'number-i-paypay-dome', like: 'Number_i', name: 'Number_i みずほPayPayドーム公演', what: 'Number_i LIVE TOUR No.III の福岡公演', from: '2027-01-16', to: '2027-01-17', time: '両日とも 17:00開演' },
  { v: 'paypay', slug: 'bruno-mars-paypay-dome', like: 'Bruno Mars|ブルーノ', name: 'ブルーノ・マーズ みずほPayPayドーム公演', what: 'Bruno Mars – The Romantic Tour の福岡公演', from: '2027-01-23', to: '2027-01-24', time: '1/23 15:00開場・17:00開演、1/24 14:30開場・16:30開演' },
  { v: 'paypay', slug: 'fukuoka-music-fes', like: 'FUKUOKA MUSIC FES|福フェス', name: 'FUKUOKA MUSIC FES.（みずほPayPayドーム福岡）', what: 'FUKUOKA MUSIC FES.2027', from: '2027-01-30', to: '2027-01-31', time: '両日とも 9:00開場・10:20開演・20:20終演予定' },
  { v: 'paypay', slug: 'enhypen-paypay-dome', like: 'ENHYPEN', name: 'ENHYPEN みずほPayPayドーム公演', what: 'ENHYPEN の福岡公演', from: '2027-02-06', to: '2027-02-07', time: '2/6 15:00開場・17:00開演、2/7 14:00開場・16:00開演' },
  { v: 'paypay', slug: 'befirst-paypay-dome', like: 'BE:FIRST', name: 'BE:FIRST みずほPayPayドーム公演', what: 'BE:FIRST の福岡公演', from: '2027-02-13', to: '2027-02-14', time: '両日とも 15:00開場・17:00開演' },
  { v: 'paypay', slug: 'sixtones-paypay-dome', like: 'SixTONES', name: 'SixTONES みずほPayPayドーム公演', what: 'SixTONES の福岡公演', from: '2027-02-20', to: '2027-02-21', time: '2/20 18:00開演、2/21 17:00開演' },
  { v: 'paypay', slug: 'anisama-fukuoka', like: 'ANISAMA|アニサマ', name: 'ANISAMA FUKUOKA（みずほPayPayドーム福岡）', what: 'アニソンのライブ ANISAMA FUKUOKA 2027', from: '2027-03-13', to: '2027-03-14', time: '' },
  { v: 'paypay', slug: 'mrchildren-paypay-dome', like: 'Mr.Children|ミスチル', name: 'Mr.Children みずほPayPayドーム公演', what: 'Mr.Children の福岡公演', from: '2027-04-24', to: '2027-04-25', time: '4/24 15:00開場・17:00開演、4/25 14:00開場・16:00開演' },
  { v: 'ariake', slug: 'larc-en-ciel-ariake-arena', like: 'L.Arc|ラルク', name: 'L’Arc〜en〜Ciel 有明アリーナ公演', what: 'L’Arc〜en〜Ciel の東京公演', from: '2026-12-26', to: '2026-12-27', time: '12/26 16:00開場・17:00開演、12/27 15:00開場・16:00開演', url: 'https://ariake-arena.tokyo/event/' },
  { v: 'ariake', slug: 'starz-ariake-arena', like: 'STARZ', name: 'STARZ 2026（有明アリーナ）', what: 'STARZ 2026', from: '2026-12-29', to: '2026-12-29', time: '13:00開場・14:00開演', url: 'https://ariake-arena.tokyo/event/' },
  { v: 'ariake', slug: 'momoiro-utagassen-ariake-arena', like: 'ももいろ歌合戦', name: '第10回 ももいろ歌合戦（有明アリーナ）', what: '大晦日の第10回 ももいろ歌合戦', from: '2026-12-31', to: '2026-12-31', time: '11:30開場・13:00開演・20:30終演予定', url: 'https://ariake-arena.tokyo/event/' },
  { v: 'ariake', slug: 'ado-ariake-arena', like: '^Ado', name: 'Ado 有明アリーナ公演', what: 'Ado の東京公演', from: '2027-01-10', to: '2027-01-11', time: '1/10 15:30開場・17:00開演、1/11 14:30開場・16:00開演', url: 'https://ariake-arena.tokyo/event/next/' },
  { v: 'ariake', slug: 'nogizaka-star-tanjo-ariake-arena', like: '乃木坂スター誕生', name: '乃木坂スター誕生！LIVE（有明アリーナ）', what: '乃木坂スター誕生！LIVE', from: '2027-01-16', to: '2027-01-17', time: '1/16 16:30開場・18:00開演、1/17 10:30開場・12:00開演／16:30開場・18:00開演', url: 'https://ariake-arena.tokyo/event/next/' },
  { v: 'ariake', slug: 'touken-ranbusai-ariake-arena', like: '真剣乱舞祭', name: '真剣乱舞祭2026 東京公演（ミュージカル『刀剣乱舞』・有明アリーナ）', what: 'ミュージカル『刀剣乱舞』～真剣乱舞祭2026～ の東京公演', from: '2027-01-28', to: '2027-01-31', time: '1/28・29 17:30開場・18:30開演、1/30・31 12:00開場・13:00開演／17:30開場・18:30開演', url: 'https://ariake-arena.tokyo/event/next/' },
  { v: 'ariake', slug: 'urashimasakatasen-ariake-arena', like: '浦島坂田船', name: '浦島坂田船 有明アリーナ公演', what: '浦島坂田船 の東京公演', from: '2027-02-06', to: '2027-02-07', time: '2/6 16:00開場・17:00開演、2/7 14:00開場・15:00開演', url: 'https://ariake-arena.tokyo/event/two/' },
  { v: 'ariake', slug: 'ini-ariake-arena', like: '^INI ', name: 'INI ファンミーティング（有明アリーナ）', what: 'INI の5周年ファンミーティング', from: '2027-02-10', to: '2027-02-10', time: '18:00開場・19:00開演', url: 'https://ariake-arena.tokyo/event/two/' },
  { v: 'ariake', slug: 'ayafubumi-ariake-arena', like: 'AyaFubuMi|あやふぶみ', name: 'AyaFubuMi 1st Live（有明アリーナ）', what: 'AyaFubuMi 1st Live「百花繚乱あやふぶみ」', from: '2027-02-13', to: '2027-02-14', time: '両日とも 16:30開場・18:00開演', url: 'https://ariake-arena.tokyo/event/two/' },
  { v: 'ariake', slug: 'liella-ariake-arena', like: 'Liella', name: 'ラブライブ！スーパースター!! Liella! 有明アリーナ公演', what: 'ラブライブ！スーパースター!! Liella! 8th LoveLive! Tour の東京公演', from: '2027-03-06', to: '2027-03-07', time: '3/6 16:30開場・17:30開演、3/7 16:00開場・17:00開演', url: 'https://ariake-arena.tokyo/event/three/' },
  { v: 'ariake', slug: 'zerobaseone-ariake-arena', like: 'ZEROBASEONE', name: 'ZEROBASEONE 有明アリーナ公演', what: 'ZEROBASEONE の東京公演', from: '2027-03-12', to: '2027-03-14', time: '3/12 18:00開場・19:00開演、3/13 17:00開場・18:00開演、3/14 15:00開場・16:00開演', url: 'https://ariake-arena.tokyo/event/three/' },
  { v: 'ariake', slug: 'creepy-nuts-ariake-arena', like: 'Creepy Nuts', name: 'Creepy Nuts 有明アリーナ公演', what: 'Creepy Nuts の東京公演', from: '2027-03-16', to: '2027-03-17', time: '両日とも 18:00開場・19:00開演', url: 'https://ariake-arena.tokyo/event/three/' },
  { v: 'ariake', slug: 'toto-ariake-arena', like: '^TOTO ', name: 'TOTO 有明アリーナ公演', what: 'TOTO の東京公演', from: '2027-03-23', to: '2027-03-24', time: '両日とも 18:00開場・19:00開演', url: 'https://ariake-arena.tokyo/event/three/' },
  { v: 'port1', slug: 'yamashita-tomohisa-port-messe', like: '山下智久|TOMOHISA YAMASHITA', name: '山下智久 ポートメッセなごや公演', what: '山下智久 TOUR 2026 DREAMING の名古屋公演', from: '2026-12-26', to: '2026-12-27', time: '' },
  { v: 'port1', slug: 'inaba-port-messe', like: '稲葉浩志|INABA', name: '稲葉浩志 ポートメッセなごや公演', what: '稲葉浩志 LIVE 2026-2027～enV～ の名古屋公演', from: '2027-01-16', to: '2027-01-17', time: '' },
  { v: 'port23', slug: 'creators-market-nagoya', like: 'クリエーターズマーケット', name: 'クリエーターズマーケット（ポートメッセなごや）', what: 'ものづくりの展示・販売 クリエーターズマーケット vol.55', from: '2027-01-16', to: '2027-01-17', time: '' },
  { v: 'port23', slug: 'nagoya-camping-car-fair', like: 'キャンピングカーフェア', name: '名古屋キャンピングカーフェア2027 SPRING（ポートメッセなごや）', what: '名古屋キャンピングカーフェア2027 SPRING（会場は第3展示館）', from: '2027-02-20', to: '2027-02-21', time: '', genre: 'sports' },
  { v: 'marinemesse', slug: 'uverworld-marine-messe', like: 'UVERworld', name: 'UVERworld マリンメッセ福岡公演', what: 'UVERworld LIVE TOUR 2026 の福岡公演', from: '2026-12-30', to: '2026-12-31', time: '12/30 17:00開演、12/31 16:00開演（カウントダウンライブではありません）' },
  { v: 'marinemesse', slug: 'touken-ranbusai-marine-messe', like: '真剣乱舞祭', name: '真剣乱舞祭2026 福岡公演（ミュージカル『刀剣乱舞』・マリンメッセ福岡）', what: 'ミュージカル『刀剣乱舞』～真剣乱舞祭2026～ の福岡公演', from: '2027-01-22', to: '2027-01-24', time: '1/22 18:00開演、1/23 13:00開演／18:00開演、1/24 13:00開演' },
  { v: 'marinemesse', slug: 'misia-marine-messe', like: 'MISIA', name: 'MISIA マリンメッセ福岡公演', what: 'MISIA の福岡公演', from: '2027-01-30', to: '2027-01-31', time: '1/30 17:00開演、1/31 16:00開演' },
  { v: 'budokan', slug: 'yellow-monkey-budokan', like: 'YELLOW MONKEY|イエローモンキー', name: 'THE YELLOW MONKEY 日本武道館公演', what: 'THE YELLOW MONKEY の日本武道館公演', from: '2026-12-28', to: '2026-12-28', time: '17:30開場・18:30開演' },
  { v: 'budokan', slug: 'buck-tick-budokan', like: 'BUCK.TICK', name: 'BUCK∞TICK 日本武道館公演', what: 'BUCK∞TICK の日本武道館公演', from: '2026-12-29', to: '2026-12-29', time: '17:30開場・18:30開演' },
  { v: 'budokan', slug: 'hotei-budokan', like: '布袋', name: '布袋寅泰 日本武道館公演', what: '布袋寅泰 の日本武道館公演', from: '2026-12-30', to: '2026-12-31', time: '12/30 17:00開場・18:00開演、12/31 15:00開場・16:00開演' },
  { v: 'budokan', slug: 'tm-revolution-budokan', like: 'T.M.Revolution|西川貴教', name: 'T.M.Revolution 日本武道館公演', what: 'T.M.Revolution の日本武道館公演', from: '2027-01-01', to: '2027-01-01', time: '16:00開場・17:00開演' },
  { v: 'budokan', slug: 'seikima2-budokan', like: '聖飢魔', name: '聖飢魔II 日本武道館公演', what: '聖飢魔II の日本武道館公演', from: '2027-01-09', to: '2027-01-10', time: '1/9 17:00開場・18:00開演、1/10 16:00開場・17:00開演' },
  { v: 'budokan', slug: 'hinatazaka46-budokan', like: '日向坂', name: '日向坂46 日本武道館公演', what: '日向坂46 の日本武道館公演', from: '2027-01-16', to: '2027-01-17', time: '両日とも 14:30開場・16:00開演' },
  { v: 'budokan', slug: 'lovelive-budokan', like: 'ラブライブ', name: 'ラブライブ！ 日本武道館公演', what: 'ラブライブ！ の日本武道館公演', from: '2027-01-22', to: '2027-01-24', time: '1/22・23 16:00開場・17:00開演、1/24 14:30開場・15:30開演' },
  { v: 'budokan', slug: 'aiko-budokan', like: 'aiko', name: 'aiko 日本武道館公演', what: 'aiko の日本武道館公演', from: '2027-01-29', to: '2027-01-30', time: '1/29 17:30開場・18:30開演、1/30 16:30開場・17:30開演' },
  { v: 'budokan', slug: 'skapara-budokan', like: 'スカパラ', name: '東京スカパラダイスオーケストラ 日本武道館公演', what: '東京スカパラダイスオーケストラ の日本武道館公演', from: '2027-02-11', to: '2027-02-12', time: '両日とも 17:00開場・18:00開演' },
  { v: 'budokan', slug: 'megadeth-budokan', like: 'メガデス|MEGADETH', name: 'メガデス 日本武道館公演', what: 'メガデス の日本武道館公演', from: '2027-02-24', to: '2027-02-25', time: '両日とも 18:00開場・19:00開演' },
  { v: 'toyota', slug: 'new-horizon-fest-toyota-arena', like: 'NEW HORIZON FEST', name: 'NEW HORIZON FEST 2026（TOYOTA ARENA TOKYO）', what: '音楽フェス NEW HORIZON FEST 2026', from: '2026-12-28', to: '2026-12-28', time: '9:30開場・11:00開演' },
  { v: 'toyota', slug: 'lisa-toyota-arena', like: '^LiSA ', name: 'LiSA TOYOTA ARENA TOKYO公演', what: 'LiSA の東京公演', from: '2027-01-09', to: '2027-01-10', time: '1/9 16:00開場・17:00開演、1/10 15:00開場・16:00開演', url: 'https://www.toyota-arena-tokyo.jp/events/?year=2027&month=01' },
  { v: 'toyota', slug: 'prime-video-boxing-toyota-arena', like: 'PRIME VIDEO BOXING', name: 'PRIME VIDEO BOXING（TOYOTA ARENA TOKYO）', what: 'ボクシング PRIME VIDEO BOXING 17', from: '2027-01-11', to: '2027-01-11', time: '15:00開場・第1試合 16:00開始予定', genre: 'sports', url: 'https://www.toyota-arena-tokyo.jp/events/?year=2027&month=01' },
  { v: 'toyota', slug: 'roselia-toyota-arena', like: 'Roselia', name: 'Roselia TOYOTA ARENA TOKYO公演', what: 'Roselia の10周年ライブツアーの東京公演', from: '2027-01-30', to: '2027-01-30', time: '16:30開場・18:00開演（予定）', url: 'https://www.toyota-arena-tokyo.jp/events/?year=2027&month=01' },
  { v: 'toyota', slug: 'hakuho-cup-toyota-arena', like: '白鵬杯', name: '第17回 世界相撲大会 白鵬杯（TOYOTA ARENA TOKYO）', what: '第17回 世界相撲大会 白鵬杯', from: '2027-02-13', to: '2027-02-14', time: '', genre: 'sports', url: 'https://www.toyota-arena-tokyo.jp/events/?year=2027&month=02' },
  { v: 'toyota', slug: 'lisani-toyota-arena', like: 'LISANI|リスアニ', name: 'LISANI！ TOKYO 2027（TOYOTA ARENA TOKYO）', what: 'アニソンのライブ LISANI！TOKYO 2027', from: '2027-02-20', to: '2027-02-21', time: '両日とも 15:00開場・16:00開演', url: 'https://www.toyota-arena-tokyo.jp/events/?year=2027&month=02' },
  // 2026-12-27 に確認（会場と主催者の公式サイト）
  { v: 'koshien', slug: 'senbatsu-koshien-2027', like: '選抜高(校|等学校)野球|センバツ', name: '第99回選抜高校野球大会（春の甲子園）', what: '春の選抜高校野球', from: '2027-03-19', to: '2027-03-31', time: '日程は雨で延びることがあります。準々決勝・準決勝の次の日は休養日', genre: 'sports', url: 'https://www.jhbf.or.jp/senbatsu/2027/' },
  { v: 'hamasta', slug: 'hamasta-dog-park', like: 'ハマスタドッグパーク', name: 'ハマスタドッグパーク', what: 'グラウンドを愛犬と楽しめる催し', from: '2027-01-23', to: '2027-01-24', time: '10:00〜16:00（荒天中止）', genre: 'marche', url: 'https://www.yokohama-stadium.co.jp/news/853/', notice: '駐車場・駐輪場はありません（近くのコインパーキングへ・公式）' },
  { v: 'ssa', slug: 'gmo-sonic-2027', like: 'GMO SONIC', name: 'GMO SONIC 2027', what: '音楽フェス GMO SONIC', from: '2027-04-03', to: '2027-04-04', time: '', url: 'https://sonic.gmo/' },
  { v: 'ssa', slug: 'charlie-puth-saitama', like: 'Charlie Puth|チャーリー・プース', name: 'チャーリー・プース GMOアリーナさいたま公演', what: 'チャーリー・プースの来日公演', from: '2027-04-17', to: '2027-04-17', time: '', url: 'https://arena.gmo/schedule/2027/04/' },
  { v: 'ssa', slug: 'sakurazaka46-saitama', like: '櫻坂46', name: '櫻坂46 GMOアリーナさいたま公演', what: '櫻坂46のアリーナツアー', from: '2027-04-21', to: '2027-04-22', time: '', url: 'https://arena.gmo/schedule/2027/04/' },
  { v: 'ssa', slug: 'babymonster-saitama', like: 'BABYMONSTER', name: 'BABYMONSTER GMOアリーナさいたま公演', what: 'BABYMONSTER の日本公演', from: '2027-04-24', to: '2027-04-25', time: '両日とも 16:00開場・18:00開演', url: 'https://yg-babymonster-official.jp/live/2027_worldtour_in_japan/' },
  { v: 'ssa', slug: 'viva-la-rock-2027', like: 'VIVA LA ROCK|ビバラ', name: 'VIVA LA ROCK 2027', what: '音楽フェス VIVA LA ROCK', from: '2027-05-02', to: '2027-05-05', time: '', url: 'https://vivalarock.jp/2027/' },
  { v: 'ssa', slug: 'creepy-nuts-saitama', like: 'Creepy Nuts', name: 'Creepy Nuts GMOアリーナさいたま公演', what: 'Creepy Nuts の埼玉公演', from: '2027-05-29', to: '2027-05-30', time: '', url: 'https://creepynuts.com/onemantour2027/' },
  // 2026-12-28 に確認（会場・協会の公式サイト。運営者の依頼「ほかの施設は？直近イベントあればだす」）
  { v: 'pia', slug: 'porno-graffitti-pia-arena', like: 'ポルノグラフィティ|ロマンスポルノ', name: 'ポルノグラフィティ 年越しライブ（ぴあアリーナMM）', what: 'ポルノグラフィティ「みなとみらいロマンスポルノ’26 〜鳥〜」', from: '2026-12-30', to: '2026-12-31', time: '12/30 16:00開場・17:00開演、12/31 21:00開場・22:30開演', url: 'https://pia-arena-mm.jp/event/7256.html' },
  { v: 'pia', slug: 'hanyu-yuzuru-pia-arena', like: '羽生結弦|ICE STORY', name: '羽生結弦 ICE STORY 4th WHITE BOX（ぴあアリーナMM）', what: '羽生結弦さんのアイスショー ICE STORY 4th WHITE BOX', genre: 'sports', from: '2027-01-09', to: '2027-01-13', time: '1/9 15:30開場・17:00開演、1/11・13 14:30開場・16:00開演（1/10・12は公演なし）', url: 'https://pia-arena-mm.jp/event/7422.html' },
  { v: 'pia', slug: 'kitani-tatsuya-pia-arena', like: 'キタニタツヤ', name: 'キタニタツヤ ぴあアリーナMM公演', what: 'キタニタツヤ のアリーナツアーの横浜公演', from: '2027-01-16', to: '2027-01-17', time: '1/16 17:00開場・18:00開演、1/17 16:00開場・17:00開演', url: 'https://pia-arena-mm.jp/event/7056.html' },
  { v: 'pia', slug: 'nanajigen-seitokai-pia-arena', like: '七次元生徒会', name: '劇場版 七次元生徒会！（ぴあアリーナMM）', what: '劇場版 七次元生徒会！ ～ずっと一緒大作戦！～', from: '2027-01-23', to: '2027-01-23', time: '17:00開場・18:00開演', url: 'https://pia-arena-mm.jp/event/7266.html' },
  { v: 'pia', slug: 'voltaction-pia-arena', like: 'VOLTACTION', name: 'VOLTACTION ぴあアリーナMM公演', what: 'VOLTACTION の2ndライブ「EVOLVE」', from: '2027-01-24', to: '2027-01-24', time: '16:30開場・18:00開演', url: 'https://pia-arena-mm.jp/event/7085.html' },
  { v: 'pia', slug: 'colorful-peach-pia-arena', like: 'カラフルピーチ|からぴち', name: 'カラフルピーチ ぴあアリーナMM公演', what: 'カラフルピーチ のアリーナツアーの追加公演', from: '2027-01-30', to: '2027-01-31', time: '1/30 14:30開場・16:00開演、1/31 12:30開場・14:00開演', url: 'https://pia-arena-mm.jp/event/7381.html' },
  { v: 'pia', slug: 'aimyon-pia-arena', like: 'あいみょん', name: 'あいみょん ぴあアリーナMM公演', what: 'あいみょん のツアーの横浜公演', from: '2027-02-06', to: '2027-02-07', time: '2/6 17:00開場・18:00開演、2/7 16:00開場・17:00開演', url: 'https://pia-arena-mm.jp/event/7087.html' },
  { v: 'pia', slug: 'hiraidai-pia-arena', like: '平井 ?大|HIRAIDAI', name: '平井大 HOMECOMING 2027（ぴあアリーナMM）', what: '平井大 HOMECOMING 2027 の横浜公演', from: '2027-02-10', to: '2027-02-11', time: '2/10 17:00開場・18:00開演、2/11 15:00開場・16:00開演', url: 'https://pia-arena-mm.jp/event/7125.html' },
  { v: 'pia', slug: 'super-junior-de-pia-arena', like: 'SUPER JUNIOR', name: 'SUPER JUNIOR-D&E ぴあアリーナMM公演', what: 'SUPER JUNIOR-D&E の日本ツアーの横浜公演', from: '2027-02-19', to: '2027-02-20', time: '2/19 17:30開場・18:30開演、2/20 14:30開場・15:30開演', url: 'https://pia-arena-mm.jp/event/7459.html' },
  { v: 'pia', slug: 'momoclo-pia-arena', like: 'ももいろクローバー', name: 'ももいろクローバーZ ぴあアリーナMM公演', what: 'ももいろクローバーZ のアリーナツアーの横浜公演', from: '2027-03-20', to: '2027-03-21', time: '3/20 16:30開場・17:30開演、3/21 15:30開場・16:30開演', url: 'https://pia-arena-mm.jp/event/7437.html' },
  { v: 'glion', slug: 'andteam-glion-arena', like: '＆TEAM|&TEAM', name: '＆TEAM GLION ARENA KOBE公演', what: '＆TEAM のツアーの神戸公演', from: '2027-02-03', to: '2027-02-04', time: '2/3 17:00開場・18:00開演、2/4 16:30開場・17:30開演', url: 'https://www.totteikobe.jp/event/article/30312' },
  { v: 'glion', slug: 'ateez-glion-arena', like: 'ATEEZ', name: 'ATEEZ GLION ARENA KOBE公演', what: 'ATEEZ のワールドツアーの神戸公演', from: '2027-02-13', to: '2027-02-14', time: '2/13 16:30開場・17:30開演、2/14 14:30開場・15:30開演', url: 'https://www.totteikobe.jp/event/article/33177' },
  { v: 'glion', slug: 'misia-glion-arena', like: 'MISIA', name: 'MISIA GLION ARENA KOBE公演', what: 'MISIA BIG BAND ORCHESTRA 2027 の神戸公演', from: '2027-02-20', to: '2027-02-21', time: '', url: 'https://www.totteikobe.jp/event/article/28162' },
  { v: 'glion', slug: 'miyamoto-hiroji-glion-arena', like: '宮本浩次', name: '宮本浩次 GLION ARENA KOBE公演', what: '宮本浩次 のツアーの神戸公演', from: '2027-02-27', to: '2027-02-28', time: '2/27 16:30開場・17:30開演、2/28 16:00開場・17:00開演', url: 'https://www.totteikobe.jp/event/article/27656' },
  { v: 'glion', slug: 'nct-wish-glion-arena', like: 'NCT WISH', name: 'NCT WISH GLION ARENA KOBE公演', what: 'NCT WISH の日本ツアーの神戸公演', from: '2027-03-05', to: '2027-03-07', time: '', url: 'https://www.totteikobe.jp/event/article/32413' },
  { v: 'igarena', slug: 'hiraidai-ig-arena', like: '平井 ?大|HIRAIDAI', name: '平井大 HOMECOMING 2027（IGアリーナ）', what: '平井大 HOMECOMING 2027 の名古屋公演', from: '2027-01-09', to: '2027-01-10', time: '1/9 15:00開場・16:00開演、1/10 14:00開場・15:00開演', url: 'https://www.ig-arena.jp/events/2015/' },
  { v: 'igarena', slug: 'b-league-allstar-2027', like: 'オールスター|ALL-STAR', name: 'Bリーグ オールスターゲーム2027（IGアリーナ）', what: 'B.LEAGUE ALL-STAR GAME WEEKEND 2027', genre: 'sports', from: '2027-01-15', to: '2027-01-17', time: '', url: 'https://www.ig-arena.jp/events/2032/' },
  { v: 'igarena', slug: 'utapri-ig-arena', like: 'うたの☆プリンスさま|うたプリ', name: 'うたの☆プリンスさまっ♪ IGアリーナ公演', what: 'うたの☆プリンスさまっ♪ の15周年ライブ', from: '2027-01-30', to: '2027-01-31', time: '', url: 'https://www.ig-arena.jp/events/2031/' },
  { v: 'igarena', slug: 'andteam-ig-arena', like: '＆TEAM|&TEAM', name: '＆TEAM IGアリーナ公演', what: '＆TEAM のツアーの名古屋公演', from: '2027-02-06', to: '2027-02-07', time: '2/6 17:00開場・18:00開演、2/7 15:00開場・16:00開演', url: 'https://www.ig-arena.jp/events/2036/' },
  { v: 'igarena', slug: 'kawaii-lab-ig-arena', like: 'KAWAII LAB', name: 'KAWAII LAB. IGアリーナ公演', what: 'KAWAII LAB. の5周年ツアーの名古屋公演', from: '2027-02-20', to: '2027-02-21', time: '2/20 15:00開場・17:00開演、2/21 14:00開場・16:00開演', url: 'https://www.ig-arena.jp/events/2044/' },
  { v: 'kokugikan', slug: 'ozumo-hatsubasho-2027', like: '大相撲|初場所|一月場所', name: '大相撲 初場所2027（両国国技館）', what: '大相撲の一月場所（初場所）', genre: 'sports', from: '2027-01-10', to: '2027-01-24', time: '8:45開場（1/22・23は10:30、千秋楽1/24は10:00）' },
  { v: 'hanazono', slug: 'hanazono-high-school-rugby-106', like: '高校ラグビー|高等学校ラグビー', name: '第106回 全国高校ラグビー大会（花園）', what: '第106回 全国高等学校ラグビーフットボール大会', genre: 'sports', from: '2026-12-27', to: '2027-01-07', time: '試合は12/27・28・30、1/1・3・5・7。1/1・3 は10:30から、準決勝1/5 は12:45から、決勝1/7 は14:00から' },
  // 2026-12-28 に会場の公式サイトの予定表で確認（運営者の依頼「カウントダウンのやつとかだしたい」）
  { v: 'tdome', slug: 'hey-say-jump-tokyo-dome', like: 'Hey! ?Say! ?JUMP', name: 'Hey! Say! JUMP 東京ドーム公演', what: 'Hey! Say! JUMP DOME TOUR 2026-2027 Juliet の東京公演', from: '2026-12-29', to: '2027-01-01', time: '12/29・30・1/1 とも 17:00開演（12/31は休演日）' },
  { v: 'tdome', slug: 'starto-countdown-tokyo-dome', like: 'COUNTDOWN CONCERT|カウコン|STARTO', name: 'STARTO カウントダウンコンサート（東京ドーム）', what: 'COUNTDOWN CONCERT 2026-2027 STARTO to WORLD（カウコン）', from: '2026-12-31', to: '2026-12-31', time: '21:45開演', notice: '東京ドーム駐車場は23:00まで（24時間なのはラクーア駐車場・年末の営業は公式で確認を）' },
  // ベルーナドーム（2027-01-01・日付は会場の予定表、時刻は主催者の公式。会場の予定表に音楽中心はまだ無いので主催者の発表から）
  { v: 'belluna', slug: 'bruno-mars-belluna-dome', like: 'Bruno Mars|ブルーノ', name: 'ブルーノ・マーズ ベルーナドーム公演', what: 'Bruno Mars – The Romantic Tour の埼玉公演', from: '2027-01-15', to: '2027-01-16', time: '1/15 15:30開場・17:30開演、1/16 15:00開場・17:00開演', url: 'https://www.livenationhip.co.jp/all-events/bruno-mars-tickets-ae147754' },
  { v: 'belluna', slug: 'befirst-belluna-dome', like: 'BE:FIRST', name: 'BE:FIRST ベルーナドーム公演', what: 'BE:FIRST 5th Anniversary DOME TOUR 2027 の埼玉公演', from: '2027-03-06', to: '2027-03-07', time: '両日とも 14:30開場・17:00開演', url: 'https://befirst.tokyo/tour/dometour2027/' },
  { v: 'belluna', slug: 'show-ongakuchushin-belluna-dome', like: '音楽中心', name: 'SHOW! 音楽中心 in JAPAN ベルーナドーム公演', what: 'K-POPフェス「2027 SHOW! 音楽中心 in JAPAN」', from: '2027-03-13', to: '2027-03-14', time: '両日とも 15:30開場・17:30開演', url: 'https://prtimes.com/main/html/rd/p/000000020.000117603.html' },
];

/** ブルーノ・マーズの全会場：グッズ販売の時間（主催者の公式・2026-12-31 発表・v32.5）。自動の読み取り・手の入力がもうあるものは変えない */
export async function brunoGoods(q: Q) {
  const T: [string, string, string][] = [['バンテリンドーム', '2027-01-04', '両日 12:30〜'], ['プレミストドーム|札幌ドーム', '2027-01-10', '両日 10:30〜13:00（先行）、開場後も'], ['ベルーナドーム', '2027-01-15', '1/15 12:00〜、1/16 11:30〜'],
    ['京セラドーム', '2027-01-19', '1/19 12:00〜、1/20 13:00〜'], ['PayPayドーム', '2027-01-23', '両日 12:00〜'], ['東京ドーム', '2027-01-27', '両日 12:00〜']];
  for (const [v, d, note] of T) await q("UPDATE events SET goods_note = $3, goods_src = CASE WHEN goods_src = '' THEN $4 ELSE goods_src END, updated_at = $5 WHERE name ~ 'ブルーノ・マーズ' AND venue_name ~ $1 AND start_date = $2 AND goods_note = '' AND goods_manual = 0",
    [v, d, note, 'https://www.livenationhip.co.jp/all-events/bruno-mars-tickets-ae147754', Date.now()]);
}

export async function addArenas2027(q: Q, only?: (keyof typeof VENUES)[]) {
  const genres = new Map((await q<{ id: number; slug: string }>("SELECT id, slug FROM genres WHERE slug IN ('music', 'sports', 'marche')")).map((g) => [g.slug, g.id]));
  if (genres.size < 3) return; // まだ何も入っていない新しいデータベース
  for (const e of EVENTS) {
    if (only && !only.includes(e.v)) continue;
    const v: V = VENUES[e.v];
    // 自動収集ですでに公開していれば作らない（同じ催しのページを2つにしない）
    const [same] = await q('SELECT id FROM events WHERE prefecture = $4 AND name ~* $1 AND start_date <= $3 AND end_date >= $2 AND is_sample = 0 AND published = 1', [e.like, e.from, e.to, v.pref]);
    if (same) continue;
    await insertArenaEvent(q, e);
  }
}

/** 1件のページを作る（作れたら true）。公式カレンダーからの自動の追加（lib/collect/liveCalendar.ts）でも使う */
export async function insertArenaEvent(q: Q, e: E): Promise<boolean> {
  const now = Date.now(), v: V = VENUES[e.v], { enableSimpleMode } = await import('./simple');
  const [g] = await q<{ id: number }>('SELECT id FROM genres WHERE slug = $1', [e.genre ?? 'music']);
  if (!g) return false;
  const summary = `${e.what}（${v.venue}）の、${e.v === 'hanazono' ? 'トイレと、まわりの駐車場の状況' : `グッズの列・売り切れ${v.toilet ? '・館内のトイレ' : ''}`}のページです。`, notice = e.notice ?? v.notice;
  const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer, official_url, source_url, source_checked_at,
      parking_info, shuttle_info, traffic_info, toilet_info, crowd_info, ticket_info, notice, notice_src, notice_at, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'',$12,$13,'2026-12-27',$14,'','',$15,'','',$16,$17,$18,$19,$20,'manual',$21,0,1,1,0,$21,$21)
    ON CONFLICT (slug) DO NOTHING RETURNING id`, [e.slug, e.name, g.id, v.pref, v.city, v.venue, v.address, e.from, e.to, e.time, summary, e.url ?? v.src, e.url ?? v.src, e.parking ?? v.parking, v.toilet,
    notice, notice ? (e.notice ? e.url ?? v.src : v.src) : '', now, e.pos?.[0] ?? v.lat, e.pos?.[1] ?? v.lng, now]);
  if (row) await enableSimpleMode(q, row.id); // 地図・館内のトイレは定期実行が入れる（0円）
  return !!row;
}
