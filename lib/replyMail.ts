/**
 * 問い合わせ・削除依頼への返信（運営者の依頼 2026-12：スマホからも返信したい）。
 * メールアプリを開く mailto のリンクを作るだけ（0円・イベナウから自動では送らない・送信は運営者のメールアプリから）。
 * 定型の文面を選ぶと、宛先・件名・本文（あいさつ・署名・元の問い合わせの引用）が入った状態で開く。
 */
export type ReplySrc = { kind: string; name: string; email: string; event_name: string; reason: string; message: string };

const TEMPLATES: Record<string, { label: string; body: string; removalOnly?: boolean; contactOnly?: boolean }> = {
  thanks: { label: 'お礼（確認しました）', body: 'いただいた内容を確認いたしました。ご連絡いただき、ありがとうございます。' },
  fixed: { label: '修正しました', body: 'ご指摘いただいた内容をもとに、ページの情報を修正いたしました。\nお手数ですが、ページを開いてご確認いただけますと幸いです。', contactOnly: true },
  stopped: { label: '掲載を停止しました', body: 'ご依頼をもとに、該当のページの掲載を停止いたしました。\n検索結果から消えるまでには、数日から数週間かかることがあります。', removalOnly: true },
  check: { label: '確認中です', body: 'いただいた内容を確認しております。\n対応が済みましたら、あらためてご連絡いたします。今しばらくお待ちください。' },
  blank: { label: '白紙で書く', body: '' },
};

function quote(s: string) {
  const t = s.trim().slice(0, 400);
  return t ? `\n\n―――― お問い合わせの内容 ――――\n${t.split('\n').map((l) => `> ${l}`).join('\n')}` : '';
}

export function replyLinks(r: ReplySrc): { label: string; href: string }[] {
  if (!r.email) return [];
  const removal = r.kind === 'removal';
  const subject = `Re: 【イベナウ！】${removal ? '掲載停止のご依頼' : 'お問い合わせ'}${r.event_name ? `（${r.event_name.slice(0, 30)}）` : ''}`;
  const head = `${r.name ? `${r.name} 様` : 'ご担当者様'}\n\nこのたびは「イベナウ！」にご連絡いただき、ありがとうございます。\nイベナウ！運営事務局です。\n\n`;
  const sign = '\n\n今後ともよろしくお願いいたします。\n\n――――――――\nイベナウ！（EVENOW）運営事務局\nWide Link株式会社\nhttps://www.evenow.jp';
  return Object.values(TEMPLATES)
    .filter((t) => !(t.removalOnly && !removal) && !(t.contactOnly && removal))
    .map((t) => {
      const body = head + (t.body || '\n') + sign + quote([r.reason && `種類：${r.reason}`, r.message].filter(Boolean).join('\n'));
      return { label: t.label, href: `mailto:${r.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
    });
}
