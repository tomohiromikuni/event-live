'use client';
import { useState } from 'react';
import { GOODS_OPTIONS, LINE_UP, type LineNow } from '@/lib/goods';
import { levelColor, relTime } from '@/lib/freshness';

/**
 * 列のカードのいちばん上の帯（運営者の判断 2026-12-29・モックで決定・グッズ・入場・参拝で共通）：見出しと、いまの状況・人数・何人の投稿か・何分前。
 * 「長い列」（30分以内）だけ、カードの枠も赤くする（.gd.hot）。30分を過ぎたら灰色の帯に⚠️・枠は黒。
 */
export function LineBand({ id, icon, title, c, label, now }: { id: string; icon: string; title: string; c: LineNow; label: string; now: number }) {
  return (
    <div className={`gd-bn${c.stale ? ' old' : ''}`} style={c.stale ? undefined : { background: levelColor(c.report.level) }}>
      <h2 id={id}><small><span aria-hidden>{icon}</span> {title}</small>{c.stale && '⚠️ '}{label}</h2>
      <p>{c.people && <b>{c.people}</b>}{c.stale ? `${relTime(c.report.created_at, now)}の投稿` : `${c.count}人の投稿・${relTime(c.report.created_at, now)}`}</p>
      {c.less ? <em>↘️ 「{c.less.label}」の投稿も・{relTime(c.less.created_at, now)}</em> : c.up ? <em>📈 さらに伸びています</em> : c.lasting && <em>🕒 {c.lasting}続いています</em>}
    </div>
  );
}
export const isHot = (c: LineNow | null) => !!c && !c.stale && c.report.value === 'long';

/** 「長い列」が出ているときに、次の人が続きを教えるボタン（運営者の依頼 2026-12-29）：いまも長い列／さらに伸びた／短くなった（空いているほうの2つから） */
export function LineFollow({ busy, none, onTap }: { busy: boolean; none: string; onTap: (value: string, trend?: string) => void }) {
  return (<>
    <p className="gd-q" role="status">いまも長い列ですか？</p>
    <div className="gd-fw">
      <button type="button" disabled={busy} onClick={() => onTap('long', 'same')}>🙋 いまも長い列</button>
      <button type="button" disabled={busy} onClick={() => onTap('long', LINE_UP)}>📈 さらに伸びた</button>
    </div>
    <p className="gd-q">短くなっていたら</p>
    <div className="gd-fw">{GOODS_OPTIONS.filter((o) => o.value !== 'long').map((o) => <button key={o.value} type="button" disabled={busy} onClick={() => onTap(o.value)}><u style={{ background: levelColor(o.level) }} />{o.value === 'none' ? none : o.label}</button>)}</div>
  </>);
}
/**
 * 「だいたい何人くらい？」。「いまも長い列」では前の人の人数を引きつぐ。最初から選んだ見た目にすると、押しても変わらず
 * 「反応しない」と見えたため（運営者の指摘 2026-12-31）、引きついだ人数は文で書き、押したら必ず ✅ を出す
 */
export function PeopleAsk({ opts, people, busy, onPick }: { opts: readonly { value: number; ask: string }[]; people: number; busy: boolean; onPick: (n: number) => void }) {
  const [pick, setPick] = useState(0);
  const now = opts.find((x) => x.value === people)?.ask, ok = pick > 0 && pick === people;
  return (
    <div className="gd-p"><p>だいたい何人くらい？<small>（任意）</small></p>
      <div>{opts.map((x) => <button key={x.value} type="button" disabled={busy} aria-pressed={ok && pick === x.value} onClick={() => { setPick(x.value); onPick(x.value); }}>{x.ask}</button>)}</div>
      {now && <p className={ok ? 'gd-pn ok' : 'gd-pn'} role="status">{ok ? `✅ 「${now}」で投稿しました` : `いまは「${now}」で出ています。ちがえば押してください`}</p>}
    </div>
  );
}
/** 自分が投稿してから、また続きを聞くまで */
export const ASK_AGAIN = 5 * 60_000;
