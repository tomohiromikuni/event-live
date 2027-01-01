/* eslint-disable @next/next/no-img-element */
/**
 * イベナウの絵（運営者が作ったもの・2027-01-01・v30.9・public/icons/名前.webp・指示書の名前と同じ）。
 * 絵がまだ無いものは、渡した絵文字をそのまま出す。大きさは文字に合わせて 1.3倍（.ico）
 */
export const ICONS = ['before', 'show', 'home', 'goods', 'gate', 'soldout', 'start', 'end', 'station', 'exit', 'toilet', 'locker', 'match', 'tell', 'thanks', 'stage', 'pray', 'amulet', 'stall'];
export default function Ico({ n }: { n: string }) {
  return ICONS.includes(n) ? <img className="ico" src={`/icons/${n}.webp`} alt="" width={24} height={24} /> : <>{n}</>;
}
