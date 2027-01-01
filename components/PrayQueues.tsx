import type { GoodsReport } from '@/lib/goods';
import { QUEUES, queueKinds } from '@/lib/queues';
import QueueCard from './QueueCard';
import type { GoodsShareInfo } from './GoodsShare';

const KINDS = queueKinds('pray');
/**
 * 神社・お寺の列（運営者の依頼 2027-01-01「屋台・お守り・参拝の列を、ライブの列みたいな感じで」。屋台だけは列でなく混雑のようす）：入場の列と同じカード（色の帯＋ボタン）を1枚ずつ。
 * 屋台が出ているかは分からないので「あります」とは書かない。
 */
export default function PrayQueues({ open, ...p }: { eventId: number; initial: GoodsReport[]; serverNow: number; open: boolean; share: GoodsShareInfo }) {
  if (!open) return (
    <section className="sq bq"><div className="lv-hd"><h2>当日、ここで分かること</h2></div>
      <div className="bq-in"><p className="bq-seeds">{KINDS.map((k) => <span key={k}>{QUEUES[k].title}</span>)}</p><p>着いたら、1つ押すだけ。見たままの様子を、みんなで教え合えます。</p></div></section>
  );
  return <div className="sq">{KINDS.map((k) => <QueueCard key={k} kind={k} open {...p} />)}</div>;
}
