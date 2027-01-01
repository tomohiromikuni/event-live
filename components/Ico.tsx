/* eslint-disable @next/next/no-img-element */
/**
 * イベナウの絵（運営者が作ったもの・2027-01-01・v30.9・public/icons/名前.webp・指示書の名前と同じ）。
 * 絵がまだ無いものは、渡した絵文字をそのまま出す。大きさは文字に合わせて 1.3倍（.ico）
 */
export const ICONS = ['before', 'show', 'home', 'goods', 'gate', 'soldout', 'start', 'end', 'station', 'exit', 'toilet', 'locker', 'match', 'tell', 'thanks', 'stage', 'pray', 'amulet', 'stall',
  'parking', 'bus', 'roadblock', 'venue', 'firework', 'notice', 'info', 'faq', 'share', 'organizer', 'mail'];
/** 文の頭の絵文字 → 絵（外国語版の文・「知りたいこと」のボタンなど、文字の中に絵文字が入っているもの） */
const HEAD: Record<string, string> = { '🅿️': 'parking', '🚌': 'bus', '🚧': 'roadblock', '🚩': 'venue', '🎆': 'firework', '⚠️': 'notice', '❓': 'faq', '🚻': 'toilet', '🚉': 'station', '🔐': 'locker',
  '⏰': 'end', '⛩️': 'pray', '📿': 'amulet', '🍢': 'stall', '🛍️': 'goods', '🏷️': 'soldout', '🎪': 'stage', '👀': 'stage', '🎫': 'before', '🚶': 'home' };
export function IcoText({ t }: { t: string }) {
  const e = Object.keys(HEAD).find((k) => t.startsWith(k));
  return e ? <><Ico n={HEAD[e]} /> {t.slice(e.length).trimStart()}</> : <>{t}</>;
}
export default function Ico({ n }: { n: string }) {
  return ICONS.includes(n) ? <img className="ico" src={`/icons/${n}.webp`} alt="" width={24} height={24} /> : <>{n}</>;
}
/** 混み具合のボタンの絵（運営者が作ったもの・案B＝顔も同じ色・2027-01-01・v31.2）：1人（緑）・3人（オレンジ）・大勢（赤） */
const LINE_W: Record<string, number> = { none: 120, some: 241, long: 333 };
export const LineIco = ({ v }: { v: string }) => !LINE_W[v] ? null : <img className="ln-i" src={`/icons/line-${v}.webp`} alt="" width={LINE_W[v]} height={120} />;
