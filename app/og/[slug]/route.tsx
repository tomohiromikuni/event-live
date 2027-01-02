import { ImageResponse } from 'next/og';
import { getEventBySlug, latestSpotStatuses, redirectedSlug } from '@/lib/queries';
import { clockTime, levelColor, relTime } from '@/lib/freshness';
import { nowAt, nowShort } from '@/lib/sns/now';
import { fmtRange } from '@/lib/dates';
import { iconSvg } from '@/lib/icons';
import { UNOFFICIAL } from '@/lib/site';
import { hallPage } from '@/lib/hall';
import { ogLive } from '@/lib/ogLive';
import { ogJpeg, toJpeg } from '@/lib/ogImage';

/**
 * イベントごとの SNS 共有画像（1200×630）。
 * イベント名・日付・会場を、トップの OGP 画像と同じテーマAのデザインで描く。
 * 現地の新しい投稿（30分以内・多数決）があるときだけ「いまの状況」を最大2件のせる（実際の投稿だけ・推測しない）。
 * 日本語フォントは Google Fonts から必要な文字だけ取得する。取得できない場合は共通画像に切り替える。
 */
export const dynamic = 'force-dynamic';

const INK = '#1b1530';
const PINK = '#e0245e';
const YELLOW = '#ffd23f';
const CREAM = '#fff6e6';
const MUTED = '#4a4560';
const BUBBLE = 'M22 8h66a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H48L26 96V78h-4A16 16 0 0 1 6 62V24A16 16 0 0 1 22 8z';

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 104"><path d="${BUBBLE}" fill="${INK}" transform="translate(5 5)"/><path d="${BUBBLE}" fill="${YELLOW}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><circle cx="40" cy="43" r="11" fill="${PINK}" stroke="${INK}" stroke-width="5"/><path d="M62 30a18 18 0 0 1 0 26M76 22a30 30 0 0 1 0 42" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/></svg>`;

async function loadFont(text: string, weight: number): Promise<ArrayBuffer> {
  const chars = [...new Set(text)].sort().join('');
  for (let i = 0; ; i++) {
    try {
      const css = await (await fetch(
        `https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@${weight}&text=${encodeURIComponent(chars)}`, { signal: AbortSignal.timeout(4000) },
      )).text();
      const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
      const res = url ? await fetch(url, { signal: AbortSignal.timeout(4000) }) : null;
      if (!res?.ok) throw new Error('font');
      return await res.arrayBuffer();
    } catch (e) {
      if (i) throw e; // 2回だめなら共通の画像にする（覚えない）
    }
  }
}

/** 背景の絵は、一度読んだら覚えておく */
const BG = new Map<string, Buffer>();
async function loadBg(path: string, base: string): Promise<Buffer | null> {
  if (!path) return null;
  const had = BG.get(path);
  if (had) return had;
  const r = await fetch(new URL(path, base), { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error('bg');
  const b = Buffer.from(await r.arrayBuffer());
  BG.set(path, b);
  return b;
}

const jpeg = (b: Buffer, cache: string) => new Response(new Uint8Array(b), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': cache } });

function svgData(svg: string) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const fallback = new URL('/og.png', req.url);
  const slug = (await params).slug;
  const e = await getEventBySlug(slug) ?? await redirectedSlug(slug).then((s) => (s ? getEventBySlug(s) : undefined));
  if (!e || !e.published) return Response.redirect(fallback, 302);

  // ライブ・公演は、出演者の名前を大きく入れた絵（案A・v33.4）。試合・祭りなどは今までの形
  // n＝X に「いま長い列になっているようです」と出したときのリンク：どのイベントも、その時刻の来場者の投稿を大きく（v33.8・実際の投稿が無ければふだんの画像）
  const sp = new URL(req.url).searchParams, top = e.status === 'scheduled' ? await nowAt(e, sp.get('n')).catch(() => null) : null;
  if (top || (e.genre_slug !== 'sports' && hallPage(e) && !e.is_sample)) {
    const o = ogLive(e, sp.get('day'), top && { text: nowShort(top), at: `${clockTime(top.created_at)}の投稿`, color: levelColor(top.value === 'soldout' ? 3 : top.level) });
    try {
      const img = await ogJpeg(['live', o.key], async () => {
        const [font, bg] = await Promise.all([loadFont(o.text, 900), loadBg(o.bg, req.url)]);
        const png = new ImageResponse(o.render(!!bg, svgData(MARK)), { width: 1200, height: 630, fonts: [{ name: 'Rounded', data: font, weight: 900, style: 'normal' }] });
        return toJpeg(await png.arrayBuffer(), bg);
      });
      return jpeg(img, top || sp.get('n') ? 'public, max-age=60, s-maxage=60' : 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
    } catch {
      return Response.redirect(fallback, 302);
    }
  }

  const name = e.name;
  // 時間が長い（日ごとにちがうなど）ときは日付だけ。1行に入らないとイベント名の場所が無くなる（2026-12-27 修正）
  const day = fmtRange(e.start_date, e.end_date);
  const date = e.time_text && day.length + e.time_text.length <= 34 ? `${day}　${e.time_text}` : day;
  const place = `${e.prefecture}${e.city}${e.venue_name ? `・${e.venue_name}` : ''}`;
  const status = e.status === 'canceled' ? '中止' : e.status === 'postponed' ? '延期' : '';
  const cta = '会場の混雑・待ち時間を、来場者がリアルタイムで共有';
  const note = UNOFFICIAL ? '非公式・主催者とは無関係の情報共有サービス' : '';
  const brand = 'EVENOW イベナウ！ サンプル';
  // いまの状況（現地の投稿）。古い投稿・投稿なしのときは出さない
  const now = Date.now();
  const live = e.status === 'canceled' ? [] : ((await latestSpotStatuses([e.id], 2).catch(() => ({} as Awaited<ReturnType<typeof latestSpotStatuses>>)))[e.id] ?? []).map((s) => ({
    icon: s.cat_slug === 'parking' ? '駐車場' : s.cat_slug === 'toilet' ? 'トイレ' : s.cat_slug === 'shuttle' ? 'バス' : '',
    spot: s.spot_name.replace(/（会場から[^）]*）/, '').replace(/(.)の?トイレ(（[女男]性用）)$/, '$1$2').replace(/^(.{13}).+(（[女男]性用）)$/, '$1$2').slice(0, 18), label: s.label, color: levelColor(s.level), ago: relTime(Number(s.created_at), now),
  }));
  const liveHead = '現地の投稿・いまの状況';

  try {
  const img = await ogJpeg(['event', name, date, place, status, e.genre_slug, e.genre_name, e.genre_color, e.is_sample, live], async () => {
  const [bold, regular] = await Promise.all([
    loadFont(name + status + e.genre_name + brand + cta, 900),
    loadFont(date + place + note + '日時場所' + liveHead + live.map((l) => l.icon + l.spot + l.label + l.ago).join(''), 700),
  ]);

  // 1行あたり約 990px。名前の長さで文字サイズを決め、最大2行に収める
  const nameSize = live.length ? (name.length <= 14 ? 62 : name.length <= 18 ? 52 : name.length <= 50 ? 37 : 32) : name.length <= 14 ? 70 : name.length <= 17 ? 58 : name.length <= 34 ? 50 : 42;
  const genreIcon = iconSvg('genre', e.genre_slug, 30, 2.4)?.replace('currentColor', '#ffffff');
  const pin = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${MUTED}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>`;
  const cal = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${MUTED}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;

  const badge = (text: string, bg: string, color = '#fff') => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 26, fontWeight: 900, color, background: bg, padding: '6px 18px', borderRadius: 14, border: `4px solid ${INK}` }}>{text}</div>
  );

  const png = new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: 'flex', flexDirection: 'column', background: CREAM, padding: '40px 56px', fontFamily: 'Rounded', color: INK, position: 'relative' }}>
        {/* 飾り */}
        <div style={{ position: 'absolute', right: -90, top: -110, width: 300, height: 300, borderRadius: 300, background: YELLOW, border: `5px solid ${INK}` }} />
        <div style={{ position: 'absolute', right: 170, top: 36, width: 44, height: 44, borderRadius: 44, background: '#3dd6c4', border: `5px solid ${INK}` }} />

        {/* ロゴ */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src={svgData(MARK)} width={70} height={66} alt="" />
          <div style={{ fontSize: 44, fontWeight: 900 }}>EVENOW</div>
          <div style={{ fontSize: 22, fontWeight: 900, color: MUTED, marginLeft: 6 }}>イベナウ！</div>
        </div>

        {/* イベント */}
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 34, background: '#fff', border: `5px solid ${INK}`, borderRadius: 36, boxShadow: `10px 10px 0 ${INK}`, padding: live.length ? '20px 44px' : '34px 44px', width: 1080, height: 380 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 26, fontWeight: 900, color: '#fff', background: e.genre_color, padding: '6px 18px', borderRadius: 14, border: `4px solid ${INK}` }}>
              {genreIcon ? <img src={svgData(genreIcon)} width={30} height={30} alt="" /> : null}
              {e.genre_name}
            </div>
            {e.is_sample ? badge('サンプル', YELLOW, INK) : null}
            {status ? badge(status, INK) : null}
            {/* 現地の投稿を出すときは、日付を種類の横に置いてイベント名の場所を空ける */}
            {live.length ? <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 26, fontWeight: 700, color: MUTED }}><img src={svgData(cal)} width={28} height={28} alt="" />{day}</div> : null}
          </div>
          <div style={{ display: 'flex', flexGrow: 1, alignItems: 'center', fontSize: nameSize, fontWeight: 900, lineHeight: 1.25, margin: '10px 0', overflow: 'hidden' }}>{name}</div>
          {live.length ? null : <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 28, fontWeight: 700, color: MUTED }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><img src={svgData(cal)} width={30} height={30} alt="" />{date}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><img src={svgData(pin)} width={30} height={30} alt="" />{place}</div>
          </div>}
          {live.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, paddingTop: 10, borderTop: `3px dashed ${INK}` }}>
              <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, color: PINK }}>{liveHead}</div>
              {live.map((l, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 28, fontWeight: 700 }}>
                  <div style={{ display: 'flex' }}>{l.spot.startsWith(l.icon) ? l.spot : `${l.icon}・${l.spot}`}</div>
                  <div style={{ display: 'flex', color: '#fff', background: l.color, padding: '2px 14px', borderRadius: 12 }}>{l.label}</div>
                  <div style={{ display: 'flex', fontSize: 22, color: MUTED }}>{l.ago}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* 下部 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
          <div style={{ display: 'flex', fontSize: 24, fontWeight: 900, color: '#fff', background: PINK, padding: '8px 20px', borderRadius: 14, border: `4px solid ${INK}` }}>{cta}</div>
          <div style={{ display: 'flex', fontSize: 18, fontWeight: 700, color: MUTED }}>{note}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Rounded', data: bold, weight: 900, style: 'normal' },
        { name: 'Rounded', data: regular, weight: 700, style: 'normal' },
      ],
    },
  );
  return toJpeg(await png.arrayBuffer());
  });
  return jpeg(img, live.length ? 'public, max-age=300, s-maxage=600' : 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
  } catch {
    return Response.redirect(fallback, 302);
  }
}
