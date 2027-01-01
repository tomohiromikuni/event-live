import { GENERAL_TIME, type PrayTime } from '@/lib/prayTime';
import type { PrayDay } from '@/lib/goodsStore';
import { levelColor } from '@/lib/freshness';

/** 参拝の混みやすい時間（公式の案内 → 無ければ一般的な目安 → 実際の投稿・運営者の依頼 2027-01-01） */
export default function PrayTimeCard({ t, days }: { t: PrayTime | null; days: PrayDay[] }) {
  return (
    <section className="ptm" aria-labelledby="ptm-h">
      <h2 id="ptm-h"><span aria-hidden>🕒</span> 参拝の混みやすい時間</h2>
      {t?.official && <div><b>公式の案内</b><p>{t.official}</p></div>}
      {t?.general && <div><b>一般的な目安</b>
        <p><i className="busy">混みやすい</i><span>{GENERAL_TIME.busy}</span></p>
        <p><i className="calm">狙いめ</i><span>{GENERAL_TIME.calm}</span></p>
        <small>この寺社だけの予想ではありません。開いている時間は公式でご確認ください。</small></div>}
      {days.map((d) => <div key={d.day}><b>{d.label}の来場者の投稿</b>
        <ul>{d.hours.map((h) => <li key={h.hour}><span>{h.hour}時台</span><em><u style={{ background: levelColor(h.level) }} />{h.label}</em><small>{h.n}人の投稿</small></li>)}</ul></div>)}
    </section>
  );
}
