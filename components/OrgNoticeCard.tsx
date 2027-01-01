'use client';
import Ico from '@/components/Ico';
import { useEffect, useState } from 'react';
import { EXTRA_SHOW_MS, NOTICE_EXTRA, NOTICE_REASON, NOTICE_STATES, noticeForeign, noticeTitle, type OrgNotice } from '@/lib/noticeOptions';

const hm = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(11, 16).replace(/^0/, '');
const jstDay = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);

/** 1件分の見た目（公開ページと、責任者の入力画面の見本で共用） */
export function NoticeBox({ n, today, now, lang = 'ja' }: { n: OrgNotice; today: string; now: number; lang?: string }) {
  const ja = lang === 'ja';
  const f = ja ? null : noticeForeign(n, today, lang);
  const reason = NOTICE_REASON.find((x) => x.value === n.reason)?.label;
  const extras = now - n.created_at < EXTRA_SHOW_MS ? NOTICE_EXTRA.filter((x) => n.extras.split(',').includes(x.value)) : [];
  const made = jstDay(n.created_at);
  return (
    <div className={`org-n ${NOTICE_STATES.find((s) => s.value === n.state)?.tone ?? 'wait'}`}>
      <div className="org-h"><span><Ico n="tell" /> {f ? f.head : '主催者からのお知らせ'}</span><span>{made === today ? '' : `${Number(made.slice(5, 7))}/${Number(made.slice(8, 10))} `}{hm(n.created_at)}{ja ? ' 更新' : ''}</span></div>
      <div className="org-b">
        <strong>{f ? f.title : noticeTitle(n, today)}</strong>
        {ja && reason && <span>理由：{reason}</span>}
        {ja && n.note && <span className="org-note">{n.note}</span>}
        {ja && extras.map((x) => <em key={x.value}>{x.text}</em>)}
      </div>
    </div>
  );
}

/** 写真のすぐ下。現地の状況の自動更新（EventLive）と一緒に新しくなる */
export default function OrgNoticeCard({ initial, serverNow, lang }: { initial: OrgNotice[]; serverNow: number; lang: string }) {
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ notices: OrgNotice[]; now: number }>).detail; setList(d.notices); setNow(d.now); };
    addEventListener('evenow:notices', on);
    return () => removeEventListener('evenow:notices', on);
  }, []);
  const today = jstDay(now);
  const shown = list.filter((n) => n.day >= today);
  return shown.length ? <section className="org-ns" aria-live="polite">{shown.map((n) => <NoticeBox key={n.id} n={n} today={today} now={now} lang={lang} />)}</section> : null;
}
