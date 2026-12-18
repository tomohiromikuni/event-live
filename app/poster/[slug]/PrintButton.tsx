'use client';
/** 印刷ボタン（印刷のときは出さない） */
export default function PrintButton() {
  return <button type="button" className="pst-print" onClick={() => window.print()}>🖨️ 印刷する（A4）</button>;
}
