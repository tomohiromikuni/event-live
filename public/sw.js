/*
 * イベナウ！の Service Worker（2026-12）
 * 目的：花火大会・初詣などで電波がつながりにくいときでも、一度開いたイベントのページ（地図・駐車場とトイレの一覧・公式の案内）を開けるようにする。
 * - イベントのページ：いつもはネットから最新を取る。5秒たっても返ってこない・つながらないときだけ、端末に控えたページを出す（控えは最大12ページ）
 * - 現地の状況（/api/events/<id>/live）：ネットから取れないときだけ、最後に取れた内容を返す（投稿の時刻はそのまま＝古さは画面に出る）
 * - 画面の部品（/_next/static/・/themes/・/brand/）：一度読んだものは端末から（ファイル名に版が入っているので古くならない）
 * - それ以外（管理画面・投稿・ほかのページ・地図の背景）は何もしない
 * 位置・投稿の内容などは控えない。控えはこの端末のブラウザの中だけ。
 */
const PAGES = 'evenow-pages-v1';
const STATIC = 'evenow-static-v1';
const API = 'evenow-api-v1';
const KEEP = [PAGES, STATIC, API];
const MAX_PAGES = 12;
const MAX_API = 12;
const MAX_STATIC = 300;
const NAV_WAIT_MS = 5000;
const API_WAIT_MS = 6000;

const EVENT_PAGE = /^\/(?:(?:en|zh|zh-tw|ko|vi)\/)?events\/[^/]+\/?$/;
const LIVE_API = /^\/api\/events\/\d+\/live$/;
const STATIC_PATH = /^\/(?:_next\/static\/|themes\/|brand\/)/;

/** 控えから出したページを開いている画面（ページから聞かれたら答える。Service Worker が止まると忘れるが、そのときは案内が出ないだけ） */
const savedClients = new Set();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('evenow-') && !KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** 控えの数を上限までに（古いものから消す） */
async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function put(name, req, res, max) {
  if (!res || !res.ok || res.type !== 'basic') return;
  const c = await caches.open(name);
  await c.delete(req, { ignoreSearch: false }); // 入れ直して「新しい」側へ
  await c.put(req, res);
  await trim(name, max);
}

/** 端末の控えから返したことを、ページに知らせる印（x-evenow-saved）を付ける */
function saved(res) {
  const h = new Headers(res.headers);
  h.set('x-evenow-saved', '1');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

/** ネットを先に。待ちきれない・つながらないときは控え */
async function networkFirst(event, name, max, waitMs, key) {
  const cacheKey = key || event.request;
  const net = fetch(event.request).then((res) => {
    if (res.ok) event.waitUntil(put(name, cacheKey, res.clone(), max));
    return res;
  });
  const cached = () => caches.open(name).then((c) => c.match(cacheKey));
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, waitMs, 'late'); });
  try {
    const first = await Promise.race([net, late]);
    if (first !== 'late') { clearTimeout(timer); return first; }
    const old = await cached();
    if (old) { event.waitUntil(net.catch(() => null)); return saved(old); }
    return await net;
  } catch {
    clearTimeout(timer);
    const old = await cached();
    if (old) return saved(old);
    throw new Error('offline');
  }
}

function offlinePage() {
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>つながりません｜イベナウ！</title>
<style>body{font-family:system-ui,sans-serif;background:#fff6e6;color:#1f2937;margin:0;padding:32px 16px;line-height:1.7}main{max-width:420px;margin:auto;background:#fff;border-radius:16px;padding:20px}h1{font-size:18px;margin:0 0 8px}button{margin-top:12px;font:inherit;font-weight:700;padding:10px 16px;border-radius:999px;border:0;background:#e11d74;color:#fff}</style></head>
<body><main><h1>電波が弱く、ページを開けませんでした</h1><p>イベナウ！で一度開いたイベントのページは、電波が弱いときでも開けます。このページはまだ端末に控えがありません。</p><p>電波のよい場所で、もう一度お試しください。</p><button onclick="location.reload()">もう一度読み込む</button></main></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' && EVENT_PAGE.test(url.pathname)) {
    // ?ref=x などの違いで控えが増えないように、URL の ? 以降を外した形で控える
    const key = new Request(url.origin + url.pathname);
    event.respondWith(networkFirst(event, PAGES, MAX_PAGES, NAV_WAIT_MS, key).then((res) => {
      if (res.headers.get('x-evenow-saved') && event.resultingClientId) savedClients.add(event.resultingClientId);
      return res;
    }).catch(() => offlinePage()));
    return;
  }
  if (LIVE_API.test(url.pathname)) {
    const key = new Request(url.origin + url.pathname);
    event.respondWith(networkFirst(event, API, MAX_API, API_WAIT_MS, key).catch(() => Response.error()));
    return;
  }
  if (STATIC_PATH.test(url.pathname)) {
    event.respondWith((async () => {
      const c = await caches.open(STATIC);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') event.waitUntil(c.put(req, res.clone()).then(() => trim(STATIC, MAX_STATIC)));
      return res;
    })());
  }
});

/**
 * 初めて開いたページは、Service Worker が動き出す前に読み込まれるので控えが無い。
 * ページから「いま使っている部品の一覧」と「このページの URL」を受け取って、控えておく。
 */
self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'was-saved') {
    const id = event.source && event.source.id;
    event.source && event.source.postMessage({ type: 'saved', value: !!id && savedClients.has(id) });
    if (id) savedClients.delete(id);
    return;
  }
  if (d.type !== 'warm') return;
  event.waitUntil((async () => {
    const statics = (d.assets || []).filter((u) => { try { const x = new URL(u); return x.origin === self.location.origin && STATIC_PATH.test(x.pathname); } catch { return false; } });
    const sc = await caches.open(STATIC);
    for (const u of statics.slice(0, 80)) {
      if (await sc.match(u)) continue;
      try { const res = await fetch(u); if (res.ok) await sc.put(u, res); } catch { /* 次の機会に */ }
    }
    await trim(STATIC, MAX_STATIC);
    if (d.live) {
      const x = new URL(d.live, self.location.origin);
      if (x.origin === self.location.origin && LIVE_API.test(x.pathname)) {
        const key = new Request(x.origin + x.pathname);
        try { const res = await fetch(key, { credentials: 'same-origin', cache: 'no-store' }); await put(API, key, res, MAX_API); } catch { /* 次の機会に */ }
      }
    }
    if (d.page) {
      const x = new URL(d.page);
      if (x.origin === self.location.origin && EVENT_PAGE.test(x.pathname)) {
        const key = new Request(x.origin + x.pathname);
        const pc = await caches.open(PAGES);
        if (!(await pc.match(key))) {
          try { const res = await fetch(key, { credentials: 'same-origin' }); await put(PAGES, key, res, MAX_PAGES); } catch { /* 次の機会に */ }
        }
      }
    }
  })());
});
