import 'server-only';
import { revalidatePath } from 'next/cache';
import { q } from './db';
import { requireAdmin } from './admin';

/**
 * 対応する。同じイベントへの未対応の依頼は、まとめて同じ対応にする。
 * unpublish: イベントを非公開にして対応済み（データは残るので、編集画面からいつでも公開に戻せる）
 * keep: 掲載は続けたまま対応済み（内容を確認し、停止しないと判断した場合）
 * reopen: 未対応に戻す（イベントの公開状態は変えない）
 */
export async function resolveRemoval(f: FormData, action: 'unpublish' | 'keep' | 'reopen') {
  await requireAdmin();
  const id = Number(f.get('id'));
  const [row] = await q<{ event_id: number | null }>(`SELECT event_id FROM inquiries WHERE id = $1 AND kind = 'removal'`, [id]);
  if (!row) return;
  const now = Date.now();
  if (action === 'reopen') {
    await q(`UPDATE inquiries SET status = 'new', resolution = '', resolved_at = NULL WHERE id = $1`, [id]);
  } else {
    const resolution = action === 'unpublish' ? 'unpublished' : 'kept';
    if (action === 'unpublish' && row.event_id) {
      await q('UPDATE events SET published = 0, updated_at = $2 WHERE id = $1', [row.event_id, now]);
    }
    if (row.event_id) {
      await q(`UPDATE inquiries SET status = 'done', resolution = $2, resolved_at = $3
        WHERE kind = 'removal' AND (id = $1 OR (event_id = $4 AND status = 'new'))`, [id, resolution, now, row.event_id]);
    } else {
      await q(`UPDATE inquiries SET status = 'done', resolution = $2, resolved_at = $3 WHERE id = $1`, [id, resolution, now]);
    }
  }
  revalidatePath('/', 'layout');
}
