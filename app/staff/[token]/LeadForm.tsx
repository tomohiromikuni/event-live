'use client';
import { useState } from 'react';
import { NoticeBox } from '@/components/OrgNoticeCard';
import { NOTE_MAX, NOTICE_DELAY, NOTICE_EXTRA, NOTICE_REASON, NOTICE_STATES, noticeDay, type NoticeState, type OrgNotice } from '@/lib/noticeOptions';
import StaffForm, { type StaffSpot } from './StaffForm';
import type { StaffNow } from '@/lib/staffOptions';

type Props = { token: string; today: string; days: string[]; notices: OrgNotice[]; spots: StaffSpot[]; latest: Record<number, StaffNow> };

/** 責任者の画面：「イベントの状態」（主催者からのお知らせ）と、スタッフと同じ「駐車場・バス」の入力 */
export default function LeadForm(p: Props) {
  const [tab, setTab] = useState<'state' | 'spots'>('state');
  return (
    <>
      <div className="staff-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'state'} className={tab === 'state' ? 'on' : ''} onClick={() => setTab('state')}>📣 イベントの状態</button>
        <button type="button" role="tab" aria-selected={tab === 'spots'} className={tab === 'spots' ? 'on' : ''} onClick={() => setTab('spots')}>🅿️ 場所の空き具合</button>
      </div>
      <div hidden={tab !== 'state'}><NoticeForm {...p} /></div>
      <div hidden={tab !== 'spots'}>{p.spots.length ? <StaffForm token={p.token} spots={p.spots} latest={p.latest} /> : <p className="staff-msg">入力できる場所がまだありません。運営にご連絡ください。</p>}</div>
    </>
  );
}

function NoticeForm({ token, today, days, notices: initial }: Props) {
  const [notices, setNotices] = useState(initial);
  const [day, setDay] = useState(days[0] ?? '');
  const [state, setState] = useState<NoticeState | ''>('');
  const [delay, setDelay] = useState('');
  const [reason, setReason] = useState('');
  const [extras, setExtras] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!days.length) return <p className="staff-msg">お知らせは、開催の前日から出せます。<br />それより前に中止・変更が決まったときは、運営にご連絡ください。</p>;

  const isToday = day === today;
  const canExtra = isToday && state !== '' && state !== 'cancel' && state !== 'end';
  const canReason = ['delay', 'pause', 'cancel', 'end'].includes(state);
  const len = [...note].length;
  const ready = !!state && (state !== 'delay' || !!delay) && len <= NOTE_MAX;
  const reset = () => { setState(''); setDelay(''); setReason(''); setExtras([]); setNote(''); setConfirm(false); };

  async function call(body: object, done: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/staff/notice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }) });
      const d = await res.json().catch(() => ({ ok: false }));
      if (d.ok) { setNotices(d.notices); scrollTo(0, 0); setMsg({ ok: true, text: done }); reset(); } else { setMsg({ ok: false, text: d.error || '送れませんでした' }); setConfirm(false); }
    } catch { setMsg({ ok: false, text: '電波が弱いようです。まだ送れていません。もう一度押してください。' }); }
    finally { setBusy(false); }
  }
  const send = () => call({ state, delay, reason: canReason ? reason : '', extras: canExtra ? extras : [], note, day }, '更新しました。イベントのページに出ています。');
  const preview: OrgNotice | null = state ? { id: 0, state, delay, reason: canReason ? reason : '', extras: canExtra ? extras.join(',') : '', note: note.trim(), day, created_at: Date.now() } : null;
  const btn = (on: boolean, click: () => void, label: React.ReactNode, sub?: string, key?: string) => (
    <button type="button" key={key} className={`staff-o ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { click(); setMsg(null); }}>{label}{sub && <small>{sub}</small>}</button>
  );

  if (confirm && preview) {
    return (
      <div className="staff-form">
        <div className="staff-q"><p className="lead-ask">{isToday ? `今日 ${noticeDay(day)}` : `明日 ${noticeDay(day)}`}は<br />「中止」とお知らせしますか？</p><p className="staff-cur">ページにはこう出ます。</p></div>
        <div className="lead-pv"><NoticeBox n={preview} today={today} now={Date.now()} /></div>
        <div className="staff-q">
          <button type="button" className="staff-send ng" onClick={send} disabled={busy}>{busy ? '送っています…' : '中止をお知らせする'}</button>
          <button type="button" className="staff-o lead-back" onClick={() => setConfirm(false)} disabled={busy}>やめる</button>
          <p className="staff-cur">まちがえたときは、送ったあと「取り消す」で元に戻せます。{isToday && '来場者の混雑の投稿は止まります。'}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="staff-form">
      {msg && <div className="staff-q"><p className={`staff-result ${msg.ok ? 'ok' : 'ng'}`} role="status">{msg.text}</p></div>}
      <div className="staff-q">
        <h4>いまの表示</h4>
        {notices.length ? notices.map((n) => (
          <div key={n.id} className="lead-now"><NoticeBox n={n} today={today} now={Date.now()} />
            <button type="button" className="lead-undo" disabled={busy} onClick={() => call({ undo: n.id }, '取り消しました。')}>このお知らせを取り消す</button></div>
        )) : <p className="staff-cur">お知らせは出ていません</p>}
      </div>
      {days.length > 1 && (
        <div className="staff-q"><h4>いつのお知らせ？</h4><div className="staff-opts">
          {days.map((d) => btn(day === d, () => { setDay(d); setState(''); }, d === today ? '今日' : '明日', noticeDay(d), d))}
        </div></div>
      )}
      <div className="staff-q"><h4>{isToday ? `今日 ${noticeDay(day)}` : `明日 ${noticeDay(day)}`}のイベントは？</h4><div className="staff-opts">
        {NOTICE_STATES.filter((s) => isToday || s.tomorrow).map((s) => btn(state === s.value, () => setState(s.value), `${s.icon} ${s.label}`, undefined, s.value))}
      </div></div>
      {state === 'delay' && <div className="staff-q"><h4>どのくらい？</h4><div className="staff-opts c3">{NOTICE_DELAY.map((x) => btn(delay === x.value, () => setDelay(x.value), x.label, undefined, x.value))}</div></div>}
      {canReason && <div className="staff-q"><h4>理由<small>（あれば）</small></h4><div className="staff-opts c4">{NOTICE_REASON.map((x) => btn(reason === x.value, () => setReason(reason === x.value ? '' : x.value), x.label, undefined, x.value))}</div></div>}
      {canExtra && <div className="staff-q"><h4>あわせて伝える<small>（あれば・3時間で消えます）</small></h4><div className="staff-opts">
        {NOTICE_EXTRA.map((x) => btn(extras.includes(x.value), () => setExtras(extras.includes(x.value) ? extras.filter((v) => v !== x.value) : [...extras, x.value]), x.label, x.sub, x.value))}
      </div></div>}
      {state && (
        <>
          <div className="staff-q">
            <h4><label htmlFor="lead-note">ひとこと<small>（任意・{NOTE_MAX}字まで）</small></label></h4>
            <textarea id="lead-note" className="lead-text" rows={2} value={note} onChange={(ev) => { setNote(ev.target.value.replace(/\n/g, ' ')); setMsg(null); }} placeholder="例：10時に開催するか決めて、ここでお知らせします" />
            <p className={`staff-cur ${len > NOTE_MAX ? 'over' : ''}`}>{len}／{NOTE_MAX}字・電話番号・URL・個人のお名前は書かないでください</p>
          </div>
          <div className="staff-q"><h4>ページにはこう出ます</h4><NoticeBox n={preview!} today={today} now={Date.now()} /></div>
        </>
      )}
      <div className="staff-q">
        <button type="button" className="staff-send" disabled={!ready || busy} onClick={() => { if (state === 'cancel') { setConfirm(true); scrollTo(0, 0); } else send(); }}>
          {busy ? '送っています…' : !state ? '上から選んでください' : state === 'delay' && !delay ? '「どのくらい？」を選んでください' : state === 'cancel' ? '確認へ進む' : 'この内容で更新する'}
        </button>
      </div>
    </div>
  );
}
