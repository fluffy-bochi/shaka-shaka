import React from 'react';
import { createPortal } from 'react-dom';
import Emo from '../fluent';
import { FreqPop, History, HmInput } from './Pick';
import { TaskEditPopup } from './Home';
import { pipKind, openRunPip, usePip } from './RunPip';
import RunDog from '../runDog';
import * as Ikoi from '../ikoi';

/* タスク実行（START）: いまの行動を大きく、開始時刻・いまの時刻と、経過／予定の時間のバー。
   ▶／⏸の左に 必・♡、右に りれき。その下に 全体／実施中 の アラーム（時刻）・タイマー（時間）を切り替えて設定。
   いちばん下にリスト（タップで開く・閉じる。行をタップでその行動に切り替え・編集で↑↓と×・＋で追加）とタスク（＋で追加）。右上の「記録」で終えて確認画面へ。 */
const INK = '#1b1b18', SUB = '#55554e', MUTED = '#8a8a82', LIME = '#c4f000', LIME_INK = '#2f3a00';
const mono = { fontFamily: "'Space Mono',monospace" };
const ms = (size, color, fill = false) => ({ fontFamily: 'Material Symbols Rounded', fontVariationSettings: fill ? "'FILL' 1" : "'FILL' 0", fontSize: size, color, lineHeight: 1 });
const sg = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0');
export const hm = (ts) => { const d = new Date(ts); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
// 経過・予定の時間: 1時間未満は 分:秒、1時間以上は 時:分:秒
// 実行区間から、いまの時点の経過ミリ秒（実行中の区間は b=null）
export const msOf = (segs, now) => (segs || []).reduce((a, s) => a + ((s.b == null ? now : s.b) - s.a), 0);
/* シークバー: 実施中がアラーム（時刻）なら開始→その時刻を時計で、タイマーなら予定時間を実施時間で。endTs＝終わる時刻（タイマーは いま＋残り） */
// 時間が過ぎたら延長: バー全体を経過時間に広げ、予定ぶん（plan）までを黒、そこから先（延長）をピンクにする
export function barOf(r, c, now) {
  if (c.pomo) { const over = c.ms > c.planMs; return { total: c.planMs, endTs: now + (c.planMs - c.ms), over, ratio: over ? 1 : Math.min(1, c.ms / c.planMs), plan: over ? c.planMs / c.ms : 1, extra: over ? c.ms - c.planMs : 0 }; } // ポモドーロ: いまの作業／休憩の時間
  if (r.curNoTime) return { none: true, total: 0, endTs: null, over: false, ratio: 1, plan: 1, extra: 0 }; // 時間なし: いっぱい
  let total, el, endTs;
  if (r.curAlarmTs && c.startAt) { total = Math.max(60000, r.curAlarmTs - c.startAt); el = Math.max(0, now - c.startAt); endTs = r.curAlarmTs; }
  else { // タイマーはいまのラップごと: バーの終わり＝いまのラップの始まり＋予定の時間（過ぎたら、予定の時間が終わった時刻＝いま−延長ぶん）
    const ls = lapsOf(c.segs, now), L = ls[ls.length - 1] || { at: 0, ms: c.ms };
    total = Math.max(1, L.at + c.planMs); el = c.ms; endTs = now + (c.planMs - L.ms);
  }
  const over = el > total;
  return { total, endTs, over, ratio: over ? 1 : Math.min(1, el / total), plan: over ? total / el : 1, extra: over ? el - total : 0 };
}
export const PINK = '#ff5fa2';
/* いまの行動の表示用の値。ポモドーロ中は、いまの作業／休憩が始まってから実行した時間をバーに出す */
export const pomoMsOf = (segs, at, now) => (segs || []).reduce((a, s) => a + Math.max(0, (s.b == null ? now : s.b) - Math.max(s.a, at)), 0);
export function curOf(r, now) {
  const c = { ...r.cur, ms: msOf(r.cur.segs, now) };
  if (r.pomo && r.pomo.on) return { ...c, ms: pomoMsOf(r.pomo.segs, r.pomo.at, now), startAt: r.pomo.at, planMs: r.pomo.planMs, pomo: true };
  return c;
}
/* ラップ: 最初の区間と lap: true の区間から新しいラップ。一時停止→再開はおなじラップのまま。
   at＝そのラップまでの経過（実施時間）、a＝始まった時刻 */
export function lapsOf(segs, now) {
  const out = []; let acc = 0;
  (segs || []).forEach((s, i) => {
    const d = (s.b == null ? now : s.b) - s.a;
    if (i === 0 || s.lap) out.push({ a: s.a, at: acc, ms: 0, open: false });
    const L = out[out.length - 1]; L.ms += d; if (s.b == null) L.open = true;
    acc += d;
  });
  return out;
}
export const mmss = (t) => { const s = Math.max(0, Math.floor(t / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss; };

/* 分だけの入力（入力中は空にしてもよい。1分以上のときだけ反映） */
function MinBox({ value, onChange, unit = '分' }) {
  const [d, setD] = React.useState(null);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 2 }}>
      <input type="text" inputMode="numeric" value={d != null ? d : String(value)} aria-label="分"
        onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 3); setD(t); const n = parseInt(t, 10); if (n > 0) onChange(n); }}
        onBlur={() => setD(null)}
        style={{ width: 46, height: 34, boxSizing: 'border-box', border: '1.5px solid #e4e1d8', borderRadius: 8, background: '#fff', textAlign: 'center', fontSize: 16, fontWeight: 800, color: INK, padding: 0, ...mono }} />
      <span style={{ fontSize: 11.5, fontWeight: 700, color: SUB, whiteSpace: 'nowrap' }}>{unit}</span>
    </span>
  );
}

/* ポモドーロ: オン／オフ。オンのときは 作業・休憩の分と、いま作業中か休憩中か（押すと切りかえ） */
/* ポモドーロ: 左にチェック（ついていたらポモドーロ）と設定ボタン。設定はその場のポップアップ。
   オンのときは右に「休憩へ／作業へ」 */
function PomoCheck({ p, v }) {
  const [open, setOpen] = React.useState(false);
  const row = { display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderBottom: '1px solid #efece3' };
  const lab = { flex: 1, fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' };
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px 10px' }}>
      <button onClick={() => v.setPomo({ on: !p.on })} role="checkbox" aria-checked={p.on} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', color: INK }}>
        <span style={{ width: 20, height: 20, boxSizing: 'border-box', borderRadius: 5, border: p.on ? 'none' : '2px solid #bab5a7', background: p.on ? INK : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...ms(16, '#fff', true) }}>{p.on ? 'check' : ''}</span>
        <span style={{ fontSize: 14, fontWeight: 800 }}>ポモドーロ</span>
      </button>
      <button onClick={() => setOpen(!open)} aria-label="ポモドーロの設定" style={{ width: 28, height: 28, border: 'none', borderRadius: 8, background: open ? INK : '#efece3', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><span style={ms(18, open ? '#fff' : INK)}>settings</span></button>
      {p.on && <span style={{ minWidth: 0, fontSize: 11.5, fontWeight: 800, color: p.phase === 'work' ? INK : '#7a9a00', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.phase === 'work' ? '作業中' : p.isLong ? '長い休憩中' : '休憩中'}・{p.n}セット目</span>}
      <span style={{ flex: 1 }} />
      {p.on && <button onClick={v.pomoNext} style={{ flex: '0 0 auto', border: 'none', borderRadius: 999, background: p.phase === 'work' ? LIME : INK, color: p.phase === 'work' ? LIME_INK : '#fff', fontSize: 11.5, fontWeight: 900, padding: '6px 10px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>{p.phase === 'work' ? '休憩へ' : '作業へ'}</button>}
      {open && <>
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 7 }} />
        <div style={{ position: 'absolute', left: 0, top: 'calc(100% - 4px)', zIndex: 8, width: 250, background: '#fff', borderRadius: 14, padding: '4px 14px 6px', boxShadow: '0 10px 30px rgba(27,27,24,.22)' }}>
          {[['work', '作業', '分'], ['rest', '休憩', '分'], ['long', '長い休憩', '分'], ['every', '長い休憩まで', 'セット']].map(([k, n, u], i) => (
            <div key={k} style={{ ...row, ...(i === 3 ? { borderBottom: 'none' } : null) }}>
              <span style={lab}>{n}</span>
              <MinBox value={p[k]} unit={u} onChange={(m) => v.setPomo({ [k]: m })} />
            </div>
          ))}
        </div>
      </>}
    </div>
  );
}

/* アラーム／タイマーの1行: [全体｜実施中] [アラーム|タイマー] ……… [時刻 or 分] */
function AlarmRow({ label, a, onMode, onAt, onMin, top }) {
  const seg = (on) => ({ border: 'none', borderRadius: 999, padding: '4px 8px', fontSize: 11, fontWeight: 800, cursor: 'pointer', background: on ? INK : 'transparent', color: on ? '#fff' : SUB, fontFamily: 'inherit', whiteSpace: 'nowrap' });
  const box = { width: 104, height: 36, boxSizing: 'border-box', border: '1.5px solid #e4e1d8', borderRadius: 8, background: '#fff', fontSize: 18, fontWeight: 800, textAlign: 'center', color: INK, fontFamily: "'Space Mono',monospace", padding: '0 6px' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 4px', borderTop: top ? '1px solid ' + INK : 'none', borderBottom: '1px solid ' + INK }}>
      <span style={{ fontSize: 14, fontWeight: 800, minWidth: 44, whiteSpace: 'nowrap' }}>{label}</span>
      <div style={{ display: 'flex', background: '#efece3', borderRadius: 999, padding: 2 }}>
        <button onClick={() => onMode('alarm')} style={seg(a.mode === 'alarm')}>アラーム</button>
        <button onClick={() => onMode('timer')} style={seg(a.mode === 'timer')}>タイマー</button>
      </div>
      <span style={{ flex: 1 }} />
      {a.mode === 'alarm'
        ? <input type="time" value={a.at} onChange={(e) => onAt(e.target.value)} style={box} />
        : <HmInput value={a.min} onChange={onMin} size={17} />}
    </div>
  );
}

/* 回数（筋トレなど）: いまのセット（ラップ）の回数を −／＋ と直接入力で。2セット目からは合計と内訳も */
function RepsCounter({ p }) {
  const n = p.sets[p.idx] || 0;
  const done = p.sets.slice(0, p.idx + 1).map(x => x || 0);
  const total = done.reduce((a, x) => a + x, 0);
  const btn = { width: 44, height: 44, borderRadius: '50%', border: 'none', background: '#efece3', color: INK, fontSize: 24, fontWeight: 900, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit' };
  return (
    <div style={{ margin: '-8px 0 20px', textAlign: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <button onClick={() => p.onAdd(-1)} aria-label="1回へらす" style={{ ...btn, opacity: n > 0 ? 1 : 0.35 }}>−</button>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 2 }}>
          <input value={n} onChange={(e) => p.onSet(e.target.value.replace(/\D/g, ''))} onFocus={(e) => e.target.select()} inputMode="numeric" pattern="[0-9]*" aria-label="回数"
            style={{ width: 84, border: 'none', borderBottom: '2px solid ' + INK, background: 'transparent', outline: 'none', textAlign: 'center', fontSize: 34, fontWeight: 900, color: INK, padding: 0, ...mono }} />
          <span style={{ fontSize: 14, fontWeight: 800 }}>回</span>
        </div>
        <button onClick={() => p.onAdd(1)} aria-label="1回ふやす" style={{ ...btn, background: LIME, color: LIME_INK }}>＋</button>
      </div>
      {p.idx > 0 && (
        <div style={{ marginTop: 8, fontSize: 11.5, fontWeight: 700, color: SUB, ...mono }}>{p.idx + 1}セット目・合計 {total}回（{done.join('・')}）</div>
      )}
    </div>
  );
}

export default function Run({ v }) {
  const r = v.run;
  const [, tick] = React.useState(0);
  const [edit, setEdit] = React.useState(false);
  const [pop, setPop] = React.useState(null); // 頻度のポップアップ（'req' / 'fav'）
  const [hist, setHist] = React.useState(false); // りれき
  const [listOpen, setListOpen] = React.useState(false); // 下のリストを開いているか
  const [tab, setTab] = React.useState('list'); // 下のシートのタブ（左＝リスト・右＝タスク）
  const [delAsk, setDelAsk] = React.useState(false); // 削除の確認
  const [nameDraft, setNameDraft] = React.useState(null); // リストの名前（入力中。null＝いまの名前）
  // 下のシートは持ち上げると上のヘッダー（戻る・記録）のすぐ下まで広がる。full＝いちばん上まで / drag＝ドラッグ中の高さ(px)
  const [full, setFull] = React.useState(false);
  const [drag, setDrag] = React.useState(null);
  const rootRef = React.useRef(null), headRef = React.useRef(null), dg = React.useRef(null);
  React.useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!r) return null;
  const now = Date.now();
  const c = curOf(r, now); // 毎秒の再描画で「いま」から計算し直す
  // シークバーの終わりは実施中のアラームに合わせる: アラーム＝その時刻まで（時計で進む）、タイマー＝予定時間（実施時間で進む）
  const bar = barOf(r, c, now);
  const over = bar.over, ratio = bar.ratio;
  const laps = lapsOf(c.segs, now);
  // 一覧は行動ごとではなく、リスト全部のラップを時間の順に（番号は行動の名前ごとに数える）
  const allLaps = (() => {
    const xs = []; (r.rows || []).forEach(x => lapsOf(x.segs, now).forEach((L, k) => xs.push({ ...L, name: x.name, on: x.on, reps: (x.reps || [])[k] || 0 })));
    xs.sort((p, q) => p.a - q.a);
    const n = {}; xs.forEach(L => { n[L.name] = (n[L.name] || 0) + 1; L.no = n[L.name]; });
    return xs.reverse();
  })();
  // バーの区切りの点: タイマー（時間なし）は実施時間、アラームは時計の時刻で位置を出す
  const lapPos = c.pomo ? [] : laps.slice(1).map(L => {
    if (bar.none) return c.ms ? L.at / c.ms : 0;
    if (r.curAlarmTs && c.startAt) return (L.a - c.startAt) / Math.max(bar.total, now - c.startAt);
    return L.at / Math.max(bar.total, c.ms);
  }).map(x => Math.max(0, Math.min(1, x)));
  const chip = (on) => ({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 30, height: 28, borderRadius: 999, padding: '0 9px', background: on ? INK : '#efece3', color: on ? '#fff' : INK, fontSize: 13, fontWeight: 900, border: 'none', cursor: 'pointer', fontFamily: 'inherit' });
  const arrowBtn = (on) => ({ width: 26, height: 26, border: 'none', background: 'none', padding: 0, cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.2, display: 'flex', alignItems: 'center', justifyContent: 'center' });
  const lab = { fontSize: 8.5, color: MUTED, fontWeight: 700, marginRight: 1 };
  const num = { fontSize: 12, fontWeight: 800, color: INK, ...mono };
  const SHEET_CLOSED = 58;
  // シートのいちばん上＝ヘッダーの下（ヘッダーのボタンは隠さない）
  const sheetTop = () => (headRef.current ? headRef.current.offsetTop + headRef.current.offsetHeight + 6 : 56);
  // 持ち手（タブの行）を上下にドラッグ: 離したら 閉じる／4割／いちばん上 のいちばん近いところへ
  const sheetDrag = {
    onPointerDown: (e) => {
      const root = rootRef.current; if (!root) return;
      const H = root.offsetHeight, rect = root.getBoundingClientRect();
      const zoom = rect.height && H ? rect.height / H : 1; // サブディスプレイの CSS zoom 中は指の動きを中の長さに直す
      const h0 = !listOpen ? SHEET_CLOSED : full ? H - sheetTop() : H * 0.4;
      dg.current = { y: e.clientY, h0, H, zoom, max: H - sheetTop(), moved: false, id: e.pointerId, el: e.currentTarget };
    },
    onPointerMove: (e) => {
      const d = dg.current; if (!d || d.id !== e.pointerId) return;
      const dy = (e.clientY - d.y) / d.zoom;
      if (!d.moved) {
        if (Math.abs(dy) < 6) return;
        d.moved = true;
        try { d.el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
        if (!listOpen) setListOpen(true);
      }
      setDrag(Math.max(SHEET_CLOSED, Math.min(d.max, d.h0 - dy)));
    },
    onPointerUp: (e) => {
      const d = dg.current; if (!d || !d.moved) { if (d && d.id === e.pointerId && !d.moved) dg.current = null; return; }
      const h = Math.max(SHEET_CLOSED, Math.min(d.max, d.h0 - (e.clientY - d.y) / d.zoom));
      const snaps = [[SHEET_CLOSED, 'closed'], [d.H * 0.4, 'open'], [d.max, 'full']];
      const best = snaps.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1];
      setListOpen(best !== 'closed'); setFull(best === 'full'); setDrag(null);
      // click が続かない端末もあるので、少しあとで片づける
      setTimeout(() => { if (dg.current === d) dg.current = null; }, 400);
    },
    onPointerCancel: () => { dg.current = null; setDrag(null); },
  };
  const canPip = React.useMemo(pipKind, []), pipOn = usePip();
  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#f7f4ec', WebkitTapHighlightColor: 'transparent', overflow: 'hidden' }}>
      <div ref={headRef} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '6px 16px 0' }}>
        {/* 下三角＝小さくする（ホームへ。下に「実施中」のバーが出る） */}
        <button onClick={v.minimizeRun} aria-label="小さくする" style={{ width: 40, height: 40, borderRadius: 8, border: 'none', background: '#e4e1d8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><span style={ms(32, INK, true)}>keyboard_arrow_down</span></button>
        <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{(() => { const d = new Date(now); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; })()}</div>
        {/* ピクチャーインピクチャ（もう一度押すと閉じる） */}
        {canPip && <button onClick={openRunPip} aria-label="ピクチャーインピクチャ" style={{ width: 36, height: 36, borderRadius: 8, border: 'none', background: pipOn ? INK : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><span style={ms(24, pipOn ? '#fff' : INK)}>picture_in_picture_alt</span></button>}
        {/* 削除＝記録せずに実行をやめる（確認つき） */}
        <button onClick={() => setDelAsk(true)} style={{ border: 'none', background: 'none', color: '#d9534f', fontSize: 15, fontWeight: 900, padding: '8px 4px', cursor: 'pointer', fontFamily: 'inherit' }}>削除</button>
        <button onClick={v.runFinish} style={{ border: '2px solid ' + INK, borderRadius: 999, background: '#fff', color: INK, fontSize: 17, fontWeight: 900, padding: '7px 20px', cursor: 'pointer', fontFamily: 'inherit' }}>記録</button>
      </div>
      {delAsk && (
        <div onClick={() => setDelAsk(false)} style={{ position: 'absolute', inset: 0, zIndex: 14, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: '#fff', borderRadius: 20, padding: '20px 18px 16px', textAlign: 'center', boxShadow: '0 20px 50px rgba(27,27,24,.3)' }}>
            <div style={{ fontSize: 15.5, fontWeight: 900 }}>実行中のタスクを削除しますか？</div>
            <div style={{ fontSize: 12.5, color: SUB, marginTop: 6 }}>記録はされません</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button onClick={() => setDelAsk(false)} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: SUB, fontWeight: 800, fontSize: 14, padding: '12px 0', cursor: 'pointer' }}>やめる</button>
              <button onClick={v.runDiscard} style={{ flex: 1.3, border: 'none', borderRadius: 13, background: '#b4645a', color: '#fff', fontWeight: 900, fontSize: 14, padding: '12px 0', cursor: 'pointer' }}>削除する</button>
            </div>
          </div>
        </div>
      )}
      <div className="nos" style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingBottom: SHEET_CLOSED + 10 }}>
        {/* いまの行動 */}
        {!v.coverNav && <RunPager c={c} v={v} />}
        <div style={{ position: 'relative', padding: v.coverNav ? '0 14px' : '0 30px' }}>
          {/* サブディスプレイ: 絵は小さくして名前の左へ（時間とボタンが最初から見えるように） */}
          <div style={v.coverNav ? { display: 'flex', alignItems: 'center', gap: 12, paddingTop: 4 } : null}>
            {v.coverNav && <div style={{ flex: '0 0 auto', width: RUN_COVER_H }}><RunPager c={c} v={v} small /></div>}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: v.coverNav ? 20 : 24, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: SUB, marginTop: 2 }}>{c.cat}</div>
            </div>
          </div>
          {/* 開始・いまの時刻／経過・予定の時間 */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 10.5, fontWeight: 700, color: SUB, ...mono }}>
            <span>{c.startAt ? hm(c.startAt) : '—'}</span><span>{bar.none ? '' : hm(bar.endTs)}</span>
          </div>
          <div style={{ position: 'relative', height: 14, display: 'flex', alignItems: 'center' }}>
            <div style={{ position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, background: '#d8d5cb' }} />
            <div style={{ position: 'absolute', left: 0, width: (over ? bar.plan : ratio) * 100 + '%', height: 4, borderRadius: 2, background: INK }} />
            {/* 延長ぶん（予定の時間を過ぎたところから）はピンク */}
            {over && <div style={{ position: 'absolute', left: bar.plan * 100 + '%', right: 0, height: 4, borderRadius: 2, background: PINK }} />}
            {over && <div style={{ position: 'absolute', left: `calc(${bar.plan * 100}% - 1px)`, width: 2, height: 10, background: INK }} />}
            {lapPos.map((x, i) => <div key={i} style={{ position: 'absolute', left: `calc(${x * 100}% - 4px)`, width: 8, height: 8, borderRadius: '50%', boxSizing: 'border-box', background: '#fff', border: '2px solid ' + INK }} />)}
            <div style={{ position: 'absolute', left: `calc(${ratio * 100}% - 6px)`, width: 12, height: 12, borderRadius: '50%', background: over ? PINK : INK }} />
          </div>
          {/* 下: 左＝0:00、点の下＝経過時間、右端＝終わりの時間（近いときは重ならないよう端の表示を隠す） */}
          <div style={{ position: 'relative', height: 16, fontSize: 10.5, fontWeight: 700, color: SUB, ...mono }}>
            {ratio > 0.14 && <span style={{ position: 'absolute', left: 0 }}>0:00</span>}
            <span style={{ position: 'absolute', left: ratio * 100 + '%', transform: `translateX(-${ratio * 100}%)`, color: over ? PINK : INK, whiteSpace: 'nowrap' }}>{mmss(c.ms)}{over ? '（+' + mmss(bar.extra) + '）' : ''}</span>
            {!bar.none && !over && ratio < 0.8 && <span style={{ position: 'absolute', right: 0 }}>{mmss(bar.total)}</span>}
          </div>
          {/* 必・♡ ｜ ▶ ｜ りれき */}
          <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', alignItems: 'center', margin: '10px 0 22px' }}>{/* 下のポモドーロ・アラームとの間 */}
            {/* 必・♡ は左端、ラップは ▶／⏸ から少し離して左の列の右端に（止めているときは押せない） */}
            <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 4, paddingRight: v.coverNav ? 6 : 'clamp(8px, 5vw, 20px)' }}>
              <button onClick={() => setPop(pop === 'req' ? null : 'req')} aria-label="生活必須行動" style={chip(!!c.req)}>必</button>
              <button onClick={() => setPop(pop === 'fav' ? null : 'fav')} aria-label="やりたいこと" style={chip(!!c.fav)}><span style={ms(15, c.fav ? '#fff' : INK, true)}>favorite</span></button>
              <span style={{ flex: 1, margin: '0 -2px' }} />
              <button onClick={v.runLap} disabled={!r.running} style={{ flex: '0 0 auto', width: 36, height: 36, borderRadius: '50%', border: 'none', background: '#efece3', color: INK, fontSize: 10, fontWeight: 900, padding: 0, whiteSpace: 'nowrap', fontFamily: 'inherit', opacity: r.running ? 1 : 0.35, cursor: r.running ? 'pointer' : 'default' }}>{c.reps && c.reps.on && !c.pomo ? 'セット' : 'ラップ'}</button>
            </div>
            <button onClick={v.runToggle} aria-label={r.running ? '一時停止' : '再開'} style={{ width: v.coverNav ? 52 : 60, height: v.coverNav ? 52 : 60, borderRadius: '50%', border: 'none', background: r.running ? INK : LIME, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, boxShadow: '0 6px 16px rgba(27,27,24,.2)' }}>
              <span style={ms(38, r.running ? '#fff' : LIME_INK, true)}>{r.running ? 'pause' : 'play_arrow'}</span>
            </button>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => { setPop(null); setHist(true); }} style={{ ...chip(false), fontSize: 11.5, fontWeight: 800, gap: 3, padding: '0 12px' }}>りれき<span style={ms(16, INK)}>calendar_month</span></button>
            </div>
          </div>
          {c.reps && c.reps.on && <RepsCounter p={c.reps} />}
          {pop && (
            <div style={{ position: 'relative', height: 120, margin: '-6px -8px 0' }}>
              <FreqPop key={pop} label={pop === 'req' ? '生活必須行動' : 'やりたいこと'} value={c[pop]}
                onSave={(f) => { c.onFreq(pop, f); setPop(null); }} onDelete={() => { c.onFreq(pop, null); setPop(null); }} onClose={() => setPop(null)} />
            </div>
          )}
          {/* 全体／実施中 の アラーム・タイマー */}
          <PomoCheck p={r.pomo} v={v} />
          <AlarmRow label="全体" a={r.alarm.all} top onMode={(m) => v.setRunAlarm('all', { mode: m })} onAt={(t) => v.setRunAlarm('all', { at: t })} onMin={(n) => v.setRunAlarm('all', { min: n })} />
          {!r.pomo.on && <AlarmRow label="実施中" a={r.alarm.cur} onMode={(m) => v.setRunAlarm('cur', { mode: m })} onAt={(t) => v.setRunAlarm('cur', { at: t })} onMin={(n) => v.setRunAlarm('cur', { min: n })} />}
          {/* ラップ: リスト全部を新しいものを上に（休憩3・作業2・休憩2…） */}
          {allLaps.length > 1 && (
            <div style={{ padding: '6px 4px 0' }}>
              {allLaps.map((L, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '9px 0', borderBottom: '1px solid #e4e1d8' }}>
                  <span style={{ flex: '0 1 auto', minWidth: 0, fontSize: 12.5, fontWeight: 800, color: L.on ? INK : SUB, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{L.name}{L.no}</span>
                  <span style={{ flex: '0 0 auto', fontSize: 11, fontWeight: 700, color: MUTED, ...mono }}>{hm(L.a)}〜</span>
                  <span style={{ flex: 1 }} />
                  {L.reps > 0 && <span style={{ flex: '0 0 auto', fontSize: 13, fontWeight: 800, color: SUB, ...mono }}>{L.reps}回</span>}
                  <span style={{ flex: '0 0 auto', fontSize: 15, fontWeight: 800, color: L.open && r.running ? '#7a9a00' : INK, ...mono }}>{mmss(L.ms)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {/* りれき（月カレンダー）: カードの形で上に重ねる */}
      {hist && (
        <div onClick={() => setHist(false)} style={{ position: 'absolute', inset: 0, zIndex: 12, background: 'rgba(27,27,24,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', height: 270, background: '#fff', borderRadius: 18, overflow: 'hidden', boxShadow: '0 12px 32px rgba(27,27,24,.25)' }}>
            <History it={c} cat={{ color: c.color }} onClose={() => setHist(false)} closeX />
          </div>
        </div>
      )}
      {/* リスト（下から開く・閉じる） */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 6, height: drag != null ? drag : !listOpen ? SHEET_CLOSED : full ? `calc(100% - ${sheetTop()}px)` : '40%' /* 開いたとき: Figma「タスク実行/START」と同じくらい（画面の約4割） */, transition: drag != null ? 'none' : 'height .25s ease', display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: '22px 22px 0 0', boxShadow: '0 -2px 14px rgba(27,27,24,.1)' }}>
        <div onClick={() => { if (dg.current && dg.current.moved) { dg.current = null; return; } dg.current = null; if (listOpen) { setListOpen(false); setFull(false); } else setListOpen(true); }} {...sheetDrag} style={{ flex: '0 0 auto', cursor: 'pointer', padding: '8px 14px 8px', touchAction: 'none' }}>
          <div style={{ width: 120, height: 4, borderRadius: 2, background: '#e4e1d8', margin: '0 auto 8px' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {/* タブ: 左＝リスト・右＝タスク。押すと開いてそのタブに */}
            <div style={{ display: 'flex', background: '#efece3', borderRadius: 999, padding: 3, flex: '0 0 auto' }}>
              {[['list', 'リスト', r.rows.length], ['task', 'タスク', (v.runTasks || []).filter(t => !t.done).length]].map(([k, n, cnt]) => {
                const on = tab === k;
                return (
                  <button key={k} onClick={(e) => { e.stopPropagation(); setTab(k); setListOpen(true); }} style={{ border: 'none', borderRadius: 999, background: on ? INK : 'transparent', color: on ? '#fff' : SUB, padding: '5px 14px', fontSize: 14, fontWeight: 900, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'baseline', gap: 5 }}>
                    {n}<span style={{ ...mono, fontSize: 10.5, fontWeight: 700, opacity: 0.7 }}>{cnt}</span>
                  </button>
                );
              })}
            </div>
            {tab === 'list' && r.name && <span style={{ flex: '0 1 auto', minWidth: 0, fontSize: 13, fontWeight: 800, color: SUB, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>}
            <span style={{ flex: 1 }} />
            {listOpen && tab === 'list' && <button onClick={(e) => { e.stopPropagation(); setEdit(!edit); }} style={{ border: 'none', borderRadius: 999, background: edit ? LIME : INK, color: edit ? LIME_INK : '#fff', fontSize: 12.5, fontWeight: 800, padding: '6px 16px', cursor: 'pointer', fontFamily: 'inherit' }}>{edit ? '完了' : '編集'}</button>}
            <span style={ms(24, SUB)}>{listOpen ? 'expand_more' : 'expand_less'}</span>
          </div>
        </div>
        {listOpen && tab === 'list' && (() => {
          const nm = nameDraft == null ? (r.name || '') : nameDraft, dirty = nm !== (r.name || '');
          const ok = () => { v.runRename(nm); setNameDraft(null); };
          return (
            // リストの名前（入力して「決定」で変える）
            <div style={{ display: 'flex', gap: 6, padding: '0 12px 8px' }}>
              <input value={nm} onChange={(e) => setNameDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && dirty) ok(); }} placeholder="リストの名前" style={{ flex: 1, minWidth: 0, height: 34, border: 'none', borderRadius: 9, background: '#f3f0e8', padding: '0 10px', fontSize: 14, fontWeight: 800, color: INK, fontFamily: 'inherit', outline: 'none' }} />
              <button onClick={dirty ? ok : undefined} style={{ height: 34, border: 'none', borderRadius: 9, background: dirty ? INK : '#f3f0e8', color: dirty ? '#fff' : '#a5a39a', fontSize: 12.5, fontWeight: 800, padding: '0 12px', cursor: dirty ? 'pointer' : 'default', fontFamily: 'inherit' }}>決定</button>
            </div>
          );
        })()}
        {listOpen && tab === 'task' && (
          <div className="nos" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 12px 12px' }}>
            {!(v.runTasks || []).length && <div style={{ textAlign: 'center', fontSize: 12.5, color: '#a5a39a', padding: '24px 0' }}>今日のタスクはありません</div>}
            {(v.runTasks || []).map(t => (
              <div key={t.srcId} onClick={t.onToggle} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 44, background: '#f3f0e8', borderRadius: 10, padding: '0 10px', marginBottom: 6, cursor: t.onToggle ? 'pointer' : 'default', userSelect: 'none' }}>
                <span style={{ width: 22, height: 22, borderRadius: '50%', boxSizing: 'border-box', border: t.done ? 'none' : '2px solid #bab5a7', background: t.done ? LIME : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', ...ms(14, LIME_INK, true) }}>{t.done ? 'check' : ''}</span>
                {t.glyph && <span style={{ flex: '0 0 auto', display: 'inline-flex' }}><Emo e={t.glyph} size={22} /></span>}
                <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 800, color: t.done ? MUTED : INK, textDecoration: t.done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                <span style={{ ...mono, fontSize: 10.5, fontWeight: 700, color: MUTED, flex: '0 0 auto' }}>{t.minText}</span>
              </div>
            ))}
            <button onClick={v.onAddRunTask} aria-label="タスクを追加" style={{ width: '100%', height: 40, border: '1.5px dashed #c9c7bf', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><span style={ms(24, SUB)}>add</span></button>
          </div>
        )}
        {listOpen && tab === 'list' && (
          <div className="nos" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 12px 12px' }}>
            {r.rows.map((x0, i) => { const x = { ...x0, ms: msOf(x0.segs, now) }; return (
              <div key={x.uid} style={{ display: 'flex', alignItems: 'center', gap: 2, height: 44, background: x.on ? '#fff' : '#f3f0e8', borderRadius: 10, padding: '0 4px 0 6px', marginBottom: 6, boxShadow: x.on ? 'inset 0 0 0 2px ' + INK : 'none', opacity: x.off && !x.on ? 0.4 : 1 }}>
                <div onClick={x.onTap} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, height: '100%', cursor: 'pointer' }}>
                  <span style={{ flex: '0 0 auto' }}><Emo e={x.glyph} size={28} /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</div>
                    {x.ms > 0 && <div style={{ fontSize: 9.5, fontWeight: 700, color: x.on && r.running ? '#7a9a00' : MUTED, ...mono }}>{(x.on && r.running ? '実行中 ' : '') + mmss(x.ms)}</div>}
                  </div>
                  <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, whiteSpace: 'nowrap', flex: '0 0 auto' }}>
                    <span><span style={lab}>体</span><span style={num}>{sg(x.body)}</span></span>
                    <span><span style={lab}>心</span><span style={num}>{sg(x.mind)}</span></span>
                    <span style={{ fontSize: 9, color: MUTED, fontWeight: 700 }}>/{x.minText}</span>
                  </span>
                </div>
                {/* 並べ替えの矢印と×は「編集」を押したときだけ */}
                {edit && <button onClick={x.onUp} aria-label="上へ" style={arrowBtn(i > 0)}><span style={ms(20, INK)}>arrow_upward</span></button>}
                {edit && <button onClick={x.onDown} aria-label="下へ" style={arrowBtn(i < r.rows.length - 1)}><span style={ms(20, INK)}>arrow_downward</span></button>}
                {edit && <button onClick={x.onCopy} aria-label="同じ行動をコピー" style={arrowBtn(true)}><span style={ms(18, INK)}>content_copy</span></button>}
                {edit && <button onClick={x.onRemove} aria-label="リストから外す" style={arrowBtn(!x.on && r.rows.length > 1)}><span style={ms(19, '#b4645a')}>delete</span></button>}
              </div>
            ); })}
            <button onClick={v.goRunAdd} aria-label="行動を追加" style={{ width: '100%', height: 40, border: '1.5px dashed #c9c7bf', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><span style={ms(24, SUB)}>add</span></button>
          </div>
        )}
      </div>
      {v.taskEditOpen && <TaskEditPopup v={v} />}
    </div>
  );
}

/* シャカの時計の下: 実行中の行動・何時から・いま何分。押すと実行中の画面へ（アプリ版 RunNowRow と同じ） */
export function RunNowRow({ v }) {
  const r = v.run;
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!r || !r.cur.startAt) return null;
  const m = Math.floor(msOf(r.cur.segs, Date.now()) / 60000), h = Math.floor(m / 60);
  const el = m < 60 ? m + '分' : h + '時間' + (m % 60 ? (m % 60) + '分' : '');
  return (
    <button onClick={v.goRun} aria-label="実行中の画面へ" style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 7, maxWidth: '100%', padding: '9px 14px', margin: '-8px 0 -5px', border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, color: INK, textShadow: '0 0 6px rgba(247,244,236,.95), 0 0 2px rgba(247,244,236,.95)', WebkitTapHighlightColor: 'transparent' }}>
      <span style={{ flex: '0 0 auto', display: 'flex' }}><Emo e={r.cur.glyph} size={18} /></span>
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.cur.name}</span>
      <span style={{ ...mono, fontSize: 10, fontWeight: 400, color: MUTED, flex: '0 0 auto' }}>{hm(r.cur.startAt)}から</span>
      <span style={{ fontWeight: 900, flex: '0 0 auto' }}>{el}{r.running ? '' : '・停止中'}</span>
      <span style={{ ...ms(16, MUTED), flex: '0 0 auto', marginLeft: -4 }}>chevron_right</span>
    </button>
  );
}

/* ホーム・行動選択画面の下に出す「実施中」のバー（実行画面のリストの行と同じ形）。押すと実行画面へ、右の⏸/▶で止める・再開 */
export function MiniRun({ v }) {
  const r = v.run;
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!r) return null;
  const now = Date.now(), c = curOf(r, now), bar = barOf(r, c, now), ratio = bar.ratio, over = bar.over;
  return (
    <div onClick={v.goRun} style={{ position: 'relative', flex: '0 0 auto', height: 60, margin: '0 8px 6px', background: '#fff', borderRadius: 12, overflow: 'hidden', display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 10px', cursor: 'pointer', boxShadow: '0 4px 14px rgba(27,27,24,.14)', WebkitTapHighlightColor: 'transparent', zIndex: 3 }}>
      <span style={{ position: 'absolute', left: 0, top: 0, width: 47, height: 47, background: c.color, clipPath: 'polygon(0 0, 100% 0, 0 100%)' }} />
      <span style={{ position: 'relative', flex: '0 0 auto' }}><Emo e={c.glyph} size={36} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
        <div style={{ fontSize: 10, fontWeight: 700, color: over ? PINK : MUTED, ...mono }}>{mmss(c.ms)}{bar.none ? '' : ' / ' + mmss(bar.total)}{over ? '  延長 +' + mmss(bar.extra) : ''}</div>
      </div>
      <button onClick={(e) => { e.stopPropagation(); v.runToggle(); }} aria-label={r.running ? '一時停止' : '再開'} style={{ width: 44, height: 44, border: 'none', borderRadius: 12, background: r.running ? '#efece3' : LIME, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, flex: '0 0 auto' }}>
        <span style={ms(30, r.running ? INK : LIME_INK, true)}>{r.running ? 'pause' : 'play_arrow'}</span>
      </button>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, background: '#e4e1d8', display: 'flex' }}>
        <div style={{ height: '100%', width: (over ? bar.plan : ratio) * 100 + '%', background: INK }} />
        {over && <div style={{ height: '100%', flex: 1, background: PINK }} />}
      </div>
    </div>
  );
}

/* やるきーぬの大きな表示。PC（机）は実行中の列の中に、ほかは画面全体に重ねる。×・Esc・背景を押すと閉じる */
function RunDogFull({ c, anchor, desk, onClose }) {
  const host = (desk && anchor && anchor.closest('.desk-col')) || document.body;
  const box = React.useRef(null);
  const [sz, setSz] = React.useState(null);
  React.useLayoutEffect(() => {
    const el = box.current; if (!el) return undefined;
    const upd = () => { const r = el.getBoundingClientRect(); setSz({ w: r.width, h: r.height }); };
    upd();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(upd) : null;
    if (ro) ro.observe(el);
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('keydown', key); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const h = sz ? Math.round(Math.min(sz.h * 0.85, sz.w * 1.45)) : 0;
  return createPortal(
    <div ref={box} className={'run-dog-full' + (host === document.body ? ' page' : '')} onClick={onClose}>
      {h > 0 && <div onClick={e => e.stopPropagation()}><RunDog c={c} height={h} /></div>}
      <button onClick={onClose} aria-label="閉じる" className="run-dog-full-x"><span style={ms(24, INK)}>close_fullscreen</span></button>
    </div>, host);
}

/* いまの行動の大きな表示: 左＝絵文字／右＝やるきーぬがその行動をしている。左右スワイプ（下の点を押しても）で切りかえ、端末に覚える */
const RUN_VIEW_KEY = 'kame_run_view';
const RUN_DOG_H = 220; // 実行中のやるきーぬの高さ（2026-11-21 150→220）
const RUN_COVER_H = 60; // サブディスプレイのとき（small）
function RunPager({ c, v, small }) {
  const H = small ? RUN_COVER_H : RUN_DOG_H;
  const ref = React.useRef(null);
  // PC（机）: やるきーぬのページを見ると、シャカの犬が左へ出ていき、少しあとでここに右から歩いて入ってくる。
  // walk＝'wait'（まだいない）→'in'（入ってくる）→'here'
  const desk = Ikoi.isDesk();
  const [walk, setWalk] = React.useState('wait');
  const [page, setPage] = React.useState(() => { try { return localStorage.getItem(RUN_VIEW_KEY) === 'dog' ? 1 : 0; } catch (e) { return 0; } });
  const [seen, setSeen] = React.useState(page === 1); // やるきーぬ（3D）は一度見るまで読み込まない
  React.useLayoutEffect(() => { const el = ref.current; if (el) el.scrollLeft = page * el.clientWidth; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const el = ref.current; if (!el) return;
    if (el.scrollLeft > 4) setSeen(true);
    const p = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (p !== page) { setPage(p); try { localStorage.setItem(RUN_VIEW_KEY, p ? 'dog' : 'emoji'); } catch (e) { /* ignore */ } }
  };
  const go = (p) => { const el = ref.current; if (el) el.scrollTo({ left: p * el.clientWidth, behavior: 'smooth' }); setSeen(true); };
  const showDog = page === 1;
  React.useEffect(() => {
    if (!desk) return undefined;
    if (v && v.setRunDogShown) v.setRunDogShown(showDog);
    if (!showDog) { setWalk('wait'); return undefined; }
    setWalk('wait');
    const t1 = setTimeout(() => setWalk('in'), 1100), t2 = setTimeout(() => setWalk('here'), 1100 + 1700);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [showDog, desk]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => { if (v && v.setRunDogShown) v.setRunDogShown(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // やるきーぬを大きく表示（スマホ＝画面いっぱい・PC＝実行中の画面いっぱい）
  const [full, setFull] = React.useState(false);
  React.useEffect(() => { if (!showDog) setFull(false); }, [showDog]);
  const dogStyle = !desk ? null : { transform: walk === 'wait' ? 'translateX(110%)' : 'translateX(0)', transition: walk === 'in' ? 'transform 1.7s linear' : 'none' };
  return (
    <div style={{ padding: small ? 0 : '6px 0 0' }}>
      <div ref={ref} onScroll={onScroll} className="run-pager">
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: H }}><Emo e={c.glyph} size={small ? 54 : 150} /></div>
        <div style={{ position: 'relative', height: H, boxSizing: 'border-box', overflow: 'hidden' }}>
          {seen && !full && <div style={dogStyle}><RunDog c={c} height={H} walkIn={desk && walk !== 'here'} /></div>}
          {showDog && !full && !small && <button onClick={() => setFull(true)} aria-label="大きく表示" className="run-dog-full-btn"><span style={ms(20, SUB)}>open_in_full</span></button>}
        </div>
      </div>
      {full && <RunDogFull c={c} anchor={ref.current} desk={desk} onClose={() => setFull(false)} />}
      <div style={{ display: small ? 'none' : 'flex', justifyContent: 'center', gap: 6, marginTop: 4 }}>
        {[0, 1].map(i => <button key={i} onClick={() => go(i)} aria-label={i ? 'やるきーぬ' : '絵文字'} style={{ width: 7, height: 7, borderRadius: '50%', border: 'none', padding: 0, cursor: 'pointer', background: page === i ? INK : '#d8d5cb' }} />)}
      </div>
    </div>
  );
}
