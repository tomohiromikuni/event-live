import 'server-only';
import { q } from '../db';
import { buildDrafts, rewordDrafts, saveDrafts } from './compose';
import { tryPost } from './post';
import { snsSettings } from './settings';
import { xReady } from './x';
import { todayJST } from '../dates';

/** 日本時間の「時」 */
const hourJST = () => new Date(Date.now() + 9 * 3600_000).getUTCHours();

/** 投稿してよい時間帯（夜中・早朝には投稿しない）。前日案内は夕方以降、当日案内は朝から */
function inWindow(kind: string, h: number) {
  if (kind === 'pre') return h >= 17 && h < 22;
  if (kind === 'today') return h >= 7 && h < 20;
  if (kind === 'live') return h >= 8 && h < 23;
  return false;
}

/**
 * 定期実行（15分ごと）：下書きを作り、自動投稿がONなら決まった種類を1件だけ投稿する（1回1件＝連投しない）。
 * 中止・延期は内容が重要なので、常に管理画面で確認してから手動で投稿する。
 */
export async function runSnsCron() {
  const s = await snsSettings();
  // 古くなった下書きは片づける（前日・当日の案内は作った日のうち、現地の投稿は1時間、入場1時間前・終わるころの案内は90分、終わった時間のお願いは2時間、中止・延期は7日で取り消し）
  const now = Date.now(), dayStart = Date.parse(`${todayJST()}T00:00:00+09:00`);
  await q(`UPDATE sns_posts SET status = 'canceled', updated_at = $1 WHERE status = 'draft' AND (
      (kind IN ('pre', 'today') AND created_at < $2) OR (kind = 'live' AND created_at < $3) OR (kind = 'status' AND created_at < $4) OR (kind = 'new' AND created_at < $5) OR (kind IN ('gate', 'home') AND created_at < $6) OR (kind = 'end' AND created_at < $7))`,
    [now, dayStart, now - 3600_000, now - 7 * 86400_000, now - 2 * 86400_000, now - 90 * 60_000, now - 120 * 60_000]).catch(() => {});
  await rewordDrafts();
  const created = await saveDrafts(await buildDrafts(s));
  if (!s.autoPost) return { created, posted: 0, note: '自動投稿はOFF（下書きまで）' };
  if (!xReady()) return { created, posted: 0, note: 'X の認証情報が未設定' };
  const h = hourJST();
  const kinds = s.autoKinds.filter((k) => inWindow(k, h));
  if (!kinds.length) return { created, posted: 0, note: '投稿する時間帯ではありません' };
  // 現地の投稿は新しいものから、案内は古いものから（作った順）
  const ph = kinds.map((_, i) => '$' + (i + 1)).join(', ');
  const drafts = await q<{ id: number; kind: string }>(`SELECT id, kind FROM sns_posts WHERE status = 'draft' AND kind IN (${ph})
    ORDER BY (kind = 'live') DESC, CASE WHEN kind = 'live' THEN -created_at ELSE created_at END LIMIT 5`, kinds);
  for (const d of drafts) {
    const err = await tryPost(d.id);
    if (!err) return { created, posted: 1, note: `投稿しました（#${d.id}）` };
    if (/上限|たっていません/.test(err)) return { created, posted: 0, note: err }; // 上限・間隔のときは次の回へ
  }
  return { created, posted: 0, note: drafts.length ? '投稿できる下書きはありませんでした' : '投稿待ちの下書きはありません' };
}
