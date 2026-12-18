import 'server-only';
import { q } from './db';
import { addDays, todayJST } from './dates';
import { notTarget } from './collect/publish';
import { sameName } from './collect/police';
import { isLongRun } from './priority';

export type BigMissing = { pref: string; name: string; place: string; start: string; end: string; from: string; reason: string; eventId?: number };

/**
 * 大きいと分かっているのに、まだ公開できていないイベント（2026-12・運営者の依頼：本当に必要なものは必ず入れる）。
 * 大きい＝警察の交通規制のお知らせに載っている・まとめサイトの名簿で「大」。開催30日以内・終わっていないもの。
 * 理由（まだ掲載していない／会場の場所が分からない／駐車場・トイレが見つからない／地図づくり待ち）を添える。管理画面のホームに出す。
 */
export async function bigMissing(today = todayJST()): Promise<BigMissing[]> {
  const until = addDays(today, 30);
  const police = await q<{ pref: string; name: string; place: string; start_date: string; end_date: string; tries: number }>(
    `SELECT pref, name, place, start_date, end_date, tries FROM police_events WHERE start_date <> '' AND start_date <= $2 AND (end_date = '' OR end_date >= $1)`, [today, until]);
  const portal = await q<{ pref: string; name: string; city: string; start_date: string; end_date: string; tries: number }>(
    `SELECT pref, name, city, start_date, end_date, tries FROM portal_events WHERE (size = '大' OR police = 1) AND status <> 'skip'
      AND start_date <> '' AND start_date <= $2 AND end_date >= $1`, [today, until]);
  const items = [
    ...police.map((r) => ({ pref: r.pref, name: r.name, place: r.place, start: r.start_date, end: r.end_date || r.start_date, from: '警察の交通規制のお知らせ', tries: Number(r.tries) })),
    ...portal.map((r) => ({ pref: r.pref, name: r.name, place: r.city, start: r.start_date, end: r.end_date, from: '名簿で「大」', tries: Number(r.tries) })),
  ].filter((r) => r.pref && !notTarget(r.name) && !isLongRun(r.start, r.end));
  const events = await q<{ id: number; prefecture: string; name: string; published: number; loc_src: string; automap_at: number }>(
    'SELECT id, prefecture, name, published, loc_src, automap_at FROM events WHERE is_sample = 0 AND end_date >= $1', [today]);
  const out: BigMissing[] = [];
  for (const r of items) {
    if (out.some((o) => o.pref === r.pref && sameName(o.name, r.name))) continue;
    const ev = events.find((e) => e.prefecture === r.pref && sameName(e.name, r.name));
    if (ev?.published) continue;
    const reason = !ev ? (r.tries ? `まだ掲載していない（公式サイトを${r.tries}回探した・見つからなければ1週間おきに3回まで探し直します）` : 'まだ掲載していない（公式サイトを探す順番待ち）')
      : ev.loc_src === 'none' ? '会場の場所が分からないため非公開'
      : !Number(ev.automap_at) ? '地図づくり待ち（自動で進みます）'
      : '駐車場・トイレの場所が見つからないため非公開';
    out.push({ pref: r.pref, name: r.name, place: r.place, start: r.start, end: r.end, from: r.from, reason, eventId: ev?.id });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start)).slice(0, 40);
}
