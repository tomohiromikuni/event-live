import 'server-only';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { migrateCoarseOptions, migrateShuttle, seed } from './seed';
import { pruneFarSpots } from './prune';
import { cleanInfoText } from './infoText';
import { enableSimpleMode } from './simple';
import { convertEventToCanvas } from './canvas';

/**
 * データベース接続（PostgreSQL）。
 *  - DATABASE_URL（または POSTGRES_URL）があれば実際の PostgreSQL（Neon / Supabase 等）に接続
 *  - 無ければ組込み PostgreSQL（PGlite）を ./data/pgdata に作成して使う（ローカル開発用・設定不要）
 * 初回接続時にスキーマ作成とサンプルデータ投入を自動で行う。
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS genres (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🎉',
  color TEXT NOT NULL DEFAULT '#6366f1',
  info_fields TEXT NOT NULL DEFAULT '',   -- 詳細ページに表示する基本情報項目（カンマ区切り・表示順）
  sort INTEGER NOT NULL DEFAULT 0
);

-- 投稿の選択肢セット（待ち時間、駐車場、混雑度…）
CREATE TABLE IF NOT EXISTS report_types (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  options TEXT NOT NULL                   -- JSON: [{value,label,level}] level 0=良好〜3=非常に悪い, 4=利用不可
);

-- マップ地点のカテゴリ（トイレ、屋台、駐車場…）
CREATE TABLE IF NOT EXISTS spot_categories (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '📍',
  color TEXT NOT NULL DEFAULT '#64748b',
  report_type_id INTEGER REFERENCES report_types(id) ON DELETE SET NULL, -- NULL = 投稿対象外（救護所など）
  sort INTEGER NOT NULL DEFAULT 0
);

-- ジャンルごとの既定マップカテゴリ
CREATE TABLE IF NOT EXISTS genre_categories (
  genre_id INTEGER NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES spot_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (genre_id, category_id)
);

CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  genre_id INTEGER NOT NULL REFERENCES genres(id),
  prefecture TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  venue_name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  zoom INTEGER NOT NULL DEFAULT 16,
  start_date TEXT NOT NULL,               -- YYYY-MM-DD（日本時間）
  end_date TEXT NOT NULL,
  time_text TEXT NOT NULL DEFAULT '',     -- 例: 18:00〜20:30
  summary TEXT NOT NULL DEFAULT '',
  organizer TEXT NOT NULL DEFAULT '',
  official_url TEXT NOT NULL DEFAULT '',
  access TEXT NOT NULL DEFAULT '',
  nearest_station TEXT NOT NULL DEFAULT '',
  traffic_info TEXT NOT NULL DEFAULT '',
  parking_info TEXT NOT NULL DEFAULT '',
  ticket_info TEXT NOT NULL DEFAULT '',
  extra_info TEXT NOT NULL DEFAULT '',    -- ジャンル固有の追加項目 "項目名: 値" を1行ずつ
  status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled / canceled / postponed
  status_note TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  image_credit TEXT NOT NULL DEFAULT '',
  is_sample INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  source_url TEXT NOT NULL DEFAULT '',
  source_checked_at TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_dates ON events(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_events_pref ON events(prefecture);
CREATE INDEX IF NOT EXISTS idx_events_genre ON events(genre_id);

-- イベント個別のカテゴリ上書き（行が無ければジャンル既定を使う）
CREATE TABLE IF NOT EXISTS event_categories (
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES spot_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, category_id)
);

CREATE TABLE IF NOT EXISTS spots (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES spot_categories(id),
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_spots_event ON spots(event_id);

CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  spot_id INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  value TEXT NOT NULL,
  label TEXT NOT NULL,                    -- 投稿時点の表示名（選択肢変更後も履歴が壊れないよう保存）
  level INTEGER NOT NULL,
  client_id TEXT NOT NULL,                -- ブラウザ単位の匿名ID
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,             -- 投稿時刻（UNIXミリ秒）
  hidden INTEGER NOT NULL DEFAULT 0,
  flag_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_reports_event_time ON reports(event_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_spot_time ON reports(spot_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_client_time ON reports(client_id, created_at);

CREATE TABLE IF NOT EXISTS report_flags (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  UNIQUE (report_id, client_id)
);
`;

/** v2: 簡易マップ（エリア・線の作図）と背景地図の表示方法 */
const V2 = `
ALTER TABLE events ADD COLUMN IF NOT EXISTS map_style TEXT NOT NULL DEFAULT 'light';
CREATE TABLE IF NOT EXISTS map_shapes (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                     -- area（エリア）/ line（線）
  style TEXT NOT NULL,                    -- lib/shapes.ts の種類（観覧エリア・通路など）
  label TEXT NOT NULL DEFAULT '',
  coords TEXT NOT NULL,                   -- JSON: [[lat, lng], ...]
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_shapes_event ON map_shapes(event_id);
`;

/** マイグレーション一覧（index 0 = v1）。追加するときは末尾に足す */
/**
 * v3: 会場マップを「見取り図（キャンバス座標）」に変更。
 * 既存の施設・エリアの緯度経度を、イベントごとに見取り図の座標へ変換する。
 */
const V3 = async (q: Q) => {
  await q('ALTER TABLE events ADD COLUMN IF NOT EXISTS map_w INTEGER NOT NULL DEFAULT 1000');
  await q('ALTER TABLE events ADD COLUMN IF NOT EXISTS map_h INTEGER NOT NULL DEFAULT 700');
  await q('ALTER TABLE events ALTER COLUMN lat SET DEFAULT 0');
  await q('ALTER TABLE events ALTER COLUMN lng SET DEFAULT 0');
  for (const { id } of await q<{ id: number }>('SELECT id FROM events')) await convertEventToCanvas(q, id);
};

/** v4: 地図の種類。canvas = ガイドマップから描いた見取り図 ／ geo = 緯度経度（マイマップ等）＋国土地理院の地図を背景に表示 */
const V4 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS map_mode TEXT NOT NULL DEFAULT 'canvas'`;

/** v5: 掲載停止の申請・運営への問い合わせ（メール通知に加えて保存し、管理画面で確認できるようにする） */
const V5 = `
CREATE TABLE IF NOT EXISTS inquiries (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,                     -- removal（掲載停止の申請）/ contact（問い合わせ）
  event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',        -- 掲載停止の理由（選択肢）
  relation TEXT NOT NULL DEFAULT '',      -- 申請者の立場（主催者など）
  message TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  mail_sent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',     -- new / done
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inquiries_created ON inquiries(created_at);
`;

/**
 * v6: ハッシュタグとSNS共有の記録。
 * share_events には「共有ボタンが押された」「共有リンクから来訪した」を自前で記録する
 * （SNS側の表示回数・反応数はAPIで取得できる範囲が限られるため、取れるものだけを持つ）。
 */
const V6 = `
ALTER TABLE events ADD COLUMN IF NOT EXISTS hashtags TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS share_events (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  action TEXT NOT NULL,                   -- click（共有ボタン）/ visit（共有リンクからの来訪）
  channel TEXT NOT NULL,                  -- x / line / copy / native ／ visit は ref の値
  context TEXT NOT NULL DEFAULT 'event',  -- event（イベント紹介）/ live（現地情報）
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_share_event_time ON share_events(event_id, created_at);
`;

/**
 * v7: 投稿の閲覧記録（貢献実績の「あなたの投稿は○回閲覧されています」用）。
 * 投稿が「現在の状況」として実際に表示されたときだけ、閲覧者ごとに30分に1回まで記録する（slot = 30分単位の時刻）。
 */
const V7 = `
CREATE TABLE IF NOT EXISTS report_views (
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  viewer TEXT NOT NULL,                   -- 閲覧者の匿名ID（なければIPのハッシュ）
  slot BIGINT NOT NULL,                   -- 30分単位の時間枠
  PRIMARY KEY (report_id, viewer, slot)
);
CREATE INDEX IF NOT EXISTS idx_reports_client ON reports(client_id);
`;

/**
 * v8: イベントページの閲覧数（管理画面のアナリティクス用）。
 * 1回の閲覧ごとに行を増やさず「イベント×日（日本時間）」の合計だけを持つ。
 * 見た人の数は、匿名ID（なければIPのハッシュ）で1日1回だけ数える。見分け用の行は数日で削除する。
 */
const V8 = `
CREATE TABLE IF NOT EXISTS event_views (
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                      -- YYYY-MM-DD（日本時間）
  views INTEGER NOT NULL DEFAULT 0,       -- 閲覧数
  visitors INTEGER NOT NULL DEFAULT 0,    -- 見た人の数（1日1回）
  PRIMARY KEY (event_id, day)
);
CREATE TABLE IF NOT EXISTS event_view_seen (
  event_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  viewer TEXT NOT NULL,
  PRIMARY KEY (event_id, day, viewer)
);
`;

/** v9: 毎年開催のイベントか（終了後もページを検索エンジンに残し、翌年は同じURLで復活させる） */
const V9 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS recurring INTEGER NOT NULL DEFAULT 0`;

/**
 * v10: サイト内検索で使われた言葉（管理画面のアナリティクス用）。
 * 「日×言葉」の合計だけを持つ。zero_results は結果が0件だった回数（＝載っていないのに探されたイベント）。
 */
const V10 = `
CREATE TABLE IF NOT EXISTS search_queries (
  day TEXT NOT NULL,                      -- YYYY-MM-DD（日本時間）
  query TEXT NOT NULL,                    -- 正規化した検索語
  searches INTEGER NOT NULL DEFAULT 0,
  zero_results INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, query)
);
`;

/**
 * v11: 削除依頼（掲載停止の申請）の対応内容を残す。
 * resolution: unpublished（掲載を停止した）/ kept（掲載を続けた）/ ''（未対応・問い合わせ）
 */
const V11 = `
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS resolution TEXT NOT NULL DEFAULT '';
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS resolved_at BIGINT;
`;


/**
 * v12: 自動収集（第1段階）。情報源 → 取得したページ → AIで抽出した候補 → 管理者が確認して非公開イベントを作成。
 * docs/AUTOMATION_PLAN.md 参照。
 */
const V12 = `
CREATE TABLE IF NOT EXISTS sources (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,                     -- rss（RSS/Atom）/ page（1ページ）
  url TEXT NOT NULL UNIQUE,
  prefecture TEXT NOT NULL DEFAULT '',
  trust TEXT NOT NULL DEFAULT 'other',    -- official（公式）/ public（自治体・観光協会）/ other
  terms_checked_at TEXT NOT NULL DEFAULT '', -- 利用規約を確認した日（未確認なら巡回しない）
  enabled INTEGER NOT NULL DEFAULT 0,
  interval_hours INTEGER NOT NULL DEFAULT 24,
  note TEXT NOT NULL DEFAULT '',
  last_fetched_at BIGINT NOT NULL DEFAULT 0,
  last_status TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS crawl_pages (
  id SERIAL PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  text_hash TEXT NOT NULL DEFAULT '',     -- 前回と内容が同じならAIに送らない
  text TEXT NOT NULL DEFAULT '',
  links TEXT NOT NULL DEFAULT '[]',       -- ページ内の Google マイマップ等のリンク（JSON）
  status TEXT NOT NULL DEFAULT 'pending', -- pending（抽出待ち）/ done / failed / skipped
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  fetched_at BIGINT NOT NULL DEFAULT 0,
  extracted_at BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_crawl_pages_status ON crawl_pages(status);
CREATE TABLE IF NOT EXISTS crawl_runs (
  id SERIAL PRIMARY KEY,
  trigger TEXT NOT NULL,                  -- cron / manual
  started_at BIGINT NOT NULL,
  finished_at BIGINT NOT NULL DEFAULT 0,
  fetched INTEGER NOT NULL DEFAULT 0,
  changed INTEGER NOT NULL DEFAULT 0,
  extracted INTEGER NOT NULL DEFAULT 0,
  new_candidates INTEGER NOT NULL DEFAULT 0,
  duplicates INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  log TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS event_candidates (
  id SERIAL PRIMARY KEY,
  page_id INTEGER REFERENCES crawl_pages(id) ON DELETE SET NULL,
  source_id INTEGER REFERENCES sources(id) ON DELETE SET NULL,
  source_url TEXT NOT NULL,
  fingerprint TEXT NOT NULL,              -- 正規化した名前＋都道府県＋開始日（重複判定用）
  data TEXT NOT NULL,                     -- 抽出結果（JSON）
  confidence INTEGER NOT NULL DEFAULT 0,  -- 0〜100
  status TEXT NOT NULL DEFAULT 'pending', -- pending（確認待ち）/ approved / rejected / merged
  match_event_id INTEGER REFERENCES events(id) ON DELETE SET NULL, -- 同じと思われる既存イベント
  event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,       -- 承認して作成・更新したイベント
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON event_candidates(status);
CREATE INDEX IF NOT EXISTS idx_candidates_fp ON event_candidates(fingerprint);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

/**
 * v13: 会場マップがないイベントの「かんたん表示」。
 * events.map_mode = 'simple' のとき、地図は出さず、自動で用意した項目（spots.generic = 1：駐車場（会場周辺）・トイレ など）の一覧で状況を共有する。
 */
const V13 = `ALTER TABLE spots ADD COLUMN IF NOT EXISTS generic INTEGER NOT NULL DEFAULT 0`;

/** v14: シャトルバス・トイレ・飲食エリアの公式情報欄（詳細ページの見出し「駐車場／シャトルバス／交通規制・周辺道路／トイレ／飲食エリア」用） */
const V14 = `
ALTER TABLE events ADD COLUMN IF NOT EXISTS shuttle_info TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS toilet_info TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS food_info TEXT NOT NULL DEFAULT ''
`;

/** v16: URL（スラッグ）を変えたときの転送先。古いURL → イベント（いまのURLへ 308 で転送）。共有済みのリンク・検索エンジンの評価を引き継ぐ */
const V16 = `
CREATE TABLE IF NOT EXISTS slug_redirects (
  old_slug TEXT PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL
)
`;

/** v17: SNS投稿の下書き・履歴（最初は X のみ）。dedupe_key で同じ内容を二度作らない */
const V17 = `
CREATE TABLE IF NOT EXISTS sns_posts (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'x',
  kind TEXT NOT NULL,                     -- pre / today / live / status
  text TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft',   -- draft / posted / failed / canceled
  snapshot TEXT NOT NULL DEFAULT '',      -- 現地の投稿：使った投稿の内容・最新時刻・件数（JSON）
  external_id TEXT NOT NULL DEFAULT '',
  external_url TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  posted_at BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sns_posts_status ON sns_posts(status, created_at);
CREATE INDEX IF NOT EXISTS idx_sns_posts_event ON sns_posts(event_id, kind, created_at)
`;

/** v18: 施設の出どころ（'' = 手で登録・'osm' = OpenStreetMap から自動取得 など）と、元データのID（重複取り込みの防止） */
const V18 = `
ALTER TABLE spots ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT '';
ALTER TABLE spots ADD COLUMN IF NOT EXISTS ext_id TEXT NOT NULL DEFAULT ''
`;

/** v19: 問い合わせの通知メールが送れなかった理由（Resend の返したエラー）。管理画面で原因が分かるように */
const V19 = `ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS mail_error TEXT NOT NULL DEFAULT ''`;

/**
 * v20: 会場マップの自動作成を最後に試した時刻（同じイベントを毎日試さない）。
 * 自動収集（AIで探す・会場マップの自動作成）は、運営者の依頼により初期ON（まだ一度も切り替えていない場合だけ。OFFにしてあれば変えない）
 */
const V20 = `
ALTER TABLE events ADD COLUMN IF NOT EXISTS automap_at BIGINT NOT NULL DEFAULT 0;
INSERT INTO app_settings (key, value) VALUES ('collect_enabled', '1') ON CONFLICT (key) DO NOTHING
`;

/** v21: まとめ探し（月1回のバッチ検索）で見つけた公式ページの一覧。定期実行のたびに少しずつ取得する */
const V21 = `
CREATE TABLE IF NOT EXISTS sweep_queue (
  url TEXT PRIMARY KEY,
  pref TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',     -- new（取得待ち）/ queued（AI整理待ちへ）/ known（取得済み）/ blocked（robots.txt・取得失敗）
  found_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sweep_queue_status ON sweep_queue(status, found_at)
`;

/** v22: 自動公開（承認なしで公開したイベント）の印と、候補に自動公開しなかった理由のメモ */
const V22 = `
ALTER TABLE events ADD COLUMN IF NOT EXISTS auto_published INTEGER NOT NULL DEFAULT 0;
ALTER TABLE event_candidates ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT ''
`;

/** v23: AIの読み取り形式の不具合（union型の数の制限）で失敗したページを、読み取り待ちに戻す */
const V23 = `UPDATE crawl_pages SET status = 'pending', attempts = 0, error = '' WHERE error LIKE '%union types%'`;

/** v24: 自動公開したイベントで、会場マップの自動作成が外部サービスの混雑で失敗したものを、すぐ試し直せるようにする */
const V24 = `UPDATE events SET automap_at = 0 WHERE auto_published = 1 AND map_mode = 'simple'`;

/** v25: 自動公開したイベントで、載せられる情報（公式情報・トイレ等の場所）が何も無いものは非公開にする（運営者の方針） */
const V25 = `UPDATE events e SET published = 0 WHERE e.auto_published = 1
  AND e.parking_info = '' AND e.shuttle_info = '' AND e.toilet_info = '' AND e.food_info = '' AND e.traffic_info = ''
  AND NOT EXISTS (SELECT 1 FROM spots s JOIN spot_categories c ON c.id = s.category_id
    WHERE s.event_id = e.id AND s.generic = 0 AND c.slug IN ('toilet', 'parking', 'shuttle', 'food'))`;

/** 公式サイト内の地図探し（深掘り・サイト内検索）を入れたので、自動で作ったイベントで場所がまだ無いものをもう一度試す */
const V26 = `UPDATE events e SET automap_at = 0 WHERE e.auto_published = 1
  AND NOT EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.generic = 0)`;

/** 画像の形式の判定・地図でない画像のときのサイト内検索を直したので、もう一度試す */
const V27 = V26;

/** OpenStreetMap につながらなかったイベント（1時間ごとにやり直す）。今の地図の無い実イベントは一度やり直す */
const V28 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS osm_pending INTEGER NOT NULL DEFAULT 0;
UPDATE events e SET osm_pending = 1 WHERE e.is_sample = 0 AND e.map_mode = 'simple'
  AND NOT EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.generic = 0)`;

const V29 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS osm_tried_at BIGINT NOT NULL DEFAULT 0`;

/** 1.5km まで広げて探すようにしたので、トイレか駐車場が1つも無い実イベントをもう一度探す */
const V30 = `UPDATE events e SET osm_pending = 1, osm_tried_at = 0 WHERE e.is_sample = 0 AND e.map_mode = 'geo'
  AND (NOT EXISTS (SELECT 1 FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = e.id AND s.generic = 0 AND c.slug = 'toilet')
    OR NOT EXISTS (SELECT 1 FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = e.id AND s.generic = 0 AND c.slug = 'parking'))`;

/** 公式情報の補完（公式サイトのアクセス・駐車場などのページから）。公式情報が空の実イベントは会場マップの自動作成をやり直す（そのときに補完する） */
const V31 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS enrich_at BIGINT NOT NULL DEFAULT 0;
UPDATE events SET automap_at = 0 WHERE is_sample = 0 AND (parking_info = '' OR toilet_info = '')`;

/**
 * 修復：①公式情報に入った「記載はありません」などの文を消す（未確認として表示する）
 * ②市区町村・住所が無いのに自動で位置を決めた地図（同じ名前の別の場所を拾っていた）を外し、地図なしの表示に戻して作り直す
 */
async function repairAutoData(q: Q) {
  const rows = await q<{ id: number; parking_info: string; shuttle_info: string; traffic_info: string; toilet_info: string }>(
    'SELECT id, parking_info, shuttle_info, traffic_info, toilet_info FROM events WHERE is_sample = 0');
  for (const r of rows) {
    for (const f of ['parking_info', 'shuttle_info', 'traffic_info', 'toilet_info'] as const) {
      const v = cleanInfoText(r[f]);
      if (v !== r[f]) await q(`UPDATE events SET ${f} = $1 WHERE id = $2`, [v, r.id]);
    }
  }
  const bad = await q<{ id: number }>(`SELECT e.id FROM events e WHERE e.is_sample = 0 AND e.map_mode = 'geo' AND e.city = '' AND e.address = ''
    AND EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.source IN ('osm', 'guide'))
    AND NOT EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.generic = 0 AND s.source NOT IN ('osm', 'guide'))`);
  for (const { id } of bad) {
    await q(`DELETE FROM spots s WHERE s.event_id = $1 AND s.source IN ('osm', 'guide') AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [id]);
    await q(`UPDATE events SET lat = 0, lng = 0, automap_at = 0, enrich_at = 0, osm_pending = 0 WHERE id = $1`, [id]);
    await enableSimpleMode(q, id);
  }
}

/** 会場の範囲を囲う機能を入れたので、地図のある実イベントの会場マップ自動作成をやり直す */
const V32 = `UPDATE events SET automap_at = 0 WHERE is_sample = 0 AND map_mode = 'geo'`;

/** 会場の範囲を公園・広場の抽出データから探せるようにしたので、もう一度やり直す */
const V33 = V32;

const V34 = V32;

/** 公式の仮設トイレ・臨時駐車場・乗り場を読み取った時刻（開催2週間前からは2日に1回） */
const V35 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS temp_at BIGINT NOT NULL DEFAULT 0`;

/** 来場者の場所の報告（ピン）：報告した時刻・回線（ハッシュ）と、確認の票 */
const V36 = `ALTER TABLE spots ADD COLUMN IF NOT EXISTS created_at BIGINT NOT NULL DEFAULT 0;
ALTER TABLE spots ADD COLUMN IF NOT EXISTS ip_hash TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS pin_votes (
  spot_id INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  who TEXT NOT NULL,
  vote INTEGER NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (spot_id, who)
);
CREATE INDEX IF NOT EXISTS idx_pin_votes_spot ON pin_votes(spot_id)`;

/** 駐車場・トイレの改善（会場の範囲の周りから探す・種類・規模・設備）を入れたので、地図のある実イベントをやり直す */
const V37 = `UPDATE events SET automap_at = 0 WHERE is_sample = 0 AND map_mode = 'geo'`;

/** 公式の案内の位置を地図データの名前から合わせる仕組みを入れたので、位置の無い案内があるイベントをやり直す */
const V38 = `UPDATE events e SET automap_at = 0 WHERE EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.source = 'official_temp' AND s.generic = 1)`;

/** 英語版：イベントの中身の訳（lib/translate.ts） */
const V39 = `CREATE TABLE IF NOT EXISTS event_i18n (
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  data TEXT NOT NULL,
  src_hash TEXT NOT NULL DEFAULT '',
  updated_at BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, lang)
)`;

// 会場の写真（Wikimedia Commons）：元のページのURLと、探した日時（見つからなければ60日あけて探し直す）
const V44 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS image_page TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS photo_checked_at BIGINT NOT NULL DEFAULT 0`;

// 会場の写真の選び方を厳しくしたので、自動で入れた写真を一度外して探し直す（題名に会場名があるものだけにする）
const V45 = `UPDATE events SET image_url = '', image_credit = '', image_page = '', photo_checked_at = 0 WHERE image_page <> ''`;

// 混雑の可能性が低い種類の候補は、確認待ちから外す（却下扱い・データは残す）
const V43 = `UPDATE event_candidates SET status = 'rejected' WHERE status = 'pending' AND (data::json->>'name') ~ '(写真展|展覧会|美術展|企画展|特別展|作品展|展示会|講演会|講演|セミナー|シンポジウム|フォーラム|説明会|講座|教室|ワークショップ|研修|式典|出初式|表彰式|入学式|卒業式|会議|募集|公募|審査会)'`;

// 自動で公開した、混雑の共有に向かない種類（展示・講座・式典など）を非公開に（lib/collect/publish.ts の NOT_CROWD_RE と同じ言葉。データは残す）
const V42 = `UPDATE events SET published = 0 WHERE auto_published = 1 AND published = 1 AND name ~ '(写真展|展覧会|美術展|企画展|特別展|作品展|展示会|講演会|講演|セミナー|シンポジウム|フォーラム|説明会|講座|教室|ワークショップ|研修|式典|出初式|表彰式|入学式|卒業式|会議|募集|公募|審査会)'`;

// サンプル（架空）のイベントを削除（運営者の判断・2026-11。地点・投稿もまとめて消える）
const V41 = `DELETE FROM events WHERE is_sample = 1`;

// 自動収集は有名な（来場者の多い）イベントから：AIが挙げた順位を覚えて、その順に取得する
const V40 = `ALTER TABLE sweep_queue ADD COLUMN IF NOT EXISTS rank INTEGER NOT NULL DEFAULT 99`;

const V46 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS temp_search_at BIGINT NOT NULL DEFAULT 0`;

// 毎日の追加分（大都市圏を順に探す）を0回なら2回に（運営者の依頼・2026-11）
const V47 = `UPDATE app_settings SET value = '2' WHERE key = 'discover_per_day' AND value = '0';
INSERT INTO app_settings (key, value) VALUES ('discover_per_day', '2') ON CONFLICT (key) DO NOTHING`;

// 自動で公開した、小さな地域の行事を非公開に（運営者の判断・2026-11。lib/collect/publish.ts の SMALL_LOCAL_RE と同じ言葉）
const V48 = `UPDATE events SET published = 0 WHERE auto_published = 1 AND published = 1 AND name ~ '(町内会|自治会|子ども会|子供会|こども会|公民館|老人会|婦人会|PTA|保育園|保育所|幼稚園|こども園|小学校|中学校|高等学校|運動会|学芸会|文化祭|町民|村民|集落|地区の)'`;

// まとめサイト（JAPAN 47 GO）のイベントの下調べ名簿と、都道府県警察の交通規制ページとの照合（運営者の判断・2026-11）
// 名簿は「どんな大きなイベントがあるか」を知るためだけに使い、中身は各イベントの公式サイトから読む（まとめサイトの文章・写真は使わない）
const V49 = `CREATE TABLE IF NOT EXISTS portal_events (
  slug TEXT PRIMARY KEY,
  lastmod TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  pref TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  official_url TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',          -- 大 / 中 / 小（AIの判定）
  police INTEGER NOT NULL DEFAULT 0,      -- 警察の交通規制のお知らせに載っている＝大きなイベントと確定
  status TEXT NOT NULL DEFAULT 'new',     -- new（詳細を読む前）/ later（まだ先・日付不明）/ fetched（大きさの判定待ち）/ sized / queued（公式サイトの読み取りへ）/ skip（小さい・対象外）
  updated_at BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_portal_events_status ON portal_events(status, start_date);
CREATE TABLE IF NOT EXISTS police_pages (
  pref TEXT PRIMARY KEY,
  url TEXT NOT NULL DEFAULT '',
  hash TEXT NOT NULL DEFAULT '',
  found_at BIGINT NOT NULL DEFAULT 0,
  checked_at BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS police_events (
  id SERIAL PRIMARY KEY,
  pref TEXT NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  traffic TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  event_id INTEGER,
  portal_slug TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL DEFAULT 0,
  UNIQUE (pref, name, start_date)
);
ALTER TABLE events ADD COLUMN IF NOT EXISTS police INTEGER NOT NULL DEFAULT 0`;

// 公式サイト・PDFの中身の指紋（前と同じなら AI に読ませない）
const V50 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS temp_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS enrich_hash TEXT NOT NULL DEFAULT ''`;

// 特別なイベント（管理画面のチェック）。警察の交通規制のお知らせに載っているもの（police=1）と合わせて、駐車場・トイレを広く多く探す
const V51 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS special INTEGER NOT NULL DEFAULT 0`;

// 毎日の追加分（AIの Web 検索）を0回に（運営者の判断・2026-11：費用は大きいイベントの情報を厚くするほうへ）
const V52 = `UPDATE app_settings SET value = '0' WHERE key = 'discover_per_day'`;

// ガイドマップを最後に探した時刻と、読んだ地図の指紋（集めたときと前日の2回だけ・同じ地図は読み直さない）
const V54 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS guide_at BIGINT NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN IF NOT EXISTS guide_hash TEXT NOT NULL DEFAULT ''`;

// どの日の全国の地図データでトイレ・駐車場を入れたか（新しいデータが出たら、開催中から順に入れ直す）。
// ガイドマップは、地図をすでに作ったイベントは「探した」ことにする（新しい仕組みで全部を読み直して費用がかからないように。次は前日に探す）
const V55 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS osm_built TEXT NOT NULL DEFAULT '';
UPDATE events SET guide_at = automap_at WHERE automap_at > 0 AND guide_at = 0`;

// 公式に書かれた混みやすい時間帯・場所の案内（「三が日の10〜15時は大変混雑」など・推測しない・2026-12）
const V56 = `ALTER TABLE events ADD COLUMN IF NOT EXISTS crowd_info TEXT NOT NULL DEFAULT ''`;

const MIGRATIONS: (string | ((q: Q) => Promise<void>))[] = [SCHEMA, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, migrateShuttle, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27, V28, V29, migrateCoarseOptions, V30, V31, repairAutoData, V32, V33, V34, V35, V36, V37, V38, V39, V40, V41, V42, V43, V44, V45, V46, V47, V48, V49, V50, V51, V52, pruneFarSpots, V54, V55, V56,
  // V57：駐車場の範囲を狭めた（ふつう1km→700m・大型1.5km→1km・2026-12）ので、範囲の外の常設の駐車場をもう一度外す（来場者の投稿があるものは残す）
  pruneFarSpots,
  // V58：公式の案内の読み取りで、場所ではない名前（屋台の料理・催し＝「カニ汁」など）が臨時駐車場・仮設トイレに入っていたので外す（2026-12・来場者の投稿があるものは残す）
  `DELETE FROM spots s WHERE s.source = 'official_temp'
     AND s.name ~ '(汁|鍋|焼き|そば|うどん|丼|ラーメン|カレー|弁当|ぜんざい|甘酒|おでん|販売|抽選|ステージ|ショー|ライブ|体験|コーナー|ブース|屋台|出店|キッチンカー|グルメ)'
     AND s.name !~ '(駐車|トイレ|乗り場|乗降|バス停|学校|校|公園|グラウンド|グランド|広場|センター|ホール|会館|館|駅|役場|役所|庁舎|運動場|球場|競技場|河川敷|緑地|港|海岸|浜|神社|寺|道の駅|病院|丁目|番地|通り|跡地|団地|工場)'
     AND s.category_id IN (SELECT id FROM spot_categories WHERE slug IN ('parking', 'toilet'))
     AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`,
  // V59：範囲の中のトイレ・駐車場が3か所未満のイベントは、範囲を1.5倍まで広げて足すようにした（2026-12）。
  // これからのイベントで少ないものは、地図データの入れ直し（refreshOsmStale・0円）の対象に戻す
  `UPDATE events e SET osm_built = '' WHERE e.end_date >= to_char(now() + interval '9 hours', 'YYYY-MM-DD') AND e.map_mode = 'geo' AND (
     (SELECT count(*) FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = e.id AND s.source = 'osm' AND c.slug = 'toilet') < 3
     OR (SELECT count(*) FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = e.id AND s.source = 'osm' AND c.slug = 'parking') < 3)`,
  // V60：駐車場もトイレも取れない（場所が1つも無い）自動掲載のイベントは非公開にする（運営者の判断 2026-12・hasUsefulInfo と同じ基準）。
  // 地図データの入れ直しで場所が見つかれば、settleAutoPublish でまた公開される
  `UPDATE events e SET published = 0, updated_at = (extract(epoch FROM now()) * 1000)::bigint
     WHERE e.auto_published = 1 AND e.published = 1 AND e.end_date >= to_char(now() + interval '9 hours', 'YYYY-MM-DD')
       AND NOT EXISTS (SELECT 1 FROM spots s JOIN spot_categories c ON c.id = s.category_id
         WHERE s.event_id = e.id AND (s.generic = 0 OR s.source = 'official_temp') AND s.source <> 'user' AND c.slug IN ('toilet', 'parking'))`,
  // V61：公認ページ（official）と現地スタッフの入力（2026-12）。スタッフ用リンクは版（staff_ver）から作る＝鍵は表に置かない。
  // スタッフの入力は来場者の投稿とは別の表（名前・端末・IPは保存しない）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS official INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE events ADD COLUMN IF NOT EXISTS staff_ver INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE IF NOT EXISTS staff_reports (
     id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, spot_id INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
     kind TEXT NOT NULL, level TEXT NOT NULL, queue TEXT NOT NULL DEFAULT '', guide TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL);
   CREATE INDEX IF NOT EXISTS staff_reports_event ON staff_reports (event_id, created_at)`,
  // V62：表示しない種類（主催者の要望で「駐車場だけ」などにする・カンマ区切り 'toilet,shuttle'・2026-12）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS hide_cats TEXT NOT NULL DEFAULT ''`,
  // V63：公認のご相談の依頼内容（選択式・JSON）と、運営が確認ボタンで切り替えた時刻・切り替える前の状態（元に戻す用）（2026-12）
  `ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS request TEXT NOT NULL DEFAULT '';
   ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS applied_at BIGINT NOT NULL DEFAULT 0;
   ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS applied_prev TEXT NOT NULL DEFAULT ''`,
  // V64：会場の位置をどう決めたか（official_map／address／venue／none／kept／manual・空＝まだ調べていない）と調べた時刻（2026-12：
  // 市区町村の代表点を会場にしてしまい、トイレ・駐車場が会場と離れた所に出ていたため。lib/venueLocate.ts で全部調べ直す）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS loc_src TEXT NOT NULL DEFAULT '';
   ALTER TABLE events ADD COLUMN IF NOT EXISTS loc_at BIGINT NOT NULL DEFAULT 0`,
  // V65：警察の交通規制のお知らせにだけ載っているイベントの公式サイトを探した時刻（運営者の依頼 2026-12：積極的に掲載する）
  `ALTER TABLE police_events ADD COLUMN IF NOT EXISTS searched_at BIGINT NOT NULL DEFAULT 0`,
  // V66：公式の臨時・仮設の出典（読んだページ・PDFのURL）と確認した時刻（運営者の判断 2026-12：名前だけでは不安なので出典を出す）。
  // すでにある分は出典のページが分からないので、イベントの公式サイト（無ければ情報元）と、最後に読んだ時刻を入れておく（前日の読み直しで正確な出典に入れ替わる）
  `ALTER TABLE spots ADD COLUMN IF NOT EXISTS src_url TEXT NOT NULL DEFAULT '';
   ALTER TABLE spots ADD COLUMN IF NOT EXISTS src_at BIGINT NOT NULL DEFAULT 0;
   UPDATE spots s SET src_url = CASE WHEN s.note LIKE '%ガイドマップ%' THEN '' WHEN e.official_url <> '' THEN e.official_url ELSE e.source_url END,
     src_at = GREATEST(e.temp_at, e.temp_search_at)
     FROM events e WHERE e.id = s.event_id AND s.source = 'official_temp' AND s.src_at = 0`,
  // V67：公式の案内に載っていた駅・公衆トイレなど常設のトイレを「仮設」にしていたので、常設に直す（運営者の指摘 2026-12：「鎌倉駅 トイレ（東口）」）
  `UPDATE spots s SET note = regexp_replace(s.note, '^[^（]*（', 'トイレ（常設・')
     FROM spot_categories c WHERE c.id = s.category_id AND c.slug = 'toilet' AND s.source = 'official_temp'
       AND s.note NOT LIKE '%常設%' AND s.name ~ '(駅|公衆|道の駅)' AND (s.name || regexp_replace(s.note, '^[^）]*）', '')) !~ '(仮設|臨時|特設|簡易|イベント)'`,
  // V68：アナリティクス（運営者の依頼 2026-12）：どこから来たか（Google 検索・X・LINE など・件数だけ）と、
  // 「探されたのに載っていない言葉」を管理画面から AI で探した記録
  `CREATE TABLE IF NOT EXISTS view_sources (day TEXT NOT NULL, src TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, src));
   CREATE TABLE IF NOT EXISTS search_lookups (query TEXT PRIMARY KEY, at BIGINT NOT NULL DEFAULT 0, found INTEGER NOT NULL DEFAULT 0)`,
  // V69：県税事務所・法務局・税務署など、手続きの窓口の役所のトイレ・駐車場を外す（運営者の依頼 2026-12。市役所・公民館・図書館は残す。来場者の投稿があるものは残す）
  `DELETE FROM spots s WHERE s.source = 'osm' AND s.name ~ '(県税|税務署|税事務所|法務局|地方法務|財務事務所|財務局|年金事務所|労働基準監督|ハローワーク|公共職業安定所|警察署|交番|裁判所|検察|税関|入国管理|出入国|運輸支局|自動車検査|保健所|児童相談所|土木事務所|振興局|農林事務所|合同庁舎|総合庁舎|地方事務所|県民局|出先機関|森林管理署|自衛隊|刑務所|拘置所)'
     AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`,
  // V70：ガイドマップから読んだ「タクシーのりば」が駐車場に入っていたので外す（運営者の指摘 2026-12・タクシー乗り場は駐車場ではない）
  `DELETE FROM spots s USING spot_categories c WHERE c.id = s.category_id AND c.slug = 'parking' AND s.source IN ('official_temp', 'guide')
     AND s.name ~ 'タクシー' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`,
  // V71：駐車場の「平面」は出さない（運営者の判断 2026-12：ふつうの駐車場は平面なので、書いても役に立たない。立体・地下は残す）
  `UPDATE spots SET note = trim(both '・' from replace('・' || note || '・', '・平面・', '・')) WHERE source = 'osm' AND note ~ '(^|・)平面(・|$)'`,
  // V72：公式の臨時・仮設の補足から読み取りの説明（「仮設の記載なし」「料金は不明」など）を外す（運営者の指摘 2026-12・lib/noteClean.ts と同じ）
  `UPDATE spots SET note = regexp_replace(regexp_replace(note, '[。、]?[^。、・（）()]{0,12}(・[^。、・（）()]{0,12})?(記載|記述|言及|明記)(は|が)?(なし|無し|ない|されていない|ありません)|[。、]?[^。、・（）()]{0,12}(は|が)不明', '', 'g'), '・{2,}', '・', 'g')
     WHERE source = 'official_temp' AND note ~ '(記載|記述|言及|明記)(は|が)?(なし|無し|ない|されていない|ありません)|(は|が)不明'`,
  // V73：会場から1.5kmより遠くに置かれた公式の臨時駐車場・仮設トイレは「位置未確認」にもどす（運営者の指摘 2026-12：同じような名前の別の場所に置かれていた・lib/tempFacilities.ts の TEMP_MAX_M）
  `UPDATE spots s SET generic = 1, lat = 0, lng = 0, note = regexp_replace(s.note, '位置は[^・]*', '地図の位置は未確認')
     FROM events e, spot_categories c
     WHERE e.id = s.event_id AND c.id = s.category_id AND s.source = 'official_temp' AND s.generic = 0 AND c.slug IN ('parking', 'toilet')
       AND (e.lat <> 0 OR e.lng <> 0)
       AND sqrt(power((s.lat - e.lat) * 111000, 2) + power((s.lng - e.lng) * 111000 * cos(radians(e.lat)), 2)) > 1500`,
  // V74：最終確認の日（大型イベントが重なる日は、小さいものほど早めに・lib/tempSchedule.ts の assignFinalDays）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS final_day TEXT NOT NULL DEFAULT ''`,
  // V75：まとめサイトの詳細ページが読めずに「対象外」にされていた分（名前が空のもの）を読み直しに戻す（2026-12・lib/collect/portal.ts の extractArticle）
  `UPDATE portal_events SET status = 'new' WHERE status IN ('skip', 'nodata') AND name = ''`,
  // V76：公式サイトのURLが取れず列に入らなかった分（nourl）を読み直しに戻す（2026-12・findOfficialUrl で記事の中・ページのリンクからも探す）
  `UPDATE portal_events SET status = 'new' WHERE status = 'nourl' AND official_url = ''`,
  // V77：AIの月の上限金額を1,500円上げる（運営者の依頼 2026-12：16日のまとめ探しと名前からの公式サイトの検索を止めないため・1回だけ）
  `INSERT INTO app_settings (key, value) VALUES ('discover_budget_yen', '2500')
     ON CONFLICT (key) DO UPDATE SET value = (CASE WHEN app_settings.value ~ '^[0-9]+$' THEN app_settings.value::int ELSE 1000 END + 1500)::text`,
  // V78：開始日の年を読み違えたイベント（2025-12-25〜2027-02-03 のように1年以上）を直す（2026-12・lib/dates.ts の fixYearSlip と同じ・Google に古いページと見られないように）
  `UPDATE events SET start_date = to_char(start_date::date + interval '1 year', 'YYYY-MM-DD'), updated_at = (extract(epoch from now()) * 1000)::bigint
     WHERE start_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND end_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       AND end_date::date - start_date::date > 330 AND (start_date::date + interval '1 year')::date <= end_date::date
       AND end_date::date - (start_date::date + interval '1 year')::date <= 100`,
  // V79：V78 の前の版（ずらしたあとの期間を見ていなかった）が先に動いた場合に、本当に長い開催の DOGO ART を元に戻す（2026-12）
  `UPDATE events SET start_date = '2025-10-10' WHERE slug = 'ev-mx13yxx0080' AND start_date = '2026-10-10' AND end_date = '2027-02-28'`,
  // V80：期間の長いもの（31日超・元日をふくむ60日以内の初詣の期間は除く）で自動で作ったものは公開しない（運営者の判断 2026-12・lib/priority.ts の isLongRun と同じ。公認・手で作ったものは残す）
  `UPDATE events SET published = 0, updated_at = (extract(epoch from now()) * 1000)::bigint
     WHERE auto_published = 1 AND published = 1 AND official = 0
       AND start_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND end_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       AND (end_date::date - start_date::date + 1) > 31
       AND NOT ((end_date::date - start_date::date + 1) <= 60
         AND (to_char(start_date::date, 'MM-DD') > to_char(end_date::date, 'MM-DD') OR to_char(start_date::date, 'MM-DD') = '01-01'))`,
  // V81：イベントごとの「どこから来たか」（日ごとの件数だけ・14日で消す・運営者の依頼 2026-12）
  `CREATE TABLE IF NOT EXISTS event_view_sources (event_id INTEGER NOT NULL, day TEXT NOT NULL, src TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (event_id, day, src));
   CREATE INDEX IF NOT EXISTS event_view_sources_day ON event_view_sources (day)`,
  // V82：大きいイベント（警察のお知らせ・名簿の「大」）の公式サイト探しの回数（見つからなければ1週間おきに3回まで探し直す・2026-12）
  `ALTER TABLE police_events ADD COLUMN IF NOT EXISTS tries INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE portal_events ADD COLUMN IF NOT EXISTS tries INTEGER NOT NULL DEFAULT 0`,
  // V83：自動で公開したもののうち、関係の薄い種類（ドーム・アリーナの公演・講座・売り出し・ツアー・参列者の少ない神事など）を非公開に
  // （運営者の判断 2026-12・lib/collect/publish.ts の notTarget と同じ決まり。公認・手で作ったものは残す・データは残す）
  async (q: Q) => {
    const { notTarget } = await import('./collect/publish');
    const rows = await q<{ id: number; name: string }>('SELECT id, name FROM events WHERE auto_published = 1 AND published = 1 AND official = 0');
    const ids = rows.filter((r) => notTarget(r.name)).map((r) => r.id);
    if (ids.length) await q(`UPDATE events SET published = 0, updated_at = $1 WHERE id IN (${ids.map((_, i) => `$${i + 2}`).join(',')})`, [Date.now(), ...ids]);
  },
  // V84：V83 に、会場名も見る決まり（ホール・ドームでのコンサート・歌手のツアー）と、ブライダル・交流会・奉告祭などを足したので、もう一度
  async (q: Q) => {
    const { notTarget } = await import('./collect/publish');
    const rows = await q<{ id: number; name: string; venue_name: string | null }>('SELECT id, name, venue_name FROM events WHERE auto_published = 1 AND published = 1 AND official = 0');
    const ids = rows.filter((r) => notTarget(r.name, r.venue_name)).map((r) => r.id);
    if (ids.length) await q(`UPDATE events SET published = 0, updated_at = $1 WHERE id IN (${ids.map((_, i) => `$${i + 2}`).join(',')})`, [Date.now(), ...ids]);
  },
  // V85：公式 X（公式サイトのトップに貼ってある X のアカウントだけ・2026-12）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS official_x TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS official_x_at BIGINT NOT NULL DEFAULT 0`,
  // V86：公式の大事なお知らせ（中止・変更・駐車場の閉鎖など・公式サイトの読み取りのついで・2026-12）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS notice TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS notice_src TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS notice_at BIGINT NOT NULL DEFAULT 0`,
  // V87：ガイドマップの出典（地図がのっているページ）を探し直した時刻（2026-12）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS guide_src_at BIGINT NOT NULL DEFAULT 0`,
  // V88：鎌倉・鶴岡八幡宮の大祓・除夜祭に混ざっていた京都の八坂神社の情報を直す（運営者の了承 2026-12・lib/fixMixed.ts）
  async (q: Q) => { const { fixHachimangu } = await import('./fixMixed'); await fixHachimangu(q); },
  // V89：台東区の「除夜の鐘」（浅草寺・寛永寺ほか）の主催者に、京都の知恩院が混ざっていたのを空欄に（運営者の了承 2026-12）
  `UPDATE events SET organizer = '', updated_at = (EXTRACT(EPOCH FROM now()) * 1000)::BIGINT WHERE slug = 'ev-mx6ax029v7k' AND organizer = '知恩院'`,
  // V90：仙台クリスマスマーケットの「混みやすい時間」に入っていた入場の決まりを「公式のお知らせ」へ移す（運営者の依頼 2026-12）
  `UPDATE events SET notice = '12/24・25は時間を区切った入場（2時間制）／入場枠が完売すると入れないことがあります', notice_src = official_url, notice_at = GREATEST(enrich_at, temp_at), crowd_info = ''
    WHERE slug = 'ev-mxlkbeweoea' AND crowd_info LIKE '特定日%時間を区切って入場%' AND notice = ''`,
  // V91：会場の写真が季節に合うか確かめた印（2026-12・lib/photoSeason.ts）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS photo_season INTEGER NOT NULL DEFAULT 0`,
  // V92：仙台クリスマスマーケットの桜の写真をテーマ写真にもどす（運営者の了承 2026-12）
  `UPDATE events SET image_url = '', image_credit = '', image_page = '', photo_season = 1, photo_checked_at = (EXTRACT(EPOCH FROM now()) * 1000)::BIGINT WHERE slug = 'ev-mxlkbeweoea' AND image_page <> ''`,
  // V93：主催者からの掲載依頼 3件（ロンドンドッグフェスタ・公認ページ・運営者の了承 2026-12）
  async (q: Q) => { const { addLondonDog } = await import('./addLondonDog'); await addLondonDog(q); },
  // V94：参拝者の多い寺社の初詣のページを作る・寺社の名前が無い題名に名前を付ける（運営者の依頼 2026-12）
  async (q: Q) => { const { addNewYear2027 } = await import('./addNewYear2027'); await addNewYear2027(q); },
  // V95：名前が重なった1件を直す
  `UPDATE events SET name = '成田山新勝寺 初詣' WHERE name = '成田山新勝寺 令和9年 成田山の初詣'`,
  // V96：Google に登録されたかの確認の結果（Search Console の URL検査 API・運営者の依頼 2026-12）
  `CREATE TABLE IF NOT EXISTS gsc_index (slug TEXT PRIMARY KEY, indexed INTEGER NOT NULL DEFAULT 0, coverage TEXT NOT NULL DEFAULT '', crawled TEXT NOT NULL DEFAULT '', checked_at BIGINT NOT NULL DEFAULT 0)`,
  // V97：公認ページの「主催者からのお知らせ」と、責任者用リンクの版（運営者の判断 2026-12・lib/orgNotice.ts）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS lead_ver INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE IF NOT EXISTS org_notices (
     id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, state TEXT NOT NULL,
     delay TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', extras TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
     day TEXT NOT NULL, canceled INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL);
   CREATE INDEX IF NOT EXISTS org_notices_event ON org_notices (event_id, day)`,
  // V98：正月の駅伝2つ（箱根駅伝の芦ノ湖・ニューイヤー駅伝）のページを作る（運営者の依頼 2026-12・lib/addEkiden2027.ts）
  async (q: Q) => { const { addEkiden2027 } = await import('./addEkiden2027'); await addEkiden2027(q); },
  // V99：GREEN×EXPO 2027（横浜の国際園芸博）のページを作る（運営者の判断 2026-12-25・lib/addGreenExpo2027.ts）
  async (q: Q) => { const { addGreenExpo2027 } = await import('./addGreenExpo2027'); await addGreenExpo2027(q); },
  // V100：大型のカウントダウン3つのページと X の下書き・市が違っていた2件の修正（運営者の依頼 2026-12-26・lib/addCountdown2027.ts）
  async (q: Q) => { const { addCountdown2027 } = await import('./addCountdown2027'); await addCountdown2027(q); },
  // V101：自動で会場の位置が見つからなかった2件を、地図データ（OpenStreetMap）の同じ名前の場所に決める（芝山仁王尊・上越国際はホテル前ゲレンデなのでホテルグリーンプラザ上越）
  `UPDATE events SET lat = 35.692655, lng = 140.426753, loc_src = 'manual', automap_at = 0 WHERE slug = 'shibayama-countdown-hanabi' AND lat = 0;
UPDATE events SET lat = 37.032434, lng = 138.821215, loc_src = 'manual', automap_at = 0 WHERE slug = 'ev-mxlk9hq744s' AND city = '南魚沼市' AND lat = 0;`,
  // V102：上越国際のトイレ・駐車場を次の定期実行ですぐ入れ直す（0円）
  `UPDATE events SET osm_built = '', automap_at = 0 WHERE slug = 'ev-mxlk9hq744s'`,
  // V103：場所の分からない名前を直す（運営者の了承 2026-12-26）
  `UPDATE events SET name = '上越国際スキー場 大晦日カウントダウン2026', updated_at = (extract(epoch from now()) * 1000)::bigint WHERE slug = 'ev-mxlk9hq744s'`,
  // V104：どこにでもある名前（「地下駐車場」など）だけで、会場から1.5kmより遠くに置かれた公式の駐車場・トイレを「位置未確認」にもどす（幕張の駐車場が船橋に置かれていた・2026-12-26）
  `UPDATE spots s SET generic = 1, lat = 0, lng = 0, note = regexp_replace(s.note, '位置は[^・]*', '地図の位置は未確認') FROM events e, spot_categories c
    WHERE e.id = s.event_id AND c.id = s.category_id AND s.source = 'official_temp' AND s.generic = 0 AND c.slug IN ('parking', 'toilet') AND (e.lat <> 0 OR e.lng <> 0)
      AND s.name ~ '(地下|立体|屋上|[県市町村区]営)' AND e.end_date >= '2026-12-26'
      AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)
      AND sqrt(power((s.lat - e.lat) * 111000, 2) + power((s.lng - e.lng) * 111000 * cos(radians(e.lat)), 2)) > 1500`,
  // V105：RADIO CRAZY・コミケの X の下書きと、2つのページの手直し（運営者の依頼 2026-12-26）
  async (q) => { const { fixRadioComike } = await import('./fixRadioComike'); await fixRadioComike(q); },
  // V106：幕張メッセの館内トイレ（公式サイトの案内から・運営者の依頼 2026-12-26）。これから増えるイベントは定期実行が入れる
  async (q) => { const { syncVenueFloors } = await import('./venueFloor'); await syncVenueFloors(q); },
  // V107：国立競技場の1月の試合5日分のページ（運営者の依頼 2026-12-26・lib/addKokuritsu2027.ts）
  async (q) => { const { addKokuritsu2027 } = await import('./addKokuritsu2027'); await addKokuritsu2027(q); },
  // V108：インテックス大阪の館内トイレ（公式サイトのトイレの案内図から・運営者の依頼 2026-12-26・開催中の RADIO CRAZY にすぐ出す）
  async (q) => { const { syncVenueFloors } = await import('./venueFloor'); await syncVenueFloors(q); },
  // V109：札幌ドームの大きな催し5つのページ（運営者の依頼 2026-12-26・館内のトイレは定期実行が入れる・lib/addSapporoDome2027.ts）
  async (q) => { const { addSapporoDome2027 } = await import('./addSapporoDome2027'); await addSapporoDome2027(q); },
  // V110：日産スタジアムの大きな催し4つのページ（運営者の依頼 2026-12-26・館内のトイレは定期実行が入れる・lib/addNissan2027.ts）
  async (q) => { const { addNissan2027 } = await import('./addNissan2027'); await addNissan2027(q); },
  // V111：国立競技場の館内図（運営者の依頼 2026-12-26・lib/venueFloorKokuritsu.ts）。1月の5日分に館内のトイレを入れ、高校サッカーの開幕戦と BTS のページを足す
  async (q) => { const { addKokuritsuMore } = await import('./addKokuritsu2027'); await addKokuritsuMore(q); const { syncVenueFloors } = await import('./venueFloor'); await syncVenueFloors(q); },
  // V112：有名な会場の館内図6つ（lib/venueFloorArenas.ts）と、そこで開かれる近い大型の催しのページ（運営者の依頼 2026-12-26・lib/addArenas2027.ts）
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q); },
  // V113：東京ビッグサイトの館内図（lib/venueFloorArenas.ts）と HARU COMIC CITY のページ
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q, ['bigsight']); },
  // V114：みずほPayPayドーム福岡の近い催し9件（館内図は作らない）
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q, ['paypay']); },
  // V115：有明アリーナ・ポートメッセなごや・マリンメッセ福岡A館の館内図と、日本武道館・TOYOTA ARENA TOKYO も合わせた近い催し36件（運営者の依頼 2026-12-26）
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q, ['ariake', 'port1', 'port23', 'marinemesse', 'budokan', 'toyota']); },
  // V116：THE RAMPAGE の年越しライブ（北九州メッセ）の会場が北九州市役所に置かれていたのを直す（2026-12-27・位置は地図データの建物）。まわりの駐車場・トイレと館内のトイレは定期実行が入れ直す
  `DELETE FROM spots s USING events e WHERE s.event_id = e.id AND e.slug = 'ev-mx6h7uhcg67' AND s.source = 'osm' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id);
DELETE FROM map_shapes m USING events e WHERE m.event_id = e.id AND e.slug = 'ev-mx6h7uhcg67' AND m.style = 'venue';
UPDATE events SET lat = 33.88961, lng = 130.88548, loc_src = 'manual', city = '北九州市小倉北区', special = 1, map_mode = 'simple', automap_at = 0,
  parking_info = '会場の駐車場は2つ（公式）。西日本総合展示場駐車場＝24時間・30分150円（平日の最大600円・土日祝の最大800円）。AIM地下駐車場＝7:30〜24:00・30分150円・当日最大800円（24:00〜7:30は車の出し入れができません）。年末年始の営業は公式の案内でご確認ください。',
  notice = 'AIM地下駐車場は24時〜朝7:30は車を出せません（公式）', notice_src = 'https://hello-kitakyushu.or.jp/access/', notice_at = 1798329600000, updated_at = 1798329600000
  WHERE slug = 'ev-mx6h7uhcg67';`,
  // V117：THE RAMPAGE の年越しライブの駐車場の注意を X の下書きに（運営者の了承 2026-12-27・押すまで投稿されない・2日で取り消し）
  async (q) => { const { draftRampage } = await import('./sns/draftRampage'); await draftRampage(q); },
  // V118：甲子園・横浜スタジアム・GMOアリーナさいたまの館内図と、近い大型の催し（運営者の依頼 2026-12-27「残りの会場を進める」）
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q, ['koshien', 'hamasta', 'ssa']); },
  // V119：トイレの投稿を女性用・男性用で分ける（運営者の判断 2026-12-27・lib/toiletSex.ts）。'' ＝分けない・分ける前の投稿（両方に出す）
  `ALTER TABLE reports ADD COLUMN IF NOT EXISTS sex TEXT NOT NULL DEFAULT ''`,
  // V120：日本武道館の入場前のトイレ「中道場棟」が本館の真ん中に置かれていたので、本館の南東の建物へ直す。催しの案内文にも館内のトイレの場所を足す（館内図は定期実行が入れる）
  `UPDATE spots s SET lat = 35.692817, lng = 139.75032, generic = 0, note = replace(s.note, '地図の位置は未確認', '位置は名前からの目安') FROM events e
     WHERE e.id = s.event_id AND e.venue_name LIKE '%日本武道館%' AND s.source = 'official_temp' AND s.name LIKE '%中道場%';
   UPDATE events SET toilet_info = '館内のトイレは、1階の北東・南東・南西と、2階の西・東・南のロビー。車いす対応は1階の北東です（館内に掲示の案内図）。' || toilet_info, updated_at = 1798329600000
     WHERE venue_name LIKE '%日本武道館%' AND toilet_info LIKE '入場前のトイレは、中道場棟%'`,
  // V121：ぴあアリーナMM・GLION ARENA KOBE・IGアリーナ・両国国技館の館内図と、近い大型の催し・花園の高校ラグビー（運営者の依頼 2026-12-28「ほかの施設は？直近イベントあればだす」）
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q, ['pia', 'glion', 'igarena', 'kokugikan', 'hanazono']); },
  // V122：「ほかに何が知りたいですか？」の答え（運営者の判断 2026-12-28）。だれが答えたかは持たない。want_limits は大量送信の防止だけ（翌日以降に消す）
  `CREATE TABLE IF NOT EXISTS wants (id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, rid TEXT NOT NULL UNIQUE, picks TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', edits INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL);
   CREATE INDEX IF NOT EXISTS wants_at ON wants (created_at);
   CREATE TABLE IF NOT EXISTS want_limits (day TEXT NOT NULL, ip_hash TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip_hash))`,
  // V123：グッズ売り場の列（運営者の判断 2026-12-28）。売り場は施設（spots）に入れず別に持つ＝地図・数・まとめに混ざらない
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_on INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_shops TEXT NOT NULL DEFAULT '';
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_src TEXT NOT NULL DEFAULT '';
   CREATE TABLE IF NOT EXISTS goods_reports (id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, shop TEXT NOT NULL DEFAULT '', value TEXT NOT NULL, people INTEGER NOT NULL DEFAULT 0, client_id TEXT NOT NULL, ip_hash TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX IF NOT EXISTS goods_ev ON goods_reports (event_id, created_at);
   CREATE INDEX IF NOT EXISTS goods_cid ON goods_reports (client_id, created_at)`,
  // V124：グッズの販売時間などの一言（公式に書かれているものだけ）。THE YELLOW MONKEY 日本武道館公演は公式の「当日情報のご案内」から（2026-12-28 確認）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_note TEXT NOT NULL DEFAULT '';
   UPDATE events SET goods_shops = '北西階段下・特設テント', goods_note = '14:00〜販売予定', goods_src = 'https://theyellowmonkeysuper.jp/news/detail/12627' WHERE slug = 'yellow-monkey-budokan'`,
  // V125：公演の名前「メカラウロコ 37」を X のタグに（公式サイトで確認）
  `UPDATE events SET hashtags = '#THEYELLOWMONKEY #メカラウロコ37' WHERE slug = 'yellow-monkey-budokan' AND hashtags = ''`,
  // V126：グッズ売り場を手で入れたか（自動の読み取りで書きかえない）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_manual INTEGER NOT NULL DEFAULT 0;
   UPDATE events SET goods_manual = 1 WHERE goods_shops <> ''`,
  // V127：「販売していない」はやめた（運営者の判断 2026-12-28）。前の投稿は出さない
  `UPDATE goods_reports SET hidden = 1 WHERE value = 'closed'`,
  // V128：何が売り切れたか＝公式に載っている商品名から選ぶ（運営者の判断 2026-12-28・まず THE YELLOW MONKEY だけ）
  `ALTER TABLE goods_reports ADD COLUMN IF NOT EXISTS item TEXT NOT NULL DEFAULT '';
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_items TEXT NOT NULL DEFAULT '';
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_items_src TEXT NOT NULL DEFAULT '';
   UPDATE events SET goods_items = 'Tシャツ／ジップパーカー／フェイスタオル／PVCポーチ／記念枡／タイムカプセル／フリンジ付きマフラー／ブランケット／メガネケース',
     goods_items_src = 'https://theyellowmonkeysuper.jp/feature/mekarauroko37' WHERE slug = 'yellow-monkey-budokan'`,
  // V129：サイズのある商品（名前の最後に *）は「一部サイズ／全サイズ」で選ぶ（運営者の依頼 2026-12-28）
  `ALTER TABLE goods_reports ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT '';
   UPDATE events SET goods_items = replace(replace(goods_items, 'Tシャツ／', 'Tシャツ*／'), 'ジップパーカー／', 'ジップパーカー*／') WHERE slug = 'yellow-monkey-budokan'`,
  // V130：東京ドームの公演2件（Hey! Say! JUMP・カウントダウン・運営者の依頼 2026-12-28）
  async (q) => { const { addArenas2027 } = await import('./addArenas2027'); await addArenas2027(q, ['tdome']);
    await q("UPDATE events SET hashtags = '#カウコン #STARTOtoWORLD' WHERE slug = 'starto-countdown-tokyo-dome' AND hashtags = ''");
    await q("UPDATE events SET hashtags = '#HeySayJUMP' WHERE slug = 'hey-say-jump-tokyo-dome' AND hashtags = ''");
    await q("UPDATE events SET notice_src = 'https://www.tokyo-dome.co.jp/access/parking' WHERE slug IN ('starto-countdown-tokyo-dome', 'hey-say-jump-tokyo-dome')"); },
  // V131：カウントダウンのグッズ（東京ドームの売り場の分だけ・運営者が送った公式ページの画面の写真から・2026-12-28）
  `UPDATE events SET goods_shops = '東京ドーム', goods_note = '入場整理券の申込みあり（公式で確認を）', goods_src = 'https://starto.jp/s/p/live/10631?tab=goods', goods_manual = 1,
     goods_items = 'Greetingうちわ／チケット風カード／スポーツタオル／キーホルダー', goods_items_src = 'https://starto.jp/s/p/live/10631?tab=goods' WHERE slug = 'starto-countdown-tokyo-dome'`,
  // V132：種類のある商品（名前の最後の +）は「一部の種類／全種類」（運営者の依頼 2026-12-28）
  `UPDATE events SET goods_items = 'Greetingうちわ+／チケット風カード+／スポーツタオル／キーホルダー' WHERE slug = 'starto-countdown-tokyo-dome'`,
  // V133：東京ドームの館内図（運営者が送った案内図の写真から）・球場でのライブに出ていた会場の写真（野球など）を外してライブの絵に・手で確かめたお知らせは自動の読み取りで消さない（運営者の依頼 2026-12-28）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS notice_keep TEXT NOT NULL DEFAULT '';
   UPDATE events SET image_url = '', image_credit = '', image_page = '', photo_season = 1, updated_at = 1798441200000
     WHERE image_page LIKE '%/wiki/File:%' AND venue_name ~ 'ドーム|スタジアム|球場|エスコンフィールド' AND genre_id IN (SELECT id FROM genres WHERE slug = 'music');
   UPDATE events SET summary = replace(summary, 'の、トイレと、', 'の、館内のトイレと、'), toilet_info = '館内のトイレは、1階・2階・3階・4階と外野にあります。多目的トイレは1階・2階・4階です（館内に掲示の案内図）。'
     WHERE slug IN ('starto-countdown-tokyo-dome', 'hey-say-jump-tokyo-dome');
   UPDATE events SET notice_keep = '東京ドーム駐車場は23:00まで（24時間なのはラクーア駐車場・年末の営業は公式で確認を）／終演後は規制退場。水道橋駅が混むため、秋葉原駅・飯田橋駅も使ってほしいと公式が案内',
     notice_src = 'https://www.tokyo-dome.co.jp/notice/20261224' WHERE slug = 'starto-countdown-tokyo-dome';
   UPDATE events SET notice_keep = '駐車場はとても混み合います（公式は電車・バスをすすめています）', notice_src = 'https://www.tokyo-dome.co.jp/access/parking' WHERE slug = 'hey-say-jump-tokyo-dome';
   UPDATE events SET notice = notice_keep, notice_at = 1798441200000 WHERE slug IN ('starto-countdown-tokyo-dome', 'hey-say-jump-tokyo-dome')`,
  // V134：ライブは全部ライブの絵に（会場の写真を外す）・音楽ではない催しのジャンルを直す（運営者の依頼 2026-12-28）
  `UPDATE events SET genre_id = (SELECT id FROM genres WHERE slug = 'marche'), updated_at = 1798444800000 WHERE (name LIKE '%クリエーターズマーケット%' OR name LIKE '%わんにゃんドーム%') AND EXISTS (SELECT 1 FROM genres WHERE slug = 'marche');
   UPDATE events SET genre_id = (SELECT id FROM genres WHERE slug = 'sports'), updated_at = 1798444800000 WHERE name LIKE '%トリコロールフェスタ%' AND EXISTS (SELECT 1 FROM genres WHERE slug = 'sports');
   UPDATE events SET image_url = '', image_credit = '', image_page = '', photo_season = 1, updated_at = 1798444800000
     WHERE image_page LIKE '%/wiki/File:%' AND (name ~* 'コンサート|ライブ|\\mLIVE\\M|ROCK FES|MUSIC FES' OR genre_id IN (SELECT id FROM genres WHERE slug = 'music'))`,
  // V135：公式のグッズの商品名を自動で読む（lib/collect/goodsFind.ts）・Hey! Say! JUMP の元日の公演（会場の公式サイトの予定表・2026-12-28）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_find_at BIGINT NOT NULL DEFAULT 0;
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_find_n INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_pick INTEGER NOT NULL DEFAULT 0;
   UPDATE events SET end_date = '2027-01-01', time_text = '12/29・30・1/1 とも 17:00開演（12/31は休演日）', updated_at = 1798444800000 WHERE slug = 'hey-say-jump-tokyo-dome' AND end_date = '2026-12-30'`,
  // V136：Hey! Say! JUMP のグッズ（運営者が送った公式の通販ページの画面から・2026-12-28）。会場だけの商品があるかもしれないので「おもなグッズ」（goods_pick）にする。パーカーのサイズは画面に無いので書かない
  // グッズの商品名を自動で取れなかった公演を、スマホの管理ページで知らせる（goods_find_url＝見つけたが読めなかった公式ページ・goods_ask_off＝もう出さない）
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_find_url TEXT NOT NULL DEFAULT '';
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_ask_off INTEGER NOT NULL DEFAULT 0;
   UPDATE events SET goods_items = '■応援グッズ／オリジナルペンライト／ジャンボうちわ[山田涼介,知念侑李,有岡大貴,髙木雄也,伊野尾慧,八乙女光,薮宏太]／フェイスタオル／ラバーバンド／■本・写真／パンフレット／オリジナルフォトセット[混合,山田涼介,知念侑李,有岡大貴,髙木雄也,伊野尾慧,八乙女光,薮宏太]／フォトシートセット[山田涼介,知念侑李,有岡大貴,髙木雄也,伊野尾慧,八乙女光,薮宏太]／■ウェア・バッグ／パーカー／靴下[23〜25cm,25〜27cm]／ショッピングバッグ／■小物／ブリスターキーホルダー[山田涼介,知念侑李,有岡大貴,髙木雄也,伊野尾慧,八乙女光,薮宏太]／ぷちぷぅシール',
     goods_items_src = 'https://famikura-store.jp/s/j/group/list/204261/item?ima=5101#/goods/0', goods_manual = 1, goods_pick = 1, updated_at = 1798462800000 WHERE slug = 'hey-say-jump-tokyo-dome'`,
  // V137：COUNTDOWN JAPAN 26/27 の公式グッズ（運営者が送った一覧から・2026-12-28）。出演者のグッズは一覧に無いので「おもな」（goods_pick）
  async (q) => { const { CDJ_ITEMS } = await import('./goodsCdj2627'); await q("UPDATE events SET goods_items = $1, goods_manual = 1, goods_pick = 1, updated_at = 1798466400000 WHERE slug = 'countdown-japan-makuhari'", [CDJ_ITEMS]); },
  // V138：NEW HORIZON FEST 2026 は、当日の販売と事前注文の受け取りを分ける（主催者の公式 X の案内・運営者の依頼 2026-12-28）
  `UPDATE events SET goods_shops = '当日の販売／事前注文の受け取り', goods_note = '受け取りは 8:30〜17:00', goods_src = 'https://x.com/NEWH0RIZ0NFEST/status/2125514856040464703', goods_manual = 1, updated_at = 1798466400001 WHERE slug = 'new-horizon-fest-toyota-arena'`,
  // V139：福山雅治 冬の大感謝祭 其の二十四 のグッズ14点（運営者が送った一覧から・2026-12-28）
  `UPDATE events SET goods_items = '■Tシャツ・タオル／Tシャツ【Black】- SUPERNOVA[S,M,L,XL]／Tシャツ【White】- 破[S,M,L,XL]／Tシャツ【Pink】- 破[S,M,L,XL]／スポーツタオル【Black】- SUPERNOVA／スポーツタオル【Yellow】- 破／■バッグ・防寒／トートバッグ【Black】- SUPERNOVA／トートバッグ【Natural】- 破／ミニショルダー／イヤーマフ／もこもこソックス【Brown】（M）／もこもこソックス【Navy】（L）／■小物／バッジ＆ステッカーセット／ポチ袋／マーカーチャームセット', goods_manual = 1, goods_pick = 0, updated_at = 1798466400002 WHERE slug = 'fukuyama-k-arena'`,
  // V140：NEW HORIZON FEST 2026 は会場では受け取りだけ（運営者の指示 2026-12-28）。サッカーのグッズは列だけなので、日本代表のページの説明から「売り切れ」を外す
  `UPDATE events SET goods_shops = '事前注文の受け取り', updated_at = 1798466400003 WHERE slug = 'new-horizon-fest-toyota-arena';
   UPDATE events SET summary = REPLACE(summary, 'グッズの列・売り切れ', 'グッズの列'), updated_at = 1798466400003 WHERE name LIKE 'サッカー日本代表%' AND summary LIKE '%グッズの列・売り切れ%'`,
  // V141：「売り切れあり」を押した人が書く商品名（運営が確かめてからのせる・lib/goodsTips.ts・運営者の依頼 2026-12-28）
  `CREATE TABLE IF NOT EXISTS goods_tips (id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, shop TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, client_id TEXT NOT NULL, created_at BIGINT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX IF NOT EXISTS goods_tips_at ON goods_tips (created_at);
   ALTER TABLE events ADD COLUMN IF NOT EXISTS goods_tip INTEGER NOT NULL DEFAULT 0`,
  // V142：Aichi Sky Expo・東京ガーデンシアター・花園ラグビー場の館内図（運営者の依頼 2026-12-29）
  async (q) => { const { syncVenueFloors } = await import('./venueFloor'); await syncVenueFloors(q); },
  // V143：花園ラグビー場の館内図ができたので、古い「トイレの場所は、まだ確認できていません」を直す（2026-12-29）
  `UPDATE events SET toilet_info = replace(toilet_info, '場内のトイレの場所は、まだ確認できていません。', '第1グラウンドのトイレは、1階・2階・3階にあります（公式の図）。'), updated_at = 1798505000000 WHERE venue_name LIKE '%花園ラグビー場%' AND toilet_info LIKE '%まだ確認できていません%'`,
  // V144：なにわ男子の京セラドーム公演のページが2つあったので1つに（運営者の了承 2026-12-31・古いURLは残すほうへ転送）。予定表の「（金・祝）」を読めず抜けていた1/1・1/11の公演も直す
  async (q) => {
    const { mergeEvents } = await import('./mergeEvents');
    const now = Date.now();
    await mergeEvents(q, 'ev-mxqguphiv3l', 'kyocera-dome-20261231');
    await q("UPDATE events SET end_date = '2027-01-01', time_text = '12/31 22:00開演、1/1 18:00開演', updated_at = $1 WHERE slug = 'kyocera-dome-20261231'", [now]);
    await q("UPDATE events SET time_text = '1/10 17:00開演、1/11 17:00開演、1/12 16:00開演', updated_at = $1 WHERE slug = 'kyocera-dome-20270110' AND time_text LIKE '%1/11は休演日%'", [now]);
    await q("DELETE FROM app_settings WHERE key = 'tick_last_live_cal2'"); // ほかの祝日の公演も、次の定期実行ですぐ直す
  },
  // V145：京セラドームの Snow Man・Hey! Say! JUMP も、同じ公演のページが2つあったので1つに（運営者の了承 2026-12-31）
  async (q) => {
    const { mergeEvents } = await import('./mergeEvents');
    await mergeEvents(q, 'ev-mxqgupiofmt', 'kyocera-dome-20270104');
    await mergeEvents(q, 'ev-mxqgupjtxd0', 'kyocera-dome-20270110');
  },
  // V146：席からの見え方（運営者の依頼・見本で決定 2026-12-31）。選んだ項目だけ・席番や写真は持たない
  `CREATE TABLE IF NOT EXISTS seat_views (id SERIAL PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, day TEXT NOT NULL, area TEXT NOT NULL, side TEXT NOT NULL DEFAULT '', depth TEXT NOT NULL DEFAULT '',
     see TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', client_id TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at BIGINT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, UNIQUE (event_id, day, client_id));
   CREATE INDEX IF NOT EXISTS seat_views_at ON seat_views (created_at)`,
  // V147：開演時間の見直し（運営者の依頼 2026-12-31・lib/showTimes2027.ts）
  async (q) => { const { fixShowTimes } = await import('./showTimes2027'); await fixShowTimes(q); },
  async (q) => { const { fixShowTimes, TIMES_148 } = await import('./showTimes2027'); await fixShowTimes(q, TIMES_148); }, // V148
  // V149：閲覧の記録を残す（運営者の依頼 2026-12-31）。1日に見た人の数と、消したイベントの分の控え
  `CREATE TABLE IF NOT EXISTS view_days (day TEXT PRIMARY KEY, people INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE IF NOT EXISTS view_archive (event_id INTEGER NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, visitors INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (event_id, day));
   CREATE INDEX IF NOT EXISTS event_view_seen_who ON event_view_seen (day, viewer);
   INSERT INTO view_days (day, people) SELECT day, COUNT(DISTINCT viewer) FROM event_view_seen WHERE day >= to_char(now() AT TIME ZONE 'Asia/Tokyo' - INTERVAL '1 day', 'YYYY-MM-DD') GROUP BY day ON CONFLICT (day) DO NOTHING`,
  // V150：初詣は三が日まで出す（運営者の依頼 2027-01-01）
  async (q) => { const { hatsumodeTo3 } = await import('./hatsumode2027'); await hatsumodeTo3(q); },
  // V151：地方の8会場を足したので、次の定期実行ですぐ読む（運営者の了承 2027-01-01）
  "DELETE FROM app_settings WHERE key = 'tick_last_arena_cal'",
  "DELETE FROM app_settings WHERE key = 'tick_last_arena_cal'", // V152：ららアリーナ・Asueアリーナ大阪を足した
  // V153：ベルーナドームの3公演と、ブルーノ・マーズ全会場のグッズ販売の時間（運営者の依頼 2027-01-01）
  async (q) => { const { addArenas2027, brunoGoods } = await import('./addArenas2027'); await addArenas2027(q, ['belluna']); await brunoGoods(q); },
  // V154：1月のライブ17公演の、グッズ売り場の場所と販売時間（公式の販売の案内から・運営者の依頼 2027-01-01）
  async (q) => (await import('./goodsPlaces2027')).goodsPlaces2027(q),
];

export type Param = string | number | null;
/** SQL を実行して行を返す（プレースホルダは $1, $2 …） */
export type Q = <T = Record<string, unknown>>(sql: string, params?: Param[]) => Promise<T[]>;

type Driver = { q: Q; tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T> };

async function createDriver(): Promise<Driver> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const pg = (await import('pg')).default;
    pg.types.setTypeParser(20, (v: string) => Number(v)); // BIGINT（ミリ秒時刻・COUNT）を number で扱う
    const pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 });
    const wrap = (c: { query: (s: string, p?: Param[]) => Promise<{ rows: unknown[] }> }): Q =>
      (async (sql: string, params: Param[] = []) => (await c.query(sql, params)).rows) as Q;
    return {
      q: wrap(pool),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const r = await fn(wrap(client));
          await client.query('COMMIT');
          return r;
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      },
    };
  }
  const { PGlite, types } = await import('@electric-sql/pglite');
  const dir = path.join(process.cwd(), 'data', 'pgdata');
  mkdirSync(path.dirname(dir), { recursive: true }); // 新しく clone した環境では data/ が無いため作る
  const db = new PGlite(dir, { parsers: { [types.INT8]: (v: string) => Number(v) } });
  const wrap = (c: { query: (s: string, p?: Param[]) => Promise<{ rows: unknown[] }> }): Q =>
    (async (sql: string, params: Param[] = []) => (await c.query(sql, params)).rows) as Q;
  return { q: wrap(db), tx: (fn) => db.transaction((t) => fn(wrap(t))) };
}

const g = globalThis as unknown as { __driver?: Promise<Driver> };

function driver(): Promise<Driver> {
  g.__driver ??= (async () => {
    const d = await createDriver();
    // 速い道：スキーマがすでに最新なら、ロックもマイグレーションの確認もしない（起動直後の待ち時間を短く・2026-12）
    const cur = await d.q<{ version: number }>('SELECT version FROM schema_meta WHERE id = 1').catch(() => []);
    if (cur[0]?.version === MIGRATIONS.length) return d;
    // 複数インスタンスが同時に起動しても初期化が1回になるようロックを取る
    await d.tx(async (q) => {
      await q('SELECT pg_advisory_xact_lock(727274)');
      // スキーマのバージョン管理：未適用のマイグレーションだけを順に実行する（既存の本番DBも自動で更新される）
      await q('CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL)');
      let version = (await q<{ version: number }>('SELECT version FROM schema_meta WHERE id = 1'))[0]?.version;
      if (version === undefined) {
        const exists = await q<{ t: string | null }>("SELECT to_regclass('public.genres')::text AS t");
        version = exists[0].t ? 1 : 0; // バージョン管理導入前に作られたDBは v1 とみなす
        await q('INSERT INTO schema_meta (id, version) VALUES (1, $1)', [version]);
      }
      for (let v = version; v < MIGRATIONS.length; v++) {
        const m = MIGRATIONS[v];
        if (typeof m === 'function') await m(q);
        else for (const stmt of m.split(';').map((s) => s.trim()).filter(Boolean)) await q(stmt);
        await q('UPDATE schema_meta SET version = $1 WHERE id = 1', [v + 1]);
      }
      const [{ n }] = await q<{ n: number }>('SELECT COUNT(*)::int AS n FROM genres');
      if (n === 0) await seed(q);
    });
    return d;
  })().catch((e) => {
    g.__driver = undefined;
    throw e;
  });
  return g.__driver;
}

export const q: Q = async (sql, params) => (await driver()).q(sql, params);

/**
 * 会場マップ（施設・エリア）の中身の指紋。変わったら events.updated_at を進めて、サイトマップの lastmod に反映する。
 * 来場者の投稿（混雑）は数えない（常に変わるため lastmod には使わない）。
 */
export async function mapFingerprint(eventId: number): Promise<string> {
  const [r] = await q<{ f: string }>(`SELECT
    (SELECT COUNT(*) || ':' || COALESCE(SUM(id), 0) || ':' || COALESCE(SUM(ROUND(lat * 1e5) + ROUND(lng * 1e5)), 0) FROM spots WHERE event_id = $1 AND source <> 'user') || '/' ||
    (SELECT COUNT(*) || ':' || COALESCE(SUM(id), 0) FROM map_shapes WHERE event_id = $1) AS f`, [eventId]);
  return r?.f ?? '';
}
export async function touchIfMapChanged(eventId: number, before: string) {
  if ((await mapFingerprint(eventId)) !== before) await q('UPDATE events SET updated_at = $1 WHERE id = $2', [Date.now(), eventId]);
}

export async function one<T = Record<string, unknown>>(sql: string, params?: Param[]): Promise<T | undefined> {
  return (await q<T>(sql, params))[0];
}

export async function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  return (await driver()).tx(fn);
}
