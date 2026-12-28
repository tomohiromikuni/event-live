import SimpleModePanel from '@/components/admin/SimpleModePanel';
import { autoHashtags } from '@/lib/hashtags';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import EventForm from '@/components/admin/EventForm';
import MapEditor from '@/components/admin/MapEditor';
import { formData } from '@/lib/admin-data';
import { eventCategories, eventShapes, eventSpots, getEventById } from '@/lib/queries';
import { autoMapFromOsm, deleteEvent, importGuideMapAction, setOfficialAction, setHiddenCatsAction, setGoodsAction, staffLinkAction, leadLinkAction } from '../../actions';
import { hiddenCats } from '@/lib/hideCats';
import StaffLinkPanel from '@/components/admin/StaffLinkPanel';
import { leadToken, staffToken } from '@/lib/fieldStaff';
import { currentNotices } from '@/lib/orgNotice';
import { noticeTitle } from '@/lib/noticeOptions';
import { todayJST } from '@/lib/dates';
import { siteUrl } from '@/lib/site';
import { one } from '@/lib/db';
import { LOC_LABEL } from '@/lib/venueLocate';

// 地図の自動作成（外部の地図データ・AIの読み取り）を含むため、1回の処理時間の上限を長めにする
export const maxDuration = 60;

export default async function EditEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; imported?: string; osm?: string }> }) {
  const id = Number((await params).id);
  const { saved, imported, osm } = await searchParams;
  const e = await getEventById(id);
  if (!e) notFound();
  const [spots, cats, fd, shapes] = await Promise.all([eventSpots(e.id), eventCategories(e.id, e.genre_id), formData(e.id), eventShapes(e.id)]);
  // 公式サイトが情報源として登録済みか（登録すれば、公式ページの変更が「候補」として届く）
  const src = e.official_url ? await one<{ id: number; enabled: number }>('SELECT id, enabled FROM sources WHERE url = $1', [e.official_url]) : undefined;
  const orgNotices = await currentNotices(e.id).catch(() => []);
  return (
    <>
      <div className="section-head">
        <h1 style={{ fontSize: 19, margin: 0 }}>{e.name}</h1>
        <Link href={`/events/${e.slug}`} target="_blank">公開ページ ↗</Link>
      </div>
      {saved && <div className="flash">保存しました</div>}
      {osm && <div className="flash">🗺️ 自動取得：{osm}</div>}
      {imported && <div className="flash">下書きを取り込みました。マップの位置を確認・調整し、内容に問題がなければ下の「公開する」にチェックして保存してください。</div>}
      {/^ev-[a-z0-9]+$/.test(e.slug) && (
        <div className="cand-match">URLが自動の文字列（/events/{e.slug}）のままです。検索で見つけてもらいやすいよう、下の「URL用ID」にイベント名のローマ字（例: sumida-hanabi）を入れて保存してください。</div>
      )}
      {e.official_url && !src && (
        <div className="small" style={{ margin: '6px 0' }}>
          <Link href={`/admin/sources?url=${encodeURIComponent(e.official_url)}&name=${encodeURIComponent(`${e.name} 公式サイト`)}&pref=${encodeURIComponent(e.prefecture)}&trust=official#add`}>
            公式サイトを情報源に登録する →</Link>（登録すると、公式ページの変更（駐車場・シャトルバス・交通規制など）が「候補」として届きます）
        </div>
      )}
      {!e.published && <div className="banner postponed">🔒 このイベントは<strong>非公開</strong>です（一般の人には表示されません）</div>}
      {/* 公認ページ・現地スタッフ（主催者の申請が来たら：①公認にする ②スタッフ用リンクを発行してQRを主催者へ・2026-12） */}
      <div className="panel small" id="official" style={{ margin: '8px 0', scrollMarginTop: 70 }}>
        <strong>🤝 公認ページ・現地スタッフ</strong>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
          <span>{e.official ? <b style={{ color: '#1d4ed8' }}>✓ 公認ページです</b> : 'いまは非公式の表示です'}</span>
          <form action={setOfficialAction}>
            <input type="hidden" name="id" value={e.id} /><input type="hidden" name="official" value={e.official ? '0' : '1'} />
            <button className="btn sm ghost">{e.official ? '公認を外す' : '公認ページにする'}</button>
          </form>
        </div>
        {/* 表示する種類（主催者の要望で「駐車場だけ」にするなど。データは消さず、表示だけ止める） */}
        <form action={setHiddenCatsAction} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
          <input type="hidden" name="id" value={e.id} />
          <span>表示する種類：</span>
          <label><input type="checkbox" checked disabled /> 駐車場</label>
          <label><input type="checkbox" name="show_toilet" defaultChecked={!hiddenCats(e.hide_cats).has('toilet')} /> トイレ</label>
          <label><input type="checkbox" name="show_shuttle" defaultChecked={!hiddenCats(e.hide_cats).has('shuttle')} /> シャトルバス</label>
          <button className="btn sm ghost">保存</button>
          {hiddenCats(e.hide_cats).size > 0 && <b style={{ color: '#b45309' }}>いま非表示：{[...hiddenCats(e.hide_cats)].map((k) => (k === 'toilet' ? 'トイレ' : 'シャトルバス')).join('・')}</b>}
        </form>
        <div style={{ marginTop: 10 }}>
          <span>現地スタッフ用リンク：{(e.staff_ver ?? 0) > 0 ? <b>発行中</b> : (e.staff_ver ?? 0) < 0 ? '止めています' : 'まだ発行していません'}</span>
          <span className="muted">（スタッフが自分の携帯でQRを読むだけで、駐車場・トイレ・乗り場の状況を入力できます。ログインなし・開催の終わりまで）</span>
          {(e.staff_ver ?? 0) > 0 && <StaffLinkPanel url={`${siteUrl()}/staff/${staffToken(e.id, e.staff_ver!)}`} name={e.name} />}
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <form action={staffLinkAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="op" value="new" /><button className="btn sm ghost">{(e.staff_ver ?? 0) > 0 ? '作り直す（前のリンクは使えなくなります）' : 'スタッフ用リンクを発行する'}</button></form>
            {(e.staff_ver ?? 0) > 0 && <form action={staffLinkAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="op" value="stop" /><button className="btn sm ghost">止める</button></form>}
          </div>
        </div>
        {/* 責任者用リンク：「主催者からのお知らせ」（開催・遅れ・中止など＋ひとこと）を出せる。公認ページだけ */}
        <div style={{ marginTop: 12 }}>
          <span>責任者用リンク：{!e.official ? '公認ページにすると発行できます' : (e.lead_ver ?? 0) > 0 ? <b>発行中</b> : (e.lead_ver ?? 0) < 0 ? '止めています' : 'まだ発行していません'}</span>
          <span className="muted">（「予定どおり開催」「中止」などのお知らせとひとことを、開催の前日から出せます。主催者の責任者の方だけに渡してください）</span>
          {!!e.official && (e.lead_ver ?? 0) > 0 && <StaffLinkPanel url={`${siteUrl()}/staff/${leadToken(e.id, e.lead_ver!)}`} name={`責任者用-${e.name}`} />}
          {orgNotices.map((x) => <div key={x.id} style={{ marginTop: 6 }}>📣 いま出ているお知らせ：<b>{noticeTitle(x, todayJST())}</b>{x.note && `「${x.note}」`}</div>)}
          {!!e.official && (
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <form action={leadLinkAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="op" value="new" /><button className="btn sm ghost">{(e.lead_ver ?? 0) > 0 ? '作り直す（前のリンクは使えなくなります）' : '責任者用リンクを発行する'}</button></form>
              {(e.lead_ver ?? 0) > 0 && <form action={leadLinkAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="op" value="stop" /><button className="btn sm ghost">止める</button></form>}
              {orgNotices.length > 0 && <form action={leadLinkAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="op" value="clear" /><button className="btn sm ghost">お知らせを消す</button></form>}
            </div>
          )}
        </div>
      </div>
      <form action={setGoodsAction} className="panel small" id="goods" style={{ margin: '8px 0', scrollMarginTop: 70 }}>
        <input type="hidden" name="id" value={e.id} />
        <strong>🛍️ グッズ売り場の列</strong>
        <span className="muted">（来場者が列の長さを投稿できます。ライブ・フェス・展示場の催し・スタジアムなどのスポーツは自動で出ます。公式に書かれている売り場の名前と時間だけ入れてください）</span>
        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <label>表示：<select name="goods_on" defaultValue={String(e.goods_on ?? 0)}><option value="0">自動</option><option value="1">出す</option><option value="-1">出さない</option></select></label>
          <label>売り場の名前（1行に1つ・5か所まで・1つ24字まで。1か所か分からないときは空）<textarea name="goods_shops" rows={3} defaultValue={(e.goods_shops ?? '').split('／').join('\n')} style={{ width: '100%' }} /></label>
          <label>販売時間（例：14:00〜販売予定）<input name="goods_note" maxLength={40} defaultValue={e.goods_note ?? ''} style={{ width: '100%' }} /></label>
          <label>公式の案内のページ<input type="url" name="goods_src" defaultValue={e.goods_src ?? ''} placeholder="https://" style={{ width: '100%' }} /></label>
          <label>商品の名前（公式に文字で載っているものだけ・1行に1つ・120点まで。「■ウェア」の行で分類・「Tシャツ（黒）[S,M,L,XL]」でサイズや種類を1つずつ選べます。中身が分からないときは、最後に * で「一部サイズ／全サイズ」、+ で「一部の種類／全種類」。うしろに空白をあけて https://… を書くと「商品ページ」のリンクになります）<textarea name="goods_items" rows={8} defaultValue={(e.goods_items ?? '').split('／').join('\n')} style={{ width: '100%' }} /></label>
          <label>商品の一覧がある公式のページ<input type="url" name="goods_items_src" defaultValue={e.goods_items_src ?? ''} placeholder="https://" style={{ width: '100%' }} /></label>
          <div><button className="btn sm">保存</button></div>
        </div>
      </form>
      <SimpleModePanel eventId={e.id} simple={e.map_mode === 'simple'} items={spots.filter((sp) => sp.generic).map((sp) => sp.name)} hasMap={spots.some((sp) => !sp.generic) || shapes.length > 0} />
      <form action={autoMapFromOsm} className="small" style={{ margin: '8px 0', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="hidden" name="id" value={e.id} />
        <button className="btn sm ghost">🗺️ 会場マップを自動作成</button>
        <span className="small">📍 会場の位置：<b>{LOC_LABEL[e.loc_src ?? ''] ?? e.loc_src}</b>{e.loc_src === 'none' && <span className="muted">（会場の印・近くのトイレ・駐車場は出していません。公式サイトのURL・会場名・番地までの住所を直して押すと調べ直します）</span>}</span>
        <span className="muted">① 会場の近くの常設のトイレ（600m以内）・駐車場（700m以内。大型イベントは1km以内）（OpenStreetMap）② 公式ページのガイドマップから仮設トイレ・臨時駐車場・シャトル乗り場などを「目安」で追加（誤差が大きければ追加しません）</span>
      </form>
      <form action={importGuideMapAction} className="panel small" style={{ margin: '8px 0' }}>
        <input type="hidden" name="id" value={e.id} />
        <strong>📄 ガイドマップを読み込む</strong>
        <span className="muted">（自動で見つからなかったとき用。画像・PDFのファイル（4MBまで）か、公式のガイドマップ・会場図のURL。AIが読み取り、目印で位置を合わせて「目安」で追加します。画像は読み取りにだけ使い、保存・公開しません。1枚数円）</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
          <input type="file" name="file" accept="image/*,application/pdf" />
          <span className="muted">または</span>
          <input type="url" name="url" placeholder="https://（公式のガイドマップのURL）" style={{ flex: 1, minWidth: 200 }} />
          <button className="btn sm">読み込む</button>
        </div>
      </form>
      <MapEditor eventId={e.id} canvas={{ w: e.map_w, h: e.map_h }} geo={e.map_mode === 'geo'} center={e.lat || e.lng ? [e.lat, e.lng] : undefined} spots={spots.filter((sp) => !sp.generic)} shapes={shapes} categories={cats} />
      <h2 style={{ fontSize: 17, marginTop: 24 }}>イベント情報の編集</h2>
      <EventForm event={e} {...fd} autoTags={autoHashtags({ ...e, genre_slug: fd.genres.find((g) => g.id === e.genre_id)?.slug })} />
      <form action={deleteEvent} className="panel">
        <input type="hidden" name="id" value={e.id} />
        <h2>イベントの削除</h2>
        <p className="muted small">地点・投稿もすべて削除されます。開催中止の場合は削除せず「開催状況」を中止にしてください。</p>
        <button className="btn danger sm">このイベントを削除</button>
      </form>
    </>
  );
}
