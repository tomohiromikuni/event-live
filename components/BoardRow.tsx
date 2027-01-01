import Ico from '@/components/Ico';
/** いまの様子の1件（案A・運営者の判断 2027-01-01・v30.8「ひと目でどっちのことか分かるように」）：左の白い所に絵と「何の列か」、右に混み具合の色と状況。30分を過ぎた投稿は灰色・まだ投稿が無いものは点線 */
export default function BoardRow({ icon, name, pill, more, color, sub, ago, old, note, go }: { icon: string; name: string; pill?: string; /** 「ほか2件」（売り切れの商品） */ more?: string; color?: string; sub?: string; ago?: string; old?: boolean; note?: string; go: () => void }) {
  return (
    <button type="button" className={`bd-r${pill ? '' : ' no'}${old ? ' old' : ''}`} onClick={go}>
      <span className="bd-n"><i aria-hidden><Ico n={icon} /></i>{name}</span>
      <span className="bd-s" style={pill && !old ? { background: color } : undefined}>
        <span>{pill ? <b className={pill.length > 6 && !/^\d/.test(pill) ? 'lg' : undefined}>{pill}{more && ' '}{more && <em>{more}</em>}</b> : !note && <b>まだ投稿なし</b>}{note && <small>{note}</small>}</span>
        {pill && (ago || sub) && <span className="bd-a">{ago && <b>{ago}</b>}{sub && sub.split('・').map((x) => <small key={x}>{x}</small>)}</span>}<u aria-hidden>›</u>
      </span>
    </button>
  );
}
/** 新しい投稿を上に。30分を過ぎたものは下（運営者の了承 2027-01-01・v30.8）。at が無いもの（終わった時間など）は先頭のまま */
export const newest = (a: { old?: boolean; at?: number }, b: { old?: boolean; at?: number }) => Number(!!a.old) - Number(!!b.old) || (b.at ?? Infinity) - (a.at ?? Infinity) || 0;
