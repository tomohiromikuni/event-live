import type { Extracted } from './extract';
import { placeMatches } from './dedupe';

/**
 * 自動収集の候補を既存のイベントに反映するときの「変更点」。
 * 候補に値がある項目だけを比べる（候補が null＝ページに書かれていない項目は、既存の値を消さない）。
 * 既定でチェックを入れるのは「いま空欄の項目」と「開催日」（毎年開催の次回日程など）。
 * すでに入っている内容を上書きする項目・開催状況は、管理者が見比べてチェックする。
 */
export const MERGE_FIELDS = [
  ['dates', '開催日'], ['time_text', '時間'], ['status', '開催状況'], ['venue_name', '会場'], ['address', '住所'],
  ['access', 'アクセス'], ['nearest_station', '最寄り駅'], ['parking_info', '駐車場'], ['shuttle_info', 'シャトルバス'],
  ['traffic_info', '交通規制・周辺道路'], ['toilet_info', 'トイレ'], ['food_info', '飲食エリア'], ['ticket_info', '料金'],
  ['organizer', '主催'], ['official_url', '公式サイト'],
] as const;
export type MergeKey = (typeof MERGE_FIELDS)[number][0];

const STATUS_LABEL: Record<string, string> = { scheduled: '開催予定', canceled: '中止', postponed: '延期' };

export type Diff = { key: MergeKey; label: string; current: string; next: string; defaultOn: boolean };

export function candidateDiff(ev: Record<string, unknown>, d: Extracted): Diff[] {
  const out: Diff[] = [];
  for (const [key, label] of MERGE_FIELDS) {
    let cur = '', next = '';
    if (key === 'dates') {
      if (!d.start_date) continue;
      cur = `${ev.start_date}〜${ev.end_date}`; next = `${d.start_date}〜${d.end_date ?? d.start_date}`;
    } else if (key === 'status') {
      if (!d.status || d.status === 'unknown') continue;
      cur = STATUS_LABEL[String(ev.status)] ?? String(ev.status); next = STATUS_LABEL[d.status] ?? d.status;
    } else {
      const v = (d as unknown as Record<string, string | null>)[key];
      if (!v) continue;
      cur = String(ev[key] ?? ''); next = v;
    }
    if (cur.trim() === next.trim()) continue;
    out.push({ key, label, current: cur, next, defaultOn: key === 'dates' || (key !== 'status' && !cur.trim()) });
  }
  return out;
}

/** チェックされた項目を events の列と値に変換する（一覧にない項目・空の値は無視） */
export function mergeColumns(d: Extracted, keys: string[]): [string, string][] {
  const cols: [string, string][] = [];
  for (const k of new Set(keys)) {
    if (k === 'dates') {
      if (d.start_date) cols.push(['start_date', d.start_date], ['end_date', d.end_date ?? d.start_date]);
    } else if (k === 'status') {
      if (d.status === 'scheduled' || d.status === 'canceled' || d.status === 'postponed') cols.push(['status', d.status]);
    } else if (MERGE_FIELDS.some(([f]) => f === k)) {
      const v = (d as unknown as Record<string, string | null>)[k];
      if (v) cols.push([k, v]);
    }
  }
  return cols;
}

/**
 * 重複の候補を自動でまとめる（運営者の判断・2026-11）：既存のイベントと同じと判定された候補は、
 * 既存のイベントの**空欄の項目だけ**を候補の値で埋めて「まとめ済み（merged）」にする。
 * すでに入っている値・開催日・開催状況は上書きしない（違いがあっても掲載中の内容を優先）。
 * 開催日が重ならない（例：毎年開催の次の回）・都道府県が違うものは、管理者の確認に残す。
 */
/** 確認待ちの候補を片づける（候補はためない方針）：重複はまとめ、それ以外は自動公開を試す。公開できない（開催日・都道府県が不明）ものは却下 */
export async function settlePendingCandidates(limit = 100): Promise<{ merged: number; published: number; rejected: number }> {
  const { q } = await import('../db');
  const { tryAutoPublish } = await import('./publish');
  const merged = await autoMergeDuplicates(limit);
  const rows = await q<{ id: number; match_event_id: number | null }>(`SELECT id, match_event_id FROM event_candidates WHERE status = 'pending' ORDER BY id LIMIT $1`, [limit]);
  let published = 0, rejected = 0;
  for (const r of rows) {
    if (r.match_event_id) continue; // 別の回・別の場所かもしれない重複は、念のため確認に残す
    const res = await tryAutoPublish(r.id, false).catch((e) => String(e));
    if (res === 'published') published++;
    else { await q("UPDATE event_candidates SET status = 'rejected', updated_at = $1 WHERE id = $2 AND status = 'pending'", [Date.now(), r.id]); rejected++; }
  }
  return { merged, published, rejected };
}

export async function autoMergeDuplicates(limit = 200): Promise<number> {
  const { q } = await import('../db');
  const { todayJST } = await import('../dates');
  const rows = await q<{ id: number; data: string; match_event_id: number }>(
    `SELECT id, data, match_event_id FROM event_candidates WHERE status = 'pending' AND match_event_id IS NOT NULL ORDER BY id LIMIT $1`, [limit]);
  let n = 0;
  for (const c of rows) {
    const ev = (await q<Record<string, unknown>>('SELECT * FROM events WHERE id = $1', [c.match_event_id]))[0];
    if (!ev) continue;
    const d = JSON.parse(c.data) as Extracted;
    const s = String(ev.start_date), e = String(ev.end_date), ds = d.start_date ?? '', de = d.end_date ?? ds;
    const overlap = !!ds && ds <= e && de >= s;
    if (!overlap || !placeMatches(d, ev as { name: string; prefecture: string; venue_name: string; official_url: string })) continue; // 別の回・別の場所かもしれない → 確認に残す
    const fill = candidateDiff(ev, d).filter((x) => x.key !== 'dates' && x.key !== 'status' && !x.current.trim());
    const cols = mergeColumns(d, fill.map((x) => x.key));
    if (cols.length) {
      const sets = cols.map(([col], i) => `${col} = $${i + 1}`);
      await q(`UPDATE events SET ${sets.join(', ')}, source_checked_at = $${cols.length + 1}, updated_at = $${cols.length + 2} WHERE id = $${cols.length + 3}`,
        [...cols.map(([, v]) => v), todayJST(), Date.now(), c.match_event_id]);
    }
    await q("UPDATE event_candidates SET status = 'merged', event_id = $1, updated_at = $2 WHERE id = $3", [c.match_event_id, Date.now(), c.id]);
    n++;
  }
  return n;
}
