import type { Q } from '../db';
import { composePost } from '../share';

/** 北九州メッセの年越しライブ：「年が明けたら車を出せない」駐車場があるので先に知らせる（出どころ＝会場の公式の交通アクセス。V116 でページに入れた内容と同じ） */
export async function draftRampage(q: Q) {
  const [e] = await q<{ id: number; slug: string }>(`SELECT id, slug FROM events WHERE slug = 'ev-mx6h7uhcg67' AND published = 1`);
  if (!e) return;
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp').replace(/\/$/, '');
  const text = composePost([
    '12/31 THE RAMPAGE 年越しライブ（北九州メッセ）へ車で行く方へ🚗',
    '⚠️ AIM地下駐車場は24時〜朝7:30、車を出せません（公式）',
    '🅿️ 西日本総合展示場駐車場は24時間',
    '館内のトイレの場所はこちら👇',
  ], `${base}/events/${e.slug}?ref=x_auto`, ['#イベナウ', '#THERAMPAGE', '#北九州メッセ'], 240);
  const now = Date.now();
  await q(`INSERT INTO sns_posts (event_id, channel, kind, text, dedupe_key, status, snapshot, created_at, updated_at) VALUES ($1, 'x', 'new', $2, $3, 'draft', '', $4, $4) ON CONFLICT (dedupe_key) DO NOTHING`, [e.id, text, `new:${e.id}`, now]);
}
