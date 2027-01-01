import EndRadar from './EndRadar';
import type { EndLink } from '@/lib/endLink';
import type { GoodsReport } from '@/lib/goods';
import { startedAt, lateLabel, NOT_YET } from '@/lib/liveSteps';
import { endOf, hmOf, type PastEnd, type Show } from '@/lib/showEnd';

type Node = { t: number; label: string; sub: string; text?: string };
/** 見出し（運営者の依頼 2027-01-01）：ふつうは「Liveタイムライン」、名前にコンサートとあれば「コンサートタイムライン」、舞台は「公演」・スポーツは「試合」 */
/** 終わる時間が、投稿・公式・前回のどれかで出ているか */
export const endKnown = (s: Show, past: PastEnd | null, shows: Show[], list: GoodsReport[]) => !!endOf(list, s) || !!s.official || (past?.shows[shows.indexOf(s)] ?? past?.shows[past.shows.length - 1])?.n! > 1;
const lineName = (event: string, word: string) => `${word === '試合' ? '試合' : /コンサート|CONCERT/i.test(event) ? 'コンサート' : /ミュージカル|舞台|歌舞伎|演劇|MUSICAL/i.test(event) ? '公演' : 'Live'}タイムライン`;
/** その日の時間（グッズ販売 → 開場 → 開演 → 終わり）を1本の線で。公式に書かれた時刻だけ・終わりは投稿か前回から（v29.2） */
export default function DayTimes({ radar, event, shows, opens, goods, note, facts, day, past, list, now, word, on }: { /** 終わる時間が分からないあいだだけ出す、過去の終演時刻へのリンク */ radar?: EndLink; event: string; shows: Show[]; /** 公演ごとの開場（無ければ 0） */ opens: number[]; /** グッズの販売が始まる時刻（無ければ 0） */ goods: number; note: string; /** 本人確認・整理券など、公式のお知らせから */ facts: string[]; /** 前の日までは「1/7」 */ day: string; past: PastEnd | null; list: GoodsReport[]; now: number; word: '公演' | '試合'; on: boolean }) {
  const fin = word === '公演' ? '終演' : '試合終了';
  return (
    <section className="dt" aria-label="時間">
      <h2><span aria-hidden>🕒</span> {day && `${day} `}{lineName(event, word)}<small>（目安）</small></h2>
      {shows.map((s, i) => {
        const got = endOf(list, s), like = past?.shows[i] ?? past?.shows[past.shows.length - 1], st = on ? startedAt(list, s.start, s.next, now) : null;
        const end: Node = got ? { t: got.at, label: '終わった', sub: `${got.n}人の投稿` } : s.official ? { t: s.official, label: `${fin}予定`, sub: '公式' }
          : like && like.n > 1 ? { t: s.start + like.mins * 60_000, label: '終わる目安', sub: '前回と同じなら' } : { t: Infinity, label: '終わる時間', sub: '当日の投稿で', text: '未確認' };
        const nodes: Node[] = [...(!i && goods && goods < s.start ? [{ t: goods, label: 'グッズ販売', sub: '公式' }] : []), ...(opens[i] ? [{ t: opens[i], label: '開場', sub: '公式' }] : []),
          { t: s.start, label: word === '公演' ? '開演' : '試合開始', sub: st && st.late !== NOT_YET ? `${lateLabel(st.late)}${st.n > 1 ? '' : 'かも'}` : '公式' }, end];
        const next = on ? nodes.findIndex((x) => x.t > now) : -1;
        return <div key={s.start}>{shows.length > 1 && <h3>{i + 1}回目</h3>}<ol style={{ gridTemplateColumns: `repeat(${nodes.length}, minmax(0, 1fr))` }}>{nodes.map((x, k) => <li key={x.label} className={!on ? undefined : k === next ? 'n' : x.t <= now ? 'd' : undefined}><b className={x.text ? 'tx' : undefined}>{x.text ?? hmOf(x.t)}</b>{x.label}<small>{x.sub}</small></li>)}</ol></div>;
      })}
      {radar && shows.some((s) => !endKnown(s, past, shows, list)) && <EndRadar to={radar} />}
      {(note || facts.length > 0) && <ul>{note && <li><b>グッズ</b><span>{note}</span></li>}{facts.map((f) => <li key={f}><b>公式</b><span>{f}</span></li>)}</ul>}
    </section>
  );
}
