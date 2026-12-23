'use client';
import { useState } from 'react';
import PendingButton from '@/components/PendingButton';
import { untilColor, untilLabel } from '@/lib/indexRank';
import { markIndexRequestedNow, moreIndexRequests } from '../actions';

type Row = { slug: string; name: string; big: boolean; untilStart: number | null; again?: boolean; state?: string; url: string };

/** スマホの管理ページ：Google に登録をお願いするページの一覧。押した時点で済みにして、行を消す（運営者の依頼 2026-12） */
export default function MIndexList({ rows, home }: { rows: Row[]; home: string }) {
  const [gone, setGone] = useState<string[]>([]);
  const left = rows.filter((r) => !gone.includes(r.slug));
  if (!left.length) return <><p className="am-sub" style={{ color: '#15803d', fontWeight: 800 }}>✅ 今日の分は済みました（続きはまた明日出ます）</p><form action={moreIndexRequests}><PendingButton className="btn sm" pending="出しています…">＋ 次の10件を先に出す</PendingButton></form></>;
  return <>{left.map((r) => <MIndexRow key={r.slug} {...r} home={home} onDone={() => setGone((g) => [...g, r.slug])} />)}</>;
}

/**
 * 1件分。スマホでは URL を入れた状態の「URL検査」のリンクが Google 側で 404 になったため（運営者の報告 2026-12）、
 * URL をコピーしてから Search Console のトップを開き、上の検索欄に貼ってもらう。
 */
function MIndexRow({ slug, name, big, untilStart, again, state, url, home, onDone }: Row & { home: string; onDone: () => void }) {
  const [done, setDone] = useState(false);
  const mark = () => {
    if (done) return;
    setDone(true);
    markIndexRequestedNow(slug).then(() => setTimeout(onDone, 1500)).catch(() => setDone(false));
  };
  const fallback = () => {
    try {
      const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    } catch { /* コピーできない端末は、ボタンの「コピー」を使う */ }
  };
  const copy = () => {
    try { void navigator.clipboard.writeText(url).catch(() => fallback()); } catch { fallback(); }
    mark();
  };
  return (
    <div className="am-xrow" style={{ opacity: done ? 0.55 : 1 }}>
      <div className="am-xname" style={{ fontSize: 14, fontWeight: 700 }}>{big ? '⭐ ' : ''}{name}{untilStart !== null && <span style={{ marginLeft: 6, fontSize: 11, color: untilColor(untilStart) }}>{untilLabel(untilStart)}</span>}{(again || state) && <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: again ? '#b91c1c' : '#6b7280' }}>{again ? '🔁 申請から7日たっても未登録（もう一度）' : state}</span>}</div>
      <div className="am-xacts">
        <a className="am-xbtn" href={home} target="_blank" rel="noopener noreferrer" onClick={copy}>{done ? '✓ コピーしました' : '📋 コピーして開く'}</a>
        <button type="button" className="am-xmini" style={{ width: 72 }} onClick={copy}>{done ? '✓' : 'コピー'}</button>
      </div>
    </div>
  );
}
