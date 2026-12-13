/**
 * 「定期実行の様子」の結果を、人が読める1行にする（運営者の依頼 2026-12：{"done":true,…} のままでは読みにくい）。
 * 戻り値の ok=false は、エラーや ⚠️ を含む（赤で出す）。
 */
type Obj = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function tickText(key: string, raw: string): { text: string; ok: boolean } {
  let s = raw.trim();
  const manual = s.startsWith('（手動）');
  if (manual) s = s.slice('（手動）'.length);
  let secs = '';
  const m = s.match(/^(\d+)秒 /);
  if (m) { secs = m[1]; s = s.slice(m[0].length); }
  let v: unknown = s;
  try { v = JSON.parse(s); } catch {
    // 途中で切れた JSON（前は300字で保存していた）からも、数字の項目だけ拾って読める文にする
    if (s.startsWith('{')) {
      const o: Obj = {};
      for (const [, k, n] of s.matchAll(/"([^"]+)":(-?\d+)/g)) o[k] = Number(n);
      const st = s.match(/"settled":\{([^}]*)\}/);
      if (st) { const so: Obj = {}; for (const [, k, n] of st[1].matchAll(/"([^"]+)":(-?\d+)/g)) so[k] = Number(n); o.settled = so; }
      if (Object.keys(o).length) v = o;
    }
  }
  let text = '';
  const items = (a: unknown[]) => a.map((x) => { const o = x as Obj; return `「${str(o.name).slice(0, 24)}」${o.message ? `：${str(o.message).slice(0, 60)}` : o.lang ? `（${str(o.lang)}）` : o.found !== undefined ? `：${num(o.found)}件` : ''}`; }).join('・');

  if (v === null || v === '' || (Array.isArray(v) && v.length === 0)) text = 'することはありませんでした';
  else if (typeof v === 'string') text = v;
  else if (Array.isArray(v)) text = `${v.length}件：${items(v)}`;
  else {
    const o = v as Obj;
    if (key === 'collect') {
      if ('読んだ' in o) {
        text = `公式ページ ${num(o.読んだ)}件を読み、新規 ${num(o.新規)}・掲載済みと同じ ${num(o.掲載済みと同じ)}・公開 ${num(o.公開)}・地図待ち ${num(o.地図待ち)}${num(o.エラー) ? `・エラー ${num(o.エラー)}` : ''}`;
        const log = (o.log as string[] | undefined)?.filter(Boolean) ?? [];
        if (log.length) text += ` ／ ${log.join(' ／ ')}`;
      } else {
        const st = (o.settled ?? {}) as Obj;
        text = `公式ページ ${num(o.extracted)}件を読み、新規 ${num(o.new_candidates)}・公開 ${num(o.published) + num(st.published)}・地図待ち ${num(o.created)}${num(st.merged) ? `・まとめた ${num(st.merged)}` : ''}${num(o.errors) ? `・エラー ${num(o.errors)}` : ''}`;
        const log = ((o.log as string[] | undefined) ?? []).filter((l) => !l.startsWith('巡回の時期'));
        if (log.length) text += ` ／ ${log.join(' ／ ')}`;
        if (o.skipped) text = str(o.skipped);
      }
    } else if (key === 'health') {
      const p = (o.problems as string[] | undefined) ?? [];
      text = p.length ? `⚠️ ${p.join(' ／ ')}` : '問題なし';
    } else if (key === 'indexnow') {
      text = o.skipped ? str(o.skipped) : num(o.sent) ? `Bing などに ${num(o.sent)}ページを知らせました` : '新しく知らせるページはありませんでした';
    } else if (key === 'discover') {
      text = [str(o.sweep) === '作業なし' ? '' : str(o.sweep), /今日の回数（0回）/.test(str(o.skipped)) ? '' : str(o.skipped), str(o.error)].filter(Boolean).join(' ／ ') || 'することはありませんでした';
    } else if ('message' in o || 'error' in o) {
      text = [str(o.name) && `「${str(o.name)}」`, str(o.message), str(o.error)].filter(Boolean).join('：') || 'することはありませんでした';
    } else text = JSON.stringify(o);
  }
  if (secs && key === 'automap' && text !== 'することはありませんでした') text = `${text}（${secs}秒）`;
  const ok = !/エラー|⚠️|失敗|error|failed|読めません|止まって/i.test(text);
  return { text: `${manual ? '（手動）' : ''}${text}`, ok };
}
