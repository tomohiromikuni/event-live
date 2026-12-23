/**
 * 「歳旦祭」「除夜の鐘」のように、どこの寺社か分からない題名には寺社の名前を前に付ける（2026-12：
 * 「歳旦祭2027 駐車場」のような同じ題名のページがいくつもでき、検索で見つけてもらえなかった）。
 * 付けるのは、会場が1か所の寺社で、名前にその寺社が入っておらず、短いものだけ。
 */
const SHRINE_RE = /(神社|神宮|大社|天満宮|八幡宮|東照宮|宮|寺|院|大師|不動尊|稲荷|観音|明神|帝釈天)$/;
export function withVenueName(name: string, venue?: string | null): string {
  const n = name.trim(), v = (venue ?? '').replace(/[（(].*?[）)]/g, '').trim();
  if (!v || v.length > 12 || /[、,，/／・]|ほか|各所|周辺|近く/.test(v) || !SHRINE_RE.test(v)) return name;
  if (n.length > 20) return name;
  const plain = (s: string) => s.normalize('NFKC').replace(/\s/g, '');
  const core = plain(v).replace(/(神社|神宮|大社|天満宮|八幡宮|宮|寺|院)$/, '');
  if (plain(n).includes(core.length >= 2 ? core : plain(v))) return name;
  if (core.length >= 5 && plain(n).includes(core.slice(0, 3))) return name; // 「成田山の初詣」と「成田山新勝寺」のように呼び名が入っているとき
  // 名前の中に、ほかの寺社の名前がすでにあるときは付けない
  if (/[一-龠]{2,}(神社|神宮|大社|天満宮|八幡宮|大師|不動尊|稲荷|寺)/.test(n)) return name;
  return `${v} ${n}`;
}
