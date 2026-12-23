'use client';
import { useState } from 'react';
import PendingButton from '@/components/PendingButton';
import { untilColor, untilLabel } from '@/lib/indexRank';
import { markIndexRequestedNow, moreIndexRequests } from './actions';

type Row = { slug: string; name: string; big: boolean; untilStart: number | null; again?: boolean; state?: string; url: string; inspect: string };

/** Google に登録をお願いするページの一覧。「📋 コピー」「🔎 検査を開く」を押した時点で済みにして、行を消す（運営者の依頼 2026-12） */
export function IndexList({ rows }: { rows: Row[] }) {
  const [gone, setGone] = useState<string[]>([]);
  const left = rows.filter((r) => !gone.includes(r.slug));
  if (!left.length) return <><p style={{ color: '#15803d', fontWeight: 800, margin: '4px 0' }}>✅ 今日の分は済みました（続きはまた明日出ます）</p><form action={moreIndexRequests}><PendingButton className="btn small" pending="出しています…">＋ 次の10件を先に出す</PendingButton></form></>;
  return <>{left.map((r) => <IndexRow key={r.slug} {...r} onDone={() => setGone((g) => [...g, r.slug])} />)}</>;
}

function IndexRow({ slug, name, big, untilStart, again, state, url, inspect, onDone }: Row & { onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState(false);
  const mark = () => {
    if (done) return;
    setDone(true);
    markIndexRequestedNow(slug).then(() => setTimeout(onDone, 1500)).catch(() => setDone(false));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); }
    catch {
      const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setCopied(true);
    mark();
  };
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0', flexWrap: 'wrap', opacity: done ? 0.6 : 1 }}>
      <span style={{ fontWeight: 800 }}>{big ? '⭐ ' : ''}{name}</span>
      {untilStart !== null && <span className="small" style={{ fontWeight: 800, color: untilColor(untilStart) }}>{untilLabel(untilStart)}</span>}
      {(again || state) && <span className="small" style={{ color: again ? '#b91c1c' : '#6b7280' }}>{again ? '🔁 申請から7日たっても未登録（もう一度）' : state}</span>}
      <input readOnly value={url} style={{ flex: '1 1 260px', fontSize: 12 }} />
      <a className="btn small" href={inspect} target="_blank" rel="noopener noreferrer" onClick={mark}>🔎 検査を開く</a>
      <button type="button" className={`btn sm${copied ? ' ghost' : ''}`} onClick={copy} style={{ minWidth: 96 }}>{copied ? '✓ コピーしました' : '📋 コピー'}</button>
      {done && <span style={{ color: '#15803d', fontWeight: 800 }}>✓ 済み</span>}
    </div>
  );
}
