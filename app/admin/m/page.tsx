import { newYearRush } from '@/lib/indexRank';
import { one, q } from '@/lib/db';
import { addDays, todayJST } from '@/lib/dates';
import { pendingCounts } from '@/lib/admin-data';
import { collectProblems, collectSupply } from '@/lib/collectHealth';
import { getSetting, setSetting } from '@/lib/collect/run';
import MHead from './MHead';
import { liveList, md, wd } from '@/lib/liveList';
import FloorSwitch from '../FloorSwitch';
import { sweepProgress, sweepStatus } from '@/lib/collect/sweep';
import { tickText } from '@/lib/tickText';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { XPostLink } from '@/components/admin/XPostLink';
import StoryButton from '@/components/admin/StoryButton';
import { STORY_COLS, storyOf, type StoryRow } from '@/lib/sns/story';
import { showTimes, startsSoon } from '@/lib/gateFirst';
import { closedOn, gatePlan, homePlan, hotAgain, liveSets, rewordDrafts, KIND_LABEL, rankDrafts, X_DAY, X_MUST } from '@/lib/sns/compose';
import { BubbleMark } from '@/components/Logo';
import { GscSummary, indexRequestState, SC_HOME } from '../IndexRequests';
import MIndexList from './MIndexRow';

async function liveDone(f: FormData) {
  'use server';
  await requireAdmin();
  const now = Date.now();
  await q(`UPDATE sns_posts SET status = $1, posted_at = CASE WHEN $1 = 'posted' THEN $2 ELSE posted_at END, updated_at = $2 WHERE id = $3 AND status = 'draft'`,
    [f.get('to') === 'posted' ? 'posted' : 'canceled', now, Number(f.get('id'))]);
  revalidatePath('/admin', 'layout');
}

export const dynamic = 'force-dynamic';

/** 時刻（日本時間「10:15」・今日でなければ「12/12 10:15」） */
function hm(ms: number) {
  const d = new Date(ms + 9 * 3600e3), z = (x: number) => String(x).padStart(2, '0');
  const t = `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
  return d.toISOString().slice(0, 10) === todayJST() ? t : `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${t}`;
}
function ago(ms: number) {
  const m = Math.floor((Date.now() - ms) / 60000);
  return m < 1 ? 'たった今' : m < 60 ? `${m}分前` : m < 1440 ? `${Math.floor(m / 60)}時間前` : `${Math.floor(m / 1440)}日前`;
}

/**
 * スマホ用の管理ページ（運営者の依頼 2026-12）：見るだけ。今日の閲覧数・投稿数・自動収集が止まっていないか・問い合わせの未対応。
 * スマホで /admin を開くとここへ。操作はパソコン版で。
 */
/** インスタはいったん休み（運営者の判断 2027-01-01：フォロワーがいないうちは X に集中）。true にすると「📷 本日のインスタ」が戻る */
const INSTA: boolean = false;
export default async function AdminMobile() {
  const today = todayJST(), weekAgo = addDays(today, -7);
  const todayMs = Date.parse(`${today}T00:00:00+09:00`);
  const [v, vPrev, posts, fresh, counts, problems, pubNow] = await Promise.all([
    one<{ views: number; visitors: number }>('SELECT COALESCE(SUM(views), 0)::int AS views, COALESCE(SUM(visitors), 0)::int AS visitors FROM event_views WHERE day = $1', [today]),
    one<{ views: number }>('SELECT COALESCE(SUM(views), 0)::int AS views FROM event_views WHERE day = $1', [weekAgo]),
    one<{ n: number; last: number | null }>("SELECT COUNT(*)::int AS n, MAX(created_at) AS last FROM (SELECT event_id, ip_hash, hidden, created_at FROM reports UNION ALL SELECT event_id, ip_hash, hidden, created_at FROM goods_reports) r WHERE hidden = 0 AND ip_hash <> 'seed' AND created_at >= $1", [todayMs]),
    one<{ n: number; pub: number; last: string | null }>(`SELECT COUNT(*) FILTER (WHERE created_at >= $1)::int AS n, COUNT(*) FILTER (WHERE created_at >= $1 AND published = 1)::int AS pub,
      MAX(created_at)::text AS last FROM events WHERE is_sample = 0`, [todayMs]),
    pendingCounts(),
    collectProblems().catch(() => [] as string[]),
    // 公開中のイベント（終わったものは除く・運営者の依頼 2026-12）
    // 非公開（まだ終わっていないもの・地図づくり待ち・駐車場やトイレが見つからない・対象外など）も並べる（運営者の依頼 2026-12）
    one<{ n: number; hidden: number }>(`SELECT COUNT(*) FILTER (WHERE published = 1)::int AS n, COUNT(*) FILTER (WHERE published = 0)::int AS hidden
      FROM events WHERE is_sample = 0 AND (end_date IS NULL OR end_date = '' OR end_date >= $1)`, [today]),
  ]);
  // 定期実行が止まっていないか（自動収集・名簿・AIで探すのどれかが3時間以上動いていない）
  const jobs: [string, string][] = [['collect', '自動収集'], ['portal', 'まとめサイトの名簿'], ['discover', 'AIで探す']];
  for (const [k, label] of jobs) {
    const t = Number(await getSetting(`tick_last_${k}`, '0')) || 0;
    if (!t || Date.now() - t > 3 * 3600e3) problems.push(`「${label}」が${t ? `${ago(t)}から` : 'ずっと'}動いていません`);
  }
  const lastNew = fresh?.last ? Number(fresh.last) : 0; // 24時間以上入っていないときは collectProblems が理由つきで出す
  const ok = problems.length === 0;
  // いま何をしているか（止まって見えても進んでいることがある）
  const sw = await sweepStatus().catch(() => null);
  const prog = await sweepProgress().catch(() => null);
  const supply = await collectSupply().catch(() => null);
  const lastCollect = tickText('collect', await getSetting('tick_msg_collect', '')).text;
  const lastCollectAt = Number(await getSetting('tick_last_collect', '0')) || 0;
  const diff = vPrev?.views ? Math.round(((v?.views ?? 0) / vPrev.views - 1) * 100) : null;

  await rewordDrafts().catch(() => 0); // 文の書き方を変えた直後だけ、並んでいる下書きをその場で書きかえる（ふだんは何もしない）
  // 「現地の投稿」の X の下書き（1時間で消える・運営者の判断 2026-12 案A：スマホのいちばん上に出す）
  const live = await q<StoryRow & { id: number; created_at: number }>(`SELECT p.id, p.text, p.kind, p.created_at, ${STORY_COLS} FROM sns_posts p JOIN events e ON e.id = p.event_id JOIN genres g ON g.id = e.genre_id
    WHERE p.status = 'draft' AND p.kind = 'live' ORDER BY p.created_at DESC LIMIT 5`).catch(() => []);
  // 本日の X 投稿（当日案内・前日案内・中止など＝現地の投稿以外の下書き。運営者の依頼 2026-12：閲覧数の上に）
  const xRows = await q<StoryRow & { id: number }>(`SELECT p.id, p.text, p.kind, ${STORY_COLS} FROM sns_posts p JOIN events e ON e.id = p.event_id JOIN genres g ON g.id = e.genre_id
    WHERE p.status = 'draft' AND p.kind <> 'live' ORDER BY CASE p.kind WHEN 'status' THEN 0 WHEN 'home' THEN 1 WHEN 'end' THEN 1 WHEN 'gate' THEN 1 WHEN 'pre' THEN CASE WHEN g.slug IN ('music', 'sports') THEN 2 ELSE 4 END WHEN 'today' THEN 3 ELSE 4 END, p.created_at, p.id LIMIT 200`).catch(() => []);
  const hm = (t: number) => new Date(t + 9 * 3600e3).toISOString().slice(11, 16).replace(/^0/, '');
  // 本日のインスタ（運営者の依頼 2026-12-31）：X に出す前のものも、出したものも全部。これから始まるライブ・試合を早い順に先に、明日のものは後ろに
  const igRows = !INSTA ? [] : (await q<StoryRow & { id: number }>(`SELECT p.id, p.text, p.kind, ${STORY_COLS} FROM sns_posts p JOIN events e ON e.id = p.event_id JOIN genres g ON g.id = e.genre_id
    WHERE (p.status = 'draft' OR (p.status = 'posted' AND p.posted_at >= $1)) AND p.kind NOT IN ('live', 'status', 'home', 'end') AND e.published = 1 AND e.end_date >= $2
    ORDER BY CASE p.kind WHEN 'pre' THEN 1 ELSE 0 END, p.created_at, p.id LIMIT 200`, [todayMs, today]).catch(() => []))
    .filter((d, i, a) => a.findIndex((x) => x.slug === d.slug) === i).flatMap((d) => {
      const s = storyOf(d, today); if (!s) return [];
      const at = d.kind === 'pre' || !['music', 'sports'].includes(d.genre_slug) ? undefined : showTimes(d.time_text ?? '', today).start.map((m) => Date.parse(`${today}T00:00:00+09:00`) + m * 60_000).find((x) => x > Date.now());
      return [{ slug: d.slug, s, at, pre: d.kind === 'pre' }];
    }).sort((a, b) => (a.at ?? Infinity) === (b.at ?? Infinity) ? 0 : (a.at ?? Infinity) - (b.at ?? Infinity));
  const igRow = (d: (typeof igRows)[number]) => <div key={d.slug} className="am-igrow"><span className="am-igname">{d.at ? <small>{hm(d.at)}〜</small> : d.pre ? <small>明日</small> : null}{d.s.name}</span><StoryButton id={d.slug} story={d.s} /></div>;
  const ig = (d: StoryRow & { id: number }) => { const s = INSTA && storyOf(d, today); return s && <StoryButton id={`live${d.id}`} story={s} />; };
  // 1時間以内に始まるものは赤くして、いちばん上に（運営者の依頼 2026-12-31）
  const xAll = xRows.map((d) => ({ ...d, soon: d.kind === 'status' || d.kind === 'home' || d.kind === 'end' || d.status !== 'scheduled' || closedOn(d.time_text, today) ? null : startsSoon(d) }));
  const xPosted = (await q<{ n: number }>("SELECT COUNT(*)::int AS n FROM sns_posts WHERE status = 'posted' AND posted_at >= $1", [todayMs]).catch(() => [{ n: 0 }]))[0]?.n ?? 0;
  // まず出す20件と、自分で選ぶ分（運営者の依頼 2027-01-01）：いま大事な順。時間の決まっているもの（入場1時間前・終わるころなど）は20件を超えても必ず上に
  const rank = await rankDrafts().catch(() => null);
  const xDrafts = xAll.filter((d) => !rank || rank.has(d.id)).map((d) => ({ ...d, text: rank?.get(d.id)?.text ?? d.text, timely: !rank?.get(d.id)?.spare && (!!d.soon || !!rank?.get(d.id)?.timely), spare: !!rank?.get(d.id)?.spare }))
    .sort((a, b) => (rank ? rank.get(b.id)!.score - rank.get(a.id)!.score : 0) || (a.soon ?? Infinity) - (b.soon ?? Infinity) || a.id - b.id);
  const mustSaved = (await getSetting('x_must', '')).split(':'), mustIds = new Set(mustSaved[0] === today ? (mustSaved[1] ?? '').split(',').filter(Boolean).map(Number) : []);
  const mustDone = mustIds.size ? (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM sns_posts WHERE status = 'posted' AND posted_at >= $1 AND id IN (${[...mustIds].join(',')})`, [todayMs]))[0]?.n ?? 0 : 0;
  const xMust = xDrafts.filter((d, i) => d.timely || (!d.spare && i < Math.min(X_MUST - mustDone, Math.max(0, X_DAY - xPosted)))), xRest = xDrafts.filter((d) => !xMust.includes(d));
  if (xMust.some((d) => !mustIds.has(d.id))) await setSetting('x_must', `${today}:${[...mustIds, ...xMust.map((d) => d.id).filter((i) => !mustIds.has(i))].join(',')}`);
  // これからできる「入場1時間前」の投稿（いつ見ればよいか分かるように・2026-12-29）
  const gates = (await gatePlan(today).catch(() => [])).filter((g) => g.at - Date.now() > 75 * 60_000);
  const homes = (await homePlan(today).catch(() => [])).filter((g) => g.at - Date.now() > 10 * 60_000); // これからできる「終わるころ」の投稿（2026-12-31）
  const sets = await liveSets().catch(() => []); // ライブごとの「前日・当日・終了後」（運営者の依頼 2027-01-01）
  const setMark = (x: (typeof sets)[number]['pre']) => (x.s === 'posted' ? '✅' : x.s === 'draft' ? '📝' : x.s === 'later' ? `${hm(x.at!)}〜` : x.s === 'unknown' ? '未確認' : '—');
  const again = await hotAgain().catch(() => []); // よく見られているものを、もう一度 X に（運営者の依頼 2026-12-31）
  const xRow = (d: (typeof xDrafts)[number]) => (
          <div key={d.id} className={`am-xrow${d.soon ? ' soon' : ''}`}>
            {d.soon && <div className="am-xsoon">⏰ {hm(d.soon)}開始・あと{Math.max(1, Math.ceil((d.soon - Date.now()) / 60_000))}分</div>}
            <details className="am-xd">
              <summary><span className="am-kind">{KIND_LABEL[d.kind] ?? d.kind}</span><span className="am-xname">{d.name}</span></summary>
              <p className="am-live-text">{d.text}</p>
            </details>
            <div className="am-xacts">
              <XPostLink id={d.id} text={d.text} className="am-xbtn">X で投稿</XPostLink>
              <form action={liveDone}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value="canceled" /><button className="am-xmini am-mini-ghost" title="出さない">×</button></form>
            </div>
          </div>
        );
  const xLeft = Math.max(0, X_DAY - xPosted);
  const num = (n: number) => n.toLocaleString('ja-JP');
  const lastLine = lastCollect.length > 110 ? `${lastCollect.slice(0, 110)}…` : lastCollect;

  const wants = (await q<{ n: number }>('SELECT COUNT(*)::int AS n FROM wants WHERE created_at >= $1 AND (picks <> \'\' OR note <> \'\')', [Date.now() - 7 * 86400e3]).catch(() => [{ n: 0 }]))[0]?.n ?? 0;
  // ライブ日程：近い順に6件だけホームに直接（運営者の依頼 2027-01-01・1行のリンクだけでは気づかれなかった）
  const lives = await liveList().catch(() => []);
  const gsc = await indexRequestState().catch(() => null);
  return (
    <div className="admin-m">
      <MHead />

      {live.length > 0 && <section className="am-card am-live">
        <p className="am-live-t">🔥 いま現地の投稿があります</p>
        <p className="am-sub">X で知らせましょう（0円）。下書きは1時間で消えます。</p>
        {live.map((d) => {
          const left = Math.max(0, 60 - Math.floor((Date.now() - Number(d.created_at)) / 60000));
          return (
            <div key={d.id} className="am-live-item">
              <p className="am-iname">{d.name}<small>　あと約{left}分</small></p>
              <p className="am-live-text">{d.text}</p>
              <XPostLink id={d.id} text={d.text} className="am-btn am-btn-x">X で投稿する</XPostLink>
              <div className="am-live-acts">
                {ig(d)}
                <form action={liveDone}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value="canceled" /><button className="am-mini am-mini-ghost">出さない</button></form>
              </div>
            </div>
          );
        })}
      </section>}

      {igRows.length > 0 && <section className="am-card am-xday">
        <div className="am-xhead"><span className="am-label">📷 本日のインスタ</span><span className="am-xcount">{igRows.length}件</span></div>
        <p className="am-sub">画像と投稿文ができます。1日5〜8件がおすすめです</p>
        {igRows.slice(0, 5).map(igRow)}
        {igRows.length > 5 && <details className="am-gates"><summary>ほかの{igRows.length - 5}件</summary><div>{igRows.slice(5).map(igRow)}</div></details>}
      </section>}

      <section className="am-card am-xday">
        <div className="am-xhead"><span className="am-label">📣 本日の投稿（X）</span><span className="am-xcount">{xDrafts.length ? `${xDrafts.length}件` : 'なし'}{xPosted > 0 && <small>・済 {xPosted}</small>}</span></div>
        {xDrafts.length === 0 && <p className="am-sub">朝6時・昼11時・夕方15時ごろに自動でできます</p>}
        <p className="am-xquota">きょうは <b>あと{xLeft}件</b> 出せます<small>（X の上限は1日{X_DAY}件・出した {xPosted}件）</small></p>
        {xLeft === 0 && <p className="am-sub">今日の分はここまでです。続きは明日どうぞ</p>}
        {xMust.length > 0 && <><p className="am-xsec must">⭐ まず出す {xMust.length}件<small>上から順に・30分に5件まで</small></p>{xMust.map(xRow)}</>}
        {xMust.length === 0 && mustDone > 0 && <p className="am-xsec must">✅ まず出す分は、ぜんぶ出しました</p>}
        {xRest.length > 0 && <details className="am-xrest"><summary>✋ 自分で選ぶ（候補 {xRest.length}件）</summary><p className="am-sub">{Math.max(0, xLeft - xMust.length) ? `この中から、あと${Math.min(xRest.length, xLeft - xMust.length)}件まで出せます` : '上の分で、今日の上限になります'}</p>{xRest.filter((d) => !d.spare).map(xRow)}{xRest.some((d) => d.spare) && <><p className="am-sub" style={{ fontWeight: 800 }}>⛩️ 余ったら：初詣など（{xRest.filter((d) => d.spare).length}件）</p>{xRest.filter((d) => d.spare).map(xRow)}</>}</details>}
        {sets.length > 0 && <details className="am-gates am-sets"><summary>🎤 ライブの3回セット（前日・当日・終了後）{sets.length}件</summary>
          <table><thead><tr><th>ライブ</th><th>前日</th><th>当日</th><th>終了後</th></tr></thead><tbody>{sets.map((x) => <tr key={`${x.id}-${x.tomorrow}`}><td>{x.tomorrow && <small>明日</small>}{x.name}</td><td>{setMark(x.pre)}</td><td>{setMark(x.day)}</td><td>{setMark(x.end)}</td></tr>)}</tbody></table>
          <p>✅ 出した・📝 下書きあり・— 出していません・時刻は下書きが出る目安・未確認＝開演時刻が分からず、終了後は出ません</p></details>}
        {gates.length > 0 && <details className="am-gates"><summary>⏰ 入場1時間前の投稿：つぎは {hm(gates[0].at - 60 * 60e3)}ごろ（のこり{gates.length}件）</summary><ul>{gates.map((g) => <li key={g.e.id}><b>{hm(g.at - 60 * 60e3)}ごろ</b> {g.e.name}</li>)}</ul></details>}
        {homes.length > 0 && <details className="am-gates"><summary>🚶 終わるころの投稿：つぎは {hm(homes[0].at)}ごろ（のこり{homes.length}件）</summary><ul>{homes.map((g) => <li key={`${g.e.id}-${g.at}`}><b>{hm(g.at)}ごろ</b> {g.e.name}</li>)}</ul><p>そのあと「終わった時間を教えてください」の下書きも出ます（だれかが時刻を投稿したとき。無ければ45分ほどあと）</p></details>}
        {again.length > 0 && <div className="am-again">
          <p className="am-again-t">🔁 よく見られています・もう一度出せます</p>
          {again.map((a) => <div key={a.id} className="am-xrow">
            <details className="am-xd"><summary><span className="am-kind">きょう{a.views}回</span><span className="am-xname">{a.name}</span></summary><p className="am-live-text">{a.text}</p></details>
            <div className="am-xacts"><XPostLink event={a.id} again text={a.text} className="am-xbtn">もう一度 X で投稿</XPostLink><small className="am-again-l">前回 {hm(a.last)}</small></div>
          </div>)}
        </div>}
      </section>

      {lives.length > 0 && <section className="am-card am-xday">
        <div className="am-xhead"><span className="am-label">🎤 ライブ日程</span><span className="am-xcount">{lives.length}件</span></div>
        {lives.slice(0, 6).map((r) => <a key={r.id} href={`/events/${r.slug}`} className="am-lv">
          <span className="d">{r.day === today ? '今日' : md(r.day)}<small>{r.day === today ? md(r.day) : wd(r.day)}</small></span>
          <span className="n"><b>{r.name}</b><small>{r.hall}・{r.start ? `${r.start}開演` : '開演は未確認'}</small></span>
        </a>)}
        <a href="/admin/m/lives" className="am-lv-all">全部見る（{lives.length}件） ›</a>
      </section>}

      {gsc && (gsc.rows.length > 0 || gsc.doneToday > 0 || gsc.check.state !== 'none') && <section className="am-card am-xday">
        <div className="am-xhead"><span className="am-label">🔎 Google に登録</span><span className="am-xcount">{gsc.rows.length ? `のこり${gsc.rows.length}件` : ''}{gsc.doneToday ? ` · 済 ${gsc.doneToday}` : ''}</span></div>
        <GscSummary c={gsc.check} />
        {newYearRush(today) && <p className="am-sub" style={{ fontWeight: 800 }}>{gsc.nyLeft ? `🎍 年末年始を先に（まだコピーしていないもの：のこり${gsc.nyLeft}件）` : '✅ 年末年始は全部コピー済み。いまは1〜2月の有名な行事です'}</p>}
        {gsc.urgent > 0 && !newYearRush(today) && <p className="am-sub" style={{ fontWeight: 800, color: '#b45309' }}>⏰ 開催まで3週間以内で、まだ申請していないページ：のこり{gsc.urgent}件</p>}
        {gsc.rows.length > 0 && <p className="am-sub">「コピーして開く」→ Search Console の上の「URL を検査」欄に貼り付け → 結果が出たら「インデックス登録をリクエスト」。押した時点で済みになって消えます</p>}
        <MIndexList rows={gsc.rows} home={SC_HOME} />
      </section>}

      <section className="am-card">
        <p className="am-time">🕒 {hm(Date.now())} 時点の今日の数字</p>
        <div className="am-block">
          <div className="am-row"><span className="am-label">📅 公開中のイベント</span><b>{num(pubNow?.n ?? 0)}<small>件</small></b></div>
          <p className="am-sub">非公開 <b>{num(pubNow?.hidden ?? 0)}</b>件（終わっていないもの）</p>
          <p className="am-sub">今日増えた <b className={fresh?.pub ? 'am-up' : ''}>+{fresh?.pub ?? 0}</b>件{(fresh?.n ?? 0) > (fresh?.pub ?? 0) ? `（取り込み ${fresh?.n}件のうち）` : ''}</p>
        </div>
        <a href="/admin/m/views" className="am-tap am-block">
          <div className="am-row"><span className="am-label">👀 閲覧数</span><b>{num(v?.views ?? 0)}<small>回</small></b></div>
          <p className="am-sub">見た人 <b>{num(v?.visitors ?? 0)}</b>人</p>
          {vPrev?.views ? <p className="am-sub">先週の同じ曜日 {num(vPrev.views)}回{diff !== null && <span className={diff >= 0 ? 'am-up' : 'am-down'}>（{diff >= 0 ? '+' : ''}{diff}%）</span>}</p> : null}
          {(v?.views ?? 0) > 0 && <span className="am-hint">どこが・何経由で見られた？ ›</span>}
        </a>
        <a href="/admin/m/posts" className="am-tap am-block">
          <div className="am-row"><span className="am-label">✍️ 投稿数</span><b>{posts?.n ?? 0}<small>件</small></b></div>
          <p className="am-sub">{posts?.last ? `最後の投稿 ${ago(Number(posts.last))}` : '今日の投稿はまだありません'}</p>
          {(posts?.n ?? 0) > 0 && <span className="am-hint">投稿を見る・X に出す ›</span>}
        </a>
      </section>

      <section className={`am-card ${ok ? 'am-ok' : 'am-ng'}`}>
        <div className="am-row"><span className="am-label">{ok ? '🟢 自動収集：動いています' : '🔴 自動収集：止まっています'}</span></div>
        <p className="am-sub">今日の新規 <b>{fresh?.n ?? 0}</b>件{fresh?.n ? `（公開 ${fresh.pub}件）` : ''}</p>
        <p className="am-sub">最後に取得 {lastNew ? hm(lastNew) : 'なし'}</p>
        {!ok && <ul className="am-list">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        {(sw?.pending || (sw && sw.new > 0) || lastCollectAt > 0 || prog?.due) && <details className="am-now">
          <summary className="am-now-t">いまの様子 ▼</summary>
          {sw?.pending && <p>⏳ まとめ探し：AI が公式サイトを探しています<br /><small>結果待ち・数時間〜1日</small></p>}
          {sw && sw.new > 0 && <p>📄 読み取り待ちのページ {sw.new}件<br /><small>15分ごとに少しずつ読みます</small></p>}
          {prog?.due && <p>🔎 今月のまとめ探し（16日）：{prog.done ? '送りました' : prog.sent ? `一部 ${prog.sent}／${prog.total}通り` : 'まだ送っていません'}{!prog.done && <><br /><small>{sw?.pending ? '前の結果を受け取ってから送ります' : '上限金額に余裕ができたら、次の定期実行で送ります'}</small></>}</p>}
          {lastCollectAt > 0 && <p>🕒 最後の自動収集（{hm(lastCollectAt)}）<br /><small>{lastLine}</small></p>}
        </details>}
        {!ok && <a href="/admin/m/pc?to=/admin/collect" className="am-link">収集状況を開く（パソコン版）›</a>}
      </section>

      <section className="am-card">
        <a href="/admin/m/inbox" className="am-row am-tap"><span className="am-label">✉️ 問い合わせ<small>未対応</small></span><b className={counts.inquiries ? 'am-alert' : ''}>{counts.inquiries}<small>件</small> ›</b></a>
        <a href="/admin/m/inbox?k=removal" className="am-row am-tap"><span className="am-label">🗑 削除依頼<small>未対応</small></span><b className={counts.removals ? 'am-alert' : ''}>{counts.removals}<small>件</small> ›</b></a>
      </section>

      <section className="am-card">
        <a href="/admin/m/wants" className="am-row am-tap"><span className="am-label">💡 知りたい情報<small>今週</small></span><b>{wants}<small>人</small> ›</b></a>
      </section>

      <FloorSwitch mobile />

      <div className="am-btns">
        <a href="/" className="am-btn am-btn-pink">イベナウのトップへ</a>
      </div>
      <p className="am-foot am-ptr-hint">↓ 画面の上で下に引くと更新</p>
      <p className="am-foot"><a href="/admin/m/pc">パソコン版を開く</a></p>
    </div>
  );
}
