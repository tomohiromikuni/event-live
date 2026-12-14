'use server';
import 'server-only';
import { mapFingerprint, one, q, touchIfMapChanged } from '@/lib/db';
import { ipHash } from '@/lib/posting';
import { redirectedSlug } from '@/lib/queries';
import { CONTACT_TOPICS, KIND_LABEL, OFFICIAL_TOPIC, RELATIONS, REMOVAL_REASONS, VENUE_TOPIC } from '@/lib/inquiry';
import { SITE_NAME, siteUrl } from '@/lib/site';
import { importGuideMap } from '@/lib/guidemap';
import { revalidatePath } from 'next/cache';

export type ContactResult = { ok: boolean; message: string };

const s = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);

/**
 * 掲載停止の申請・問い合わせを受け付ける。
 * 1) データベースに保存（管理画面「問い合わせ」で確認できる）
 * 2) 環境変数 CONTACT_EMAIL 宛にメールで通知（RESEND_API_KEY が設定されている場合）
 * 送信先のアドレスはコードに書かない（公開リポジトリのため）。
 */
export async function submitInquiry(_prev: ContactResult | null, f: FormData): Promise<ContactResult> {
  // 迷惑投稿対策: 人には見えない入力欄に値が入っていたらボットとみなす
  if (s(f, 'website', 10)) return { ok: true, message: '送信しました' };
  const kind = s(f, 'kind', 20) === 'removal' ? 'removal' : 'contact';
  const reason = s(f, 'reason', 60);
  const relation = s(f, 'relation', 40);
  let message = s(f, 'message', 3000);
  const name = s(f, 'name', 60);
  const email = s(f, 'email', 120);
  // イベントは ?event=（ページから来た場合）か、入力されたページのURL（/events/○○）から特定する
  const urlSlug = s(f, 'event_url', 300).match(/\/events\/([a-z0-9-]+)/i)?.[1] ?? '';
  const slug = s(f, 'event', 120) || urlSlug;

  if (kind === 'contact' && reason.startsWith('ガイドマップ')) return submitGuideMap(f, slug);
  if (kind === 'removal' && !(REMOVAL_REASONS as readonly string[]).includes(reason)) return { ok: false, message: '理由を選択してください' };
  if (kind === 'contact' && !(CONTACT_TOPICS as readonly string[]).includes(reason)) return { ok: false, message: 'お問い合わせの種類を選択してください' };
  if (relation && !(RELATIONS as readonly string[]).includes(relation)) return { ok: false, message: 'ご関係を選択し直してください' };
  // 公認のご相談：依頼内容（選択式）。選んでいれば本文は任意
  const request = kind === 'contact' && reason === OFFICIAL_TOPIC
    ? { official: !!f.get('req_official'), parkingOnly: !!f.get('req_parking_only'), staff: !!f.get('req_staff') } : null;
  const hasReq = !!request && (request.official || request.parkingOnly || request.staff);
  // 開催場所の修正：正しい住所か、地図で選んだ場所（どちらか）。運営が管理画面のボタンで直す（自動では直さない）
  const venueFix = kind === 'contact' && reason === VENUE_TOPIC;
  const vAddr = venueFix ? s(f, 'vp_address', 120) : '';
  const vLat = Number(s(f, 'vp_lat', 20)), vLng = Number(s(f, 'vp_lng', 20));
  const vPin = venueFix && s(f, 'vp_lat', 20) !== '' && Number.isFinite(vLat) && Number.isFinite(vLng) && vLat > 20 && vLat < 46 && vLng > 122 && vLng < 154;
  // 掲載してほしいイベント：だいたいの場所を地図で選んだら本文に入れる（運営者の依頼 2026-12：ガイドマップが無くても作る）
  const addPin = kind === 'contact' && reason === '掲載してほしいイベント' && s(f, 'vp_lat', 20) !== '' && Number.isFinite(vLat) && Number.isFinite(vLng) && vLat > 20 && vLat < 46 && vLng > 122 && vLng < 154;
  if (addPin) message = `${message}\n【だいたいの場所（地図で選択）】${vLat.toFixed(5)},${vLng.toFixed(5)} https://www.google.com/maps?q=${vLat.toFixed(5)},${vLng.toFixed(5)}`.trim();
  if (venueFix && !vAddr && !vPin) return { ok: false, message: '正しい開催場所の住所を入れるか、地図をタップして場所を選んでください' };
  if (kind === 'contact' && !message && !hasReq && !venueFix) return { ok: false, message: reason === OFFICIAL_TOPIC ? 'ご依頼の内容を選ぶか、ご要望を入力してください' : 'お問い合わせ内容を入力してください' };
  if (kind === 'removal' && reason === 'その他' && !message) return { ok: false, message: '「その他」の場合は理由を入力してください' };
  if ((!email && !venueFix) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { ok: false, message: '返信先のメールアドレスを正しく入力してください' };

  const to = slug ? await redirectedSlug(slug) : null; // URLを変えたイベントの古いURLでも分かるように
  const ev = slug ? await one<{ id: number; name: string }>('SELECT id, name FROM events WHERE slug = $1', [to ?? slug]) : undefined;
  if (venueFix && !ev) return { ok: false, message: '対象のイベントが見つかりません。イベントのページの「開催場所が違う」から開き直してください' };
  if (kind === 'removal' && !ev) return { ok: false, message: '対象のイベントが見つかりません。イベントのページのURLを確認するか、イベントページの「掲載停止を申請する」から開き直してください' };
  // 公認のご相談：どのイベントの申請か分かるように、イベント名・開催日・場所（ページから来たときはそのイベント）を本文の先頭に入れる
  let eventName = ev?.name ?? '';
  if (hasReq) {
    const asked = [request!.official && '公認ページにしたい', request!.parkingOnly && '駐車場だけの表示にしたい', request!.staff && '現地スタッフの入力を使いたい'].filter(Boolean).join('・');
    message = `【ご依頼】${asked}\n${message}`;
  }
  if (kind === 'contact' && reason === OFFICIAL_TOPIC) {
    if (ev) {
      const d = await one<{ start_date: string; end_date: string; prefecture: string; city: string; slug: string }>('SELECT start_date, end_date, prefecture, city, slug FROM events WHERE id = $1', [ev.id]);
      if (d) message = `【イベント】${ev.name}\n【開催日】${d.start_date}${d.end_date !== d.start_date ? `〜${d.end_date}` : ''}\n【場所】${d.prefecture}${d.city}\n【ページ】${siteUrl()}/events/${d.slug}\n\n${message}`;
    } else {
      const evName = s(f, 'ev_name', 100), evDate = s(f, 'ev_date', 40), evPlace = s(f, 'ev_place', 60), evOfficial = s(f, 'ev_official', 300);
      if (!evName || !evDate || !evPlace) return { ok: false, message: 'イベント名・開催日・開催場所を入力してください' };
      eventName = `${evName}（${evDate}）`;
      message = `【イベント】${evName}\n【開催日】${evDate}\n【場所】${evPlace}${evOfficial ? `\n【公式サイト】${evOfficial}` : ''}\n（イベナウのページ：未確認）\n\n${message}`.slice(0, 3500);
    }
  }

  if (venueFix) {
    message = `【正しい開催場所】${vAddr || '（住所なし）'}${vPin ? `\n【地図で選んだ場所】${vLat.toFixed(6)}, ${vLng.toFixed(6)}` : ''}${message ? `\n\n${message}` : ''}`;
  }
  const iph = await ipHash();
  const since = Date.now() - 3600_000;
  const recent = await one<{ n: number }>('SELECT COUNT(*)::int AS n FROM inquiries WHERE ip_hash = $1 AND created_at >= $2', [iph, since]);
  if ((recent?.n ?? 0) >= 5) return { ok: false, message: '短時間の送信が多すぎます。時間をおいてお試しください' };

  const row = await one<{ id: number }>(`INSERT INTO inquiries (kind, event_id, event_name, reason, relation, message, name, email, ip_hash, created_at, request)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [kind, ev?.id ?? null, eventName, reason, relation, message, name, email, iph, Date.now(),
      hasReq ? JSON.stringify(request) : venueFix ? JSON.stringify({ venue: { address: vAddr, lat: vPin ? vLat : null, lng: vPin ? vLng : null } }) : '']);

  const sent = await notifyByMail({ id: row!.id, kind, eventName, slug, reason, relation, message, name, email });
  if (sent.ok) await q('UPDATE inquiries SET mail_sent = 1 WHERE id = $1', [row!.id]);
  else if (sent.error) await q('UPDATE inquiries SET mail_error = $1 WHERE id = $2', [sent.error.slice(0, 300), row!.id]);

  return {
    ok: true,
    message: kind === 'removal'
      ? '掲載停止の申請を受け付けました。内容を確認のうえ、ご入力のメールアドレスにご連絡します。'
      : venueFix ? 'ありがとうございます！開催場所の修正を受け付けました。運営が確認して、地図を直します。'
      : 'お問い合わせを受け付けました。内容を確認のうえ、必要に応じてご連絡します。',
  };
}

/**
 * 来場者から届いたガイドマップ（会場図）。その場で AI が読み取り、目印で位置を合わせて会場マップに「目安」で追加する。
 * 画像は読み取りにだけ使い、保存・公開しない（運営方針）。結果は「問い合わせ」に記録する（画像は残さない）。
 * 1つの回線から1時間に3回まで・月の上限金額の中（lib/guidemap.ts）。
 */
async function submitGuideMap(f: FormData, slug: string): Promise<ContactResult> {
  const to = slug ? await redirectedSlug(slug) : null;
  const ev = slug ? await one<{ id: number; name: string }>('SELECT id, name FROM events WHERE slug = $1 AND published = 1', [to ?? slug]) : undefined;
  if (!ev) return { ok: false, message: 'イベントが分かりませんでした。イベントのページの「公式のガイドマップを知っていたら教えてください」から開き直してください' };
  const file = f.get('file');
  const url = s(f, 'url', 500);
  const hasFile = !!file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0;
  if (!hasFile && !/^https?:\/\//.test(url)) return { ok: false, message: 'ガイドマップの写真・画像・PDFを選ぶか、URLを入れてください' };
  if (hasFile && (file as File).size > 4 * 1024 * 1024) return { ok: false, message: 'ファイルが大きすぎます（4MBまで）。URLがあればURLで送ってください' };
  const iph = await ipHash();
  const recent = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM inquiries WHERE ip_hash = $1 AND created_at >= $2 AND reason LIKE 'ガイドマップ%'", [iph, Date.now() - 3600_000]);
  if ((recent?.n ?? 0) >= 3) return { ok: false, message: '短時間の送信が多すぎます。時間をおいてお試しください' };
  const upload = hasFile ? { name: (file as File).name.slice(0, 80), type: (file as File).type || 'application/octet-stream', data: Buffer.from(await (file as File).arrayBuffer()) } : undefined;
  const before = await mapFingerprint(ev.id);
  const r = await importGuideMap(q, ev.id, { upload, url: upload ? undefined : url }).catch((e) => ({ ok: false, added: 0, message: e instanceof Error ? e.message : String(e) }));
  const added = 'added' in r ? r.added ?? 0 : 0;
  await touchIfMapChanged(ev.id, before).catch(() => {});
  await q(`INSERT INTO inquiries (kind, event_id, event_name, reason, relation, message, name, email, ip_hash, created_at)
    VALUES ('contact', $1, $2, $3, '', $4, '', '', $5, $6)`,
    [ev.id, ev.name, 'ガイドマップ（会場図）を送る', `【来場者から届いたガイドマップ】${upload ? `ファイル：${upload.name}` : `URL：${url}`}\n読み取りの結果：${r.message}（画像は保存していません）`, iph, Date.now()]);
  if (added > 0) revalidatePath(`/events/${slug}`);
  return added > 0
    ? { ok: true, message: `ありがとうございます！ガイドマップから ${added}件 を地図に「目安」として追加しました。` }
    : { ok: true, message: 'ありがとうございます！受け取りました。この画像からは地図の位置を読み取れませんでしたが、運営で参考にします。公式サイトにガイドマップがあれば、そのページのURLを送ってもらえると読み取りやすくなります。' };
}

/** 運営宛のメール通知（Resend の API を使用）。未設定・失敗時は false（データは保存済みなので管理画面で確認できる） */
async function notifyByMail(d: { id: number; kind: string; eventName: string; slug: string; reason: string; relation: string; message: string; name: string; email: string }) {
  const to = process.env.CONTACT_EMAIL, key = process.env.RESEND_API_KEY;
  if (!to || !key) return { ok: false, error: '' };
  const from = process.env.CONTACT_FROM || `${SITE_NAME} <onboarding@resend.dev>`;
  const base = siteUrl();
  const lines = [
    `【${KIND_LABEL[d.kind]}】${SITE_NAME} に新しい${KIND_LABEL[d.kind]}が届きました。`,
    '',
    d.eventName ? `対象イベント: ${d.eventName}\n${base}/events/${d.slug}` : null,
    `${d.kind === 'removal' ? '理由' : '種類'}: ${d.reason}`,
    d.relation ? `ご関係: ${d.relation}` : null,
    `お名前: ${d.name || '（未入力）'}`,
    `返信先: ${d.email || '（なし）'}`,
    '',
    '内容:',
    d.message || '（なし）',
    '',
    `管理画面: ${base}/admin/inquiries`,
  ].filter((l) => l !== null).join('\n');
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [to], ...(d.email ? { reply_to: d.email } : {}),
        subject: `【${SITE_NAME}】${KIND_LABEL[d.kind]}${d.eventName ? `：${d.eventName}` : ''}（#${d.id}）`,
        text: lines,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return { ok: true, error: '' };
    // 送れなかった理由（送信元のドメインが未認証、テスト用の送信元から登録外のアドレスへ送った、など）を残す
    const body = (await res.json().catch(() => null)) as { message?: string; name?: string } | null;
    const error = `${res.status} ${body?.message || body?.name || ''}`.trim();
    console.error('[contact] Resend error:', error);
    return { ok: false, error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
