'use client';
import { useMemo, useState } from 'react';
import { STAFF_LEVELS, STAFF_QUEUE, staffLevel, type StaffKind, type StaffNow } from '@/lib/staffOptions';

export type StaffSpot = { id: number; name: string; kind: StaffKind; temp: boolean };
const KIND_LABEL: Record<StaffKind, string> = { parking: '駐車場', toilet: 'トイレ', shuttle: 'シャトルバス乗り場' };

function ago(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60_000));
  return m < 1 ? 'たったいま' : m < 60 ? `${m}分前` : `${Math.floor(m / 60)}時間${m % 60 ? `${m % 60}分` : ''}前`;
}

/** スタッフの入力画面（場所 → 空き具合 →（駐車場は）入口の列・ほかへの案内 → 更新） */
export default function StaffForm({ token, spots, latest: initial }: { token: string; spots: StaffSpot[]; latest: Record<number, StaffNow> }) {
  const [spotId, setSpotId] = useState(spots[0].id);
  const [level, setLevel] = useState('');
  const [queue, setQueue] = useState('');
  const [guide, setGuide] = useState('');
  const [latest, setLatest] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const spot = spots.find((s) => s.id === spotId)!;
  const others = useMemo(() => spots.filter((s) => s.kind === 'parking' && s.id !== spotId && s.temp), [spots, spotId]);
  const cur = latest[spotId];
  const curLv = cur ? staffLevel(cur.kind, cur.level) : undefined;

  function pick(id: number) { setSpotId(id); setLevel(''); setQueue(''); setGuide(''); setMsg(null); }
  async function send() {
    if (!level || busy) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, spotId, level, queue, guide }) });
      const d = await res.json().catch(() => ({ ok: false, error: '送れませんでした' }));
      if (d.ok) {
        setLatest((x) => ({ ...x, [spotId]: { spot_id: spotId, kind: spot.kind, level, queue: spot.kind === 'parking' ? queue : '', guide: spot.kind === 'parking' ? guide : '', created_at: Date.now() } }));
        setMsg({ ok: true, text: `更新しました（${new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}）。イベントのページに出ています。` });
        setLevel(''); setQueue(''); setGuide('');
      } else setMsg({ ok: false, text: d.error || '送れませんでした' });
    } catch { setMsg({ ok: false, text: '電波が弱いようです。少し待ってからもう一度押してください。' }); }
    finally { setBusy(false); }
  }

  const kinds = (['parking', 'shuttle', 'toilet'] as StaffKind[]).filter((k) => spots.some((s) => s.kind === k));
  return (
    <div className="staff-form">
      <div className="staff-q">
        <h4>場所</h4>
        <select className="staff-sel" value={spotId} onChange={(ev) => pick(Number(ev.target.value))}>
          {kinds.map((k) => (
            <optgroup key={k} label={KIND_LABEL[k]}>
              {spots.filter((s) => s.kind === k).map((s) => <option key={s.id} value={s.id}>{s.temp ? '【臨時】' : ''}{s.name}</option>)}
            </optgroup>
          ))}
        </select>
        <p className="staff-cur">いまの表示：{curLv ? <><b>{curLv.label}{curLv.sub ? `（${curLv.sub}）` : ''}</b>・{ago(Date.now() - cur!.created_at)}</> : 'まだありません'}</p>
      </div>
      <div className="staff-q">
        <h4>{spot.kind === 'parking' ? '空き具合' : spot.kind === 'toilet' ? '待ち具合' : '乗り場の待ち'}</h4>
        <div className="staff-opts c3">
          {STAFF_LEVELS[spot.kind].map((l) => (
            <button type="button" key={l.value} className={`staff-o tone-${l.tone} ${level === l.value ? 'on' : ''}`} onClick={() => setLevel(l.value)} aria-pressed={level === l.value}>
              {l.label}{l.sub && <small>{l.sub}</small>}
            </button>
          ))}
        </div>
      </div>
      {spot.kind === 'parking' && (
        <>
          <div className="staff-q">
            <h4>入口の車の列<small>（わかれば）</small></h4>
            <div className="staff-opts c3">
              {STAFF_QUEUE.map((o) => (
                <button type="button" key={o.value} className={`staff-o ${queue === o.value ? 'on' : ''}`} onClick={() => setQueue(queue === o.value ? '' : o.value)} aria-pressed={queue === o.value}>
                  {o.label}{o.sub && <small>{o.sub}</small>}
                </button>
              ))}
            </div>
          </div>
          <div className="staff-q">
            <h4>ほかへの案内<small>（あれば）</small></h4>
            <div className="staff-opts">
              <button type="button" className={`staff-o ${guide === '' ? 'on' : ''}`} onClick={() => setGuide('')}>なし</button>
              {others.map((o) => <button type="button" key={o.id} className={`staff-o ${guide === String(o.id) ? 'on' : ''}`} onClick={() => setGuide(String(o.id))}>{o.name}へ</button>)}
              {spots.some((s) => s.kind === 'shuttle') && <button type="button" className={`staff-o ${guide === 'shuttle' ? 'on' : ''}`} onClick={() => setGuide('shuttle')}>シャトルバスへ</button>}
            </div>
          </div>
        </>
      )}
      <div className="staff-q">
        <button type="button" className="staff-send" onClick={send} disabled={!level || busy}>{busy ? '送っています…' : level ? 'この内容で更新する' : '上から選んでください'}</button>
        {msg && <p className={`staff-result ${msg.ok ? 'ok' : 'ng'}`} role="status">{msg.text}</p>}
      </div>
    </div>
  );
}
