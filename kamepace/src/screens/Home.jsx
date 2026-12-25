import React from 'react';
import Emo from '../fluent';
import { Speaker } from './Wake';
import { MoodPopup } from './Record';
import { GoalActButton, GoalActPicker } from './GoalAct';
import { CoinIcon } from './Crane';

const mono = { fontFamily: "'Space Mono',monospace" };
const ndBtn = { width: 30, height: 30, background: 'none', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#55554e', cursor: 'pointer', flex: '0 0 auto', padding: 0 };

// 時間帯・タスクの区切り（黒）
// 「タスクを追加」「記録を追加」の行（タスクと同じ見た目）
const addRow = { display: 'flex', width: '100%', alignItems: 'center', gap: 10, minHeight: 46, border: 'none', borderTop: '1px solid #bab5a7', borderBottom: '1px solid #bab5a7', background: '#f7f4ec', padding: '6px 16px 6px 72px', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: '#8a8a82', fontFamily: 'inherit', position: 'relative' };
const addIcon = { position: 'absolute', left: 28, top: '50%', marginTop: -12, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Material Symbols Rounded', fontSize: 22, color: '#55554e' };
const divRow = { display: 'flex', alignItems: 'center', gap: 8, height: 22, margin: '4px 0 2px' };
const divLine = { width: 45, height: 2, background: '#1b1b18' };
const divText = { fontSize: 12, fontWeight: 800, color: '#1b1b18', textShadow: '0 0 3px #f7f4ec, 0 0 6px #f7f4ec' };
const fab = { width: 60, height: 60, borderRadius: '50%', border: 'none', background: '#fcfaf3', boxShadow: '0 4px 14px rgba(27,27,24,.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 };

/* タイムラインの投稿1件: アイコン／見出し・時刻／本文／右に疲労の合計・…。中の行動は細い行で。
   起床・就寝は体と心の調子（前回との差を矢印）。終わったものは薄く */
function Post({ p }) {
  const fade = p.past ? 0.55 : 1;
  return (
    <div onClick={p.onTap} style={{ position: 'relative', background: '#f7f4ec', borderTop: '1px solid #bab5a7', padding: '4px 20px 10px 72px', cursor: 'pointer', userSelect: 'none' }}>
      <div style={{ opacity: fade }}>
        <span style={{ position: 'absolute', left: 28, top: 8 }}><Emo e={p.glyph} size={24} /></span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, lineHeight: '20px', paddingRight: 34, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          {p.head && <span style={{ fontSize: 10.5, color: '#545454', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{p.head}</span>}
          {p.time && <span style={{ fontSize: 10.5, color: '#545454', flex: '0 0 auto' }}>{p.time}</span>}
          {p.planned && <span style={{ marginLeft: 6, fontSize: 9, fontWeight: 700, color: '#fff', background: '#a5a39a', borderRadius: 4, padding: '0 5px', lineHeight: '15px' }}>予定</span>}
          {/* コメントがないときは、疲労の合計を見出しの行の右に */}
          {!p.main && !p.empty && p.sumText && <span style={{ ...mono, marginLeft: 'auto', fontSize: 13.5, fontWeight: 700, color: '#1b1b18', flex: '0 0 auto', paddingLeft: 8 }}>{p.sumText}</span>}
        </div>
        {(p.main || p.empty) && <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 2 }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: p.isNote ? 400 : 600, color: p.empty ? '#8a8a82' : '#1b1b18', lineHeight: 1.45, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{p.empty ? '記録する' : (p.main || (p.cond ? '' : ''))}</div>
          {p.sumText && <span style={{ ...mono, fontSize: 13.5, fontWeight: 700, color: '#1b1b18', whiteSpace: 'nowrap' }}>{p.sumText}</span>}
        </div>}
        {p.frameHint && <div style={{ fontSize: 10.5, color: '#9d9b91', marginTop: 2 }}>{p.frameHint}</div>}
        {p.cond && (p.cond.body != null || p.cond.mind != null || p.cond.temp != null) && (
          <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: 13, color: '#1b1b18' }}>
            {p.cond.body != null && <span>💪{p.cond.body}<b style={{ marginLeft: 2 }}>{p.cond.bodyArrow}</b></span>}
            {p.cond.mind != null && <span>♡{p.cond.mind}<b style={{ marginLeft: 2 }}>{p.cond.mindArrow}</b></span>}
            {p.cond.temp != null && <span>🌡{p.cond.temp}℃</span>}
          </div>
        )}
        {p.items && p.items.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 8 }}>
            {p.items.map((it, k) => (
              <div key={k} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 5, height: 22, background: '#fcfaf3', borderRadius: 5, overflow: 'hidden', paddingRight: 8 }}>
                <span style={{ position: 'absolute', left: 0, top: 0, width: 16, height: 16, background: it.color, clipPath: 'polygon(0 0, 100% 0, 0 100%)' }} />
                <span style={{ position: 'relative', marginLeft: 3, display: 'inline-flex' }}><Emo e={it.glyph} size={17} /></span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.name}</span>
                {it.req && <span style={{ fontSize: 10, fontWeight: 900 }}>必</span>}
                {it.fav && <span style={{ fontFamily: 'Material Symbols Rounded', fontVariationSettings: "'FILL' 1", fontSize: 12 }}>favorite</span>}
                <span style={{ ...mono, fontSize: 10.5, fontWeight: 700, minWidth: 26, textAlign: 'right' }}>{it.sumText}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <button onClick={(e) => { e.stopPropagation(); p.onMenu(); }} aria-label="メニュー" style={{ position: 'absolute', right: 16, top: 2, width: 30, height: 22, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontSize: 16, letterSpacing: 1, color: '#b4b2a8', lineHeight: 1 }}>•••</button>
    </div>
  );
}

/* 記録の行: タップで編集、長押し（約450ms）でメニュー（編集・ゴミ箱へ）。
   マウス長押し・タッチ長押し・右クリックに対応。長押しが出たらタップは無効化する。 */
function RecordRow({ g, children, style }) {
  const timer = React.useRef(null);
  const fired = React.useRef(false);
  const start = () => {
    fired.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { fired.current = true; g.onLongPress && g.onLongPress(); }, 450);
  };
  const cancel = () => { clearTimeout(timer.current); };
  const onClick = () => { if (fired.current) { fired.current = false; return; } g.onTap && g.onTap(); };
  return (
    <div data-ownlong=""
      onClick={onClick}
      onMouseDown={start} onMouseUp={cancel} onMouseLeave={cancel}
      onTouchStart={start} onTouchEnd={cancel} onTouchMove={cancel}
      onContextMenu={(e) => { e.preventDefault(); clearTimeout(timer.current); fired.current = true; g.onLongPress && g.onLongPress(); }}
      style={style}
    >
      {children}
    </div>
  );
}

/* カレンダーで日付を選ぶボタン。input は1px不可視で置き、タップ時に showPicker で開く */
function CalendarBtn({ value, onChange, white }) {
  const ref = React.useRef(null);
  const open = () => {
    const el = ref.current; if (!el) return;
    try { if (el.showPicker) { el.showPicker(); return; } } catch (e) { /* fallthrough */ }
    el.focus(); el.click();
  };
  return (
    <button onClick={open} aria-label="カレンダーから選ぶ" style={{ ...ndBtn, position: 'relative', color: white ? '#fff' : '#55554e' }}>
      <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 20 }}>calendar_month</span>
      <input ref={ref} type="date" value={value} onChange={onChange} tabIndex={-1}
        style={{ position: 'absolute', left: 0, bottom: 0, width: 1, height: 1, opacity: 0, border: 'none', padding: 0, pointerEvents: 'none' }} />
    </button>
  );
}

/* 今週の目標（月曜の朝に決める・ここでも直せる）。いつも1行。押すとその場で入力になる */
function WeekGoalRow({ v }) {
  const [edit, setEdit] = React.useState(false);
  const [txt, setTxt] = React.useState('');
  const [pick, setPick] = React.useState(false); // 関連する行動を選ぶ
  const inRef = React.useRef(null);
  const open = () => { setTxt(v.homeWeekGoal || ''); setEdit(true); };
  const done = () => { if (txt !== (v.homeWeekGoal || '')) v.setHomeWeekGoal(txt); setEdit(false); };
  return (
    <div onClick={edit ? undefined : open} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '-2px 16px 4px', height: 24, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', cursor: edit ? 'default' : 'pointer' }}>
      <span style={{ flex: '0 0 auto', fontSize: 10.5, fontWeight: 800, lineHeight: '18px', color: '#2f3a00', background: '#c4f000', borderRadius: 6, padding: '0 6px' }}>今週の目標</span>
      {edit && <GoalActButton glyph={v.homeWeekGoalGlyph} size={24} onClick={() => setPick(true)} />}
      {!edit && v.homeWeekGoalGlyph && <Emo e={v.homeWeekGoalGlyph} size={18} />}
      {pick && <GoalActPicker cats={v.goalActCats} value={v.homeWeekGoalAct} onPick={v.setHomeWeekGoalAct} onClose={() => { setPick(false); setTimeout(() => inRef.current && inRef.current.focus(), 0); }} />}
      {edit ? (
        <input ref={inRef} autoFocus value={txt} maxLength={v.weekGoalMax} onChange={(e) => setTxt(e.target.value)} onBlur={() => { if (!pick) done(); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur(); }}
          style={{ flex: 1, minWidth: 0, height: 24, boxSizing: 'border-box', border: 'none', borderBottom: '1.5px solid #1b1b18', background: 'transparent', padding: '0 2px', fontSize: 16, fontWeight: 700, fontFamily: 'inherit', color: '#1b1b18', outline: 'none' }} />
      ) : (
        <span style={{ flex: 1, minWidth: 0, fontWeight: 700, color: v.homeWeekGoal ? '#1b1b18' : '#a5a39a', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.homeWeekGoal || 'まだ決めていません'}</span>
      )}
      {!edit && <span style={{ flex: '0 0 auto', fontFamily: 'Material Symbols Rounded', fontSize: 16, color: '#a5a39a' }}>edit</span>}
    </div>
  );
}

export default function Home({ v }) {
  // 時間帯カードのアコーディオン開閉（デフォルトは開）
  const [closedSlots, setClosedSlots] = React.useState({});
  const toggleSlot = (id) => setClosedSlots((s) => ({ ...s, [id]: !s[id] }));
  // 今日を開いたときは、いまの時間帯のカードを真ん中に（大きくて入りきらないときは上をそろえる）
  const listRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const box = listRef.current; if (!box || !v.homeNowSlot) return;
    const el = box.querySelector('[data-slot="' + v.homeNowSlot + '"]'); if (!el) return;
    // 区切り（朝・午前…）を画面の上から1/3あたりに置いて、その時間帯の投稿が真ん中に来るように
    box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 3);
  }, [v.homeDate, v.homeNowSlot]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {/* 背景はいこいさんの背景と同じ地色（シャカの絵文字は出さない） */}
      <div style={{ position: 'absolute', inset: 0, background: '#f7f4ec', zIndex: 0, pointerEvents: 'none' }} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      {/* 上部1/3: 人＋コメント（固定）。行動は下でスクロール */}
      <div style={{ flex: '0 0 auto', background: '#f7f4ec', paddingTop: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 14px 8px 12px' }}>
          {/* 日付ナビ: ‹ 年月日(曜) › 📅 ＋今日に戻る。山が高いときは白文字 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, minWidth: 0, color: false ? '#fff' : '#1b1b18', textShadow: false ? '0 1px 6px rgba(27,27,24,.4)' : 'none' }}>
            <button onClick={v.homePrevDay} aria-label="前の日" style={{ ...ndBtn, color: false ? '#fff' : '#55554e' }}>
              <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 22 }}>chevron_left</span>
            </button>
            <div style={{ textAlign: 'center', minWidth: 0, flex: '0 1 auto' }}>
              <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                {v.homeDateM}月{v.homeDateD}日<span style={{ fontSize: 12, fontWeight: 700, color: false ? 'rgba(255,255,255,.9)' : '#8a8a82', marginLeft: 3 }}>（{v.homeDateWd}）</span>
              </div>
              <div style={{ ...mono, fontSize: 9, letterSpacing: '.08em', color: false ? 'rgba(255,255,255,.85)' : '#8a8a82', marginTop: 1 }}>{v.homeDateY}{v.homeDateLabel ? ' · ' + v.homeDateLabel : ''}</div>
            </div>
            <button onClick={v.homeNextDay} aria-label="次の日" style={{ ...ndBtn, color: false ? '#fff' : '#55554e' }}>
              <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 22 }}>chevron_right</span>
            </button>
            {/* カレンダーから任意の日へ（透明inputを重ねるとiOSで隣のボタンのタップを吸うため、ボタン→showPickerで開く） */}
            <CalendarBtn value={v.homeDate} onChange={v.setHomeDate} white={false} />
            {/* 今日以外を見ているときだけ「今日」に戻るチップ */}
            {!v.homeIsToday && (
              <button onClick={v.goToday} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, height: 30, background: '#c4f000', border: 'none', borderRadius: 999, padding: '0 11px', fontSize: 12, fontWeight: 800, color: '#2f3a00', cursor: 'pointer', flex: '0 0 auto' }}>
                <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 15 }}>today</span>今日
              </button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 auto', marginLeft: 6 }}>
            {/* いまの調子（バフ・デバフ）バッジ */}
            <button onClick={v.openBuffs} style={{ display: 'flex', alignItems: 'center', gap: 3, height: 38, background: 'rgba(255,255,255,.85)', border: 'none', borderRadius: 11, padding: '0 9px', cursor: 'pointer' }}>
              {v.activeBuffGlyphs.length > 0
                ? v.activeBuffGlyphs.slice(0, 1).map((g, i) => <Emo key={i} e={g} size={20} />)
                : <span style={{ fontSize: 15 }}>🎭</span>}
            </button>
            {/* クレーンゲームへ（コインの数） */}
            <button onClick={v.goCrane} aria-label="クレーンゲーム" style={{ display: 'flex', alignItems: 'center', gap: 5, height: 38, background: 'rgba(255,255,255,.85)', border: 'none', borderRadius: 11, padding: '0 8px 0 6px', cursor: 'pointer' }}>
              <CoinIcon size={22} /><span style={{ ...mono, fontSize: 14, fontWeight: 700, color: '#1b1b18' }}>{v.coins}</span>
              <span style={{ fontFamily: 'Material Symbols Rounded', fontVariationSettings: "'FILL' 1", fontSize: 18, color: '#55554e' }}>sports_esports</span>
            </button>
            <button onClick={v.goMypage} style={{ width: 38, height: 38, background: 'rgba(255,255,255,.85)', border: 'none', borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Material Symbols Rounded', fontSize: 20, color: '#55554e', cursor: 'pointer' }}>person</button>
          </div>
        </div>
        <WeekGoalRow v={v} />
        {/* Z Flip を縦に折っている時は下半分をタイムラインに使う（いこいさんは出さない）。サブディスプレイでは小さめ */}
        {!v.foldSplit && !v.desk && <Speaker text={v.homeComment} size={v.coverNav ? 96 : 140} onTap={v.tapCharacter} onEdit={v.editIkoiLine} />}
      </div>
      <div ref={listRef} className="nos" style={{ position: 'relative', flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 0 160px' }}>
        {/* タイムライン（Figma「home」）: 時間帯の区切り＋投稿 */}
        {v.homeFeed.map(p => p.divider ? (
          <div key={p.key} data-slot={p.slot} style={divRow}>
            <span style={divLine} />
            <span style={divText}>{p.name}</span>
          </div>
        ) : p.addRec ? (
          <button key={p.key} onClick={p.onAdd} style={addRow}>
            <span style={addIcon}>add</span>記録を追加
          </button>
        ) : <Post key={p.key} p={p} />)}
        {/* タスク（mylifecore / Google ToDo / かめペースで手動追加）: 時間軸の下。
            チェックすると押した時刻の時間帯に記録として移る（タイトル＝紐づけた行動・コメント＝タスク名） */}
        {/* タスクも投稿と同じ見た目: 区切り「タスク」＋行（チェック・アイコン・名前・…） */}
        <div style={divRow}>
          <span style={divLine} />
          <span style={divText}>タスク</span>
        </div>
        {v.homeTasks.map((t) => (
          <div key={t.srcId} onClick={t.onToggle} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, minHeight: 46, background: '#f7f4ec', borderTop: '1px solid #bab5a7', padding: '6px 16px 6px 72px', cursor: 'pointer', userSelect: 'none' }}>
            <span style={{ position: 'absolute', left: 28, top: '50%', marginTop: -12, width: 24, height: 24, borderRadius: '50%', border: t.done ? 'none' : '2px solid #bab5a7', background: t.done ? '#c4f000' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Material Symbols Rounded', fontVariationSettings: "'FILL' 1", fontSize: 15, color: '#2f3a00', boxSizing: 'border-box' }}>{t.done ? 'check' : ''}</span>
            {t.glyph && <span style={{ flex: '0 0 auto', display: 'inline-flex' }}><Emo e={t.glyph} size={20} /></span>}
            <div style={{ flex: 1, minWidth: 0, opacity: t.done ? 0.55 : 1 }}>
              {t.srcLabel && <div style={{ fontSize: 10.5, color: '#545454', lineHeight: '16px' }}>{t.srcLabel}</div>}
              <div style={{ fontSize: 14, fontWeight: 600, color: '#1b1b18', textDecoration: t.done ? 'line-through' : 'none', lineHeight: 1.45, wordBreak: 'break-all' }}>{t.title}</div>
            </div>
            <button onClick={(e) => { e.stopPropagation(); t.onEdit(); }} aria-label="タスクの編集" style={{ flex: '0 0 auto', width: 30, height: 22, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontSize: 16, letterSpacing: 1, color: '#b4b2a8', lineHeight: 1 }}>•••</button>
          </div>
        ))}
        <button onClick={v.onAddTask} style={addRow}>
          <span style={addIcon}>add</span>タスクを追加
        </button>
      </div>
      </div>
      {/* 右下: きもち・できごと・体調（💬）／記録（＋） */}
      <div style={{ position: 'absolute', right: 20 + (v.shakaRight || 0), bottom: (v.run ? 136 : 80) - (v.coverNav ? 64 - v.coverNav.navH : 0), zIndex: 3, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {v.giftToday && <button onClick={v.openGift} aria-label="プレゼントをわたす" style={fab}><span style={{ fontFamily: 'Material Symbols Rounded', fontVariationSettings: "'FILL' 1", fontSize: 28, color: '#1b1b18' }}>redeem</span></button>}
        <button onClick={v.openMood} aria-label="きもち・できごと・体調" style={fab}><span style={{ fontFamily: 'Material Symbols Rounded', fontVariationSettings: "'FILL' 1", fontSize: 32, color: '#1b1b18' }}>chat_bubble</span></button>
        <button onClick={v.openRecordNow} aria-label="記録する" style={fab}><span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 38, color: '#1b1b18', fontWeight: 300 }}>add</span></button>
      </div>
      {v.moodOpen && <MoodPopup v={v} />}
      {v.buffOpen && <BuffSheet v={v} />}
      {v.buffCheckOpen && <BuffCheckSheet v={v} />}
      {v.taskEditOpen && <TaskEditPopup v={v} />}
      {v.recMenuOpen && <RecordMenu v={v} />}
    </>
  );
}

/* 記録を長押ししたときのメニュー（編集する / ゴミ箱へ移動） */
function RecordMenu({ v }) {
  return (
    <div onClick={v.closeRecMenu} style={{ position: 'absolute', inset: 0, zIndex: 9, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: '#fff', borderRadius: '22px 22px 0 0', padding: '10px 14px calc(14px + env(safe-area-inset-bottom))', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ width: 38, height: 4, borderRadius: 999, background: '#e4e1d8', margin: '2px auto 12px' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '2px 6px 12px' }}>
          <span style={{ fontSize: 22, flex: '0 0 auto' }}>{v.recMenuGlyph}</span>
          <div style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 800, lineHeight: 1.35 }}>{v.recMenuTitle}</div>
        </div>
        <button onClick={v.recMenuEdit} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 11, border: 'none', background: '#f7f4ec', borderRadius: 13, padding: '13px 14px', fontSize: 14, fontWeight: 700, color: '#1b1b18', cursor: 'pointer', marginBottom: 8 }}>
          <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 20, color: '#55554e' }}>edit</span>編集する
        </button>
        <button onClick={v.recMenuTrash} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 11, border: 'none', background: '#fdeef0', borderRadius: 13, padding: '13px 14px', fontSize: 14, fontWeight: 700, color: '#c0395e', cursor: 'pointer' }}>
          <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 20, color: '#c0395e' }}>delete</span>{v.recMenuIsLog ? '削除' : 'ゴミ箱へ移動' + (v.recMenuIsPlan ? '（予定ごと）' : '')}
        </button>
        <button onClick={v.closeRecMenu} style={{ width: '100%', marginTop: 10, border: 'none', background: 'none', padding: '12px 0', fontSize: 13.5, fontWeight: 700, color: '#8a8a82', cursor: 'pointer' }}>キャンセル</button>
      </div>
    </div>
  );
}

/* タスクの編集: 名前の変更＋行動との紐づけ（チェック時にその行動として記録される） */
const stepBtn = (on) => ({ width: 34, height: 34, borderRadius: 10, border: '1.5px solid #e4e1d8', background: '#fff', fontFamily: 'Material Symbols Rounded', fontSize: 20, color: '#1b1b18', cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.3, padding: 0, flex: '0 0 auto' });
export function TaskEditPopup({ v }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 9, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
      <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '16px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>{v.taskEditIsNew ? 'タスクを追加' : 'タスクを編集'}</div>
          <button onClick={v.closeTaskEdit} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>タスク名</div>
        <input value={v.taskEditTitle} onChange={v.onTaskEditTitle} autoFocus={v.taskEditIsNew} placeholder="例：レポート提出、皿洗い" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>行動と紐づけ<span style={{ fontSize: 10.5, color: '#9d9b91', marginLeft: 6 }}>チェックしたらこの行動として記録</span></div>
        {v.taskEditLinkName ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, background: '#fbfdf0', border: '2px solid #c4de52', borderRadius: 12, padding: '10px 12px' }}>
            <span style={{ flex: 1, fontSize: 13.5, fontWeight: 700 }}>{v.taskEditLinkName}</span>
            <button onClick={v.clearTaskLink} style={{ border: '1.5px solid #e4e1d8', background: '#fff', borderRadius: 999, padding: '6px 10px', fontSize: 11, fontWeight: 700, color: '#55554e', cursor: 'pointer' }}>はずす</button>
          </div>
        ) : (
          <>
            <input value={v.taskEditKw} onChange={v.onTaskEditKw} placeholder="行動をけんさく（例：皿洗い）" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '11px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 14, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 6, maxHeight: 180, overflowY: 'auto' }} className="nos">
              {v.taskEditResults.map((r, i) => (
                <button key={i} onClick={r.onPick} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 4px', border: 'none', borderBottom: '1px solid #f1efe8', background: 'none', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ display: 'inline-flex' }}><Emo e={r.glyph} size={18} /></span>
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#1b1b18' }}>{r.name}</span>
                  <span style={{ ...mono, fontSize: 11, fontWeight: 700, color: '#f5994e' }}>{r.fatText}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {/* 時間（チェックしたとき、この長さの記録になる。紐づけた行動があれば絵文字の数も） */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#55554e', flex: 1 }}>時間</span>
          <button onClick={v.taskMinDec} aria-label="短く" style={stepBtn(v.taskMinCanDec)}>remove</button>
          <span style={{ minWidth: 84, textAlign: 'center', fontSize: 15, fontWeight: 800, color: '#1b1b18' }}>{v.taskEditMinText}{v.taskEditFat && <span style={{ ...mono, fontSize: 12, fontWeight: 700, color: '#f5994e', marginLeft: 6 }}>{v.taskEditFat}</span>}</span>
          <button onClick={v.taskMinInc} aria-label="長く" style={stepBtn(v.taskMinCanInc)}>add</button>
        </div>
        <button onClick={v.saveTaskEdit} style={{ width: '100%', marginTop: 16, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 15, padding: 14, cursor: 'pointer' }}>{v.taskEditIsNew ? '追加する' : 'ほぞんする'}</button>
        {!v.taskEditIsNew && (
          <button onClick={v.deleteTaskEdit} style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, border: '1.5px solid #e4e1d8', borderRadius: 12, background: '#fff', color: '#b4645a', fontWeight: 700, fontSize: 13, padding: '11px 0', cursor: 'pointer' }}>
            <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 18 }}>delete</span>このタスクを消す
          </button>
        )}
      </div>
    </div>
  );
}

/* 翌朝（睡眠記録時）の継続確認: いま続いている調子がまだ続いているか */
function BuffCheckSheet({ v }) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 9, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="nos" style={{ width: '100%', maxHeight: '88%', overflowY: 'auto', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 18px 22px', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ textAlign: 'center', fontSize: 15, fontWeight: 900 }}>いまの調子、まだ続いてる？</div>
        <div style={{ fontSize: 11.5, color: '#8a8a82', textAlign: 'center', marginTop: 6, lineHeight: 1.6 }}>おさまったものはオフにします。続いていればそのまま寝てOK</div>
        <div style={{ marginTop: 14 }}>
          {v.buffCheckRows.map(b => (
            <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 11, background: '#fff', border: '1px solid #f1efe8', borderRadius: 14, padding: '11px 13px', marginBottom: 8 }}>
              <Emo e={b.glyph} size={26} />
              <span style={{ flex: 1, fontSize: 13.5, fontWeight: 700 }}>{b.name}</span>
              <button onClick={b.onEnd} style={{ border: '1.5px solid #e4e1d8', background: '#fff', borderRadius: 999, padding: '7px 13px', fontSize: 12, fontWeight: 700, color: '#55554e', cursor: 'pointer' }}>おさまった</button>
            </div>
          ))}
        </div>
        <button onClick={v.finishBuffCheck} style={{ width: '100%', marginTop: 8, border: 'none', borderRadius: 14, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 16, padding: 16, cursor: 'pointer' }}>これで睡眠の記録へ</button>
      </div>
    </div>
  );
}

/* いまの調子（バフ・デバフ）: 体・心の疲労/回復に一時的な倍率がかかる */
export function BuffSheet({ v }) {
  const section = (kind, label) => (
    <React.Fragment key={kind}>
      <div style={{ ...mono, fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: '#8a8a82', margin: '14px 2px 6px' }}>{label}</div>
      <div style={{ border: '1px solid #f1efe8', borderRadius: 14, overflow: 'hidden' }}>
        {v.buffChoices.filter(b => b.kind === kind).map((b, i, arr) => (
          <div key={b.id} style={{ borderBottom: i < arr.length - 1 ? '1px solid #f1efe8' : 'none', background: b.on ? '#fbfdf0' : '#fff' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 13px' }}>
              <Emo e={b.glyph} size={26} />
              <div onClick={b.onEdit || undefined} style={{ flex: 1, minWidth: 0, cursor: b.onEdit ? 'pointer' : 'default' }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{b.name}{b.count > 1 && <span style={{ ...mono, fontSize: 10, fontWeight: 700, color: b.kind === 'debuff' ? '#a33e6d' : '#5a7500', marginLeft: 5 }}>×{b.count}</span>}{b.onEdit && <span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 13, color: '#8a8a82', marginLeft: 5, verticalAlign: 'middle' }}>edit</span>}</div>
                <div style={{ fontSize: 10.5, color: '#9d9b91', marginTop: 1 }}>{b.desc}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                  {b.effects.map((e, ei) => (
                    <span key={ei} style={{ ...mono, fontSize: 9, background: b.kind === 'debuff' ? '#ffe3ef' : '#eef7cc', color: b.kind === 'debuff' ? '#a33e6d' : '#5a7500', borderRadius: 5, padding: '2px 6px' }}>{e}</span>
                  ))}
                </div>
              </div>
              {b.on && <button onClick={b.onAdd} title="同じものをもう1つ" style={{ width: 26, height: 26, borderRadius: '50%', border: '1.5px solid #d8d5cb', background: '#fff', fontSize: 15, color: '#7a9a00', cursor: 'pointer', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>＋</button>}
              <button onClick={b.onToggle} style={{ width: 44, height: 26, borderRadius: 999, border: 'none', background: b.on ? '#c4f000' : '#e4e1d8', position: 'relative', cursor: 'pointer', flex: '0 0 auto' }}>
                <span style={{ position: 'absolute', top: 3, left: b.on ? 22 : 3, width: 20, height: 20, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
              </button>
            </div>
            {/* 2個目以降のインスタンス（重複ぶん） */}
            {(b.instances || []).map((ins) => (
              <div key={ins.iid} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 13px 7px 50px', borderTop: '1px dashed #eee9dc' }}>
                <div onClick={ins.onEdit} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>{ins.title}</span>
                  <span style={{ ...mono, fontSize: 10, color: '#9d9b91', marginLeft: 6 }}>{ins.period}</span>
                </div>
                <button onClick={ins.onRemove} style={{ border: 'none', background: 'none', fontSize: 15, color: '#c9c7bf', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </React.Fragment>
  );
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 8, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="nos" style={{ width: '100%', maxHeight: '88%', overflowY: 'auto', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 18px 22px', boxShadow: '0 -12px 40px rgba(27,27,24,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>いまの調子</div>
          <button onClick={v.closeBuffs} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <div style={{ fontSize: 11.5, color: '#8a8a82', textAlign: 'center', marginTop: 6, lineHeight: 1.6 }}>オンにしている間、これからの記録の疲労・回復にかかります</div>
        {v.activeSymptomBuffs.length > 0 && (
          <React.Fragment>
            <div style={{ ...mono, fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: '#8a8a82', margin: '14px 2px 6px' }}>体調（記録から自動）</div>
            <div style={{ border: '1px solid #f1efe8', borderRadius: 14, overflow: 'hidden' }}>
              {v.activeSymptomBuffs.map((b, i, arr) => (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 13px', borderBottom: i < arr.length - 1 ? '1px solid #f1efe8' : 'none', background: '#fff' }}>
                  <Emo e={b.glyph} size={24} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{b.name}</div>
                    <div style={{ fontSize: 10.5, color: '#9d9b91', marginTop: 1 }}>つらさ：{b.level}</div>
                  </div>
                  <button onClick={b.onRemove} style={{ border: '1.5px solid #e4e1d8', background: '#fff', borderRadius: 999, padding: '7px 12px', fontSize: 11.5, fontWeight: 700, color: '#55554e', cursor: 'pointer' }}>おさまった</button>
                </div>
              ))}
            </div>
          </React.Fragment>
        )}
        {section('debuff', 'デバフ（つらい状態）')}
        {section('buff', 'バフ（いい状態）')}
      </div>
      {v.buffCfgOpen && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 10, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
          <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '16px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>
                <Emo e={v.buffCfgGlyph} size={22} />{v.buffCfgPreset}
              </div>
              <button onClick={v.closeBuffCfg} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>タイトル（じぶんの言葉でOK）</div>
            <input value={v.buffCfgTitle} onChange={v.onBuffCfgTitle} placeholder="例：就活しんどい期" style={{ width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, fontWeight: 700, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' }} />
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 14, color: '#55554e' }}>期間</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
              {v.buffCfgPeriods.map(pp => (
                <button key={pp.key} onClick={pp.onPick} style={{ border: pp.on ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', background: pp.on ? '#fbfdf0' : '#fff', borderRadius: 999, padding: '8px 14px', fontSize: 12.5, fontWeight: pp.on ? 900 : 700, cursor: 'pointer' }}>{pp.label}</button>
              ))}
            </div>
            <div style={{ fontSize: 11, color: '#b4b2a8', marginTop: 10, lineHeight: 1.6 }}>期間が終わると自動でオフになります（「ずっと」は手動でオフ）</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button onClick={v.closeBuffCfg} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>キャンセル</button>
              <button onClick={v.saveBuffCfg} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>オンにする</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
