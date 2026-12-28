import { NextResponse } from 'next/server';
import { one, q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { ipHash } from '@/lib/posting';
import { isStaffOrBot } from '@/lib/staff';
import { checkNote, cleanPicks } from '@/lib/wantOptions';

const PER_DAY = 60; // 1回線・1日に新しく答えられる数（会場のWi-Fiは同じ回線になるので多め）

/**
 * 「ほかに何が知りたいですか？」の答え。押すたびに同じ答え（rid＝画面を開くたびに作る使い捨ての番号）を書き直す。
 * だれが押したか（匿名ID・IP）は答えに残さない。大量送信の防止の数だけ、日ごとの別の表（want_limits）で数えて翌日以降に消す。
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { eventId?: unknown; rid?: unknown; seq?: unknown; picks?: unknown; note?: unknown } | null;
  if (!b || !Number.isInteger(b.eventId) || typeof b.rid !== 'string' || !/^[0-9a-f]{32}$/.test(b.rid) || !Number.isInteger(b.seq)) return NextResponse.json({ ok: false, error: '送れませんでした' }, { status: 400 });
  const picks = cleanPicks(b.picks), { note, error } = checkNote(typeof b.note === 'string' ? b.note.slice(0, 500) : '');
  if (error) return NextResponse.json({ ok: false, error }, { status: 400 });
  if (await isStaffOrBot()) return NextResponse.json({ ok: true });
  const now = Date.now(), day = todayJST();
  const seq = b.seq as number;
  if (seq < 1 || seq > 60) return NextResponse.json({ ok: false, error: '送れませんでした' }, { status: 400 });
  // 直せるのは、答えはじめてから1時間・60回まで。届く順番が入れ替わっても、あとに押したほう（seq の大きいほう）を残す
  const old = await one<{ id: number }>('SELECT id FROM wants WHERE rid = $1', [b.rid]);
  if (old) {
    await q(`UPDATE wants SET picks = CASE WHEN edits < $3 THEN $2 ELSE picks END, note = CASE WHEN $4 <> '' THEN $4 ELSE note END, edits = GREATEST(edits, $3)
      WHERE id = $1 AND created_at > $5`, [old.id, picks.join(','), seq, note, now - 3600e3]);
    return NextResponse.json({ ok: true });
  }
  if (!picks.length && !note) return NextResponse.json({ ok: true });
  const lim = await one<{ n: number }>(`INSERT INTO want_limits (day, ip_hash, n) VALUES ($1, $2, 1)
    ON CONFLICT (day, ip_hash) DO UPDATE SET n = want_limits.n + 1 RETURNING n`, [day, await ipHash()]);
  if (Number(lim?.n ?? 0) > PER_DAY) return NextResponse.json({ ok: false, error: '今日はこれ以上送れません' }, { status: 429 });
  await q(`INSERT INTO wants (event_id, rid, picks, note, edits, created_at)
    SELECT id, $2, $3, $4, $6, $5 FROM events WHERE id = $1 AND published = 1
    ON CONFLICT (rid) DO UPDATE SET picks = EXCLUDED.picks, edits = EXCLUDED.edits WHERE wants.edits < EXCLUDED.edits`, [b.eventId as number, b.rid, picks.join(','), note, now, seq]);
  return NextResponse.json({ ok: true });
}
