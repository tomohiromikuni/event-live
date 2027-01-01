import { actOf, textOf, type Arena, type ADay } from './arenaCalendar';
import { p2 } from './liveCalendar';

/**
 * 地方の大きなアリーナの公式の予定表（運営者の了承 2027-01-01「地方のコンサートやLiveもひろいたい」・v31.9・0円・AIなし・1日1回）。
 * 宮城・名古屋（クロコくんホール＝日本ガイシホール）・神戸・福井・静岡・新潟・長崎・沖縄。時刻が予定表に無い会場は、公演ごとのページから読む（detail・開催が近い順に7件まで）。
 * 読まない会場：熊本グランメッセ（予定表を自動の読み取りに断っている）・香川（読み込み口が 403）・真駒内（開けない）・広島グリーンアリーナ（ライブの予定が載っていない）。
 */
const T = (o: string | undefined, s: string) => `${o ? `${o}開場・` : ''}${s}開演`;
const hm = (h: string, m: string) => `${Number(h)}:${m}`;
/** 始まりの日から終わりの日まで（6日まで） */
const span = (a: string, z: string) => { const n = Math.round((Date.parse(z) - Date.parse(a)) / 86400_000); return n < 0 || n > 5 ? [] : Array.from({ length: n + 1 }, (_, i) => new Date(Date.parse(a) + i * 86400_000).toISOString().slice(0, 10)); };
/** グッズ・入場で並ばないもの（クラシック・式典・市民の催し・アイスショーの一座など） */
const NOT_HERE = /入学試験|まつり|マーチング|バトン|関係者|観覧無料|クラシック|CLASSIC|交響楽|フィルハーモニー|吹奏楽|音楽会|歌謡祭|はたちの集い|アイスワールド|お笑い|ヨガ|教室|ランドセル|TALK ?&/i;
const ok = (d: ADay) => !NOT_HERE.test(`${d.act} ${d.title ?? ''}`);

export const LOCAL_ARENAS: Arena[] = [
  { v: 'miyagi', slug: 'miyagi-super-arena', short: 'セキスイハイムスーパーアリーナ', like: 'セキスイハイムスーパーアリーナ|グランディ', n: 1, url: () => 'https://www.mspf.jp/grande21/index.php?action=event_show_list&target=event',
    parse: (b) => [...b.matchAll(/event_id=(\d+)[^>]*>([^<]*)<\/a><\/td>\s*<td>\s*コンサート\s*<\/td>\s*<td>([\s\S]*?)<\/td>([\s\S]*?)<\/tr>/g)].flatMap((m) => {
      const d = [...m[4].matchAll(/(20\d\d)\.(\d\d)\/(\d\d)/g)].map((x) => `${x[1]}-${x[2]}-${x[3]}`), act = textOf(m[2]).join(' ').replace(/[\s　]*コンサート$/, '').replace(/　/g, ' ');
      return d.length ? span(d[0], d.at(-1)!).map((date): ADay => ({ date, act, title: textOf(m[3]).join(' '), genre: 'music', time: '', link: `https://www.mspf.jp/grande21/index.php?action=event_show_detail&event_id=${m[1]}&target=event` })) : [];
    }).filter(ok),
    // 「1/30（土）開場15：00　開演17：00　・　1/31（日）開場14：00　開演16：00」
    detail: (b) => {
      const t = textOf(b).join(' ').replace(/：/g, ':'), out: Record<string, string> = {};
      // 1日2回の日は「1/16（土）開演13：00 18：00」と、2回目の「開演」が省かれることがある
      const part = t.slice(Math.max(0, t.indexOf('開催期間補足')), t.indexOf('開催場所', t.indexOf('開催期間補足')));
      for (const x of part.split(/(?=\d{1,2}\/\d{1,2}\s*[（(])/)) {
        const d = /^(\d+)\/(\d+)\s*[（(]/.exec(x), times = (s: string) => [...s.matchAll(/(\d{1,2}):(\d\d)/g)].map((y) => hm(y[1], y[2])), k = x.indexOf('開演');
        if (!d || k < 0) continue;
        const s = [...x.matchAll(/開演([^開]*)/g)].flatMap((y) => times(y[1])), o = [...x.matchAll(/開場([^開]*)/g)].flatMap((y) => times(y[1]));
        if (s.length) out[`${p2(d[1])}-${p2(d[2])}`] = s.map((y, i) => T(o.length === s.length ? o[i] : undefined, y)).join('／');
      }
      return out;
    } },
  { v: 'gaishi', slug: 'gaishi-hall', short: 'クロコくんホール', like: 'ガイシホール|クロコくんホール', n: 1, url: () => 'https://www.nespa.or.jp/hall/event/concert.html',
    parse: (b) => {
      const ls = textOf(b), out: ADay[] = [], clock = (k: string, x?: string) => { const m = new RegExp(`^${k}:\\s*(\\d+)時(\\d+)分$`).exec(x ?? ''); return m ? hm(m[1], m[2]) : undefined; };
      let y = '', mo = '';
      for (let i = 0; i < ls.length; i++) {
        const h = /^(20\d\d)年(\d+)月$/.exec(ls[i]), d = /^(\d+)日\(.\)$/.exec(ls[i]);
        if (h) { [, y, mo] = h; continue; }
        if (!d || !y || !/^開場:/.test(ls[i + 1] ?? '')) continue;
        const o = clock('開場', ls[i + 1]), s = clock('開演', ls[i + 2]), title = ls[i + 3] ?? '', who = /^\((.+)\)$/.exec(ls[i + 4] ?? '')?.[1] ?? '', date = `${y}-${p2(mo)}-${p2(d[1])}`;
        const day: ADay = { date, act: actOf(who, title), title: `${title} ${who}`, genre: 'music', time: s ? T(o, s) : '' }, same = out.find((x) => x.date === date && x.act === day.act);
        if (same) { if (day.time && same.time) same.time += `／${day.time}`; } else out.push(day); // 1日2回公演は2行に分かれている
      }
      return out.filter(ok);
    } },
  { v: 'kobeworld', slug: 'kobe-world', short: '神戸ワールド記念ホール', like: 'ワールド記念ホール', n: 4, url: (y, m) => `https://www.kobe-spokyo.jp/world-kobe/cal_event?ym=${y}${p2(m)}`,
    parse: (b, y, m) => [...b.slice(b.indexOf('開催日/開演時間')).matchAll(/<li\s*>\s*<span>([\s\S]*?)<\/span>(<span>[\s\S]*?)<\/li>/g)].flatMap((r) => {
      const title = textOf(r[1].replace(/<br[^>]*>/g, ' ')).join(' ').trim(), out: ADay[] = [], ls = textOf(r[2]);
      for (const x of ls) {
        const d = /^(\d+)月(\d+)日\(.(?:・祝)?\)$/.exec(x), t = /^(\d{1,2}):(\d\d)$/.exec(x), last = out.at(-1);
        if (d) out.push({ date: `${Number(d[1]) < m ? y + 1 : y}-${p2(d[1])}-${p2(d[2])}`, act: actOf('', title), title, genre: 'music', time: '' });
        else if (t && last) last.time += `${last.time ? '／' : ''}${T(undefined, hm(t[1], t[2]))}`;
      }
      return out;
    }).filter(ok) },
  { v: 'sundome', slug: 'sundome-fukui', short: 'サンドーム福井', like: 'サンドーム福井', n: 1, url: () => 'https://sundome.sankan.jp/eventinfo/',
    parse: (b) => b.split('class="ei-main"').slice(1).flatMap((r) => {
      const link = /href="(https:\/\/sundome\.sankan\.jp\/eventinfo\/[^"]+)"/.exec(r)?.[1], title = textOf(/<h2>([\s\S]*?)<\/h2>/.exec(r)?.[1] ?? '').join(' '), d = [...r.matchAll(/(20\d\d)\.(\d\d)\.(\d\d)\(/g)].map((x) => `${x[1]}-${x[2]}-${x[3]}`);
      if (!d.length || !/<span>コンサート<\/span>/.test(r) || !/メインホール/.test(r)) return [];
      const act = title.split(/[/／]/)[0].replace(/[\s　]*コンサート$/, '').trim();
      return span(d[0], d.at(-1)!).map((date): ADay => ({ date, act: actOf('', act), title, genre: 'music', time: '', link }));
    }).filter(ok),
    // 「2027/02/13」「開場17:00/開演18:00」
    detail: (b) => {
      const ls = textOf(b), out: Record<string, string> = {};
      let day = '';
      for (const x of ls) {
        const d = /^20\d\d\/(\d\d)\/(\d\d)$/.exec(x), t = [...x.matchAll(/(?:開場\s*(\d+):(\d+)\s*[/／]\s*)?開演\s*(\d+):(\d+)/g)];
        if (d) day = `${d[1]}-${d[2]}`; else if (day && t.length) out[day] = [out[day], ...t.map((m) => T(m[1] && hm(m[1], m[2]), hm(m[3], m[4])))].filter(Boolean).join('／');
      }
      return out;
    } },
  { v: 'ecopa', slug: 'ecopa-arena', short: 'エコパアリーナ', like: 'エコパアリーナ', n: 1, url: () => 'https://www.ecopa.jp/event_list/concert',
    parse: (b) => [...b.matchAll(/href="[^"]*\/event_list\/detail\/(\d+)"[^>]*>([\s\S]*?)<\/a>/g)].flatMap((m) => {
      const date = /datetime="(20\d\d-\d\d-\d\d)"/.exec(m[2])?.[1], title = textOf(/class="title">([\s\S]*?)<\/div>/.exec(m[2])?.[1] ?? '').join(' ');
      return date && title && /エコパアリーナ/.test(m[2]) ? [{ date, act: actOf(title, title), title, genre: 'music' as const, time: '', link: `https://www.ecopa.jp/event_list/detail/${m[1]}` }] : [];
    }).filter(ok),
    // 「2027.」「4.28」「水」「18:00」「開演」
    detail: (b) => {
      const ls = textOf(b), out: Record<string, string> = {};
      let day = '';
      for (let i = 0; i < ls.length; i++) {
        const d = /^(\d{1,2})\.(\d{1,2})$/.exec(ls[i]), t = /^(\d+):(\d\d)$/.exec(ls[i]);
        if (d && /^20\d\d\.$/.test(ls[i - 1] ?? '')) day = `${p2(d[1])}-${p2(d[2])}`;
        else if (t && day && ls[i + 1] === '開演') out[day] = [out[day], T(undefined, hm(t[1], t[2]))].filter(Boolean).join('／');
      }
      return out;
    } },
  { v: 'tokimesse', slug: 'toki-messe', short: '朱鷺メッセ', like: '朱鷺メッセ', n: 5, url: (y, m) => `https://www.tokimesse.com/visitor/event/index?year=${y}&month=${p2(m)}`,
    parse: (b) => b.split(/class="eventUnit /).slice(1).flatMap((r) => { // 就職フェアなども多いので、展示ホールの「TOUR」「LIVE」「コンサート」だけ
      const title = textOf(/<h5>([\s\S]*?)<\/h5>/.exec(r)?.[1] ?? '').join(' '), t = textOf(r).join(' ').replace(/：/g, ':').replace(/\s*:\s*/g, ':'), d = [...t.matchAll(/(20\d\d)\/(\d\d)\/(\d\d)/g)].slice(0, 2).map((x) => `${x[1]}-${x[2]}-${x[3]}`);
      if (!d.length || !/開催場所 展示ホール/.test(t) || !/\bTOUR\b|\bLIVE\b|CONCERT|ツアー|ライブ|コンサート/i.test(title)) return [];
      return span(d[0], d.at(-1)!).map((date): ADay => ({ date, act: actOf('', title), title, genre: 'music', time: '' }));
    }).filter(ok) },
  { v: 'happiness', slug: 'happiness-arena', short: 'ハピネスアリーナ', like: 'ハピネスアリーナ|HAPPINESS ARENA', n: 1, quiet: true, url: () => 'https://www.nagasakistadiumcity.com/event/',
    parse: (b) => b.split(/data-venue="(?=HAPPINESS ARENA")/).slice(1).map((r) => r.split('event-archive--item')[0]).flatMap((r) => {
      const title = textOf(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(r)?.[1] ?? '').join(' '), d = /(20\d\d)\.(\d\d)\.(\d\d)/.exec(textDay(r));
      if (!title || !d || !/<li>音楽<\/li>/.test(r)) return [];
      const a = `${d[1]}-${d[2]}-${d[3]}`, e = /〜\s*(?:(20\d\d)\.)?(\d\d)\.(\d\d)/.exec(textDay(r));
      return span(a, e ? `${e[1] ?? d[1]}-${e[2]}-${e[3]}` : a).map((date): ADay => ({ date, act: actOf('', title), title, genre: 'music', time: '' }));
    }).filter(ok) },
  { v: 'okinawa', slug: 'okinawa-arena', short: '沖縄サントリーアリーナ', like: '沖縄(サントリー)?アリーナ', n: 1, quiet: true, url: () => 'https://okinawa-arena.jp/', // 一覧は画面の中で組み立てられるので、トップに出る近いものだけ
    parse: (b) => {
      const ls = textOf(b), out: ADay[] = [];
      for (let i = 0; i < ls.length; i++) {
        const d = /^(20\d\d)年(\d\d)月(\d\d)日-(\d\d)月(\d\d)日$/.exec(ls[i]);
        if (!d || ls[i + 1] !== '音楽' || !ls[i + 2]) continue;
        const a = `${d[1]}-${d[2]}-${d[3]}`, z = `${Number(d[4]) < Number(d[2]) ? Number(d[1]) + 1 : d[1]}-${d[4]}-${d[5]}`;
        for (const date of span(a, z)) out.push({ date, act: actOf('', ls[i + 2]), title: ls[i + 2], genre: 'music', time: '' });
      }
      return out.filter(ok);
    } },
  // ── 大都市（運営者の了承 2027-01-01・v32.0）。東京国際フォーラムは展示会・映画コンサートが多く見送り。長居・パシフィコ横浜・福岡国際センター・きたえーるは予定を読み取れない
  { v: 'lala', slug: 'lala-arena', short: 'ららアリーナ東京ベイ', like: 'ららアリーナ|LaLa ?arena', n: 1, url: () => 'https://lalaarenatokyo-bay.com/event/',
    // 1ページに15か月分：今月が cards1、来月が cards2 …（月の数字が合わないものは飛ばす）
    parse: (b, y, m) => b.split(/<div id="cards(?=\d)/).slice(1).flatMap((box) => {
      const k = m - 1 + Number(/^\d+/.exec(box)![0]) - 1, yy = y + Math.floor(k / 12), mm = (k % 12) + 1;
      return box.split('p-eventbox__date').slice(1).flatMap((x): ADay[] => {
        const d = /^[^>]*>\s*(\d+)\.(\d+)/.exec(x), of = (c: string) => textOf(new RegExp(`${c}"[^>]*>([\\s\\S]*?)</(?:p|h2)>`).exec(x)?.[1] ?? '').join(' ');
        if (!d || Number(d[1]) !== mm) return [];
        const title = of('p-eventbox__title'), t = of('p-detail__text'), o = /開場\s*(\d+):(\d\d)/.exec(t), s = [...t.matchAll(/開演\s*((?:\d+:\d\d[\s\/／・]*)+)/g)].flatMap((z) => [...z[1].matchAll(/(\d+):(\d\d)/g)]);
        return [{ date: `${yy}-${p2(mm)}-${p2(d[2])}`, act: actOf(of('p-eventbox__artist'), title), title, genre: 'music', time: s.map((z, i) => T(!i && o ? hm(o[1], o[2]) : undefined, hm(z[1], z[2]))).join('／') }];
      });
    }).filter(ok) },
  { v: 'asue', slug: 'asue-arena', short: 'Asueアリーナ大阪', like: 'Asue ?アリーナ|大阪市中央体育館', n: 4, quiet: true, url: (y, m) => `https://www.yahataya-park.jp/osaka_arena/schedule/schedule1.html?select_month=${y}-${p2(m)}-01`,
    // 練習・大会の多い体育館なので、「（有料）」と書かれた LIVE・TOUR・コンサートだけ
    parse: (b, y, m) => (b.includes(`class="month">${y}年${p2(m)}月`) ? [...b.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<tbody day="(\d+)">([\s\S]*?)<\/tbody>/g)] : []).flatMap((r): ADay[] => {
      const t = textOf(r[2]).join(' '), x = /^\d+\s*.\s+(.*?)（有料）(.*)$/.exec(t);
      if (!x || !/live|tour|ツアー|ライブ|コンサート|concert/i.test(x[1])) return [];
      const s = /(\d+):(\d\d)\s*開演/.exec(x[2]), o = /(\d+):(\d\d)\s*開場/.exec(x[2]);
      return [{ date: `${y}-${p2(m)}-${r[1]}`, act: actOf('', x[1].replace(/^.*『([^』]+)』$/, '$1').replace(/^Ado 歌ってみた/, 'Ado')), title: x[1], genre: 'music', time: s ? T(o ? hm(o[1], o[2]) : undefined, hm(s[1], s[2])) : '' }];
    }).filter(ok) },
];
/** 長崎の日付の枠だけ */
function textDay(r: string) { const i = r.indexOf('date--num'); return i < 0 ? '' : r.slice(i, r.indexOf('</div>', i) + 6); }
