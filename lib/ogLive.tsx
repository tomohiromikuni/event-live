import { Fragment } from 'react';
import { addDays, fmtRange } from './dates';
import { noShow } from './gateFirst';
import { goodsName, hasGoods } from './goods';
import { hallPage } from './hall';
import { cutVenue } from './liveTags';
import { queueFor } from './queues';
import { themeFor } from './themes';
import type { EventCard } from './types';

/**
 * ライブ・公演の共有画像（案A・運営者の判断 2027-01-01・v33.4）：イベナウの絵（ペンライトの客席・5色）の上に、出演者の名前を大きく・日付と会場・何がわかるか。
 * 本人の写真・ロゴ・公式のポスターは使わない（著作権・パブリシティ権）。「非公式」をかならず入れる。
 * 絵は public/themes/og-live*.jpg（live*.webp を暗くして切り出したもの）。
 */
const INK = '#1b1530', PINK = '#e0245e', YELLOW = '#ffd23f';
/** だいたいの幅（全角＝1） */
const wide = (s: string) => [...s].reduce((n, c) => n + (/[iIl.,!' ]/.test(c) ? 0.36 : /[mwMW@]/.test(c) ? 0.9 : /[ -~]/.test(c) ? 0.66 : 1.02), 0);
const WIDTH = 1090;

/** 名前を1行か2行に。短くて1行で大きく出せるものは1行、長いものは切れ目（空白・かっこ・×）のいちばんつり合う所で2行 */
export function nameLines(name: string): { lines: string[]; size: number } {
  const one = Math.floor(WIDTH / wide(name));
  if (one >= 92) return { lines: [name], size: Math.min(150, one) };
  const ch = [...name], cut: { l: string[]; w: number; good: boolean }[] = [];
  for (let i = 1; i < ch.length; i++) {
    const good = ch[i - 1] === ' ' || /[（「『×]/.test(ch[i]) || /[！!」』）]/.test(ch[i - 1]);
    const a = ch.slice(0, i).join('').trim(), b = ch.slice(i).join('').trim();
    if (a && b) cut.push({ l: [a, b], w: Math.max(wide(a), wide(b)) * (good ? 1 : 1.6), good });
  }
  if (one >= 60 && !cut.some((x) => x.good)) return { lines: [name], size: one }; // 切れ目が無い名前は、言葉の途中で切らない
  const l = cut.sort((a, b) => a.w - b.w)[0]?.l ?? [name];
  return { lines: l, size: Math.min(108, Math.floor(WIDTH / Math.max(...l.map(wide)))) };
}

/** 右上の札：day（投稿した日・MMDD）が公演の前の日なら「明日開催！」、公演の日なら「本日開催！」（運営者の依頼 2027-01-01・v33.6）。中止・休みの日・日付の無いリンクでは出さない */
export function dayLabel(e: EventCard, day?: string | null): string {
  if (!day || !/^\d{4}$/.test(day) || e.status === 'canceled' || e.status === 'postponed') return '';
  const on = (d: string) => d >= e.start_date && d <= e.end_date && !noShow(e, d);
  const year = [e.start_date, e.end_date, addDays(e.start_date, -1)].map((d) => d.slice(0, 4)).find((y) => { const d = `${y}-${day.slice(0, 2)}-${day.slice(2)}`; return d >= addDays(e.start_date, -1) && d <= e.end_date; });
  if (!year) return '';
  const d = `${year}-${day.slice(0, 2)}-${day.slice(2)}`;
  return on(d) ? '本日開催！' : on(addDays(d, 1)) ? '明日開催！' : '';
}

/** now＝来場者の投稿（「グッズが長い列！500人以上」「15:20の投稿」・v33.8）。あれば下の帯と右上の札に出す */
export function ogLive(e: EventCard, postDay?: string | null, now?: { text: string; at: string; color: string } | null) {
  const live = e.genre_slug !== 'sports' && hallPage(e); // 初詣・試合などは、ライブの絵を使わず、名前もそのまま
  const cut = live ? cutVenue(goodsName(e)) : e.name.replace(/（[^）]*）$/, '').trim(), { lines, size } = nameLines(cut.length >= 2 ? cut : e.name);
  const day = fmtRange(e.start_date, e.end_date).replace(/20\d\d年\s*/g, '');
  const venue = (e.venue_name ?? '').replace(/（[^）]*）|\([^)]*\)/g, '').replace(/^大和ハウス /, '').trim() || `${e.prefecture}${e.city}`;
  const stop = e.status === 'canceled' ? '開催中止' : e.status === 'postponed' ? '開催延期' : '';
  const band = stop || now?.text || `${[hasGoods(e) && 'グッズ', (queueFor(e) === 'gate' || !hasGoods(e)) && '入場'].filter(Boolean).join('・')}、今どれくらい並んでる？`, label = !stop && now ? now.at : dayLabel(e, postDay);
  const info = `${day}  ${venue}`, infoSize = Math.min(50, Math.floor(1020 / wide(info)));
  const tall = !stop && !!now, bandSize = tall ? Math.min(74, Math.floor(1120 / wide(band))) : stop ? 54 : 50, key = themeFor(e)?.key ?? 'live';
  const bgPath = live && /^live\d?$/.test(key) ? `/themes/og-${key}.jpg` : '';
  return { key: [lines, size, day, venue, band, label, stop, tall, now?.color ?? '', bgPath], text: lines.join('') + info + band + label + 'イベナウ！非公式', bg: bgPath, /* photo＝背景の絵はあとで重ねる（lib/ogImage.ts の toJpeg）ので、地は透明に */ render: (photo: boolean, mark: string) => (
    <div style={{ width: 1200, height: 630, display: 'flex', position: 'relative', background: photo ? 'transparent' : '#21134a', fontFamily: 'Rounded', fontWeight: 900, color: '#fff' }}>
      <div style={{ position: 'absolute', left: 48, top: 34, display: 'flex', alignItems: 'center', gap: 14, fontSize: 36 }}>
        <img src={mark} width={64} height={60} alt="" />イベナウ！
        <div style={{ display: 'flex', fontSize: 22, border: '3px solid #fff', borderRadius: 99, padding: '2px 16px' }}>非公式</div>
      </div>
      {label && <div style={{ position: 'absolute', right: 40, top: 24, display: 'flex', alignItems: 'center', height: 88, background: tall ? '#fff' : PINK, color: tall ? INK : '#fff', border: `5px solid ${tall ? INK : '#fff'}`, borderRadius: 99, padding: '0 36px', fontSize: 52 }}>{label}</div>}
      {/* ふちどり：太い線の文字を下に、ふつうの文字を上に重ねる */}
      {[true, false].map((edge) => (
        <div key={String(edge)} style={{ position: 'absolute', left: 0, top: tall ? 108 : 112, width: 1200, height: tall ? 244 : 262, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontSize: size, lineHeight: 1.16, color: edge ? INK : '#fff', ...(edge ? { WebkitTextStroke: `18px ${INK}` } : {}) }}>
          {lines.map((l, i) => <Fragment key={i}><div style={{ display: 'flex', whiteSpace: 'nowrap' }}>{l}</div></Fragment>)}
        </div>
      ))}
      <div style={{ position: 'absolute', left: 0, top: tall ? 366 : 392, width: 1200, display: 'flex', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', height: 90, background: YELLOW, color: INK, border: `5px solid ${INK}`, borderRadius: 22, padding: '0 34px', fontSize: infoSize, gap: 30 }}>
          <div style={{ display: 'flex', whiteSpace: 'nowrap' }}>{day}</div><div style={{ display: 'flex', whiteSpace: 'nowrap' }}>{venue}</div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, bottom: 0, width: 1200, height: tall ? 148 : 96, display: 'flex', alignItems: 'center', justifyContent: 'center', background: stop ? INK : tall ? now!.color : PINK, borderTop: `5px solid ${INK}`, fontSize: bandSize }}>{band}</div>
    </div>
  ) };
}
