'use server';
import { liveDraftUndo } from '@/lib/sns/compose';
import { dropTipItem } from '@/lib/goodsTips';
import { goodsItems, goodsShops, goodsItemsText } from '@/lib/goods';
import { autoMap, autoMapPending } from '@/lib/automap';
import { importGuideMap } from '@/lib/guidemap';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { timingSafeEqual } from 'node:crypto';
import { mapFingerprint, one, q, touchIfMapChanged, tx, type Param } from '@/lib/db';
import { adminPassword, endSession, requireAdmin, startSession } from '@/lib/admin';
import { markStaffDevice } from '@/lib/staff';
import { PREFECTURES } from '@/lib/prefectures';
import { seedSamples } from '@/lib/seed';
import type { ReportOption } from '@/lib/types';
import { SHAPE_STYLES } from '@/lib/shapes';
import { CANVAS_W } from '@/lib/canvas';
import { cleanTag, OFFICIAL_TAG } from '@/lib/hashtags';
import { enableSimpleMode, leaveSimpleMode, syncSimpleItems } from '@/lib/simple';

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const n = (f: FormData, k: string) => Number(f.get(k));
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function login(_prev: string | null, f: FormData): Promise<string | null> {
  const pw = adminPassword();
  if (pw === null) return '管理者パスワード（環境変数 ADMIN_PASSWORD）が未設定のため、ログインできません';
  const a = Buffer.from(s(f, 'password'));
  const b = Buffer.from(pw);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return 'パスワードが違います';
  await startSession();
  await markStaffDevice(); // この端末の閲覧は数えない（運営者の閲覧）
  redirect('/admin');
}

export async function logout() {
  await endSession();
  redirect('/');
}

// ---------- イベント ----------
export async function saveEvent(_prev: string | null, f: FormData): Promise<string | null> {
  await requireAdmin();
  const id = n(f, 'id') || null;
  const slug = s(f, 'slug') || `ev-${Date.now().toString(36)}`;
  const v = {
    name: s(f, 'name'), genre_id: n(f, 'genre_id'), prefecture: s(f, 'prefecture'), city: s(f, 'city'),
    venue_name: s(f, 'venue_name'), address: s(f, 'address'),
    start_date: s(f, 'start_date'), end_date: s(f, 'end_date') || s(f, 'start_date'), time_text: s(f, 'time_text'),
    summary: s(f, 'summary'), organizer: s(f, 'organizer'), official_url: s(f, 'official_url'), access: s(f, 'access'),
    nearest_station: s(f, 'nearest_station'), traffic_info: s(f, 'traffic_info'), parking_info: s(f, 'parking_info'),
    ticket_info: s(f, 'ticket_info'), extra_info: s(f, 'extra_info'),
    shuttle_info: s(f, 'shuttle_info'), toilet_info: s(f, 'toilet_info'), crowd_info: s(f, 'crowd_info'), notice: s(f, 'notice'),
    // ハッシュタグ（空欄なら自動）。記号を除いて重複をなくし、#イベナウ以外で最大3個まで保存
    hashtags: cleanHashtags(s(f, 'hashtags')), status: s(f, 'status') || 'scheduled', status_note: s(f, 'status_note'),
    image_url: s(f, 'image_url'), image_credit: s(f, 'image_credit'), is_sample: f.get('is_sample') ? 1 : 0,
    is_featured: f.get('is_featured') ? 1 : 0, special: f.get('special') ? 1 : 0, published: f.get('published') ? 1 : 0, recurring: f.get('recurring') ? 1 : 0,
    source_url: s(f, 'source_url'), source_checked_at: s(f, 'source_checked_at'),
  };
  if (!v.name) return 'イベント名は必須です';
  if (!/^[a-z0-9-]+$/.test(slug)) return 'URL用ID（スラッグ）は半角英小文字・数字・ハイフンのみ使えます';
  if (slug.length < 3 || slug.length > 60 || /^-|-$|--/.test(slug)) return 'URL用IDは3〜60文字で、先頭・末尾・連続のハイフンは使えません';
  if (!PREFECTURES.includes(v.prefecture)) return '都道府県を選択してください';
  if (!DATE_RE.test(v.start_date) || !DATE_RE.test(v.end_date) || v.end_date < v.start_date) return '開催日が不正です';
  if (!['scheduled', 'canceled', 'postponed'].includes(v.status)) return '開催状況が不正です';
  for (const u of [v.official_url, v.source_url, v.image_url]) if (u && !/^https?:\/\//.test(u)) return 'URLは http(s):// から入力してください';
  // 掲載基準: 会場マップがあるイベントだけを公開する（施設3件以上、うちトイレか駐車場が1件以上）
  if (v.published) {
    const why = id ? await publishBlocker(id, v) : PUBLISH_RULE_MSG;
    if (why) return why;
  }
  const cats = f.getAll('categories').map(Number).filter(Boolean);

  let eventId: number;
  try {
    eventId = await tx(async (tq) => {
      const cols = Object.keys(v);
      const vals = Object.values(v) as Param[];
      const now = Date.now();
      let eid: number;
      if (id) {
        // URLを変えたら、古いURLを転送用に残す（共有済みのリンク・検索エンジンの評価を引き継ぐ）
        const old = (await tq<{ slug: string }>('SELECT slug FROM events WHERE id = $1', [id]))[0]?.slug;
        if (old && old !== slug) {
          await tq('INSERT INTO slug_redirects (old_slug, event_id, created_at) VALUES ($1, $2, $3) ON CONFLICT (old_slug) DO UPDATE SET event_id = $2',
            [old, id, Date.now()]);
        }
        // $1 = slug, $2.. = 各カラム, 続いて updated_at, id
        await tq(`UPDATE events SET slug = $1, ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')},
          updated_at = $${cols.length + 2} WHERE id = $${cols.length + 3}`, [slug, ...vals, now, id]);
        eid = id;
      } else {
        const ph = cols.map((_, i) => `$${i + 2}`).join(', ');
        eid = (await tq<{ id: number }>(`INSERT INTO events (slug, ${cols.join(', ')}, created_at, updated_at)
          VALUES ($1, ${ph}, $${cols.length + 2}, $${cols.length + 2}) RETURNING id`, [slug, ...vals, now]))[0].id;
      }
      await tq('DELETE FROM slug_redirects WHERE old_slug = $1', [slug]); // 新しいURLが転送元に残っていれば外す
      await tq('DELETE FROM event_categories WHERE event_id = $1', [eid]);
      if (f.get('custom_categories')) {
        for (const c of cats) await tq('INSERT INTO event_categories (event_id, category_id) VALUES ($1, $2)', [eid, c]);
      }
      await syncSimpleItems(tq, eid); // かんたん表示：シャトルバスの情報が入ったら項目を足す
      return eid;
    });
  } catch (e) {
    if (String(e).includes('unique') || String(e).includes('duplicate')) return 'このURL用IDはすでに使われています';
    throw e;
  }
  revalidatePath('/', 'layout');
  redirect(`/admin/events/${eventId}?saved=1`);
}

export async function deleteEvent(f: FormData) {
  await requireAdmin();
  // 閲覧の記録は、イベントを消しても残す（2026-12-31）
  await q(`INSERT INTO view_archive (event_id, day, name, views, visitors) SELECT v.event_id, v.day, e.name, v.views, v.visitors FROM event_views v JOIN events e ON e.id = v.event_id
    WHERE e.id = $1 AND v.views > 0 ON CONFLICT DO NOTHING`, [n(f, 'id')]);
  await q('DELETE FROM events WHERE id = $1', [n(f, 'id')]);
  revalidatePath('/', 'layout');
  redirect('/admin/events');
}

/** サンプルイベントを削除して、今日を基準にした日程で作り直す（デモ用） */
export async function resetSamples() {
  await requireAdmin();
  await tx((tq) => seedSamples(tq));
  revalidatePath('/', 'layout');
  redirect('/admin/events?reset=1');
}

// ---------- 地点 ----------
export async function addSpot(f: FormData) {
  await requireAdmin();
  const eid = n(f, 'event_id');
  const lat = n(f, 'lat'), lng = n(f, 'lng');
  if (!s(f, 'name') || !Number.isFinite(lat) || !Number.isFinite(lng) || f.get('lat') === '') return;
  await tx(async (tq) => {
    await leaveSimpleMode(tq, eid); // 会場マップを描き始めたら、かんたん表示から通常表示へ
    await tq(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort)
      VALUES ($1, $2, $3, $4, $5, $6, (SELECT COALESCE(MAX(sort), 0) + 1 FROM spots WHERE event_id = $1))`,
      [eid, n(f, 'category_id'), s(f, 'name'), s(f, 'note'), lat, lng]);
  });
  revalidatePath(`/admin/events/${eid}`);
}

export async function updateSpot(f: FormData) {
  await requireAdmin();
  await q('UPDATE spots SET category_id = $1, name = $2, note = $3 WHERE id = $4', [n(f, 'category_id'), s(f, 'name'), s(f, 'note'), n(f, 'id')]);
  revalidatePath(`/admin/events/${n(f, 'event_id')}`);
}

export async function moveSpot(id: number, lat: number, lng: number) {
  await requireAdmin();
  if (!Number.isInteger(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  await q('UPDATE spots SET lat = $1, lng = $2 WHERE id = $3', [lat, lng, id]);
}

export async function deleteSpot(f: FormData) {
  await requireAdmin();
  await q('DELETE FROM spots WHERE id = $1', [n(f, 'id')]);
  revalidatePath(`/admin/events/${n(f, 'event_id')}`);
}

// ---------- 簡易マップ（エリア・線） ----------
/** 用紙（見取り図）の縦の長さをガイドマップの比率に合わせる。横幅は CANVAS_W で固定 */
export async function setCanvasSize(eventId: number, h: number) {
  await requireAdmin();
  if (!Number.isInteger(eventId) || !Number.isFinite(h)) return;
  await q('UPDATE events SET map_w = $1, map_h = $2 WHERE id = $3', [CANVAS_W, Math.round(Math.min(Math.max(h, 200), 5000)), eventId]);
  revalidatePath(`/admin/events/${eventId}`);
}

function cleanCoords(coords: unknown): [number, number][] | null {
  if (!Array.isArray(coords) || coords.length < 2 || coords.length > 200) return null;
  const out: [number, number][] = [];
  for (const c of coords) {
    if (!Array.isArray(c) || c.length !== 2) return null;
    const [lat, lng] = c.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 10000 || Math.abs(lng) > 10000) return null;
    out.push([+lat.toFixed(6), +lng.toFixed(6)]); // 緯度経度（地図モード）でも精度が落ちないように6桁
  }
  return out;
}

export async function addShape(eventId: number, style: string, label: string, coords: [number, number][]): Promise<string | null> {
  await requireAdmin();
  const st = SHAPE_STYLES.find((x) => x.key === style);
  const c = cleanCoords(coords);
  if (!st || !c || !Number.isInteger(eventId)) return '図形のデータが不正です';
  if (st.kind === 'area' && c.length < 3) return 'エリアは3点以上で囲んでください';
  await tx((tq) => leaveSimpleMode(tq, eventId)); // 会場マップを描き始めたら、かんたん表示から通常表示へ
  await q(`INSERT INTO map_shapes (event_id, kind, style, label, coords, sort)
    VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(MAX(sort), 0) + 1 FROM map_shapes WHERE event_id = $1))`,
    [eventId, st.kind, st.key, label.trim().slice(0, 40), JSON.stringify(c)]);
  return null;
}

export async function updateShape(f: FormData) {
  await requireAdmin();
  const st = SHAPE_STYLES.find((x) => x.key === s(f, 'style'));
  if (!st) return;
  // 種類はエリア同士・線同士でのみ変更可能
  await q('UPDATE map_shapes SET style = $1, label = $2 WHERE id = $3 AND kind = $4', [st.key, s(f, 'label').slice(0, 40), n(f, 'id'), st.kind]);
  revalidatePath(`/admin/events/${n(f, 'event_id')}`);
}

export async function deleteShape(f: FormData) {
  await requireAdmin();
  await q('DELETE FROM map_shapes WHERE id = $1', [n(f, 'id')]);
  revalidatePath(`/admin/events/${n(f, 'event_id')}`);
}

// ---------- 投稿・通報 ----------
export async function moderateReport(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id');
  const op = s(f, 'op');
  const ev = (await q<{ event_id: number }>('SELECT event_id FROM reports WHERE id = $1', [id]))[0]?.event_id;
  if (op === 'hide') await q('UPDATE reports SET hidden = 1 WHERE id = $1', [id]);
  if (op === 'show') await q('UPDATE reports SET hidden = 0 WHERE id = $1', [id]);
  if (op === 'delete') await q('DELETE FROM reports WHERE id = $1', [id]);
  if (ev && (op === 'hide' || op === 'delete')) await liveDraftUndo(ev).catch(() => {}); // X の下書きに残さない
  if (op === 'resolve' || op === 'hide' || op === 'show') await q('UPDATE report_flags SET resolved = 1 WHERE report_id = $1', [id]);
  revalidatePath('/admin/reports');
}

// ---------- 設定（ジャンル・カテゴリ・投稿選択肢） ----------
export async function saveGenre(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id') || null;
  const slug = s(f, 'slug');
  const vals: Param[] = [s(f, 'name'), s(f, 'icon') || '🎉', s(f, 'color') || '#64748b', s(f, 'info_fields'), n(f, 'sort') || 0];
  if (!vals[0] || (!id && !/^[a-z0-9_-]+$/.test(slug))) return;
  await tx(async (tq) => {
    const gid = id
      ? (await tq('UPDATE genres SET name = $1, icon = $2, color = $3, info_fields = $4, sort = $5 WHERE id = $6', [...vals, id]), id)
      : (await tq<{ id: number }>('INSERT INTO genres (slug, name, icon, color, info_fields, sort) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (slug) DO NOTHING RETURNING id', [slug, ...vals]))[0]?.id;
    if (!gid) return;
    await tq('DELETE FROM genre_categories WHERE genre_id = $1', [gid]);
    for (const c of f.getAll('categories').map(Number)) await tq('INSERT INTO genre_categories (genre_id, category_id) VALUES ($1, $2)', [gid, c]);
  });
  revalidatePath('/', 'layout');
}

export async function saveCategory(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id') || null;
  const rt = n(f, 'report_type_id') || null;
  const vals: Param[] = [s(f, 'name'), s(f, 'icon') || '📍', s(f, 'color') || '#64748b', rt, n(f, 'sort') || 0];
  if (!vals[0]) return;
  if (id) await q('UPDATE spot_categories SET name = $1, icon = $2, color = $3, report_type_id = $4, sort = $5 WHERE id = $6', [...vals, id]);
  else if (/^[a-z0-9_-]+$/.test(s(f, 'slug'))) {
    await q('INSERT INTO spot_categories (slug, name, icon, color, report_type_id, sort) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (slug) DO NOTHING', [s(f, 'slug'), ...vals]);
  }
  revalidatePath('/', 'layout');
}

/** 選択肢は「値|表示名|レベル(0-4)」を1行ずつ */
export async function saveReportType(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id') || null;
  const options: ReportOption[] = s(f, 'options').split('\n').map((l) => l.split('|').map((x) => x.trim()))
    .filter((p) => p.length === 3 && /^[a-z0-9_-]+$/i.test(p[0]) && p[1])
    .map(([value, label, level]) => ({ value, label, level: Math.min(4, Math.max(0, Number(level) || 0)) }));
  if (!s(f, 'name') || options.length === 0) return;
  if (id) await q('UPDATE report_types SET name = $1, options = $2 WHERE id = $3', [s(f, 'name'), JSON.stringify(options), id]);
  else if (/^[a-z0-9_-]+$/.test(s(f, 'slug'))) {
    await q('INSERT INTO report_types (slug, name, options) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING', [s(f, 'slug'), s(f, 'name'), JSON.stringify(options)]);
  }
  revalidatePath('/', 'layout');
}

// ---------- 掲載基準 ----------
const PUBLISH_RULE_MSG = '公開するには、会場マップを作る（施設3件以上、うちトイレか駐車場が1件以上）か、「かんたん表示（地図なし）」にしてください。「公開する」のチェックを外して保存してから準備してください';

/**
 * 公開できない理由（公開できるなら null）。
 * - 会場マップあり：施設3件以上、うちトイレか駐車場が1件以上
 * - かんたん表示：開催場所と情報元（公式サイトまたは情報元URL）が確認できていること
 */
async function publishBlocker(eventId: number, v: { venue_name: string; address: string; city: string; official_url: string; source_url: string }): Promise<string | null> {
  const ev = await one<{ map_mode: string; generic: number }>(
    'SELECT map_mode, (SELECT COUNT(*)::int FROM spots WHERE event_id = $1 AND generic = 1) AS generic FROM events WHERE id = $1', [eventId]);
  // かんたん表示、または自動で用意した項目があるイベント（自動取得の地図）は、開催場所と情報元の確認で公開できる
  if (ev?.map_mode === 'simple' || (ev?.generic ?? 0) > 0) {
    if (!v.venue_name && !v.address) return 'かんたん表示で公開するには、開催場所（会場名か住所）を確認して入力してください';
    if (!v.official_url && !v.source_url) return 'かんたん表示で公開するには、公式サイトか情報元のURLを入力してください（情報の確認のため）';
    return null;
  }
  const [r] = await q<{ total: number; key: number }>(`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE c.slug IN ('toilet', 'parking'))::int AS key
    FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = $1 AND s.generic = 0`, [eventId]);
  return r.total >= 3 && r.key >= 1 ? null : PUBLISH_RULE_MSG;
}

/** かんたん表示にする（管理画面のボタン） */
export async function enableSimple(_prev: string | null, f: FormData): Promise<string | null> {
  await requireAdmin();
  const id = n(f, 'id');
  const err = await tx((tq) => enableSimpleMode(tq, id));
  if (err) return err;
  revalidatePath(`/admin/events/${id}`);
  redirect(`/admin/events/${id}?simple=1`);
}

/** 管理画面で入力されたハッシュタグを整える（#イベナウ は自動で先頭に付くので保存しない） */
function cleanHashtags(raw: string): string {
  const out: string[] = [];
  for (const t of raw.split(/[\s,、]+/).map(cleanTag)) {
    if (t && t !== OFFICIAL_TAG && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 3).join(' ');
}

/** 会場マップを自動作成（OpenStreetMap の常設トイレ・駐車場 → ガイドマップから仮設のものを目安で追加） */
export async function autoMapFromOsm(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id'));
  // 管理画面から押したときは、会場の位置も調べ直す（公式サイトの地図・住所・会場名）
  const msg = await autoMap(id, { recheckVenue: true });
  revalidatePath('/', 'layout');
  redirect(`/admin/events/${id}?osm=${encodeURIComponent(msg)}`);
}

/**
 * 管理画面から渡したガイドマップ（画像・PDFのアップロード、またはURL）を読み取って、会場マップに「目安」で追加する。
 * 画像は読み取りにだけ使い、保存・公開しない（運営方針）。
 */
export async function importGuideMapAction(f: FormData) {
  await requireAdmin();
  const id = Number(f.get('id'));
  const file = f.get('file');
  const url = String(f.get('url') ?? '').trim().slice(0, 500);
  let upload: { name: string; type: string; data: Buffer } | undefined;
  if (file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0) {
    if (file.size > 4 * 1024 * 1024) redirect(`/admin/events/${id}?osm=${encodeURIComponent('ファイルが大きすぎます（4MBまで）。大きいPDFは公式のURLを入れてください')}`);
    upload = { name: file.name.slice(0, 80), type: file.type || 'application/octet-stream', data: Buffer.from(await file.arrayBuffer()) };
  }
  if (!upload && !/^https?:\/\//.test(url)) redirect(`/admin/events/${id}?osm=${encodeURIComponent('ガイドマップのファイルを選ぶか、URLを入れてください')}`);
  const before = await mapFingerprint(id);
  const r = await importGuideMap(q, id, { upload, url: upload ? undefined : url });
  await touchIfMapChanged(id, before);
  revalidatePath('/', 'layout');
  redirect(`/admin/events/${id}?osm=${encodeURIComponent(`ガイドマップ：${r.message}`)}`);
}

/** まだ地図の無いイベントに、自動作成（1回1件。押すたびに次のイベントへ） */
export async function autoMapBatch() {
  await requireAdmin();
  const r = await autoMapPending(1);
  revalidatePath('/', 'layout');
  redirect(`/admin/collect?automap=${encodeURIComponent(r.length ? r.map((x) => `${x.name}：${x.message}`).join('\n') : '地図の無い開催前・開催中のイベントはありません')}`);
}

/** この端末の閲覧を数える／数えない（管理画面から切り替え） */
export async function toggleStaffDevice(f: FormData) {
  await requireAdmin();
  await markStaffDevice(f.get('on') === '1');
  revalidatePath('/admin');
  redirect('/admin/analytics');
}

/** 公認ページにする／戻す（主催者の申請・2026-12）。写真の左上が「✓ 公認」になり、主催者向けカードの「非公式です」の案内が消える */
export async function setOfficialAction(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id');
  await q('UPDATE events SET official = $2, updated_at = $3 WHERE id = $1', [id, f.get('official') === '1' ? 1 : 0, Date.now()]);
  revalidatePath('/', 'layout');
  redirect(`/admin/events/${id}?saved=1#official`);
}

/**
 * 現地スタッフ用リンク：発行・作り直す（前のリンクは使えなくなる）・止める。
 * リンクは版（staff_ver）から作るので表に鍵を置かない。止めたあとの再発行は次の版（前のリンクは戻らない）
 */
export async function staffLinkAction(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id');
  const op = s(f, 'op');
  if (op === 'stop') await q('UPDATE events SET staff_ver = -ABS(staff_ver) WHERE id = $1 AND staff_ver > 0', [id]);
  else await q('UPDATE events SET staff_ver = ABS(staff_ver) + 1 WHERE id = $1', [id]);
  redirect(`/admin/events/${id}?saved=1#official`);
}

/** 責任者用リンク（「主催者からのお知らせ」を出せる・公認ページだけ）：発行・作り直す・止める・いま出ているお知らせを消す（2026-12） */
export async function leadLinkAction(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id');
  const op = s(f, 'op');
  if (op === 'clear') await q('UPDATE org_notices SET canceled = 1 WHERE event_id = $1 AND canceled = 0', [id]);
  else if (op === 'stop') await q('UPDATE events SET lead_ver = -ABS(lead_ver) WHERE id = $1 AND lead_ver > 0', [id]);
  else await q('UPDATE events SET lead_ver = ABS(lead_ver) + 1 WHERE id = $1 AND official = 1', [id]);
  redirect(`/admin/events/${id}?saved=1#official`);
}

/** 表示する種類（主催者の要望で「駐車場だけ」などにする・2026-12）。駐車場は外せない。データは消さず、表示だけ止める */
export async function setHiddenCatsAction(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id');
  const hide = ['toilet', 'shuttle'].filter((k) => !f.get(`show_${k}`));
  await q('UPDATE events SET hide_cats = $2, updated_at = $3 WHERE id = $1', [id, hide.join(','), Date.now()]);
  revalidatePath('/', 'layout');
  redirect(`/admin/events/${id}?saved=1#official`);
}

/** グッズ売り場の列（2026-12-28）：出す／出さない／自動・売り場の名前・販売時間・案内のページ。手で直したものは自動の読み取りで書きかえない */
export async function setGoodsAction(f: FormData) {
  await requireAdmin();
  const id = n(f, 'id'), on = s(f, 'goods_on'), url = s(f, 'goods_src').trim();
  const shops = goodsShops(s(f, 'goods_shops')).join('／'), note = s(f, 'goods_note').trim().slice(0, 40);
  const src = /^https?:\/\//.test(url) ? url : '';
  await q('UPDATE events SET goods_on = $2, goods_shops = $3, goods_note = $4, goods_src = $5, goods_manual = $6, goods_items = $7, goods_items_src = $8 WHERE id = $1', [id, on === '1' ? 1 : on === '-1' ? -1 : 0, shops, note, src, shops || note || src ? 1 : 0, goodsItemsText(goodsItems(s(f, 'goods_items'))), /^https?:\/\//.test(s(f, 'goods_items_src').trim()) ? s(f, 'goods_items_src').trim() : '']);
  revalidatePath('/', 'layout');
  redirect(`/admin/events/${id}?saved=1#goods`);
}

/** グッズ売り場の投稿を1件消す（公開ページに出さない） */
export async function hideGoodsReport(f: FormData) {
  await requireAdmin();
  const [r] = await q<{ event_id: number; item: string }>('UPDATE goods_reports SET hidden = 1 WHERE id = $1 RETURNING event_id, item', [n(f, 'id')]);
  if (r?.item) await dropTipItem(r.event_id, r.item, 2); // 来場者が書いた商品なら、商品の一覧からも消す
  if (r) await liveDraftUndo(r.event_id).catch(() => {}); // X の下書きに残さない
  redirect('/admin/m/posts');
}

/** Google に登録：今日の分が終わったあと、明日の分を先に出す（10件ずつ・その日だけ・運営者の依頼 2026-12） */
export async function moreIndexRequests() {
  await requireAdmin();
  const { getSetting, setSetting } = await import('@/lib/collect/run');
  const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const m = JSON.parse(await getSetting('gsc_more', '{}')) as { day?: string; n?: number };
  await setSetting('gsc_more', JSON.stringify({ day, n: (m.day === day ? m.n ?? 0 : 0) + 10 }));
  revalidatePath('/admin');
  revalidatePath('/admin/m');
}
