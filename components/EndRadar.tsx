import type { EndLink } from '@/lib/endLink';

/** 過去の終演時刻へのリンク（外部の非公式サイト「終演レーダー」・lib/endLink.ts・時刻は写さない） */
export default function EndRadar({ to }: { to: EndLink }) {
  return <a className="ed-x" href={to.url} target="_blank" rel="noopener noreferrer"><span><b>{to.name}の過去の終演時刻を見る</b><small>{to.venue && 'ほかの出演者の公演です。'}ファン向けサイト「終演レーダー」（非公式）へ</small></span><i aria-hidden>↗</i></a>;
}
