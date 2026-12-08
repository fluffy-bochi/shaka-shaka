import React from 'react';
import Emo from '../fluent';
import DogModel from '../DogModel';
import { buildDay, placeMain, monthsWithData } from '../bookshelf';
import { fatigueCurve, zoneOf } from '../wake';
import { todayStr, shiftDate, strToDate, entryGlyph } from '../model';
import { TYPES } from './Record';

/* 卒展の本棚（Figma「卒展/本棚」）。まん中＝選んだ日に積もった絵文字ぜんぶ・左右＝前の日／次の日の本（本体の本棚と同じ見た目）。
   スティックの左右（←→）で日を切りかえる。下＝その日のがんばりタイプの順位と、多かった行動の3位まで。
   右下のやるきーぬは、がんばりタイプ1位で表情（モーション）を変える。
   座標は Figma の枠（402×874）の値に、画面に合わせた倍率 s をかけて置く */
const INK = '#1b1b18';
const TYPE_MOTION = { yuttari: 'relax', hodohodo: 'happy', michimichi: 'sad' };
const TYPE_BG = { yuttari: '#eef7cc', hodohodo: '#fbefc8', michimichi: '#fcd9d4' }; // ランキングの背景＝その日のがんばりタイプ1位の色をうすく
const WDS = ['日', '月', '火', '水', '木', '金', '土'];

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const seedOf = (d) => Number(d.replace(/-/g, ''));

/* がんばりタイプの順位: 起床〜記録の終わりまでの疲れの推移で、各ゾーンにいた時間の割合 */
function typeRank(entries, d, wake) {
  const curve = fatigueCurve(entries, d, wake ? wake.fatigue : 0, { from: wake ? wake.ts : null, to: null });
  if (!curve.length) return [];
  const cnt = [0, 0, 0];
  curve.forEach(v => { cnt[zoneOf(v)]++; });
  return TYPES.map((t, i) => ({ t, pct: Math.round(cnt[i] / curve.length * 100), i }))
    .sort((a, b) => b.pct - a.pct || b.i - a.i);
}
/* 多かった行動: その日の行動（きもち・つぶやきは除く）を、積もった絵文字の数で */
function actRank(entries, d) {
  const m = {};
  entries.forEach(e => {
    if (e.date !== d || e.exp || e.event || !(e.delta > 0)) return;
    const k = e.title || '';
    if (!m[k]) m[k] = { name: k, g: entryGlyph(e), n: 0 };
    m[k].n += e.delta;
  });
  return Object.values(m).sort((a, b) => b.n - a.n).slice(0, 3);
}

/* まん中の本: 積もった絵文字を下からすき間なく。数が多いほど小さくして全部入れる */
function bigPile(list, w, h, seed) {
  const n = list.length; if (!n) return { size: 0, pts: [] };
  let size = 64;
  for (; size > 8; size -= 1) {
    const cols = Math.floor(w / (size * 0.92)), rows = Math.floor(h / (size * 0.86));
    if (cols * rows >= n) break;
  }
  const cols = Math.max(1, Math.floor(w / (size * 0.92))), r = rng(seed);
  const pitchX = w / cols;
  return {
    size,
    pts: list.map((e, i) => {
      const row = Math.floor(i / cols), col = i % cols, odd = row % 2;
      return { e, x: (col + (odd ? 0.5 : 0.25)) * pitchX - size / 2 + (r() - 0.5) * size * 0.2, y: row * size * 0.86 + (r() - 0.5) * size * 0.12, rot: (r() - 0.5) * 24 };
    }),
  };
}

export default function ShelfEx({ entries, wake }) {
  const today = todayStr();
  const ref = React.useRef(null);
  const [{ W, H }, setWH] = React.useState({ W: 0, H: 0 });
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const on = () => setWH({ W: el.clientWidth, H: el.clientHeight });
    on(); const ro = new ResizeObserver(on); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [sel, setSel] = React.useState(today);
  const lo = React.useMemo(() => { const m = monthsWithData(entries); return (m[0] || today.slice(0, 7)) + '-01'; }, [entries, today]);

  React.useEffect(() => {
    const onKey = (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      setSel(d => { const k = shiftDate(d, step); return k < lo || k > today ? d : k; });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lo, today]);

  const day = React.useMemo(() => buildDay(entries, sel), [entries, sel]);
  const types = React.useMemo(() => typeRank(entries, sel, wake[sel]), [entries, sel, wake]);
  const acts = React.useMemo(() => actRank(entries, sel), [entries, sel]);
  const top = types[0] && types[0].pct > 0 ? types[0].t : null;
  const motion = top ? TYPE_MOTION[top.id] : 'idle';

  /* 配置: 横は画面の端まで使う（左右に余白を作らない）。文字や角の丸みは倍率 s で */
  const s = Math.min(W / 402, H / 690);
  const u = (v) => v * s;
  const M = u(14);                                   // 画面の端からの少しだけのすき間
  const titleTop = u(14), bookTop = titleTop + u(42);
  const dogW = u(170), dogH = u(220), dogBottom = u(4);
  const rankH = u(205), rankTop = H - dogBottom - u(70) - rankH;
  const bookH = rankTop - u(18) - bookTop;
  const cw = Math.min(W * 0.44, bookH * 0.9), cx = (W - cw) / 2; // まん中の本
  const bw = u(46), gap = u(12);                     // 左右の本の幅とすき間
  const nSide = Math.ceil((cx - gap) / (bw + gap));  // 画面の端まで並ぶ冊数（端は切れてよい）
  const abs = (x, y, w, h) => ({ position: 'absolute', left: x, top: y, width: w, height: h });

  const dt = strToDate(sel);
  const glass = {
    background: 'rgba(255,255,255,.5)', border: '1px solid rgba(27,27,24,.18)', borderRadius: u(6), overflow: 'hidden',
    boxShadow: `0 ${u(3)}px ${u(6)}px rgba(27,27,24,.12), inset -${u(4)}px 0 ${u(6)}px rgba(27,27,24,.06), inset ${u(2)}px 0 0 rgba(255,255,255,.6)`,
  };

  /* 左右の本（本体の本棚の縦の本と同じ: 寝るまえの量を1/10で1列）。k: まん中から何冊目（マイナスは左） */
  const side = (k) => {
    const d = shiftDate(sel, k), x = k < 0 ? cx - (-k) * (bw + gap) : cx + cw + gap + (k - 1) * (bw + gap);
    if (d < lo || d > today) return <div key={k} style={{ ...abs(x, bookTop, bw, bookH), borderRadius: u(6), border: '1px dashed rgba(27,27,24,.15)' }} />;
    const b = buildDay(entries, d), x0 = strToDate(d);
    const pitch = Math.min(u(30), (bookH - u(80)) / 10);
    const pts = placeMain(b, { x0: 0, jx: 8, pitch: 100, rot: 13, y0: 0 }).solid;
    return (
      <div key={k} style={{ ...abs(x, bookTop, bw, bookH), ...glass, opacity: Math.max(0.45, 0.9 - (Math.abs(k) - 1) * 0.15) }}>
        <div style={{ position: 'absolute', top: u(18), left: 0, right: 0, textAlign: 'center', fontFamily: "'Space Mono',monospace", fontSize: u(11), fontWeight: 700, color: '#7a786f', lineHeight: 1.25 }}>{(x0.getMonth() + 1) + '/' + x0.getDate()}<br />（{WDS[x0.getDay()]}）</div>
        {pts.map((p, i) => (
          <div key={i} style={{ position: 'absolute', left: bw / 2 - u(13) + u(p.x * 0.6), bottom: u(8) + p.bottom / 100 * pitch, width: u(26), display: 'flex', justifyContent: 'center', transform: `rotate(${p.rot}deg)` }}><Emo e={p.e} size={u(24)} /></div>
        ))}
      </div>
    );
  };
  const sides = [];
  for (let k = 1; k <= nSide; k++) { sides.push(side(-k)); sides.push(side(k)); }

  const pile = bigPile(day.fatSolid, cw - u(24), bookH - u(84), seedOf(sel));
  const chev = (x, name) => <div style={{ ...abs(x, bookTop + bookH / 2 - u(15), gap, u(30)), display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Material Symbols Rounded', fontSize: u(20), color: INK }}>{name}</div>;

  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', background: '#f7f4ec' }}>
      {W > 0 && <>
      <div style={{ position: 'absolute', left: M + u(4), top: titleTop, fontSize: u(22), fontWeight: 900, color: INK }}>記録の本棚</div>
      {sides}

      {/* まん中: その日に積もった絵文字ぜんぶ */}
      <div style={{ ...abs(cx, bookTop, cw, bookH), ...glass, border: `${u(2)}px solid ${sel === today ? '#c4f000' : '#ff5fa2'}` }}>
        <div style={{ position: 'absolute', top: u(26), left: 0, right: 0, textAlign: 'center', fontSize: u(22), fontWeight: 800, color: INK }}>{dt.getMonth() + 1}月{dt.getDate()}日（{WDS[dt.getDay()]}）</div>
        <div style={{ position: 'absolute', left: u(12), right: u(12), bottom: u(8), height: bookH - u(84) }}>
          {pile.pts.map((p, i) => (
            <div key={i} style={{ position: 'absolute', left: p.x, bottom: p.y, width: pile.size, height: pile.size, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `rotate(${p.rot}deg)`, filter: 'drop-shadow(0 1px 1px rgba(27,27,24,.15))' }}><Emo e={p.e} size={pile.size} /></div>
          ))}
        </div>
      </div>
      {/* 左右に動かせる目印 */}
      {sel > lo && chev(cx - gap, 'chevron_left')}
      {sel < today && chev(cx + cw, 'chevron_right')}

      {/* ランキング（背景＝その日のがんばりタイプ1位の色をうすく） */}
      <div style={{ ...abs(M, rankTop, W - M * 2, rankH), background: top ? TYPE_BG[top.id] : '#efece3', borderRadius: u(24), transition: 'background .3s' }}>
        <div style={{ position: 'absolute', left: u(20), top: u(12), fontSize: u(16), fontWeight: 900, color: INK }}>{dt.getMonth() + 1}月{dt.getDate()}日のランキング</div>
        <div style={{ position: 'absolute', left: u(22), top: u(38), fontSize: u(11), fontWeight: 800, color: '#55554e' }}>がんばりタイプ</div>
        <div style={{ position: 'absolute', left: u(18), right: u(18), top: u(54), display: 'flex', gap: u(8) }}>
          {types.length ? types.map((x, i) => (
            <div key={x.t.id} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: u(4), background: i === 0 ? x.t.color : 'rgba(255,255,255,.75)', color: i === 0 ? x.t.ink : INK, borderRadius: 999, padding: `${u(5)}px ${u(10)}px` }}>
              <span style={{ fontSize: u(10), fontWeight: 900, whiteSpace: 'nowrap', flex: '0 0 auto' }}>{i + 1}位</span>
              <span style={{ fontSize: u(12.5), fontWeight: 900, flex: 1, whiteSpace: 'nowrap' }}>{x.t.name}</span>
              <span style={{ fontFamily: "'Space Mono',monospace", fontSize: u(10.5), fontWeight: 700 }}>{x.pct}%</span>
            </div>
          )) : <div style={{ fontSize: u(12), color: '#8a8a82', padding: `${u(5)}px ${u(4)}px` }}>まだ記録なし</div>}
        </div>
        <div style={{ position: 'absolute', left: u(22), top: u(92), fontSize: u(11), fontWeight: 800, color: '#55554e' }}>多かった行動</div>
        <div style={{ position: 'absolute', left: u(18), width: W - M * 2 - dogW - u(30), top: u(108), display: 'flex', flexDirection: 'column', gap: u(5) }}>
          {acts.length ? acts.map((a, i) => (
            <div key={a.name} style={{ display: 'flex', alignItems: 'center', gap: u(6), background: 'rgba(255,255,255,.75)', borderRadius: u(10), padding: `${u(3)}px ${u(10)}px` }}>
              <span style={{ fontSize: u(10), fontWeight: 900, width: u(18) }}>{i + 1}位</span>
              <Emo e={a.g} size={u(18)} />
              <span style={{ fontSize: u(12.5), fontWeight: 800, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
              <span style={{ fontFamily: "'Space Mono',monospace", fontSize: u(10.5), fontWeight: 700, color: '#8a8a82' }}>{a.n}こ</span>
            </div>
          )) : <div style={{ fontSize: u(12), color: '#8a8a82', padding: `${u(3)}px ${u(4)}px` }}>まだ記録なし</div>}
        </div>
      </div>

      {/* やるきーぬ: がんばりタイプ1位で表情を変える（背景なし） */}
      <div style={{ ...abs(W - M - dogW, H - dogBottom - dogH, dogW, dogH), display: 'flex', alignItems: 'flex-end', justifyContent: 'center', pointerEvents: 'none' }}>
        <DogModel base={motion} style={{ height: dogH * 0.95 }} />
      </div>
      </>}
    </div>
  );
}
