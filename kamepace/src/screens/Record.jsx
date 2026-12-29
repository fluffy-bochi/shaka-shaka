import React from 'react';

/* 時刻入力は 0〜23時しか出せないので、24時以降（就寝前の0時過ぎ＝前日の 25:30 など）は 24 を引いて見せ、
   もとが24時以降で 0〜11時を選んだら 24 を足して戻す */
const hmIn = (hm) => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return String((h || 0) % 24).padStart(2, '0') + ':' + String(m || 0).padStart(2, '0'); };
const hmOut = (val, prev) => { const ph = prev ? Number(prev.split(':')[0]) || 0 : 0; const [h, m] = val.split(':').map(Number); return ph >= 24 && h < 12 ? String(h + 24).padStart(2, '0') + ':' + String(m).padStart(2, '0') : val; };
import SlotPill from './SlotPill';
import EmojiPicker from './EmojiPicker';
import Emo from '../fluent';
import Pick, { HmInput } from './Pick';
import { BuffDetail, buffSummary } from './Wake';

const mono = { fontFamily: "'Space Mono',monospace" };
const msIcon = (size, color, fill = true) => ({ fontFamily: 'Material Symbols Rounded', ...(fill ? { fontVariationSettings: "'FILL' 1" } : {}), fontSize: size, color });

/* 分の表示をタップするとキーボード入力に切り替わる（Enter/フォーカスアウトで確定） */
function MinEdit({ text, raw, onSet, style }) {
  const [editing, setEditing] = React.useState(false);
  const [val, setVal] = React.useState('');
  if (!onSet) return <span style={style}>{text}</span>;
  if (!editing) {
    return (
      <button onClick={() => { setVal(String(raw)); setEditing(true); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, ...style }}>{text}</button>
    );
  }
  const commit = () => { setEditing(false); onSet(val); };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
      <input
        type="number" inputMode="numeric" min="1" autoFocus value={val}
        onChange={(e) => setVal(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
        style={{ ...mono, fontSize: 14, fontWeight: 700, width: 58, textAlign: 'center', border: '1.5px solid #1b1b18', borderRadius: 8, outline: 'none', padding: '3px 2px', background: '#fff', color: '#1b1b18' }}
      />
      <span style={{ fontSize: 11, color: '#8a8a82' }}>分</span>
    </span>
  );
}
/* 時刻の±1時間ステッパー（分は type=time で1分刻み、時間はこのボタンで） */
function HourStep({ dir, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={dir > 0 ? '1時間すすめる' : '1時間もどす'}
      style={{ ...mono, flex: '0 0 auto', width: 24, height: 26, borderRadius: 7, border: '1.5px solid #e4e1d8', background: '#faf9f4', color: '#55554e', fontSize: 14, fontWeight: 700, lineHeight: 1, cursor: 'pointer', padding: 0 }}>
      {dir > 0 ? '＋' : '−'}
    </button>
  );
}

export default function Record({ v }) {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#fff' }}>
      {v.showCats && <Pick v={v} />}
      {v.searchInputOpen && <SearchInput v={v} />}
      {v.searchResultsOpen && <SearchResults v={v} />}
      {v.searchMoreOpen && <SearchMore v={v} />}
      {v.searchConfirmOpen && <Confirm v={v} />}
      {v.showCart && !v.searchConfirmOpen && !v.showCats && <CartBar v={v} />}
      {v.degreeOpen && <DegreePopup v={v} />}
      {v.catAddOpen && <CatAddPopup v={v} />}
      {v.actAddOpen && <ActAddPopup v={v} />}
      {v.newActOpen && <NewActPopup v={v} />}
      {v.moodOpen && <MoodPopup v={v} />}
      {v.intensityOpen && <IntensityPopup v={v} />}
      {v.planDetailOpen && <PlanDetailPopup v={v} />}
      {v.planAddOpen && <PlanAddPopup v={v} />}
    </div>
  );
}

/* ---- 検索: 複数キーワード入力 ---- */
function SearchInput({ v }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '6px 22px 10px' }}>
        <button onClick={v.closeSearch} style={{ background: 'none', border: 'none', fontSize: 19, color: '#8a8a82', cursor: 'pointer' }}>‹</button>
        <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>記録</div>
        <SlotPill v={v} />
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11, margin: '0 16px', background: '#f0f6d8', borderRadius: 14, padding: '12px 14px' }}>
        <span style={{ ...msIcon(20, '#7a9a00', false), flex: '0 0 auto' }}>manage_search</span>
        <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.5, color: '#4a5a00' }}>
          一度に10件までまとめて検索できます
          <div style={{ fontSize: 11, fontWeight: 400, color: '#7a8a3a', marginTop: 2 }}>やったことを思い出しながら書き出してOK</div>
        </div>
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 8px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {v.keywordRows.map(k => (
          <div key={k.i} style={{ display: 'flex', alignItems: 'center', gap: 9, background: '#efece3', borderRadius: 12, padding: '2px 12px', flex: '0 0 auto' }}>
            <span style={{ ...msIcon(19, '#8a8a82', false), flex: '0 0 auto' }}>search</span>
            <input value={k.val} onChange={k.onInput} placeholder={k.placeholder} style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, color: '#1b1b18', padding: '11px 0' }} />
            {k.hasVal && <button onClick={k.onClear} style={{ width: 26, height: 26, borderRadius: '50%', border: 'none', background: '#c9c7bf', color: '#fff', fontSize: 13, cursor: 'pointer', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>}
          </div>
        ))}
      </div>
      <div style={{ flex: '0 0 auto', padding: '8px 16px 22px' }}>
        <button onClick={v.runSearch} style={{ width: '100%', border: 'none', borderRadius: 14, background: v.searchBtnBg, color: v.searchBtnColor, fontWeight: 700, fontSize: 16, padding: 16, cursor: 'pointer' }}>検索</button>
      </div>
    </div>
  );
}

/* ---- 検索: 類似結果 ---- */
function SearchResults({ v }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '6px 22px 8px' }}>
        <button onClick={v.openSearch} style={{ background: 'none', border: 'none', fontSize: 19, color: '#8a8a82', cursor: 'pointer' }}>‹</button>
        <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>近いものをえらぶ</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '0 16px 4px', background: '#e9f0ff', borderRadius: 12, padding: '10px 13px' }}>
        <span style={{ ...msIcon(18, '#6f8fbf', false), flex: '0 0 auto' }}>help</span>
        <div style={{ flex: 1, fontSize: 12, fontWeight: 700, color: '#3a5a8f' }}>見つからない時は「もっと見る」から</div>
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '6px 0 8px' }}>
        {v.searchGroups.map(g => (
          <div key={g.i} style={{ marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px 8px' }}>
              <span style={{ fontSize: 14, fontWeight: 900, flex: 1 }}>{g.kw}</span>
              <span style={{ ...mono, fontSize: 12, color: '#8a8a82' }}>{g.countText}</span>
            </div>
            {g.items.map((it, ii) => (
              <div key={ii} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 16px 8px', background: '#fff', borderRadius: 14, padding: '12px 14px', boxShadow: '0 1px 3px rgba(27,27,24,.06)' }}>
                <span style={{ fontSize: 19, flex: '0 0 auto' }}>{it.glyph}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.4 }}>{it.name}</div>
                  <div style={{ ...mono, fontSize: 11, color: '#f5994e', marginTop: 2 }}>目安 {it.fatText}/h</div>
                </div>
                <button onClick={it.onAdd} style={{ width: 34, height: 34, borderRadius: '50%', border: 'none', background: '#c4f000', color: '#2f3a00', fontSize: 19, fontWeight: 700, cursor: 'pointer', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>＋</button>
              </div>
            ))}
            {g.noHit && (
              <div style={{ margin: '0 16px 8px', background: '#fff', borderRadius: 14, padding: 14, boxShadow: '0 1px 3px rgba(27,27,24,.06)' }}>
                <div style={{ fontSize: 12.5, color: '#8a8a82', lineHeight: 1.5 }}>「{g.kw}」に近い候補が見つかりませんでした。どちらで記録する？</div>
                <button onClick={g.onAddNew} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, marginTop: 10, border: '1.5px solid #1b1b18', borderRadius: 12, padding: '11px 13px', background: '#fff', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ ...msIcon(21, '#7a9a00', false), flex: '0 0 auto' }}>add_circle</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700 }}>「{g.kw}」を新しく登録</span>
                    <span style={{ display: 'block', fontSize: 11, color: '#9d9b91', marginTop: 1 }}>次回から候補に出ます</span>
                  </span>
                </button>
                <button onClick={g.onAddRough} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, marginTop: 8, border: '1.5px solid #e4e1d8', borderRadius: 12, padding: '11px 13px', background: '#fff', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ ...msIcon(21, '#8a8a82', false), flex: '0 0 auto' }}>bolt</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700 }}>だいたいで登録</span>
                    <span style={{ display: 'block', fontSize: 11, color: '#9d9b91', marginTop: 1 }}>きまった目安の疲労で記録（あとで調整）</span>
                  </span>
                </button>
              </div>
            )}
            {g.hasMore && (
              <button onClick={g.onMore} style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6, padding: '0 22px 10px', border: 'none', background: 'none', fontSize: 13, fontWeight: 700, color: '#7a9a00', cursor: 'pointer' }}>もっと見る ›</button>
            )}
            <div style={{ height: 1, background: '#efece3', margin: '0 16px 8px' }} />
          </div>
        ))}
      </div>
      <div style={{ flex: '0 0 auto', padding: '8px 16px 22px' }}>
        <button onClick={v.goSearchConfirm} style={{ width: '100%', border: 'none', borderRadius: 14, background: '#1b1b18', color: '#fff', fontWeight: 700, fontSize: 15, padding: 15, cursor: 'pointer' }}>えらび終えた · 登録を確認 ›</button>
      </div>
    </div>
  );
}

/* ---- 検索: もっと見る ---- */
function SearchMore({ v }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '6px 20px 8px' }}>
        <button onClick={v.closeMore} style={{ background: 'none', border: 'none', fontSize: 19, color: '#8a8a82', cursor: 'pointer' }}>‹</button>
        <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{v.moreData.kw}</div>
        <span style={{ ...mono, fontSize: 12, color: '#8a8a82' }}>{v.moreData.countText}</span>
      </div>
      <div className="nos" style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '2px 16px 8px', flex: '0 0 auto' }}>
        {v.moreFilters.map((f, fi) => (
          <button key={fi} onClick={f.onPick} style={{ flex: '0 0 auto', border: `1.5px solid ${f.border}`, background: f.bg, color: f.color, borderRadius: 999, padding: '8px 16px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{f.text}</button>
        ))}
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '4px 0 8px' }}>
        {v.moreData.items.map((it, ii) => (
          <div key={ii} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 16px 8px', background: '#fff', borderRadius: 14, padding: '12px 14px', boxShadow: '0 1px 3px rgba(27,27,24,.06)' }}>
            <span style={{ fontSize: 19, flex: '0 0 auto' }}>{it.glyph}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.4 }}>{it.name}</div>
              <div style={{ ...mono, fontSize: 11, color: '#f5994e', marginTop: 2 }}>目安 {it.fatText}/h</div>
            </div>
            <button onClick={it.onAdd} style={{ width: 34, height: 34, borderRadius: '50%', border: 'none', background: '#c4f000', color: '#2f3a00', fontSize: 19, fontWeight: 700, cursor: 'pointer', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>＋</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---- 登録を確認（統一確認UI）＋時間の割り振り ---- */
function Confirm({ v }) {
  // Figma「記録」: タイトル（アイコン＋名前）・コメント・合計と配分バー・行動ごとの行（すき嫌い・時刻/時間・時間）
  const seg = (opts, cur, onPick) => (
    <div style={{ display: 'inline-flex', border: '1px solid #1b1b18', borderRadius: 14, background: '#fcfaf3', padding: 1, flex: '0 0 auto' }}>
      {opts.map(([k, t]) => (
        <button key={k} onClick={() => onPick(k)} style={{ border: 'none', borderRadius: 12, padding: '3px 9px', fontSize: 11, fontWeight: cur === k ? 800 : 600, cursor: 'pointer', background: cur === k ? '#55554e' : 'transparent', color: cur === k ? '#fff' : '#1b1b18', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>{t}</button>
      ))}
    </div>
  );
  const line = { border: 'none', borderBottom: '1px solid #5a5a5a', background: 'transparent', outline: 'none', fontFamily: 'inherit', color: '#1b1b18', padding: '6px 4px', boxSizing: 'border-box' };
  const timeIn = { ...mono, fontSize: 14, fontWeight: 700, border: '1.5px solid #e4e1d8', borderRadius: 8, padding: '6px 6px', width: 84, boxSizing: 'border-box', textAlign: 'center', color: '#1b1b18', background: '#fcfaf3' };
  const sm = { width: 28, height: 26, borderRadius: 8, border: '1.5px solid #e4e1d8', background: '#fcfaf3', ...mono, fontSize: 11, fontWeight: 700, color: '#55554e', cursor: 'pointer', padding: 0 };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#f7f4ec' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 16px 4px' }}>
        <button onClick={v.backFromConfirm} aria-label="もどる" style={{ background: 'none', border: 'none', fontSize: 26, lineHeight: 1, color: '#1b1b18', cursor: 'pointer', padding: '0 2px' }}>‹</button>
        <div style={{ fontSize: 15.5, fontWeight: 700, flex: 1 }}>{v.confirmTitle}</div>
        <SlotPill v={v} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 20px 0' }}>
        <button onClick={v.commitSearch} style={{ border: 'none', borderRadius: 8, background: '#1b1b18', color: '#fff', fontSize: 15, fontWeight: 700, padding: '7px 16px', cursor: 'pointer', fontFamily: 'inherit' }}>{v.commitShort}</button>
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '6px 40px 24px 44px' }}>
        {/* タイトル: いちばん多かった行動のアイコン＋名前（タップで変更） */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ flex: '0 0 auto' }}><Emo e={v.recGlyph} size={44} /></span>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', borderBottom: '1px solid #5a5a5a' }}>
            <input value={v.recTitle} onChange={(e) => v.setRecTitle(e.target.value)} placeholder={v.recTitleAuto} style={{ ...line, borderBottom: 'none', flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700 }} />
            <span style={{ ...msIcon(20, '#1b1b18', true), flex: '0 0 auto' }}>edit</span>
          </div>
        </div>
        <textarea value={v.recNote} onChange={(e) => v.setRecNote(e.target.value)} placeholder="コメント……" rows={2}
          style={{ ...line, display: 'block', width: '100%', marginTop: 14, borderBottom: '1px solid #1b1b18', resize: 'none', fontSize: 13.5, lineHeight: 1.5 }} />
        {/* 合計（時間・疲労）と配分バー */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 26, fontSize: 13, color: '#3d3d3d' }}>
          <span>合計</span>
          {v.isDurationMode && !v.hasOverallTime ? (
            <>
              <span style={{ marginLeft: 4 }}><HmInput value={v.searchTotalMinRaw} onChange={(n) => n > 0 && v.setTotalMin(n)} size={14} /></span>
            </>
          ) : <span style={{ ...mono, fontWeight: 700, marginLeft: 4 }}>{v.searchTotalText}</span>}
          <span style={{ flex: 1 }} />
          <span style={{ ...mono, fontWeight: 700, color: '#1b1b18' }}>{v.searchTotalFatText}</span>
        </div>
        {v.isDurationMode ? (
          <div style={{ position: 'relative', height: 14, marginTop: 8, touchAction: 'none' }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 4, height: 6, display: 'flex', borderRadius: 5, overflow: 'hidden', background: '#d9d9d9' }}>
              {v.allocSegs.map((s, si) => <div key={si} style={{ width: s.widthPct, background: s.color }} />)}
            </div>
            {v.allocHandles.map((h, hi) => (
              <div key={hi} onPointerDown={h.onDrag} onPointerMove={h.onDrag} style={{ position: 'absolute', top: -8, bottom: -8, left: h.leftPct, width: 26, marginLeft: -13, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'ew-resize' }}>
                <span style={{ width: 6, height: 18, borderRadius: 4, background: '#fcfaf3', border: '2px solid #1b1b18' }} />
              </div>
            ))}
          </div>
        ) : <div style={{ height: 6, marginTop: 8, borderRadius: 5, background: '#d9d9d9' }} />}
        {/* 時刻モード: 日付・予定の全体の時間 */}
        {v.isTimeMode && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12, color: '#55554e' }}>
            <span>日付</span>
            <input type="date" value={v.recordDate} onChange={(e) => e.target.value && v.onRecordDate(e.target.value)} style={{ ...timeIn, width: 'auto', padding: '4px 8px' }} />
          </div>
        )}
        {/* 所要時間モード: 全体の時間（はじめは 記録した時刻＝終わり。変えるとその中で配分） */}
        {v.isDurationMode && !v.hasOverallTime && v.durFromHm && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap', marginTop: 10 }}>
            <span style={{ fontSize: 12, color: '#55554e', marginRight: 4 }}>全体</span>
            <input type="time" value={hmIn(v.durFromHm)} onChange={(e) => e.target.value && v.onDurFrom(hmOut(e.target.value, v.durFromHm))} aria-label="全体の始まり" style={timeIn} />
            <span style={{ color: '#8a8a82', fontSize: 12, margin: '0 4px' }}>→</span>
            <input type="time" value={hmIn(v.durToHm)} onChange={(e) => e.target.value && v.onDurTo(hmOut(e.target.value, v.durToHm))} aria-label="全体の終わり" style={timeIn} />
            {v.durRangeSet && <button onClick={v.onDurReset} style={{ marginLeft: 6, border: 'none', background: 'none', padding: '2px 4px', fontSize: 11.5, fontWeight: 700, color: '#8a8a82', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>もとにもどす</button>}
          </div>
        )}
        {v.hasOverallTime && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap', marginTop: 10 }}>
            <span style={{ fontSize: 12, color: '#55554e', marginRight: 4 }}>全体</span>
            <input type="time" value={hmIn(v.overallFromHm)} onChange={(e) => e.target.value && v.onOverallFrom(hmOut(e.target.value, v.overallFromHm))} style={timeIn} />
            <span style={{ color: '#8a8a82', fontSize: 12, margin: '0 4px' }}>→</span>
            <input type="time" value={hmIn(v.overallToHm)} onChange={(e) => e.target.value && v.onOverallTo(hmOut(e.target.value, v.overallToHm))} style={timeIn} />
          </div>
        )}
        {/* 行動ごと */}
        <div style={{ marginTop: 18, borderTop: '1px solid #1b1b18' }}>
          {v.searchCartRows.map((r, idx) => {
            const a = v.allocSegs[idx] || {};
            return (
              <div key={r.id} style={{ position: 'relative', borderBottom: '1px solid #1b1b18', padding: '6px 0 10px' }}>
                <span style={{ position: 'absolute', left: -18, top: -1, width: 33, height: 33, background: a.color || '#d8d5cb', clipPath: 'polygon(0 0, 100% 0, 0 100%)' }} />
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ display: 'inline-flex', marginLeft: 3 }}><Emo e={r.glyph} size={20} /></span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
                  {r.req && <span style={{ fontSize: 11, fontWeight: 900 }}>必</span>}
                  {r.fav && <span style={msIcon(13, '#1b1b18', true)}>favorite</span>}
                  <span style={{ ...mono, fontSize: 11.5, fontWeight: 700, minWidth: 28, textAlign: 'right' }}>{r.fatText}</span>
                  <button onClick={r.onRemove} aria-label="外す" style={{ width: 22, height: 22, border: 'none', background: 'none', fontSize: 14, color: '#b4b2a8', cursor: 'pointer', padding: 0, flex: '0 0 auto' }}>✕</button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, paddingLeft: 26 }}>
                  {seg([['dislike', 'きつい'], ['normal', 'ふつう'], ['like', 'らく']], r.pref, r.onPref)}
                  {seg([['time', '時刻'], ['dur', '時間']], v.isTimeMode ? 'time' : 'dur', (k) => (k === 'time' ? v.setTimeMode() : v.setDurationMode()))}
                  {r.hasIntensity && <button onClick={r.onIntensity} style={{ border: '1px solid #1b1b18', background: '#fcfaf3', borderRadius: 14, padding: '3px 9px', fontSize: 11, fontWeight: 700, color: '#1b1b18', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>{r.intensityText}</button>}
                  {!a.timeMode && a.minText && <span style={{ marginLeft: 'auto' }}><HmInput value={a.rawMin} onChange={(n) => n > 0 && a.onSetMin(n)} size={13} /></span>}
                </div>
                {r.repsOn && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, paddingLeft: 26 }}>
                    <span style={{ fontSize: 12, color: '#55554e', marginRight: 2 }}>回数</span>
                    <button onClick={() => r.onReps(r.reps - 1)} aria-label="1回へらす" style={sm}>−</button>
                    <input value={r.reps} onChange={(e) => r.onReps(e.target.value.replace(/\D/g, ''))} onFocus={(e) => e.target.select()} inputMode="numeric" pattern="[0-9]*" aria-label="回数" style={{ ...timeIn, width: 64 }} />
                    <button onClick={() => r.onReps(r.reps + 1)} aria-label="1回ふやす" style={sm}>＋</button>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>回</span>
                    {r.sets && <span style={{ ...mono, fontSize: 11, color: '#8a8a82', marginLeft: 4 }}>{r.sets.join('・')}</span>}
                  </div>
                )}
                {a.timeMode && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, paddingLeft: 26 }}>
                    {a.ranges.map((rg, ri) => (
                      <div key={ri} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                        <input type="time" value={hmIn(rg.fromHm)} onChange={(e) => e.target.value && rg.onSetFrom(hmOut(e.target.value, rg.fromHm))} style={timeIn} />
                        <span style={{ color: '#8a8a82', fontSize: 12, margin: '0 4px' }}>→</span>
                        <input type="time" value={hmIn(rg.toHm)} onChange={(e) => e.target.value && rg.onSetTo(hmOut(e.target.value, rg.toHm))} style={timeIn} />
                        {a.canRemoveRange && <button onClick={rg.onRemove} style={{ width: 22, height: 24, border: 'none', background: 'none', fontSize: 14, color: '#c9c7bf', cursor: 'pointer' }}>✕</button>}
                      </div>
                    ))}
                    <button onClick={a.onAddRange} style={{ alignSelf: 'flex-start', border: '1px dashed #8a8a82', background: 'transparent', borderRadius: 999, padding: '3px 10px', fontSize: 11, fontWeight: 700, color: '#55554e', cursor: 'pointer', fontFamily: 'inherit' }}>＋ 時間をたす</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
          <button onClick={v.addMoreMenu} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', background: 'none', padding: '4px 0', fontSize: 13, fontWeight: 700, color: '#1b1b18', cursor: 'pointer', fontFamily: 'inherit' }}>
            <span style={msIcon(18, '#1b1b18', false)}>add</span>行動を追加
          </button>
          <button onClick={v.openTplSave} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', background: 'none', padding: '4px 0', fontSize: 12.5, fontWeight: 700, color: '#55554e', cursor: 'pointer', fontFamily: 'inherit' }}>
            <span style={msIcon(17, '#55554e', false)}>bookmark_add</span>テンプレートへ
          </button>
        </div>
        {/* 予定の枠に入れるとき: 同じ名前の予定には、つぎからこの行動を自動で入れる */}
        {v.frameAutoName && (
          <button onClick={v.toggleFrameAuto} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', marginTop: 16, border: '1.5px solid ' + (v.frameAuto ? '#1b1b18' : '#e4e1d8'), borderRadius: 12, background: v.frameAuto ? '#f2f9d6' : '#fff', padding: '10px 12px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
            <span style={msIcon(20, '#1b1b18', v.frameAuto)}>{v.frameAuto ? 'check_box' : 'check_box_outline_blank'}</span>
            <span style={{ flex: 1, fontSize: 12.5, fontWeight: 700, color: '#1b1b18', lineHeight: 1.5 }}>「{v.frameAutoName}」の予定には、この行動を自動で入れる</span>
          </button>
        )}
        {v.isEditFlow && (
          <button onClick={v.trashOriginal} style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '22px auto 0', border: 'none', background: 'none', color: '#d9534f', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>削除</button>
        )}
      </div>
      {v.tplOpen && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 9, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
          <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '16px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>テンプレにまとめる</div>
              <button onClick={v.closeTpl} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>テンプレの名前</div>
            <input value={v.tplName} onChange={v.onTplName} placeholder="例：学生相談室、朝のしたく" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
            <div style={{ fontSize: 11.5, color: '#8a8a82', marginTop: 10, lineHeight: 1.7 }}>いまの行動と時間の組み合わせを保存します。同じ名前の予定をGoogleカレンダーから取り込むと、次回から自動でこの構成が使われます。</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button onClick={v.closeTpl} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>キャンセル</button>
              <button onClick={v.saveTpl} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>まとめる</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---- shared cart bar ---- */
function CartBar({ v }) {
  return (
    <div style={{ flex: '0 0 auto', padding: '10px 14px 22px' }}>
      <div style={{ background: '#1b1b18', borderRadius: 18, padding: '10px 10px 10px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ whiteSpace: 'nowrap' }}>
          <div style={{ ...mono, fontSize: 10, letterSpacing: '.1em', color: '#9a9a90' }}>{v.cartMeta}</div>
          <div style={{ ...mono, fontSize: 16, fontWeight: 700, color: '#fff' }}>目安 {v.cartFatText}</div>
        </div>
        <button onClick={v.goConfirm} style={{ flex: 1, border: 'none', borderRadius: 12, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 15, padding: '14px 0', cursor: 'pointer' }}>登録を確認 ›</button>
      </div>
    </div>
  );
}

/* ---- 程度 popup ---- */
function DegreePopup({ v }) {
  const degBtn = (border, bg, weight, onClick, label) => (
    <button onClick={onClick} style={{ flex: 1, textAlign: 'center', border, background: bg, borderRadius: 13, padding: '11px 0', fontSize: 12.5, fontWeight: weight, cursor: 'pointer' }}>{label}</button>
  );
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 5, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
      <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '16px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>程度をえらぶ</div>
          <button onClick={v.closeDegree} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, background: '#f7f4ec', borderRadius: 14, padding: '12px 14px', marginTop: 14 }}>
          <span style={{ ...msIcon(21, v.degreeColor), flex: '0 0 auto' }}>{v.degreeIcon}</span>
          <div style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 900 }}>{v.degreeName}</div>
        </div>
        <div style={{ background: '#c4f000', borderRadius: 14, padding: '12px 14px', marginTop: 10, textAlign: 'center' }}>
          <span style={{ display: 'inline-block', background: '#fff', borderRadius: 999, padding: '3px 12px', fontSize: 11, fontWeight: 900, color: '#2f3a00' }}>疲労の目安</span>
          <div style={{ ...mono, fontSize: 15, fontWeight: 700, color: '#2f3a00', marginTop: 5 }}>{v.degreePaceText}</div>
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>{v.degreeQuestion}</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          {degBtn(v.degBorderLo, v.degBgLo, v.degWeightLo, v.degLo, 'すくなめ')}
          {degBtn(v.degBorderMid, v.degBgMid, v.degWeightMid, v.degMid, 'ふつう')}
          {degBtn(v.degBorderHi, v.degBgHi, v.degWeightHi, v.degHi, '多め')}
        </div>
        <div style={{ fontSize: 11, color: '#b4b2a8', marginTop: 12, lineHeight: 1.7, textAlign: 'center' }}>えらんだ程度で次回から履歴に出ます</div>
        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <button onClick={v.closeDegree} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>スキップ</button>
          <button onClick={v.confirmDegree} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>カートに入れる</button>
        </div>
      </div>
    </div>
  );
}

/* ---- 大カテゴリ追加 popup ---- */
function CatAddPopup({ v }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 6, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
      <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '16px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>大カテゴリを追加</div>
          <button onClick={v.closeCatAdd} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>なまえ</div>
        <input value={v.newCatName} onChange={v.onCatName} placeholder="例：ペットのこと" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>アイコン</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
          {v.catIconChoices.map((ic, ii) => (
            <button key={ii} onClick={ic.onPick} style={{ width: 40, height: 40, borderRadius: 11, border: ic.border, background: ic.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <span style={msIcon(20, '#55554e')}>{ic.icon}</span>
            </button>
          ))}
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>標準の絵文字（このカテゴリの行動に使われます）</div>
        <EmojiPicker value={v.newCatGlyph} onPick={v.pickCatGlyph} />
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button onClick={v.closeCatAdd} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>キャンセル</button>
          <button onClick={v.addCat} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>作る</button>
        </div>
      </div>
    </div>
  );
}

/* ---- 行動をつくる popup（コピー式・設計書§2） ---- */
function ActAddPopup({ v }) {
  const [srcOpen, setSrcOpen] = React.useState(false);
  const cur = v.actSrcChoices.find(sc => sc.on) || v.actSrcChoices[0];
  const cmpBtns = (opts) => (
    <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
      {opts.map((o, oi) => (
        <button key={oi} onClick={o.onPick} style={{ flex: 1, textAlign: 'center', border: o.on ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', background: o.on ? '#fbfdf0' : '#fff', borderRadius: 10, padding: '9px 0', fontSize: 10.5, fontWeight: o.on ? 900 : 700, cursor: 'pointer', lineHeight: 1.3 }}>{o.text}</button>
      ))}
    </div>
  );
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 7, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="nos" style={{ width: '100%', maxHeight: '92%', overflowY: 'auto', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 18px 20px', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>行動をつくる</div>
          <button onClick={v.closeActAdd} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        {/* なまえ */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>なまえ</div>
        <input value={v.actName} onChange={v.onActName} placeholder="例：数学、皿洗い（夜）" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
        {/* 絵文字: カテゴリ標準 or 検索して個別に設定 */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>絵文字（カテゴリ標準か、この行動だけの絵文字）</div>
        <EmojiPicker
          value={v.actGlyph === 'std' ? null : v.actGlyph}
          onPick={v.pickActGlyph}
          lead={(
            <button onClick={() => v.pickActGlyph('std')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 56, height: 40, borderRadius: 10, border: v.actGlyph === 'std' ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', background: v.actGlyph === 'std' ? '#fbfdf0' : '#fff', cursor: 'pointer', padding: 0, lineHeight: 1 }}>
              <Emo e={v.actStdGlyph} size={18} />
              <span style={{ fontSize: 8.5, fontWeight: 700, color: '#7a9a00', marginTop: 2 }}>標準</span>
            </button>
          )}
        />
        {/* コピー元を選ぶ（プルダウン。空欄からの新規は不可＝アンカリング） */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 16, color: '#55554e' }}>にているものをえらぶ（コピー元）</div>
        <div style={{ position: 'relative', marginTop: 8 }}>
          <button onClick={() => setSrcOpen(!srcOpen)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 9, border: '1.5px solid #e4e1d8', background: '#fff', borderRadius: 12, padding: '11px 13px', cursor: 'pointer', textAlign: 'left' }}>
            <span style={{ fontSize: 17 }}>{cur ? cur.glyph : ''}</span>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: '#1b1b18' }}>{cur ? cur.name : ''}</span>
            <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 19, color: '#8a8a82' }}>{srcOpen ? 'expand_less' : 'expand_more'}</span>
          </button>
          {srcOpen && (
            <div className="nos" style={{ position: 'absolute', left: 0, right: 0, top: 'calc(100% + 4px)', zIndex: 5, background: '#fff', border: '1px solid #efece3', borderRadius: 14, boxShadow: '0 12px 28px rgba(27,27,24,.2)', padding: 6, maxHeight: 210, overflowY: 'auto' }}>
              {v.actSrcChoices.map(sc => (
                <button key={sc.id} onClick={() => { sc.onPick(); setSrcOpen(false); }} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 9, background: sc.on ? '#fbfdf0' : '#fff', border: 'none', borderRadius: 10, padding: '10px 11px', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: 16 }}>{sc.glyph}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, color: '#1b1b18' }}>{sc.name}{sc.catName && <span style={{ fontSize: 10.5, fontWeight: 500, color: '#a5a39a', marginLeft: 6 }}>{sc.catName}</span>}</span>
                  {sc.on && <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 17, color: '#7a9a00' }}>check</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        {/* コピー元の 体・心（基準の時間あたり）＋「数字で入れる」 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ flex: 1, fontSize: 11.5, fontWeight: 700, color: '#8a8a82', fontFamily: 'inherit' }}>コピー元：<span style={{ ...mono, color: '#55554e' }}>{v.actSrcFat}</span></span>
          <button onClick={v.toggleActManual} style={{ border: '1.5px solid ' + (v.actManual ? '#1b1b18' : '#e4e1d8'), background: v.actManual ? '#fbfdf0' : '#fff', borderRadius: 999, padding: '5px 11px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', color: '#1b1b18' }}>{v.actManual ? 'くらべて決める' : '数字で入れる'}</button>
        </div>
        {v.actManual ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 }}>
            {[['b', '体'], ['m', '心']].map(([k, lab]) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 700, color: '#55554e' }}>
                {lab}{v.actIsRecover ? '−' : '+'}
                <input type="number" inputMode="numeric" min="0" value={v.actManual[k]} onChange={(e) => v.setActManual(k, e.target.value)} style={{ ...mono, width: 56, textAlign: 'center', fontSize: 15, fontWeight: 700, border: '1.5px solid #e4e1d8', borderRadius: 10, padding: '7px 4px' }} />
              </label>
            ))}
            <span style={{ fontSize: 12, fontWeight: 700, color: '#8a8a82' }}>／{v.actSrcFat.split('／')[1]}</span>
          </div>
        ) : (<>
        {/* くらべてどう？（体・心それぞれ。回復系は「回復の量」で比べる） */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 16, color: '#55554e' }}>「{v.actSrcName}」と同じ時間やったとして、{v.actIsRecover ? 'からだの回復は？' : 'からだは？'}</div>
        {cmpBtns(v.actBodyOpts)}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 12, color: '#55554e' }}>{v.actIsRecover ? 'こころの回復は？' : 'こころは？'}</div>
        {cmpBtns(v.actMindOpts)}
        </>)}
        <div style={{ background: '#c4f000', borderRadius: 12, padding: '9px 14px', marginTop: 12, textAlign: 'center' }}>
          <span style={{ ...mono, fontSize: 13, fontWeight: 700, color: '#2f3a00' }}>{v.actIsRecover ? '回復の目安' : '目安'} {v.actEstText}</span>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button onClick={v.closeActAdd} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>キャンセル</button>
          <button onClick={v.addAction} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>つくる</button>
        </div>
      </div>
    </div>
  );
}

/* ---- 検索で見つからない→行動を新しくつくる popup ----
   「にているものをコピーして作る」(ActAddPopup)と同じコピー式UI。
   ただし検索起点なので、コピー元だけでなく大カテゴリも選べるようにしている。 */
function NewActPopup({ v }) {
  const [catOpen, setCatOpen] = React.useState(false);
  const [srcOpen, setSrcOpen] = React.useState(false);
  const cur = v.newActCatChoices.find(c => c.on) || v.newActCatChoices[0];
  const curSrc = v.newActSrcChoices.find(sc => sc.on) || v.newActSrcChoices[0];
  const cmpBtns = (opts) => (
    <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
      {opts.map((o, oi) => (
        <button key={oi} onClick={o.onPick} style={{ flex: 1, textAlign: 'center', border: o.on ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', background: o.on ? '#fbfdf0' : '#fff', borderRadius: 10, padding: '9px 0', fontSize: 10.5, fontWeight: o.on ? 900 : 700, cursor: 'pointer', lineHeight: 1.3 }}>{o.text}</button>
      ))}
    </div>
  );
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 7, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="nos" style={{ width: '100%', maxHeight: '92%', overflowY: 'auto', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 18px 20px', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>行動を新しくつくる</div>
          <button onClick={v.closeNewAct} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        {/* なまえ */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>なまえ</div>
        <input value={v.newActName} onChange={v.onNewActName} placeholder="例：ピアノの練習" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
        {/* 大カテゴリ（プルダウン）＝検索起点だけの追加項目 */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>大カテゴリ</div>
        <div style={{ position: 'relative', marginTop: 8 }}>
          <button onClick={() => { setCatOpen(!catOpen); setSrcOpen(false); }} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 9, border: '1.5px solid #e4e1d8', background: '#fff', borderRadius: 12, padding: '11px 13px', cursor: 'pointer', textAlign: 'left' }}>
            {cur && <span style={{ ...msIcon(20, cur.color), flex: '0 0 auto' }}>{cur.icon}</span>}
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: '#1b1b18' }}>{cur ? cur.name : ''}</span>
            <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 19, color: '#8a8a82' }}>{catOpen ? 'expand_less' : 'expand_more'}</span>
          </button>
          {catOpen && (
            <div className="nos" style={{ position: 'absolute', left: 0, right: 0, top: 'calc(100% + 4px)', zIndex: 6, background: '#fff', border: '1px solid #efece3', borderRadius: 14, boxShadow: '0 12px 28px rgba(27,27,24,.2)', padding: 6, maxHeight: 220, overflowY: 'auto' }}>
              {v.newActCatChoices.map(c => (
                <button key={c.id} onClick={() => { c.onPick(); setCatOpen(false); }} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 9, background: c.on ? '#fbfdf0' : '#fff', border: 'none', borderRadius: 10, padding: '10px 11px', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ ...msIcon(19, c.color), flex: '0 0 auto' }}>{c.icon}</span>
                  <span style={{ flex: 1, fontSize: 13.5, fontWeight: 700, color: '#1b1b18' }}>{c.name}</span>
                  {c.on && <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 17, color: '#7a9a00' }}>check</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        {/* 絵文字（カテゴリ標準 or 検索して選ぶ） */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>絵文字（カテゴリ標準か、この行動だけの絵文字）</div>
        <EmojiPicker
          value={v.newActGlyph === 'std' ? null : v.newActGlyph}
          onPick={v.pickNewActGlyph}
          lead={(
            <button onClick={() => v.pickNewActGlyph('std')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 56, height: 40, borderRadius: 10, border: v.newActGlyph === 'std' ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', background: v.newActGlyph === 'std' ? '#fbfdf0' : '#fff', cursor: 'pointer', padding: 0, lineHeight: 1 }}>
              <Emo e={v.newActStdGlyph} size={18} />
              <span style={{ fontSize: 8.5, fontWeight: 700, color: '#7a9a00', marginTop: 2 }}>標準</span>
            </button>
          )}
        />
        {/* コピー元を選ぶ（にているもの＝選んだ大カテゴリの行動） */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 16, color: '#55554e' }}>にているものをえらぶ（コピー元）</div>
        <div style={{ position: 'relative', marginTop: 8 }}>
          <button onClick={() => { setSrcOpen(!srcOpen); setCatOpen(false); }} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 9, border: '1.5px solid #e4e1d8', background: '#fff', borderRadius: 12, padding: '11px 13px', cursor: 'pointer', textAlign: 'left' }}>
            <span style={{ fontSize: 17 }}>{curSrc ? curSrc.glyph : ''}</span>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: '#1b1b18' }}>{curSrc ? curSrc.name : ''}</span>
            <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 19, color: '#8a8a82' }}>{srcOpen ? 'expand_less' : 'expand_more'}</span>
          </button>
          {srcOpen && (
            <div className="nos" style={{ position: 'absolute', left: 0, right: 0, top: 'calc(100% + 4px)', zIndex: 5, background: '#fff', border: '1px solid #efece3', borderRadius: 14, boxShadow: '0 12px 28px rgba(27,27,24,.2)', padding: 6, maxHeight: 210, overflowY: 'auto' }}>
              {v.newActSrcChoices.map(sc => (
                <button key={sc.id} onClick={() => { sc.onPick(); setSrcOpen(false); }} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 9, background: sc.on ? '#fbfdf0' : '#fff', border: 'none', borderRadius: 10, padding: '10px 11px', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: 16 }}>{sc.glyph}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, color: '#1b1b18' }}>{sc.name}{sc.catName && <span style={{ fontSize: 10.5, fontWeight: 500, color: '#a5a39a', marginLeft: 6 }}>{sc.catName}</span>}</span>
                  {sc.on && <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 17, color: '#7a9a00' }}>check</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        {/* コピー元の 体・心（基準の時間あたり）＋「数字で入れる」 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ flex: 1, fontSize: 11.5, fontWeight: 700, color: '#8a8a82', fontFamily: 'inherit' }}>コピー元：<span style={{ ...mono, color: '#55554e' }}>{v.newActSrcFat}</span></span>
          <button onClick={v.toggleNewActManual} style={{ border: '1.5px solid ' + (v.newActManual ? '#1b1b18' : '#e4e1d8'), background: v.newActManual ? '#fbfdf0' : '#fff', borderRadius: 999, padding: '5px 11px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', color: '#1b1b18' }}>{v.newActManual ? 'くらべて決める' : '数字で入れる'}</button>
        </div>
        {v.newActManual ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 }}>
            {[['b', '体'], ['m', '心']].map(([k, lab]) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 700, color: '#55554e' }}>
                {lab}{v.newActIsRecover ? '−' : '+'}
                <input type="number" inputMode="numeric" min="0" value={v.newActManual[k]} onChange={(e) => v.setNewActManual(k, e.target.value)} style={{ ...mono, width: 56, textAlign: 'center', fontSize: 15, fontWeight: 700, border: '1.5px solid #e4e1d8', borderRadius: 10, padding: '7px 4px' }} />
              </label>
            ))}
            <span style={{ fontSize: 12, fontWeight: 700, color: '#8a8a82' }}>／{v.newActSrcFat.split('／')[1]}</span>
          </div>
        ) : (<>
        {/* くらべてどう？（体・心それぞれ） */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 16, color: '#55554e' }}>「{v.newActSrcName}」と同じ時間やったとして、{v.newActIsRecover ? 'からだの回復は？' : 'からだは？'}</div>
        {cmpBtns(v.newActBodyOpts)}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 12, color: '#55554e' }}>{v.newActIsRecover ? 'こころの回復は？' : 'こころは？'}</div>
        {cmpBtns(v.newActMindOpts)}
        </>)}
        <div style={{ background: '#c4f000', borderRadius: 12, padding: '9px 14px', marginTop: 12, textAlign: 'center' }}>
          <span style={{ ...mono, fontSize: 13, fontWeight: 700, color: '#2f3a00' }}>{v.newActIsRecover ? '回復の目安' : '目安'} {v.newActEstText}</span>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button onClick={v.closeNewAct} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>キャンセル</button>
          <button onClick={v.createNewAct} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>つくって記録</button>
        </div>
      </div>
    </div>
  );
}

/* ---- きもち・できごと popup（時間なしの心イベント） ---- */
/* つぶやきの体調の詳細: いまの調子（バフ・デバフ）を強さつきで。入っていれば帯の色が変わり、前のままなら確認する */
function TweetBuffDetail({ v }) {
  const [open, setOpen] = React.useState(false);
  const seen = new Set();
  const rows = v.buffRowsOther.filter(r => (seen.has(r.id) ? false : seen.add(r.id)));
  const sum = buffSummary(rows);
  return (
    <div style={{ marginTop: 12, borderRadius: 12, overflow: 'hidden', border: '1px solid #bab5a7' }}>
      {open && <div style={{ padding: '2px 12px 12px', background: '#fcfaf3' }}><BuffDetail rows={rows} /></div>}
      <button onClick={() => setOpen(!open)} style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', border: 'none', background: sum ? '#c4f000' : '#8a8a82', color: sum ? '#2f3a00' : '#fff', fontSize: 11, fontWeight: 700, padding: '7px 12px', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
        <span style={{ fontSize: 9 }}>{open ? '▼' : '▶'}</span>
        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{!open && sum ? sum + (v.buffTouched ? '' : '　これで大丈夫ですか？') : '詳細（いまの調子）'}</span>
      </button>
    </div>
  );
}

export function MoodPopup({ v }) {
  // 💬 つぶやき（きもち・できごと・体調）: 登録画面と同じ見た目。時刻は「いま」（変えられる）。
  // きもちは選ばなくてもOK（アイコンは気分の顔5種から）。体調・心の調子・体温も入れられる
  const line = { border: 'none', borderBottom: '1px solid #1b1b18', background: 'transparent', outline: 'none', fontFamily: 'inherit', color: '#1b1b18', padding: '6px 4px', boxSizing: 'border-box' };
  const lab = { fontSize: 12.5, fontWeight: 800, color: '#1b1b18', marginTop: 22 };
  const chip = (on) => ({ display: 'inline-flex', alignItems: 'center', gap: 5, border: on ? '1.5px solid #1b1b18' : '1px solid #bab5a7', background: on ? '#1b1b18' : '#fcfaf3', color: on ? '#fff' : '#1b1b18', borderRadius: 14, padding: '4px 10px 4px 6px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' });
  const scale = (val, onPick, names) => (
    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} onClick={() => onPick(n)} style={{ flex: 1, border: val === n ? '1.5px solid #1b1b18' : '1px solid #bab5a7', background: val === n ? '#1b1b18' : '#fcfaf3', color: val === n ? '#fff' : '#1b1b18', borderRadius: 10, padding: '6px 0 5px', cursor: 'pointer', fontFamily: 'inherit' }}>
          <div style={{ ...mono, fontSize: 14, fontWeight: 700 }}>{n}</div>
          <div style={{ fontSize: 9.5, fontWeight: 700, marginTop: 1 }}>{names[n - 1]}</div>
        </button>
      ))}
    </div>
  );
  const mind = v.moodChoices.filter(m => m.axis !== 'body');
  const body = v.moodChoices.filter(m => m.axis === 'body');
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 7, background: '#f7f4ec', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px 4px' }}>
        <button onClick={v.closeMood} aria-label="もどる" style={{ background: 'none', border: 'none', fontSize: 26, lineHeight: 1, color: '#1b1b18', cursor: 'pointer', padding: '0 2px' }}>‹</button>
        <div style={{ fontSize: 15.5, fontWeight: 700, flex: 1 }}>きもち・できごと</div>
        <button onClick={v.moodCanSave ? v.commitMood : undefined} style={{ border: 'none', borderRadius: 8, background: v.moodCanSave ? '#1b1b18' : '#aeaeae', color: '#fff', fontSize: 15, fontWeight: 700, padding: '7px 16px', cursor: v.moodCanSave ? 'pointer' : 'default', fontFamily: 'inherit' }}>記録</button>
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '14px 40px 30px 44px' }}>
        {/* アイコン＋時刻 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ flex: '0 0 auto' }}><Emo e={v.moodIcon} size={44} /></span>
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 12.5, color: '#3d3d3d' }}>時刻</span>
          <input type="time" value={hmIn(v.moodAt)} onChange={(e) => e.target.value && v.setMoodAt(hmOut(e.target.value, v.moodAt))} style={{ ...mono, fontSize: 14, fontWeight: 700, border: '1.5px solid #e4e1d8', borderRadius: 8, padding: '6px 6px', width: 84, boxSizing: 'border-box', textAlign: 'center', color: '#1b1b18', background: '#fcfaf3' }} />
        </div>
        {/* 気分の顔（きもちを選ばないときのアイコン） */}
        {!v.moodPicked && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
            {v.moodFaces.map(f => (
              <button key={f.g} onClick={f.onPick} style={{ width: 48, height: 48, borderRadius: '50%', border: f.on ? '2px solid #1b1b18' : '1px solid transparent', background: f.on ? '#fcfaf3' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><Emo e={f.g} size={32} /></button>
            ))}
          </div>
        )}
        <textarea value={v.moodNote} onChange={v.onMoodNote} placeholder="つぶやき……" rows={3}
          style={{ ...line, display: 'block', width: '100%', marginTop: 12, resize: 'none', fontSize: 14, lineHeight: 1.55 }} />
        {/* きもち・できごと（あれば） */}
        <div style={lab}>きもち<span style={{ fontSize: 10.5, color: '#8a8a82', marginLeft: 6 }}>心・あれば</span></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {mind.map(m => <button key={m.id} onClick={m.onPick} style={chip(m.on)}><Emo e={m.glyph} size={18} />{m.name}<span style={{ fontSize: 10, opacity: 0.7 }}>{m.kind === 'bad' ? '＋' : '−'}</span></button>)}
        </div>
        <div style={lab}>からだの感覚<span style={{ fontSize: 10.5, color: '#8a8a82', marginLeft: 6 }}>体・あれば</span></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {body.map(m => <button key={m.id} onClick={m.onPick} style={chip(m.on)}><Emo e={m.glyph} size={18} />{m.name}<span style={{ fontSize: 10, opacity: 0.7 }}>＋</span></button>)}
        </div>
        {v.moodIdPicked && (
          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            {v.moodStrengths.map(x => <button key={x.key} onClick={x.onPick} style={{ ...chip(x.on), flex: 1, justifyContent: 'center', padding: '5px 0' }}>{x.label}</button>)}
          </div>
        )}
        {/* 体調・症状（いまの調子と同じ。強さを選ぶと疲れやすさに効く） */}
        <div style={lab}>体調・症状<span style={{ fontSize: 10.5, color: '#8a8a82', marginLeft: 6 }}>あれば</span></div>
        <BuffDetail rows={v.buffRowsSym} />
        {/* 体調・心の調子・体温 */}
        <div style={lab}>体調</div>
        {scale(v.moodCond, v.setMoodCond, ['最悪', '悪い', 'ふつう', '良い', '絶好調'])}
        <div style={lab}>心の調子</div>
        {scale(v.moodMind, v.setMoodMind, ['最悪', '悪い', 'ふつう', '良い', '最高'])}
        <TweetBuffDetail v={v} />
        <div style={{ ...lab, display: 'flex', alignItems: 'center', gap: 10 }}>
          体温
          <input type="number" inputMode="decimal" step="0.1" value={v.moodTemp} onChange={(e) => v.setMoodTemp(e.target.value)} placeholder="36.5"
            style={{ ...mono, width: 84, height: 36, boxSizing: 'border-box', border: '1.5px solid #e4e1d8', borderRadius: 9, background: '#fcfaf3', textAlign: 'center', fontSize: 15, fontWeight: 700, color: '#1b1b18' }} />
          <span style={{ fontWeight: 700 }}>℃</span>
        </div>
      </div>
    </div>
  );
}

/* ---- 強度をえらぶ popup（分量入力＝行動の強度） ---- */
function IntensityPopup({ v }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 8, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
      <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '16px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>強度をえらぶ</div>
          <button onClick={v.closeIntensity} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, background: '#f7f4ec', borderRadius: 14, padding: '12px 14px', marginTop: 14 }}>
          <span style={{ fontSize: 20, flex: '0 0 auto' }}>{v.intensityGlyph}</span>
          <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 900, lineHeight: 1.4 }}>{v.intensityName}</div>
        </div>
        <div style={{ background: '#c4f000', borderRadius: 14, padding: '11px 14px', marginTop: 10, textAlign: 'center' }}>
          <span style={{ display: 'inline-block', background: '#fff', borderRadius: 999, padding: '3px 12px', fontSize: 11, fontWeight: 900, color: '#2f3a00' }}>この記録の疲労</span>
          <div style={{ ...mono, fontSize: 16, fontWeight: 700, color: '#2f3a00', marginTop: 5 }}>{v.intensityFatText}</div>
        </div>
        {v.intQuestions.map((q, qi) => (
          <React.Fragment key={qi}>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>{q.label}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              {q.opts.map((o, oi) => (
                <button key={oi} onClick={o.onPick} style={{ flex: 1, textAlign: 'center', border: `1.5px solid ${o.border}`, background: o.bg, color: o.color, borderRadius: 12, padding: '11px 0', fontSize: 12.5, fontWeight: o.weight, cursor: 'pointer' }}>{o.text}</button>
              ))}
            </div>
          </React.Fragment>
        ))}
        {/* きつい・ふつう・らく（前のすき・きらい）: 行動ごとに保存され、いつも疲労に反映される */}
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>きつい・らく</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          {v.prefOpts.map((o, oi) => (
            <button key={oi} onClick={o.onPick} style={{ flex: 1, textAlign: 'center', border: `1.5px solid ${o.border}`, background: o.bg, color: o.color, borderRadius: 12, padding: '11px 0', fontSize: 12.5, fontWeight: o.weight, cursor: 'pointer' }}>{o.text}</button>
          ))}
        </div>
        <div style={{ fontSize: 11, color: '#b4b2a8', marginTop: 7, lineHeight: 1.6 }}>この行動にいつも反映されます。きついと疲れやすく、らくだと軽くなります</div>
        <button onClick={v.closeIntensity} style={{ width: '100%', marginTop: 18, border: 'none', borderRadius: 13, background: '#1b1b18', color: '#fff', fontWeight: 700, fontSize: 15, padding: '14px 0', cursor: 'pointer' }}>OK</button>
      </div>
    </div>
  );
}

/* ---- 予定 詳細 popup（カレンダー式） ---- */
function PlanDetailPopup({ v }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 6, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div style={{ width: '100%', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 18px 20px', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: '#eaf5c9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: '0 0 auto' }}>📋</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 900 }}>{v.planDetailName}</div>
            <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 2 }}>{v.recordSlotEmoji} {v.recordSlotName} · {v.planDetailMeta}</div>
          </div>
          <button onClick={v.closePlan} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ ...mono, fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: '#8a8a82', margin: '16px 2px 6px' }}>ふくまれる行動</div>
        <div style={{ border: '1px solid #f1efe8', borderRadius: 14, overflow: 'hidden' }}>
          {v.planTasks.map((t, ti) => (
            <div key={ti} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 13px', borderBottom: '1px solid #f1efe8' }}>
              <span style={{ fontSize: 16 }}>{t.glyph}</span>
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>{t.name}</span>
              <span style={{ ...mono, fontSize: 11.5, color: '#8a8a82' }}>{t.minText}</span>
              <span style={{ ...mono, fontSize: 12, fontWeight: 700, color: '#f5994e', width: 34, textAlign: 'right' }}>{t.fatText}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginTop: 14 }}>
          <span style={msIcon(20, '#6f8fbf', false)}>event_available</span>
          <div style={{ flex: 1, fontSize: 12.5, fontWeight: 700, lineHeight: 1.4 }}>
            Googleカレンダーにも同期
            <div style={{ fontSize: 10.5, fontWeight: 400, color: '#9d9b91' }}>ふくまれる行動をそのまま反映</div>
          </div>
          <button onClick={v.togglePlanSync} style={{ width: 44, height: 26, borderRadius: 999, border: 'none', background: v.planSyncBg, position: 'relative', cursor: 'pointer', flex: '0 0 auto' }}>
            <span style={{ position: 'absolute', top: 3, left: v.planSyncDot, width: 20, height: 20, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
          </button>
        </div>
        <button onClick={v.recordThisPlan} style={{ width: '100%', marginTop: 16, border: 'none', borderRadius: 14, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 15, padding: '15px 0', cursor: 'pointer' }}>記録 · <span style={mono}>{v.planDetailFat}</span></button>
      </div>
    </div>
  );
}

/* ---- 予定 作成 popup ---- */
function PlanAddPopup({ v }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 7, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="nos" style={{ width: '100%', maxHeight: '92%', overflowY: 'auto', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 18px 20px', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>まとめて入力をつくる</div>
          <button onClick={v.closePlanAdd} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>名前</div>
        <input value={v.newPlanName} onChange={v.onPlanName} placeholder="例：通勤・ジム・買い出し" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 16, color: '#55554e' }}>ふくめる行動をえらぶ</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {v.planItemChoices.map(it => (
            <button key={it.id} onClick={it.onToggle} style={{ display: 'flex', alignItems: 'center', gap: 6, border: it.border, background: it.bg, borderRadius: 999, padding: '7px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
              <span>{it.glyph}</span>{it.name}<span style={{ ...mono, color: it.markColor }}>{it.mark}</span>
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginTop: 16, background: '#f7f4ec', borderRadius: 12, padding: '11px 13px' }}>
          <span style={msIcon(20, '#6f8fbf', false)}>event_available</span>
          <div style={{ flex: 1, fontSize: 12.5, fontWeight: 700 }}>Googleカレンダーと同期</div>
          <button onClick={v.togglePlanSync} style={{ width: 44, height: 26, borderRadius: 999, border: 'none', background: v.planSyncBg, position: 'relative', cursor: 'pointer', flex: '0 0 auto' }}>
            <span style={{ position: 'absolute', top: 3, left: v.planSyncDot, width: 20, height: 20, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
          </button>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button onClick={v.closePlanAdd} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>キャンセル</button>
          <button onClick={v.addPlan} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>つくる</button>
        </div>
      </div>
    </div>
  );
}
