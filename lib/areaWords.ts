/**
 * 開催エリアの言葉（運営者の依頼 2026-12：「大曲 駐車場」「大曲 臨時駐車場」のように、イベント名ではなく
 * 地名＋駐車場で調べる人にも当たるように）。載っているデータ（イベント名・市区町村・近くの駅）だけから作り、推測はしない。
 */

// 名前の頭の地名のあとに続く、行事の種類の言葉
const EVENT_WORD = /^(?:の|・|\s)?(?:花火|大華火|華火|はなび|大花火|まつり|祭|フェス|イルミ|ライトアップ|マラソン|カウントダウン|初詣|クリスマス|マーケット|灯籠|竿燈|ねぶた|ねぷた|七夕|雪まつり|桜|さくら|紅葉|もみじ|盆踊り|踊り|音頭|港まつり|みなと|納涼|夏まつり|秋まつり|冬まつり|ナイト|大会|フェスティバル|ウィンター|ジャズ|音楽|熱気球|凧|夜祭|大祭|例大祭|節分|豆まき|七五三)/;
// 地名ではない頭の言葉
const NOT_PLACE = /^(全国|日本|国際|世界|湾岸|中央|市民|県民|町民|村民|区民|夏|秋|冬|春|新春|年末|大|夜|光|星|海|山|川|湖|花|水|火|雪|冬の|みんな|ふるさと|伝統|第)$/;

/** イベント名の頭の地名（「大曲の花火」→大曲・「隅田川花火大会」→隅田川・「長岡まつり大花火大会」→長岡） */
export function nameArea(name: string): string {
  const a = headArea(name);
  if (a) return a;
  // 「第98回全国花火競技大会「大曲の花火」」のように、かっこの中に呼び名があるもの
  const q = name.match(/[「『]([^」』]+)[」』]/);
  return q ? headArea(q[1]) : '';
}
function headArea(name: string): string {
  const n = name.replace(/^\s*(第\s*\d+\s*回|20\d\d年?|令和\d+年度?)\s*/g, '').replace(/^[「『【（(][^」』】）)]*[」』】）)]\s*/, '').trim();
  for (let len = 2; len <= Math.min(6, n.length); len++) {
    const head = n.slice(0, len);
    if (!/^[\p{Script=Han}々ヶ]+$/u.test(head)) break;
    if (EVENT_WORD.test(n.slice(len)) && !NOT_PLACE.test(head) && !/^(全国|日本|国際|世界)/.test(head) && !/花火|華火|祭|大会|競技|記念/.test(head)) return head;
  }
  return '';
}

/** 市区町村の呼び名（「大仙市」→大仙・「横浜市中区」→横浜・「江東区」→江東） */
export function cityShort(city: string): string {
  const c = city.trim();
  const m = c.match(/^(.+?[市])/) ?? c.match(/^(.+?)[町村区]$/);
  const s = (m ? m[1] : c).replace(/[市町村区]$/, '');
  return s.length >= 2 ? s : '';
}

/** 近くの駅の名前（地図データの駅のトイレから・会場に近い順）。「大曲駅」「大曲（JR）」→大曲 */
export function stationArea(spots: { name: string; note: string; lat: number; lng: number }[], center: [number, number] | null, maxM = 1500): string {
  if (!center) return '';
  const d = (a: number, b: number) => {
    const R = 6371000, toR = Math.PI / 180;
    const x = (b - center[1]) * toR * Math.cos(((a + center[0]) / 2) * toR), y = (a - center[0]) * toR;
    return Math.sqrt(x * x + y * y) * R;
  };
  const st = spots.filter((s) => /駅のトイレ/.test(s.note) && (s.lat || s.lng))
    .map((s) => ({ n: s.name.replace(/[（(][^）)]*[）)]/g, '').replace(/^(JR|ＪＲ|近鉄|阪急|阪神|京阪|南海|名鉄|東急|小田急|京王|西武|東武|京急|京成|相鉄|地下鉄|都営|東京メトロ)\s*/, '').replace(/駅.*$/, '').trim(), m: d(s.lat, s.lng) }))
    .filter((s) => s.n.length >= 2 && s.m <= maxM).sort((a, b) => a.m - b.m);
  return st[0]?.n ?? '';
}

/**
 * このイベントのエリアの言葉（重なりなし・最大3つ）。並びは 名前の頭の地名 → 近くの駅 → 市区町村の呼び名。
 * `notIn` に入っている言葉（イベント名など）は、すでに含まれているので除く場合に使う。
 */
export function areaWords(e: { name: string; city: string }, station = ''): string[] {
  const out: string[] = [];
  for (const w of [nameArea(e.name), station, cityShort(e.city)]) {
    if (w && !out.some((o) => o.includes(w) || w.includes(o))) out.push(w);
  }
  return out.slice(0, 3);
}
