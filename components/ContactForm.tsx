'use client';
import { startTransition, useActionState, useState } from 'react';
import { submitInquiry, type ContactResult } from '@/app/(site)/contact/actions';
import { CONTACT_TOPICS, OFFICIAL_TOPIC, RELATIONS, REMOVAL_REASONS, VENUE_TOPIC } from '@/lib/inquiry';
import VenuePicker from './VenuePicker';

type Props = { kind: 'removal' | 'contact'; event?: { slug: string; name: string; start_date?: string; end_date?: string; prefecture?: string; city?: string; lat?: number; lng?: number }; topic?: string; onlyGuide?: boolean;
  /** 公認のご相談から来た（公認ページのご相談だけを出す・2026-12） */
  onlyOfficial?: boolean };
const GUIDE_TOPIC = 'ガイドマップ（会場図）を送る';

export default function ContactForm({ kind, event, topic, onlyGuide, onlyOfficial }: Props) {
  const [res, action, pending] = useActionState<ContactResult | null, FormData>(submitInquiry, null);
  const [reason, setReason] = useState(onlyOfficial ? OFFICIAL_TOPIC : topic ?? '');
  // 詳細ページの「ガイドマップを知っていたら」から来たときは、ガイドマップの1つだけを出す（ほかの項目は出さない）
  const options = kind === 'removal' ? REMOVAL_REASONS : onlyGuide ? [GUIDE_TOPIC] : CONTACT_TOPICS;
  // ガイドマップ（会場図）：ファイルかURLを送るだけ（関係・内容・メールアドレスは聞かない）
  const guide = kind === 'contact' && reason.startsWith('ガイドマップ');
  // 開催場所の修正：正しい住所か、地図で選んだ場所（どちらか）。メールアドレスは任意
  const venueFix = kind === 'contact' && reason === VENUE_TOPIC;

  if (res?.ok) return <div className="flash" role="status">✅ {res.message}</div>;

  return (
    // onSubmit で送る（action={...} だと送信後に入力欄が空に戻り、エラー時に書いた内容が消えるため）
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="kind" value={kind} />
      {event && <input type="hidden" name="event" value={event.slug} />}
      {/* 迷惑投稿対策（人には見えない欄） */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden style={{ position: 'absolute', left: -9999, width: 1, height: 1 }} />

      {event ? (
        <div className="field">
          <label>対象のイベント</label>
          <div style={{ fontWeight: 700 }}>{event.name}</div>
          {/* 公認のご相談は、どのイベントの申請か取り違えないように日程・場所・ページも見せる */}
          {onlyOfficial && event.start_date && (
            <div className="muted small">📅 {event.start_date.replaceAll('-', '/')}{event.end_date && event.end_date !== event.start_date ? `〜${event.end_date.replaceAll('-', '/')}` : ''}{event.prefecture ? `　📍 ${event.prefecture}${event.city ?? ''}` : ''}<br />ページ：/events/{event.slug}</div>
          )}
        </div>
      ) : onlyOfficial && kind === 'contact' ? (
        <>
          <div className="field">
            <label htmlFor="ev_name">イベント名 *</label>
            <input id="ev_name" name="ev_name" required maxLength={100} placeholder="例：第50回 ○○花火大会" />
          </div>
          <div className="field"><label htmlFor="ev_date">開催日 *</label><input id="ev_date" name="ev_date" required maxLength={40} placeholder="例：2027年8月1日" /></div>
          <div className="field"><label htmlFor="ev_place">開催場所 *</label><input id="ev_place" name="ev_place" required maxLength={60} placeholder="例：○○県○○市・○○河川敷" /></div>
          <div className="field">
            <label htmlFor="ev_official">公式サイトのURL（あれば）</label>
            <input id="ev_official" name="ev_official" type="url" maxLength={300} placeholder="https://" />
          </div>
          <div className="field">
            <label htmlFor="event_url">イベナウのページのURL（あれば）</label>
            <input id="event_url" name="event_url" type="url" maxLength={300} placeholder="https://www.evenow.jp/events/…" />
            <div className="muted small" style={{ marginTop: 4 }}>イベナウにまだ載っていないイベントでもご相談いただけます</div>
          </div>
        </>
      ) : kind === 'removal' || (venueFix && !event) ? (
        <div className="field">
          <label htmlFor="event_url">対象のイベントのページのURL *</label>
          <input id="event_url" name="event_url" type="url" required maxLength={300} placeholder="https://www.evenow.jp/events/…" />
          <div className="muted small" style={{ marginTop: 4 }}>イベントのページを開き、アドレス欄のURLをコピーして貼り付けてください</div>
        </div>
      ) : null}

      {onlyGuide && kind === 'contact' ? (
        <input type="hidden" name="reason" value={GUIDE_TOPIC} />
      ) : onlyOfficial && kind === 'contact' ? (
        <>
          <input type="hidden" name="reason" value={OFFICIAL_TOPIC} />
          {/* ご依頼の内容（選択式・複数可）。運営が確認して、そのまま切り替える */}
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, marginBottom: 6 }}>ご依頼の内容（いくつでも）</legend>
            <div style={{ display: 'grid', gap: 6 }}>
              <label className="choice"><input type="checkbox" name="req_official" defaultChecked /> 公認ページにしたい</label>
              <label className="choice"><input type="checkbox" name="req_parking_only" /> 駐車場だけの表示にしたい（トイレ・シャトルバスを外す）</label>
              <label className="choice"><input type="checkbox" name="req_staff" /> 現地スタッフの入力を使いたい（スタッフ用のQRコードがほしい）</label>
            </div>
          </fieldset>
        </>
      ) : (
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, marginBottom: 6 }}>
          {kind === 'removal' ? '掲載停止を希望する理由 *' : 'お問い合わせの種類 *'}
        </legend>
        <div style={{ display: 'grid', gap: 6 }}>
          {options.map((o) => (
            <label key={o} className="choice">
              <input type="radio" name="reason" value={o} required checked={reason === o} onChange={() => setReason(o)} /> {o}
            </label>
          ))}
        </div>
      </fieldset>
      )}

      {guide ? (
        <>
          <div className="field">
            <label htmlFor="gm_file">ガイドマップ（会場図）の写真・画像・PDF</label>
            <input id="gm_file" name="file" type="file" accept="image/*,application/pdf" />
            <div className="muted small" style={{ marginTop: 4 }}>パンフレットや看板の写真でもOK（4MBまで）。画像は地図への読み取りにだけ使い、保存・公開しません。</div>
          </div>
          <div className="field">
            <label htmlFor="gm_url">または、ガイドマップが載っているページのURL（任意）</label>
            <input id="gm_url" name="url" type="url" maxLength={500} placeholder="https://（公式サイトの会場マップのページなど）" />
          </div>
          {res && !res.ok && <div role="alert" style={{ color: 'var(--danger)', fontWeight: 700 }}>⚠️ {res.message}</div>}
          <button className="btn" disabled={pending}>{pending ? '読み取り中…（30秒ほど）' : '送る'}</button>
        </>
      ) : (<>
      {venueFix && (
        <>
          <div className="field">
            <label htmlFor="vp_address">正しい開催場所の住所・場所の名前</label>
            <input id="vp_address" name="vp_address" maxLength={120} placeholder="例：○○県○○市○○町1-2（○○公園 多目的広場）" />
          </div>
          <div className="field">
            <label>または、地図で正しい場所を選ぶ</label>
            <VenuePicker center={event?.lat || event?.lng ? [event.lat!, event.lng!] : null} />
          </div>
          <p className="muted small" style={{ margin: 0 }}>住所か地図の場所の、どちらか1つで大丈夫です。運営が確認して直します。</p>
        </>
      )}
      {kind === 'contact' && reason === '掲載してほしいイベント' && (
        <div className="field">
          <label>だいたいの開催場所を地図でタップ（任意）</label>
          <VenuePicker center={null} hint="地図を拡大して、だいたいの場所をタップしてください。" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>ガイドマップが無くても、だいたいの場所が分かれば作れます。住所や場所の名前を下に書いていただくだけでも大丈夫です。</p>
        </div>
      )}
      <div className="field">
        <label htmlFor="relation">このイベントとのご関係{kind === 'removal' ? ' *' : '（任意）'}</label>
        <select id="relation" name="relation" required={kind === 'removal'} defaultValue={onlyOfficial ? '主催者・運営団体' : ''}>
          <option value="" disabled={kind === 'removal'}>{kind === 'removal' ? '選択してください' : '選択しない'}</option>
          {RELATIONS.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor="message">
          {kind === 'removal' ? `詳しい理由・ご要望${reason === 'その他' ? ' *' : '（任意）'}` : onlyOfficial ? 'そのほかのご要望・ご質問（任意）' : venueFix ? '補足（任意）' : 'お問い合わせ内容 *'}
        </label>
        <textarea id="message" name="message" rows={reason === '掲載してほしいイベント' ? 10 : 6} maxLength={3000} required={(kind === 'contact' && !onlyOfficial && !venueFix) || reason === 'その他'}
          placeholder={kind === 'removal' ? '例：主催者として、公式サイト以外での会場マップの掲載を控えたいため' : reason.startsWith('ガイドマップ') ? '例：公式サイトの「会場マップ」のページ https://… に、仮設トイレと臨時駐車場の地図があります' : reason.startsWith('スポンサー') ? '例：○○の花火大会の当日、駐車場の案内と一緒に協賛として掲載したい（会社名・ご担当・ご予算の目安など）' : reason === OFFICIAL_TOPIC ? '例：団体名・ご担当・連絡のつきやすい時間、表示についてのご要望など' : venueFix ? '例：会場は駅前ではなく、川の向こうの○○河川敷です' : reason === '掲載してほしいイベント' ? 'イベント名：\n開催日・時間：\n開催場所（住所・場所の名前）：\n（以下は分かる分だけ）\n駐車場（臨時の場所・台数・料金）：\n仮設トイレの場所：\nシャトルバス（乗り場・時間・料金）：\n交通規制：\n公式サイト・会場図のURL：' : 'できるだけ具体的にご記入ください'} />
      </div>

      <div className="two">
        <div className="field"><label htmlFor="name">お名前・団体名（任意）</label><input id="name" name="name" maxLength={60} autoComplete="name" /></div>
        <div className="field"><label htmlFor="email">返信先メールアドレス{venueFix ? '（任意）' : ' *'}</label><input id="email" name="email" type="email" required={!venueFix} maxLength={120} autoComplete="email" /></div>
      </div>

      <p className="muted small" style={{ margin: 0 }}>
        ご入力の内容は、このお問い合わせへの対応のためにのみ使用します。
        {kind === 'removal' && ' 確認のため、ご本人・ご関係を確認させていただく場合があります。'}
      </p>
      {res && !res.ok && <div role="alert" style={{ color: 'var(--danger)', fontWeight: 700 }}>⚠️ {res.message}</div>}
      <button className="btn" disabled={pending}>{pending ? '送信中…' : kind === 'removal' ? '掲載停止を申請する' : '送信する'}</button>
      </>)}
    </form>
  );
}
