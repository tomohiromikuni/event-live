'use client';
import Ico from '@/components/Ico';
import { useState } from 'react';
import { GOODS_OPTIONS, lastLine, LINE_DOWN, LINE_UP, type GoodsReport, type LineNow } from '@/lib/goods';
import { levelColor, relTime } from '@/lib/freshness';

/**
 * 列のカードのいちばん上の帯（運営者の判断 2026-12-29・モックで決定・グッズ・入場・参拝で共通）：見出しと、いまの状況・人数・何人の投稿か・何分前。
 * 「長い列」（30分以内）だけ、カードの枠も赤くする（.gd.hot）。30分を過ぎたら灰色の帯に⚠️・枠は黒。
 */
export function LineBand({ id, icon, title, c, label, now }: { id: string; icon: string; title: string; c: LineNow; label: string; now: number }) {
  const st = c.report.shop.startsWith('q:st:');
  return (
    <div className={`gd-bn${c.stale ? ' old' : ''}`} style={c.stale ? undefined : { background: levelColor(c.report.level) }}>
      <h2 id={id}><small><span aria-hidden><Ico n={icon} /></span> {title}</small>{c.stale && '⚠️ '}{label}</h2>
      <p>{c.people && <b>{c.people}</b>}{c.stale ? `${relTime(c.report.created_at, now)}の投稿` : `${c.count}人の投稿・${relTime(c.report.created_at, now)}`}</p>
      {c.less ? <em>↘️ 「{c.less.label}」の投稿も・{relTime(c.less.created_at, now)}</em> : c.up ? <em>📈 さらに{st ? '混んで' : '伸びて'}います</em> : c.down ? <em>📉 少し減っています</em> : c.lasting && <em>🕒 {c.lasting}続いています</em>}
    </div>
  );
}
/** いまの状況が無いとき：1時間より前の投稿があれば「最後の投稿 1時間23分前・長い列」、本当に無ければ「まだ投稿なし」 */
export function NoLine({ list, shop, now }: { list: GoodsReport[]; shop: string; now: number }) {
  const r = lastLine(list, shop, now);
  return r ? <span className="gd-n last"><b>{r.label}</b><small>最後の投稿 {relTime(r.created_at, now)}</small></span> : <span className="gd-n">まだ投稿なし</span>;
}
export const isHot = (c: LineNow | null) => !!c && !c.stale && c.report.value === 'long';

/** 「長い列」が出ているときに、次の人が続きを教えるボタン（運営者の依頼 2026-12-29）：いまも同じ状態／さらに伸びた／少し減った（人数を選ぶ）／列なし */
type Opts = readonly { value: number; ask: string }[];
export function LineFollow({ busy, none, ups, downs, onTap, home }: { busy: boolean; none: string; /** 「さらに伸びた」「少し減った」のあとに選ぶ人数（upPeople・downPeople） */ ups: Opts; downs: Opts; onTap: (value: string, trend?: string, n?: number) => void; /** 帰りの駅・出口の言い方（v26.5） */ home?: { long: string; some: string; st: boolean } }) {
  const [step, setStep] = useState<'' | 'up' | 'down'>(''), some = GOODS_OPTIONS.find((o) => o.value === 'some')!, free = GOODS_OPTIONS.find((o) => o.value === 'none')!;
  // 「さらに伸びた」「少し減った」→ 人数を選ぶ → 投稿してお礼の画面（運営者の依頼 2026-12-31）
  if (step) {
    const l = step === 'up' ? ups : downs, tr = step === 'up' ? LINE_UP : LINE_DOWN;
    return (
      <div className="gd-p gd-up" role="group" aria-label="いま何人くらいか">
        <p role="status">{step === 'up' ? '📈' : '📉'} いま、だいたい何人ですか？</p>
        {l.length > 0 && <div style={{ gridTemplateColumns: `repeat(${Math.min(3, l.length)}, minmax(0, 1fr))` }}>{l.map((x) => <button key={x.value} type="button" disabled={busy} onClick={() => onTap('long', tr, x.value)}>{x.ask}</button>)}</div>}
        {step === 'down' && <button type="button" className="gd-up-s" disabled={busy} onClick={() => onTap('some')}><u style={{ background: levelColor(some.level) }} />もう「{home?.some ?? some.label}」くらい</button>}
        <p className="gd-up-b"><button type="button" onClick={() => setStep('')}>‹ もどる</button><button type="button" disabled={busy} onClick={() => onTap('long', tr, 0)}>人数は分からない</button></p>
      </div>
    );
  }
  return (<>
    <p className="gd-q" role="status">いまはどうですか？</p>
    <div className="gd-fw">
      <button type="button" disabled={busy} onClick={() => onTap('long', 'same')}>🙋 いまも同じ状態</button>
      <button type="button" disabled={busy} onClick={() => setStep('up')}>📈 さらに{home?.st ? '混んできた' : '伸びた'}</button>
      <button type="button" disabled={busy} onClick={() => setStep('down')}>📉 少し減った</button>
      <button type="button" disabled={busy} onClick={() => onTap('none')}><u style={{ background: levelColor(free.level) }} />{none}</button>
    </div>
  </>);
}
/**
 * 「だいたい何人くらい？」。「いまも長い列」では前の人の人数を引きつぐ。最初から選んだ見た目にすると、押しても変わらず
 * 「反応しない」と見えたため（運営者の指摘 2026-12-31）、引きついだ人数は文で書き、押したら必ず ✅ を出す
 */
export function PeopleAsk({ opts, people, busy, onPick }: { opts: readonly { value: number; ask: string }[]; people: number; busy: boolean; onPick: (n: number) => void }) {
  const [pick, setPick] = useState(0);
  const now = opts.find((x) => x.value === people)?.ask, ok = pick > 0 && pick === people, top = opts[opts.length - 1]?.value > people;
  return (
    <div className="gd-p"><p>だいたい何人くらいですか？<small>（任意）</small></p>
      <div>{opts.map((x) => <button key={x.value} type="button" disabled={busy} aria-pressed={ok && pick === x.value} onClick={() => { setPick(x.value); onPick(x.value); }}>{x.ask}</button>)}</div>
      {now && <p className={ok ? 'gd-pn ok' : 'gd-pn'} role="status">{ok ? `✅ 「${now}」で投稿しました` : `いまは「${now}」で出ています。${/以上/.test(now) && top ? 'もっと多ければ' : 'ちがえば'}押してください`}</p>}
    </div>
  );
}
/** 自分が投稿してから、また続きを聞くまで */
export const ASK_AGAIN = 5 * 60_000;
