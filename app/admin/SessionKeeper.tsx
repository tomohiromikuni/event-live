'use client';
import { useEffect } from 'react';

/** 管理画面を開いたら、1日1回だけログインの期限を延ばす（ずっとログインのまま） */
export default function SessionKeeper() {
  useEffect(() => {
    const day = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem('evenow_admin_renew') === day) return; } catch { /* 毎回でもよい */ }
    fetch('/admin/renew', { method: 'POST', credentials: 'same-origin' }).then((r) => {
      if (r.ok) try { localStorage.setItem('evenow_admin_renew', day); } catch { /* 無視 */ }
    }).catch(() => {});
  }, []);
  return null;
}
