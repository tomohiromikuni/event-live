import 'server-only';
import { q } from './db';
import { addDays, todayJST } from './dates';

/** 一度コピーしたページを出さない日数。毎年開催は同じURLを来年も使うので、次の開催の前には記録が外れる長さにする */
export const GSC_KEEP_DAYS = 270;

/**
 * Google への登録をお願いしたページを記録する。読んでから書くと、続けて押したときに片方が消えて同じページがまた出るため、
 * 1つの命令で書き足す（2026-12-25）
 */
export async function markGscRequested(slug: string) {
  const today = todayJST();
  await q(`INSERT INTO app_settings (key, value) VALUES ('gsc_requested', jsonb_build_object($1::text, $2::text)::text)
    ON CONFLICT (key) DO UPDATE SET value = (
      SELECT (COALESCE(jsonb_object_agg(k, d) FILTER (WHERE d >= $3), '{}'::jsonb) || jsonb_build_object($1::text, $2::text))::text
      FROM jsonb_each_text(app_settings.value::jsonb) AS x(k, d))`, [slug, today, addDays(today, -GSC_KEEP_DAYS)]);
}
