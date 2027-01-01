'use client';
import { useEffect, useRef } from 'react';
import type * as L from 'leaflet';
import { shapeStyle, type MapShape } from '@/lib/shapes';
import { makeTx, type Lang } from '@/lib/i18n';
import { FT } from '@/lib/venueFloor';

/** live：いまの投稿がある施設（まとめた丸に入れず、いつも1つずつ出す＝どこが空いているか分かるように・2026-12） */
export type MapMarker = { id: number; lat: number; lng: number; html: string; title: string; draggable?: boolean; live?: boolean };

type Props = {
  /** 見取り図の大きさ（座標は [y, x]、左下が原点）。geo のときは使わない */
  canvas: { w: number; h: number };
  /** true = 座標は緯度経度。背景に国土地理院の地図（淡色）を表示する（マイマップから取り込んだ地図） */
  geo?: boolean;
  /** geo で施設が1つも無いときの表示位置 */
  center?: [number, number];
  markers: MapMarker[];
  shapes?: MapShape[];
  className?: string;
  onMarkerClick?: (id: number) => void;
  onMapClick?: (y: number, x: number) => void;
  onMarkerDragEnd?: (id: number, y: number, x: number) => void;
  /** 管理画面の作図ツールが地図を直接操作するためのフック */
  onReady?: (map: L.Map, lib: typeof L) => void;
  focus?: { lat: number; lng: number } | null;
  /** この地点（複数なら全部が入る範囲）へ寄せる。key が変わるたびに動く（タブの札を押したとき） */
  flyTo?: { pts: [number, number][]; key: number } | null;
  /** geo のとき「現在地」ボタンを出す（位置はこの端末の画面に表示するだけ。サーバーには送らない・保存しない） */
  locate?: boolean;
  /** 地図のボタン・案内の言語 */
  lang?: Lang;
  /** 小さな地図（タップした施設の場所を見せる）：その施設を中心に表示し、近くにいれば自分の位置も入れる */
  mini?: boolean;
  /** 自分の位置（mini のときに青い点で出す。端末の画面の中だけ） */
  me?: [number, number] | null;
  /** 動かせない地図（小さな見本。押すと大きくする側で扱う） */
  still?: boolean;
  /** 会場の印：sure＝旗のピン／vague＝ぼかした円「会場のあたり」／none＝出さない */
  venueLevel?: 'sure' | 'vague' | 'none';
  /** 会場の旗・範囲を押したとき（館内図のある会場だけ渡す） */
  onVenueClick?: () => void;
  /** ページの途中に置く地図：マウスのホイールは、地図を押す・動かすまで効かせない（指では最初から動かせる） */
  wheelAfterTouch?: boolean;
};

/**
 * 会場の簡易マップ。
 * - 見取り図（canvas）: 背景地図は使わず、白い用紙の上にエリア・線・施設を描く（Leaflet の CRS.Simple）。
 * - 地図（geo）: 緯度経度で描き、背景に国土地理院の淡色地図を表示する（会場が街全体に広がるイベント向け）。
 */
/** 現在地が会場からこれより遠ければ、地図を動かさない */
const FAR_M = 3000;
const GSI_TILE = 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png';
const GSI_ATTR_SHORT = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院</a>';
const GSI_ATTR = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">出典：国土地理院（地理院タイル）</a>';

/** 地図の拡大の上限。背景の画像は18までなので、それより先は引き伸ばす（すぐ近くに並んだピンを分けて見るため） */
const MAX_ZOOM = 20;
export default function LeafletMap(props: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const libRef = useRef<typeof L | null>(null);
  const homeRef = useRef<((still?: boolean) => void) | null>(null);
  const venueRef = useRef<L.LatLng | null>(null);
  const markerLayer = useRef<L.LayerGroup | null>(null);
  const shapeLayer = useRef<L.LayerGroup | null>(null);
  /** 会場の旗のピン（施設のピンと重なったら、範囲のふちに沿って重ならない所へ動かす） */
  const flagRef = useRef<{ marker: L.Marker; ring: [number, number][] | null; base: [number, number]; label: string } | null>(null);
  const cbRef = useRef(props);
  cbRef.current = props;

  useEffect(() => {
    let disposed = false;
    import('leaflet').then((mod) => {
      const lib = (mod as unknown as { default?: typeof L }).default ?? (mod as unknown as typeof L);
      if (disposed || !el.current) return;
      libRef.current = lib;
      let map: L.Map;
      if (cbRef.current.geo) {
        const pts: [number, number][] = [
          ...cbRef.current.markers.map((m) => [m.lat, m.lng] as [number, number]),
          ...(cbRef.current.shapes ?? []).flatMap((s) => s.coords),
        ];
        // keyboard: false … タップで地図にフォーカスが移ると、iPhone の Safari が地図の位置へページを勝手にスクロールするため
        map = lib.map(el.current, { minZoom: 5, maxZoom: MAX_ZOOM, zoomSnap: 0.25, zoomDelta: 0.5, zoomControl: false, keyboard: false,
          ...(cbRef.current.still ? { dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false } : {}) });
        map.attributionControl.setPrefix(false);
        lib.tileLayer(GSI_TILE, { maxZoom: MAX_ZOOM, maxNativeZoom: 18, attribution: cbRef.current.still ? GSI_ATTR_SHORT : GSI_ATTR }).addTo(map);
        // 会場の表示（最初の表示・「会場へ」ボタンで戻る先）
        const m0 = map;
        const vl0 = cbRef.current.venueLevel ?? 'sure';
        const ring = (cbRef.current.shapes ?? []).find((s) => s.kind === 'area' && s.style === 'venue' && s.coords.length > 2)?.coords;
        const vc = vl0 !== 'none' ? cbRef.current.center ?? null : null;
        // 最初の表示：施設と会場がどちらも入るように
        const all: [number, number][] = [...pts, ...(vc ? [vc] : [])];
        // 館内図のある会場は、地図の下に黄色い帯が重なるので、その分を空けて収める
        const pad = { paddingTopLeft: [36, 36] as [number, number], paddingBottomRight: [36, cbRef.current.onVenueClick ? 96 : 36] as [number, number] };
        const fitAll = () => {
          if (all.length > 1) m0.fitBounds(lib.latLngBounds(all), { ...pad, maxZoom: 17 });
          else m0.setView(all[0] ?? [36.5, 138], all.length ? 16 : 5);
        };
        // 「会場へ」：会場そのもの（範囲があれば範囲、無ければ会場の位置）。施設（臨時駐車場など）には寄せない（運営者の指摘 2026-12）
        homeRef.current = (still = false) => {
          const an = still ? { animate: false } : {};
          if (ring) m0.fitBounds(lib.latLngBounds(ring), { ...pad, ...an, maxZoom: 17 });
          else if (vc) m0.setView(vc, vl0 === 'vague' ? 15.5 : 16, an);
          else fitAll();
        };
        venueRef.current = pts.length ? lib.latLngBounds(pts).getCenter() : cbRef.current.center ? lib.latLng(cbRef.current.center) : null;
        fitAll();
      } else {
        const { w, h } = cbRef.current.canvas;
        const bounds = lib.latLngBounds([0, 0], [h, w]);
        map = lib.map(el.current, {
          keyboard: false,
          crs: lib.CRS.Simple, minZoom: -4, maxZoom: 3, zoomSnap: 0.25, zoomDelta: 0.5,
          attributionControl: false, maxBounds: bounds.pad(0.3), maxBoundsViscosity: 0.8,
        });
        // 用紙（見取り図の範囲）。下敷き（350）・図形（400）より下に置く
        map.createPane('sheet').style.zIndex = '250';
        lib.rectangle(bounds, { pane: 'sheet', color: '#cbd5e1', weight: 1, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(map);
        map.fitBounds(bounds, { padding: [8, 8] });
        map.setMinZoom(map.getZoom() - 1);
      }
      const baseZoom = map.getZoom();
      // 表示がごちゃつかないように、縮小時は名前を隠す。施設が多いマップでは全体表示中は施設を小さな点にし、拡大すると元に戻す
      const toggleLabels = () => {
        const z = map.getZoom(), c = map.getContainer();
        const dense = cbRef.current.markers.length > 20;
        c.classList.toggle('labels-hidden', z < baseZoom - 0.5 || (dense && z < baseZoom + 1));
        c.classList.toggle('markers-small', dense && z < baseZoom + 1);
      };
      map.on('zoomend', toggleLabels);
      toggleLabels();
      map.on('click', (e: L.LeafletMouseEvent) => cbRef.current.onMapClick?.(e.latlng.lat, e.latlng.lng));
      shapeLayer.current = lib.layerGroup().addTo(map);
      markerLayer.current = lib.layerGroup().addTo(map);
      mapRef.current = map;
      renderShapes();
      renderMarkers();
      if (cbRef.current.geo && cbRef.current.locate) addLocateControl(map, lib);
      if (cbRef.current.mini) showMini(map, lib);
      if (cbRef.current.wheelAfterTouch) wheelAfterTouch(map);
      // 地図の枠の大きさが変わったら（全画面の切り替えなど）、地図を描き直す
      if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => { if (!disposed) map.invalidateSize(); }); ro.observe(map.getContainer()); }
      cbRef.current.onReady?.(map, lib);
    });
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * 地図は最初から指で動かせる（運営者の依頼 2026-12-26：「タップすると動かせます」の固定はやめた）。
   * パソコンのマウスのホイールだけは、ページを読み進める途中で地図が拡大・縮小しないよう、地図を押す・動かすまで効かせない
   */
  function wheelAfterTouch(map: L.Map) {
    map.scrollWheelZoom.disable();
    const on = () => map.scrollWheelZoom.enable();
    map.once('click', on);
    map.once('dragstart', on);
    window.addEventListener('evenow:map-full', on, { once: true });
  }

  /**
   * 小さな地図（施設をタップしたとき）：施設と会場の位置関係が分かるように、両方が入る大きさで出す。
   * 自分が2km以内なら自分も入れる。施設が会場から2km以上離れていれば施設だけ（会場まで入れると小さくなりすぎる）
   */
  function showMini(map: L.Map, lib: typeof L) {
    const m = cbRef.current.markers[0];
    if (!m) return;
    const at: [number, number] = [m.lat, m.lng];
    const me = cbRef.current.geo ? cbRef.current.me : null;
    if (me) lib.circleMarker(me, { radius: 7, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1, interactive: false }).addTo(map);
    const still = cbRef.current.still;
    const vl = cbRef.current.venueLevel ?? 'sure';
    const vc = cbRef.current.geo && vl !== 'none' ? cbRef.current.center ?? null : null;
    const pts: [number, number][] = [at];
    if (vc && map.distance(vc, at) < 2000) pts.push(vc);
    if (me && map.distance(me, at) < 2000) pts.push(me);
    // 会場からの直線と距離（案B・運営者の判断 2026-12）：ピンクの点線＋「会場まで 直線約○m」。
    // 範囲があれば範囲のふちのいちばん近い所から（一覧の「会場付近から約○m」と同じ測り方）。範囲の中の施設には引かない
    let addLabel: (() => void) | null = null;
    if (vc && pts.includes(vc) && !still) {
      const ring = (cbRef.current.shapes ?? []).find((s) => s.kind === 'area' && s.style === 'venue' && s.coords.length > 2)?.coords;
      const from = ring ? nearestOnRing(ring, at) : vc;
      const d = from ? map.distance(from, at) : 0;
      if (from && d >= 80) {
        lib.polyline([from, at], { color: '#fff', weight: 7, opacity: 0.9, interactive: false }).addTo(map);
        lib.polyline([from, at], { color: '#e0245e', weight: 3.5, dashArray: '8 6', lineCap: 'round', interactive: false }).addTo(map);
        lib.circleMarker(from, { radius: 4.5, color: '#fff', weight: 2.5, fillColor: '#e0245e', fillOpacity: 1, interactive: false }).addTo(map);
        const dist = d < 1000 ? `${Math.max(100, Math.round(d / 50) * 50)}m` : `${(d / 1000).toFixed(1)}km`;
        const ja = (cbRef.current.lang ?? 'ja') === 'ja';
        const mid: [number, number] = [from[0] + (at[0] - from[0]) * 0.6, from[1] + (at[1] - from[1]) * 0.6]; // 会場の札と重ならないよう、少し施設寄り
        // 札は線の真ん中の右に。右半分なら左に出して、地図のふちで切れないようにする（表示の大きさが決まってから置く）
        addLabel = () => {
          const a = map.latLngToContainerPoint(from), b = map.latLngToContainerPoint(at), c = map.latLngToContainerPoint(mid);
          const flat = Math.abs(b.x - a.x) > Math.abs(b.y - a.y);
          // 横向き：線の真ん中の、施設のピンと反対側（ピンが下なら上）。縦向き：施設寄りの横（右半分なら左）
          const pos = flat ? (a.y <= b.y ? 'above' : 'below') : c.x > map.getSize().x / 2 ? 'left' : 'right';
          const spot: [number, number] = flat ? [(from[0] + at[0]) / 2, (from[1] + at[1]) / 2] : mid;
          lib.marker(spot, { interactive: false, keyboard: false, zIndexOffset: 400,
            icon: lib.divIcon({ className: 'venue-pin-wrap', html: `<div class="mini-dist ${pos}">${ja ? `会場まで 直線約${dist}` : `↔ ${dist}`}</div>`, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(map);
        };
      }
    }
    if (pts.length > 1) {
      // ピンは上に、札（コンビニ・臨時など）は下に出るので、上下を広めに空ける（下のふちで札が切れないように）
      map.fitBounds(lib.latLngBounds(pts), { paddingTopLeft: still ? [20, 30] : [40, 44], paddingBottomRight: still ? [20, 20] : [40, 34], maxZoom: 17 });
    } else map.setView(at, cbRef.current.geo ? (still ? 15.5 : 16) : map.getZoom() + 1.5);
    addLabel?.();
  }

  /** 現在地がうまく使えないときの案内（端末・アプリ別） */
  /**
   * 現在地がうまく使えないときの案内（端末・ブラウザ・止まっている場所ごと）。
   * iPhone は「このサイトだけ拒否」（Safari のサイトごとの設定）と「Safari 全体が拒否」（iPhone の位置情報サービス）が別。
   * サイトの許可の状態（permissions）が denied ならサイトごとの設定、そうでなければ iPhone 側の設定で止まっている。
   */
  function locateHelp(kind: 'denied-site' | 'denied-os' | 'failed' | 'unsupported') {
    const ua = navigator.userAgent;
    const lang = cbRef.current.lang ?? 'ja';
    const ios = /iPhone|iPad|iPod/.test(ua), chromeIos = /CriOS/.test(ua), android = /Android/.test(ua);
    const inApp = /Line\/|FBAN|FBAV|Instagram|Twitter/i.test(ua);
    if (lang !== 'ja') {
      const tx = makeTx(lang);
      if (inApp) return tx('Location may not work inside apps. Open this page in Safari or your browser from the app menu.');
      if (kind === 'unsupported') return tx('Location is not available on this device or browser.');
      if (kind === 'failed') return tx('Could not get your location. Try again where the signal is better.');
      if (ios) return tx('Location is not allowed. On iPhone: Settings → Privacy & Security → Location Services → turn on, and set “Safari Websites” to “While Using”. Then tap again.');
      if (android) return tx('Location is not allowed. Tap the lock (or ⓘ) icon in the address bar → Permissions → Location → Allow. Then tap again.');
      return tx('Location is not allowed. Allow location for this site from the lock icon in the address bar.');
    }
    if (inApp) return 'アプリの中のブラウザでは現在地を使えないことがあります。右上（または右下）のメニューから「Safari／ブラウザで開く」を選んで、開き直してください。';
    if (kind === 'unsupported') return 'この端末・ブラウザでは現在地を使えません。';
    if (kind === 'failed') return '現在地を取得できませんでした。電波の良い場所で、もう一度お試しください。';
    if (ios && chromeIos) return '位置情報が許可されていません。iPhone の「設定」→「アプリ」→「Chrome」→「位置情報」を「このAppの使用中」にしてから、ページを再読み込みして、もう一度押してください。';
    if (ios && kind === 'denied-site') return 'このサイトの位置情報が「拒否」になっています。アドレスバーの「ぁあ」（または ≡）→「Webサイトの設定」→「位置情報」を「確認」か「許可」にしてから、ページを再読み込みして、もう一度押してください。（「設定」→「アプリ」→「Safari」→「位置情報」が「拒否」のときも同じく変えてください）';
    if (ios) return '位置情報が許可されていません。iPhone の「設定」→「プライバシーとセキュリティ」→「位置情報サービス」→「Safari の Web サイト」を「このAppの使用中」にしてください。すでにそうなっているときは、「設定」→「アプリ」→「Safari」→「位置情報」を「確認」にして、ページを再読み込みしてから、もう一度押してください。';
    if (android) return '位置情報が許可されていません。アドレスバー左の鍵（またはⓘ）のマーク →「権限」→「位置情報」を許可にしてから、もう一度押してください（端末の位置情報がオフのときはオンにしてください）。';
    return '位置情報が許可されていません。ブラウザのアドレスバーの鍵のマークから、このサイトの位置情報を許可してください。';
  }

  /**
   * 会場から遠いとき、地図の上に5秒だけ吹き出しで知らせる（地図の下の案内は気づかれにくいため・運営者の依頼 2026-12）。
   * 地図の下の案内（LocateNote）はそのまま残す。
   */
  function farToast(map: L.Map, lib: typeof L, d: number) {
    const lang = cbRef.current.lang ?? 'ja', ja = lang === 'ja', tx = makeTx(lang);
    const km = d >= 10_000 ? `${Math.round(d / 1000)}km` : `${(d / 1000).toFixed(1)}km`;
    const box = map.getContainer();
    box.querySelector('.map-toast')?.remove();
    const el = lib.DomUtil.create('div', 'map-toast', box);
    el.setAttribute('role', 'status');
    const msg = lib.DomUtil.create('div', 'map-toast-msg', el);
    msg.textContent = ja ? `📍 いまの場所は会場から 約${km}` : `📍 ${tx('You are ')}${tx('about {km}', { km })}`;
    const sub = lib.DomUtil.create('div', 'map-toast-sub', el);
    sub.textContent = ja ? '地図は会場付近のままです' : tx(' from the venue. The map stays on the venue.').trim();
    const btn = lib.DomUtil.create('button', 'map-toast-btn', el) as HTMLButtonElement;
    btn.type = 'button'; btn.textContent = ja ? '自分の位置を見る' : tx('Show me');
    lib.DomEvent.disableClickPropagation(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    btn.onclick = (e) => { e.stopPropagation(); window.dispatchEvent(new Event('evenow:show-me')); close(); };
    el.onclick = close;
    setTimeout(close, 5000);
  }

  /** 現在地ボタン：押すと端末の位置を地図に表示（もう一度押すと止める）。位置はどこにも送らない */
  function addLocateControl(map: L.Map, lib: typeof L) {
    let watch: number | null = null;
    let dot: L.CircleMarker | null = null, ring: L.Circle | null = null, first = true;
    const Ctl = lib.Control.extend({
      onAdd() {
        const b = lib.DomUtil.create('button', 'locate-btn');
        b.type = 'button'; const tx = makeTx(cbRef.current.lang ?? 'ja'), ja = (cbRef.current.lang ?? 'ja') === 'ja';
        b.textContent = ja ? '📍 現在地' : tx('📍 My location'); b.title = ja ? '現在地を表示（位置は送信・保存されません）' : tx('Show my location (never sent or saved)');
        lib.DomEvent.disableClickPropagation(b);
        // 地図の外の大きなボタン（EventLive）からも押せるようにし、状態・うまくいかない理由を知らせる
        const tell = (on: boolean, error = '', far = 0) => window.dispatchEvent(new CustomEvent('evenow:locate-state', { detail: { on, error, far } }));
        let last: L.LatLng | null = null;
        window.addEventListener('evenow:home', (e) => homeRef.current?.(!!(e as CustomEvent<{ still?: boolean } | null>).detail?.still));
        window.addEventListener('evenow:show-me', () => { if (last) map.setView(last, 16); });
        const stop = () => {
          if (watch != null) navigator.geolocation.clearWatch(watch);
          watch = null; dot?.remove(); ring?.remove(); dot = ring = null; first = true;
          window.dispatchEvent(new CustomEvent('evenow:me', { detail: null }));
          b.classList.remove('on');
        };
        const W = window as unknown as { __evenowWantLocate?: boolean };
        window.addEventListener('evenow:locate', () => { W.__evenowWantLocate = false; b.click(); });
        // 地図の読み込み前に「近い順にする」が押されていたら、読み込めた時点で始める
        if (W.__evenowWantLocate) { W.__evenowWantLocate = false; setTimeout(() => b.click(), 0); }
        b.onclick = () => {
          if (watch != null) { stop(); tell(false); return; }
          if (!('geolocation' in navigator)) { tell(false, locateHelp('unsupported')); return; }
          b.classList.add('on'); tell(true);
          watch = navigator.geolocation.watchPosition((pos) => {
            const ll: [number, number] = [pos.coords.latitude, pos.coords.longitude];
            if (!dot) {
              ring = lib.circle(ll, { radius: pos.coords.accuracy, color: '#2563eb', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map);
              dot = lib.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1, interactive: false }).addTo(map);
            } else { dot.setLatLng(ll); ring!.setLatLng(ll).setRadius(pos.coords.accuracy); }
            last = lib.latLng(ll);
            window.dispatchEvent(new CustomEvent('evenow:me', { detail: ll })); // 一覧を「自分から近い順」にする（画面の中だけ）
            if (first) {
              first = false;
              // 自動で始めたとき（位置情報が許可済み）は地図を動かさない
              const W = window as unknown as { __evenowQuiet?: boolean };
              if (W.__evenowQuiet) { W.__evenowQuiet = false; tell(true); return; }
              const venue = venueRef.current;
              const d = venue ? map.distance(last, venue) : 0;
              // 会場から遠い（3km超）ときは地図を会場のままにして、距離と道順を案内する（遠くの自分の位置へ飛ばない）
              if (venue && d > FAR_M) { tell(true, '', d); farToast(map, lib, d); return; }
              // 会場の近くなら、会場と自分の両方が入るように表示
              map.fitBounds(lib.latLngBounds([last, ...(venue ? [venue] : [])]).pad(0.3), { maxZoom: 17 });
              tell(true);
            }
          }, (err) => {
            stop();
            if (err.code !== 1) { tell(false, locateHelp('failed')); return; }
            // どこで止まっているか（このサイトだけ拒否／iPhone・ブラウザ全体で拒否）を見分けて案内を変える
            const perm = navigator.permissions?.query ? navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((r) => r.state).catch(() => 'unknown') : Promise.resolve('unknown');
            perm.then((st) => tell(false, locateHelp(st === 'denied' ? 'denied-site' : 'denied-os')));
          }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
        };
        return b;
      },
    });
    new Ctl({ position: 'topright' }).addTo(map);
    const Home = lib.Control.extend({
      onAdd() {
        const b = lib.DomUtil.create('button', 'locate-btn home-btn');
        b.type = 'button'; const tx = makeTx(cbRef.current.lang ?? 'ja'), ja = (cbRef.current.lang ?? 'ja') === 'ja';
        b.type = 'button'; b.innerHTML = (ja ? '🚩 会場へ' : tx('🚩 Venue')).replace('🚩', '<img class="ico" src="/icons/venue.webp" alt="" width="24" height="24">'); b.title = ja ? '会場の表示に戻る' : tx('Back to the venue');
        // 館内図のある会場は「会場内へ」＝会場に吸い込まれて館内図が開く（運営者の依頼 2026-12-26・lib/venueDive.ts）
        const go = cbRef.current.onVenueClick;
        if (go) { b.classList.add('go-in'); b.textContent = `🚪 ${FT.into[cbRef.current.lang ?? 'ja']}`; b.title = FT.into[cbRef.current.lang ?? 'ja']; }
        lib.DomEvent.disableClickPropagation(b);
        b.onclick = () => (go ? cbRef.current.onVenueClick?.() : homeRef.current?.());
        return b;
      },
    });
    if ((cbRef.current.venueLevel ?? 'sure') !== 'none') new Home({ position: 'topright' }).addTo(map); // 会場が分からないときは「会場へ」を出さない
  }

  function renderShapes() {
    const lib = libRef.current, layer = shapeLayer.current;
    if (!lib || !layer) return;
    layer.clearLayers();
    // 小さい会場（差し渡し150m未満）は点線が細切れになって形がくずれるので実線にする
    const small = (c: [number, number][]) => Math.max(...c.map((x) => x[0])) - Math.min(...c.map((x) => x[0])) < 0.00135 && (Math.max(...c.map((x) => x[1])) - Math.min(...c.map((x) => x[1]))) * Math.cos(c[0][0] * Math.PI / 180) < 0.00135;
    for (const s of cbRef.current.shapes ?? []) {
      if (s.coords.length < 2) continue;
      const st = shapeStyle(s.style);
      const common = { className: s.style === 'venue' ? 'venue-area' : undefined, color: st.color, weight: s.kind === 'line' ? 5 : 2, dashArray: st.dashed ? '8 6' : undefined, interactive: s.style === 'venue' && !!cbRef.current.onVenueClick };
      const layerShape = s.kind === 'area'
        ? lib.polygon(s.coords, s.style === 'venue' ? { ...common, weight: small(s.coords) ? 3 : 4, opacity: 0.95, dashArray: small(s.coords) ? undefined : '10 6', ...(cbRef.current.onVenueClick ? { fillColor: '#ffd23f', fillOpacity: 0.5 } : { fillColor: st.color, fillOpacity: 0.16 }) } : { ...common, fillColor: st.color, fillOpacity: 0.18 })
        : lib.polyline(s.coords, { ...common, opacity: 0.85, lineCap: 'round' });
      // 会場の範囲には札を重ねない（範囲が隠れないように）。代わりに範囲の上の端に旗のピンを立てる（案V2）
      if (s.label && s.style !== 'venue') layerShape.bindTooltip(s.label, { permanent: true, direction: 'center', className: `shape-label ${s.kind}`, opacity: 1 });
      if (s.style === 'venue' && cbRef.current.onVenueClick) layerShape.on('click', () => cbRef.current.onVenueClick?.());
      layerShape.addTo(layer);
    }
    // 会場の旗のピン（案V2・運営者の判断 2026-12）：しずく形のピンク。範囲があれば、その上の端の真ん中に先を合わせて範囲を隠さない。
    // 範囲が無い地図では会場の位置に。小さな地図（施設をタップしたとき）にも本当の会場の位置に出す（施設との位置関係が分かるように）
    const vl = cbRef.current.venueLevel ?? 'sure';
    // あいまい：1点に決めつけず、ぼかしたピンクの円（半径300mくらい）＋「会場のあたり」（運営者の判断・2026-12）
    if (cbRef.current.geo && !cbRef.current.still && vl === 'vague' && cbRef.current.center) {
      const c = cbRef.current.center;
      // 細かく重ねて、ふちに向かってなめらかに薄くする（境目の線が見えないように）
      for (let i = 1; i <= 10; i++) lib.circle(c, { radius: 340 - i * 30, stroke: false, fillColor: '#e11d48', fillOpacity: 0.028, interactive: false }).addTo(layer);
      const label = cbRef.current.lang && cbRef.current.lang !== 'ja' ? 'Around the venue' : '会場のあたり';
      lib.marker(c, { interactive: false, keyboard: false, zIndexOffset: -500,
        icon: lib.divIcon({ className: 'venue-pin-wrap', html: `<div class="venue-vague">${label}</div>`, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(layer);
    }
    if (cbRef.current.geo && !cbRef.current.still && vl === 'sure') {
      const venue = (cbRef.current.shapes ?? []).find((s) => s.kind === 'area' && s.style === 'venue' && s.coords.length > 2);
      const at: [number, number] | null = venue
        ? [Math.max(...venue.coords.map((c) => c[0])), (Math.min(...venue.coords.map((c) => c[1])) + Math.max(...venue.coords.map((c) => c[1]))) / 2]
        : cbRef.current.center ?? null;
      if (at) {
        const label = cbRef.current.onVenueClick ? FT.go[cbRef.current.lang ?? 'ja'] : cbRef.current.lang && cbRef.current.lang !== 'ja' ? 'Venue' : '会場';
        const marker = lib.marker(at, {
          interactive: !!cbRef.current.onVenueClick, keyboard: false, zIndexOffset: cbRef.current.onVenueClick ? 600 : -500, // 押せる旗は施設のピンより手前に
          icon: flagIcon(label, false),
        }).addTo(layer);
        if (cbRef.current.onVenueClick) marker.on('click', () => cbRef.current.onVenueClick?.());
        flagRef.current = { marker, ring: venue ? venue.coords : null, base: at, label };
        placeFlag();
      } else flagRef.current = null;
    } else flagRef.current = null;
  }

  function flagIcon(label: string, left: boolean) {
    return libRef.current!.divIcon({ className: 'venue-pin-wrap', html: `<div class="venue-pin${left ? ' left' : ''}${cbRef.current.onVenueClick ? ' tap' : ''}"><span class="vp-head"><span class="vp-flag"><img class="ico" src="/icons/venue.webp" alt="" width="24" height="24"></span></span><span class="vp-label">${label}</span></div>`, iconSize: [0, 0], iconAnchor: [0, 0] });
  }

  /**
   * 会場の旗が施設のピンと重なったら、重ならない位置へ自動で動かす（運営者の依頼 2026-12）。
   * 動かす先は会場の範囲のふち（範囲が無ければ会場の位置のまま、札を左右どちらかへ）。重なりが同じなら、いつもの位置（上の端の真ん中）に近い所。
   */
  function placeFlag() {
    const map = mapRef.current, fl = flagRef.current;
    if (!map || !fl) return;
    const z = map.getZoom();
    const pins = cbRef.current.markers.map((m) => map.project([m.lat, m.lng], z));
    const base = map.project(fl.base, z);
    // 候補：範囲のふちを画面で約12pxごとに
    const cands: L.Point[] = [base];
    if (fl.ring) {
      const pts = fl.ring.map((c) => map.project(c, z));
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const n = Math.max(1, Math.ceil(a.distanceTo(b) / 12));
        for (let k = 0; k < n; k++) cands.push(a.add(b.subtract(a).multiplyBy(k / n)));
      }
    }
    // 旗の大きさ（先からの位置）：頭は x -16〜16・y -34〜0、札は右なら x 14〜54・左なら x -54〜-14（y -33〜-12）。ピンは中心から±20
    const hits = (p: L.Point, left: boolean) => {
      let n = 0;
      for (const q of pins) {
        const dx = q.x - p.x, dy = q.y - p.y;
        const head = dx > -36 && dx < 36 && dy > -54 && dy < 20;
        const lab = (left ? dx > -74 && dx < 6 : dx > -6 && dx < 74) && dy > -53 && dy < 8;
        if (head || lab) n++;
      }
      return n;
    };
    let best = { p: base, left: false, score: Infinity };
    for (const p of cands) for (const left of [false, true]) {
      const score = hits(p, left) * 10000 + p.distanceTo(base) + (left ? 3 : 0);
      if (score < best.score) best = { p, left, score };
    }
    fl.marker.setLatLng(map.unproject(best.p, z));
    fl.marker.setIcon(flagIcon(fl.label, best.left));
  }
  // 拡大・縮小やピンの入れ替え（タブの切り替え）のたびに、旗の位置を選び直す
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const re = () => placeFlag();
    map.on('zoomend', re);
    return () => { map.off('zoomend', re); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * ピンが多い地図（施設が多い大きなイベント）では、画面の上で近いピンを「まとめた丸（件数）」にする。押すと拡大して分かれる。
   * 拡大しきったとき・ピンを動かせる編集用の地図・選んでいる施設は、まとめない。
   */
  const CLUSTER_MIN = 16, CELL_PX = 52, NO_CLUSTER_ZOOM = 17;
  /**
   * まとめた丸を押したとき：必ず1つずつに分かれる所まで寄る（運営者の指摘 2026-12-26：近づくだけで分かれなかった）。
   * まとめるのをやめる拡大（17）以上で、いちばん近い2つのピンが重ならない（46px以上あく）所まで。全部が画面に入らないほど広い丸は、全部が入る所まで（そこで小さな丸に分かれる）
   */
  function openCluster(map: L.Map, lib: typeof L, group: MapMarker[]) {
    const bounds = lib.latLngBounds(group.map((m) => [m.lat, m.lng] as [number, number]));
    const fit = map.getBoundsZoom(bounds, false, lib.point(96, 96));
    const at = group.map((m) => map.project([m.lat, m.lng], NO_CLUSTER_ZOOM));
    let near = Infinity;
    at.forEach((p, i) => at.slice(i + 1).forEach((o) => { near = Math.min(near, p.distanceTo(o)); }));
    const apart = NO_CLUSTER_ZOOM + Math.max(0, Math.ceil(Math.log2(46 / Math.max(near, 1)) * 4) / 4);
    const zoom = Math.min(MAX_ZOOM, fit, Math.max(apart, NO_CLUSTER_ZOOM));
    const to = Math.max(zoom, Math.min(MAX_ZOOM, map.getZoom() + 0.5));
    renderMarkers(to); // 押した瞬間に分ける（運営者の指摘 2026-12-26：時間差で分かれていた）
    map.setView(bounds.getCenter(), to);
  }
  /** toZoom：これから拡大する先。丸を押した瞬間に、拡大の動きが終わるのを待たずに分けて出す */
  function renderMarkers(toZoom?: number) {
    const lib = libRef.current, layer = markerLayer.current, map = mapRef.current;
    if (!lib || !layer) return;
    layer.clearLayers();
    const all = cbRef.current.markers;
    const f = cbRef.current.focus;
    const clustering = !!map && !!cbRef.current.geo && all.length >= CLUSTER_MIN && !all.some((m) => m.draggable) && (toZoom ?? map.getZoom()) < NO_CLUSTER_ZOOM;
    let singles = all;
    if (clustering && map) {
      const z = toZoom ?? map.getZoom();
      const cells = new Map<string, MapMarker[]>();
      singles = [];
      for (const m of all) {
        if (m.live || (f && Math.abs(m.lat - f.lat) < 1e-7 && Math.abs(m.lng - f.lng) < 1e-7)) { singles.push(m); continue; }
        const p = map.project([m.lat, m.lng], z);
        const k = `${Math.floor(p.x / CELL_PX)}_${Math.floor(p.y / CELL_PX)}`;
        (cells.get(k) ?? cells.set(k, []).get(k)!).push(m);
      }
      for (const group of cells.values()) {
        if (group.length === 1) { singles.push(group[0]); continue; }
        const lat = group.reduce((a, m) => a + m.lat, 0) / group.length, lng = group.reduce((a, m) => a + m.lng, 0) / group.length;
        const icon = lib.divIcon({ className: 'mk-wrap', html: `<span class="mk-cluster">${group.length}</span>`, iconSize: [38, 38], iconAnchor: [19, 19] });
        const c = lib.marker([lat, lng], { icon, title: `${group.length}か所`, keyboard: false });
        c.on('click', () => openCluster(map, lib, group));
        c.addTo(layer);
      }
    }
    for (const m of singles) {
      const icon = lib.divIcon({ className: 'mk-wrap', html: m.html, iconSize: [36, 36], iconAnchor: [18, 18] });
      const marker = lib.marker([m.lat, m.lng], { icon, title: m.title, draggable: !!m.draggable, keyboard: false, riseOnHover: true });
      marker.on('click', () => cbRef.current.onMarkerClick?.(m.id));
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        cbRef.current.onMarkerDragEnd?.(m.id, p.lat, p.lng);
      });
      marker.addTo(layer);
    }
  }
  // 拡大・縮小したら、まとめ方を作り直す（ピンが多い地図だけ）
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const re = () => { if (cbRef.current.geo && cbRef.current.markers.length >= CLUSTER_MIN) renderMarkers(); };
    map.on('zoomend', re);
    return () => { map.off('zoomend', re); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(renderShapes, [props.shapes]);
  useEffect(() => { renderMarkers(); mapRef.current?.fire('zoomend'); }, [props.markers]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current, lib = libRef.current, ft = props.flyTo;
    if (!map || !lib || !ft || !ft.pts.length) return;
    if (ft.pts.length === 1) map.flyTo(ft.pts[0], Math.max(map.getZoom(), 17), { duration: 0.6 });
    else map.flyToBounds(lib.latLngBounds(ft.pts), { padding: [56, 56], maxZoom: 17, duration: 0.6 });
  }, [props.flyTo?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (props.focus && mapRef.current) mapRef.current.panTo([props.focus.lat, props.focus.lng], { animate: true });
  }, [props.focus]);

  return <div ref={el} className={`${props.className ?? 'map'} ${props.geo ? 'map-geo' : 'map-canvas'}`} role="application" aria-label="会場の簡易マップ" />;
}

/** 多角形（会場の範囲）のふちで、点にいちばん近い所。点が範囲の中なら null（線を引かない） */
function nearestOnRing(ring: [number, number][], p: [number, number]): [number, number] | null {
  const k = Math.cos((p[0] * Math.PI) / 180);
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > p[0]) !== (yj > p[0]) && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  if (inside) return null;
  let best: [number, number] | null = null, bd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ax = a[1] * k, ay = a[0], bx = b[1] * k, by = b[0], px = p[1] * k, py = p[0];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    const qx = ax + t * dx, qy = ay + t * dy, dd = (qx - px) ** 2 + (qy - py) ** 2;
    if (dd < bd) { bd = dd; best = [qy, qx / k]; }
  }
  return best;
}
