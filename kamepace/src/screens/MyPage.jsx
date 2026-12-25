import React from 'react';

const mono = { fontFamily: "'Space Mono',monospace" };
const label = { ...mono, fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: '#8a8a82', margin: '18px 6px 8px' };
const card = { background: '#fff', borderRadius: 16, boxShadow: '0 1px 3px rgba(27,27,24,.05)', overflow: 'hidden' };
const linkOffBtn = { flex: '0 0 auto', marginLeft: 8, border: '1.5px solid #e4e1d8', borderRadius: 999, background: '#fff', color: '#8a8a82', fontSize: 10.5, fontWeight: 700, padding: '4px 10px', cursor: 'pointer', fontFamily: 'inherit' };
const row = (last) => ({ display: 'flex', alignItems: 'center', gap: 11, padding: '13px 15px', borderBottom: last ? 'none' : '1px solid #f1efe8' });

/* iOS風トグルスイッチ */
function Toggle({ on, onClick }) {
  return (
    <button onClick={onClick} aria-pressed={on} style={{ width: 46, height: 27, borderRadius: 999, border: 'none', cursor: 'pointer', padding: 0, flex: '0 0 auto', background: on ? '#c4f000' : '#d8d5cb', position: 'relative', transition: 'background .2s' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 22 : 3, width: 21, height: 21, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(27,27,24,.3)', transition: 'left .2s' }} />
    </button>
  );
}

/* 研究への協力: 参加中・停止中・未参加の表示と操作 */
function ResearchCard({ v, onJoin, onChange }) {
  const r = v.research;
  const [del, setDel] = React.useState(false); // 削除の確認
  const hm = (ts) => { const d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const btn = (main) => ({ border: main ? 'none' : '1.5px solid #e4e1d8', borderRadius: 10, background: main ? '#1b1b18' : '#fff', color: main ? '#fff' : '#55554e', fontSize: 12, fontWeight: 800, padding: '7px 12px', cursor: 'pointer', fontFamily: 'inherit' });
  if (!r || !r.code) {
    return (
      <div style={card}>
        <button onClick={onJoin} style={{ ...row(true), width: '100%', border: 'none', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
          <span style={{ fontSize: 16 }}>🔬</span>
          <span style={{ flex: 1, fontSize: 14 }}>参加する</span>
          <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
        </button>
      </div>
    );
  }
  return (
    <div style={{ ...card, padding: '12px 15px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 16 }}>🔬</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14 }}>{r.on ? '参加中' : '停止中'}<span style={{ ...mono, fontSize: 12, fontWeight: 700, marginLeft: 8 }}>{r.code}</span></div>
          {r.on && r.lastSent && <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 2 }}>送信 {hm(r.lastSent)}</div>}
        </div>
        {r.on ? <button onClick={v.stopResearch} style={btn(false)}>やめる</button> : <button onClick={onJoin} style={btn(true)}>再開する</button>}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
        {del ? <>
          <button onClick={() => setDel(false)} style={btn(false)}>やめる</button>
          <button onClick={() => { setDel(false); v.deleteResearch(); }} style={{ ...btn(false), borderColor: '#b4645a', color: '#b4645a' }}>本当に削除する</button>
        </> : <>
          <button onClick={onChange} style={btn(false)}>IDを変える</button>
          <button onClick={() => setDel(true)} style={{ ...btn(false), borderColor: '#e8c9c4', color: '#b4645a' }}>送ったデータを削除</button>
        </>}
      </div>
    </div>
  );
}

/* 参加の同意（協力者IDを入れて始める） */
function ResearchJoin({ v, onClose, change }) {
  const [code, setCode] = React.useState(change ? '' : (v.research && v.research.code) || '');
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const go = async () => { setBusy(true); const e = await v.joinResearch(code); setBusy(false); if (e) setErr(e); else onClose(); };
  const li = { fontSize: 12.5, lineHeight: 1.7, color: '#1b1b18' };
  return (
    <div onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 12, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: '#fff', borderRadius: '22px 22px 0 0', padding: '18px 20px calc(20px + env(safe-area-inset-bottom))' }}>
        <div style={{ fontSize: 16, fontWeight: 900, marginBottom: 10 }}>研究への協力</div>
        <div style={{ ...li, fontWeight: 800, color: '#55554e', fontSize: 11.5 }}>送るもの（数値だけ）</div>
        <div style={li}>疲労度の推移・朝夜の記録（体調・気分・疲労度）・生活必須行動とやりたいことの実施回数・カテゴリ別の回数と時間・画面ごとの利用時間・記録やつぶやきの数</div>
        <div style={{ ...li, fontWeight: 800, color: '#55554e', fontSize: 11.5, marginTop: 8 }}>送らないもの</div>
        <div style={li}>予定の名前・自分で作った行動の名前・メモなどの文章</div>
        <div style={{ ...li, marginTop: 8 }}>いつでもやめられ、送ったデータは削除できます。</div>
        {!v.user ? (
          <button onClick={v.openAuth} style={{ width: '100%', marginTop: 16, border: 'none', borderRadius: 14, background: '#1b1b18', color: '#fff', fontWeight: 800, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>ログインして参加する</button>
        ) : <>
          <input value={code} onChange={(e) => { setCode(e.target.value); setErr(''); }} placeholder={change ? "新しい協力者ID（例: C01）" : "協力者ID（例: A01）"} autoCapitalize="characters"
            style={{ width: '100%', boxSizing: 'border-box', marginTop: 16, height: 46, borderRadius: 12, border: '1.5px solid #e4e1d8', fontSize: 16, fontWeight: 800, padding: '0 14px', fontFamily: "'Space Mono',monospace" }} />
          {err && <div style={{ fontSize: 12, color: '#b4645a', fontWeight: 700, marginTop: 6 }}>{err}</div>}
          <button onClick={busy || !code.trim() ? undefined : go} style={{ width: '100%', marginTop: 12, border: 'none', borderRadius: 14, background: code.trim() && !busy ? '#c4f000' : '#e4e1d8', color: code.trim() && !busy ? '#2f3a00' : '#a5a39a', fontWeight: 900, fontSize: 15, padding: '14px 0', cursor: 'pointer' }}>{busy ? '送信中…' : '同意して始める'}</button>
        </>}
      </div>
    </div>
  );
}

export default function MyPage({ v }) {
  const u = v.user;
  const [join, setJoin] = React.useState(false);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#f7f4ec' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 20px 12px' }}>
        <button onClick={v.goHome} style={{ background: 'none', border: 'none', fontSize: 19, color: '#8a8a82', cursor: 'pointer' }}>‹</button>
        <div style={{ fontSize: 16, fontWeight: 700 }}>マイページ</div>
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '0 16px 24px' }}>
        {/* profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 13, background: '#fff', borderRadius: 16, padding: '14px 15px', boxShadow: '0 1px 3px rgba(27,27,24,.05)' }}>
          <div style={{ width: 48, height: 48, flex: '0 0 auto', borderRadius: 13, background: '#c4f000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>🐢</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            {/* 名前を7回つづけてタップすると開発者モードの切り替え */}
            <div onClick={v.tapDevSecret} style={{ fontSize: 15, fontWeight: 900, userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent' }}>{u ? (u.displayName || 'ほどほどふぉーと') : 'ゲスト'}</div>
            <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 2 }}>{u ? (u.email || '') : 'ログインするとクラウドに保存されます'}</div>
          </div>
          {u ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: '#eef7cc', borderRadius: 999, padding: '5px 10px', fontSize: 10.5, fontWeight: 700, color: '#2f3a00', flex: '0 0 auto' }}>🔗 {u.providerData && u.providerData.some(p => p.providerId === 'google.com') ? 'Google' : 'メール'}</span>
          ) : (
            <button onClick={v.openAuth} style={{ border: 'none', background: '#1b1b18', color: '#fff', borderRadius: 999, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', flex: '0 0 auto' }}>ログイン</button>
          )}
        </div>
        {v.devMode && <>
          <div style={label}>開発者</div>
          <div style={card}>
            <button onClick={v.goIkoiEdit} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
              <span style={{ fontSize: 16 }}>💬</span>
              <span style={{ flex: 1, fontSize: 14 }}>いこいさん編集</span>
              <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
            </button>
            <button onClick={v.goResearchAdmin} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
              <span style={{ fontSize: 16 }}>📊</span>
              <span style={{ flex: 1, fontSize: 14 }}>研究データ</span>
              <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
            </button>
            <FlipSettings v={v} />
          </div>
        </>}
        <div style={label}>きろく</div>
        <div style={card}>
          <button onClick={v.goSlotTimes} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🕘</span>
            <span style={{ flex: 1, fontSize: 14 }}>枠のじかん</span>
            <span style={{ ...mono, fontSize: 11.5, color: '#8a8a82' }}>{v.slotTimesSub}時</span>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <button onClick={v.goCatsManage} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🏷</span>
            <span style={{ flex: 1, fontSize: 14 }}>カテゴリの管理</span>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <button onClick={v.goTemplates} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>📋</span>
            <span style={{ flex: 1, fontSize: 14 }}>テンプレート</span>
            {v.templateRows.length > 0 && <span style={{ ...mono, fontSize: 11.5, color: '#8a8a82' }}>{v.templateRows.length}件</span>}
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <button onClick={v.goBuffLog} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🎭</span>
            <span style={{ flex: 1, fontSize: 14 }}>調子の記録（バフ・デバフ）</span>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <button onClick={v.goTrash} style={{ ...row(true), width: '100%', border: 'none', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🗑</span>
            <span style={{ flex: 1, fontSize: 14 }}>ゴミ箱</span>
            {v.trashCount > 0 && <span style={{ ...mono, fontSize: 11.5, color: '#8a8a82' }}>{v.trashCount}件</span>}
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
        </div>
        <div style={label}>つかれの計算</div>
        <div style={card}>
          <button onClick={v.goSensitivity} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>💪</span>
            <span style={{ flex: 1, fontSize: 14 }}>疲れやすさの調整</span>
            <span style={{ ...mono, fontSize: 11.5, color: '#8a8a82' }}>{v.sensSub}</span>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <button onClick={v.goCycle} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🌙</span>
            <span style={{ flex: 1, fontSize: 14 }}>生理の反映</span>
            <span style={{ ...mono, fontSize: 11.5, color: v.cycPhaseNow && v.cycPhaseNow !== 'normal' ? '#a33e6d' : '#8a8a82' }}>{v.cycleStatus}</span>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <div style={{ ...row(true), background: '#fff' }}>
            <button onClick={v.gcalAutoOn} style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 0, border: 'none', background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: 'inherit' }}>
              <span style={{ fontSize: 16 }}>📅</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14 }}>Googleカレンダー</span>
                {v.gcalStatusText && <span style={{ ...mono, fontSize: 10.5, color: '#9d9b91' }}>{v.gcalStatusText}</span>}
              </span>
              <span style={{ display: 'inline-flex', background: v.user && v.gcalLinked && !v.gcalLinkBad ? '#eef7cc' : '#f1efe8', borderRadius: 999, padding: '4px 10px', fontSize: 10.5, fontWeight: 700, color: v.user && v.gcalLinked && !v.gcalLinkBad ? '#2f3a00' : '#8a8a82', flex: '0 0 auto' }}>{!v.user ? 'ログインで連携' : (!v.gcalLinked || v.gcalLinkBad) ? (v.gcalLinkBad ? 'つなぎ直す' : '連携する') : '🟢 いま取り込む'}</span>
            </button>
            {v.user && v.gcalLinked && <button onClick={() => v.openLinkOff('google')} style={linkOffBtn}>解除</button>}
          </div>
        </div>
        <div style={label}>れんけい</div>
        <div style={card}>
          <div style={{ ...row(true), background: '#fff' }}>
            <button onClick={v.mylifeOff ? v.mlcOn : v.syncMylifecore} style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 0, border: 'none', background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: 'inherit' }}>
              <span style={{ fontSize: 16 }}>🗓️</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14 }}>mylifecore</span>
                <span style={{ ...mono, fontSize: 10.5, color: '#9d9b91' }}>{v.mylifeStatusText}</span>
              </span>
              {v.mylifeConnected
                ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#eef7cc', borderRadius: 999, padding: '4px 10px', fontSize: 10.5, fontWeight: 700, color: '#2f3a00', flex: '0 0 auto' }}>🟢 いま同期</span>
                : <span style={{ display: 'inline-flex', background: '#f1efe8', borderRadius: 999, padding: '4px 10px', fontSize: 10.5, fontWeight: 700, color: '#8a8a82', flex: '0 0 auto' }}>{v.mylifeOff ? '連携する' : 'ログインで連携'}</span>}
            </button>
            {v.mylifeConnected && <button onClick={() => v.openLinkOff('mlc')} style={linkOffBtn}>解除</button>}
          </div>
        </div>
        {/* 連携の解除: 取り込んだものを残すか、これからの分も消すかを選ぶ */}
        {v.linkOff && (
          <div onClick={v.closeLinkOff} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 320, background: '#fff', borderRadius: 18, padding: '18px 16px 14px', boxShadow: '0 12px 32px rgba(27,27,24,.25)' }}>
              <div style={{ fontSize: 15, fontWeight: 900, marginBottom: 14 }}>{v.linkOff === 'mlc' ? 'mylifecore' : 'Googleカレンダー / ToDo'}の連携を解除</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button onClick={() => v.doLinkOff(false)} style={{ border: 'none', borderRadius: 12, background: '#1b1b18', color: '#fff', fontSize: 14, fontWeight: 800, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' }}>解除（取り込んだものは残す）</button>
                <button onClick={() => v.doLinkOff(true)} style={{ border: 'none', borderRadius: 12, background: '#fdeef0', color: '#c0395e', fontSize: 14, fontWeight: 800, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' }}>解除して、今日からの予定・タスクも消す</button>
                <button onClick={v.closeLinkOff} style={{ border: '1.5px solid #e4e1d8', borderRadius: 12, background: '#fff', color: '#55554e', fontSize: 13.5, fontWeight: 800, padding: '9px 0', cursor: 'pointer', fontFamily: 'inherit' }}>やめる</button>
              </div>
            </div>
          </div>
        )}
        <div style={label}>研究への協力</div>
        <ResearchCard v={v} onJoin={() => setJoin(true)} onChange={() => setJoin('change')} />
        <div style={label}>ヘルプ</div>
        <div style={card}>
          {v.tutorialOn && <button onClick={v.startTutorial} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🎓</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>操作チュートリアル</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>サンプルの1日で記録〜睡眠までを体験</div>
            </div>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>}
          <button onClick={v.redoOnboard} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>🐢</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>はじめの質問をやりなおす</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>職業・疲れやすさの設定（約1分）</div>
            </div>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
          <button onClick={v.goHelp} style={{ ...row(true), width: '100%', border: 'none', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 16 }}>📖</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>ペルソナ別・1日のシミュレーション</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>3人の1日で疲労のたまり方を見る</div>
            </div>
            <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
          </button>
        </div>
        <div style={label}>ひょうじ</div>
        <div style={card}>
          <div style={row()}>
            <span style={{ fontSize: 16 }}>🚩</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>さいしょの画面</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>アプリを開いたとき出る画面</div>
            </div>
            <div style={{ display: 'flex', gap: 0, background: '#efece3', borderRadius: 10, padding: 3, flex: '0 0 auto' }}>
              <button onClick={v.setMainShaka} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.mainScreen === 'shaka' ? '#1b1b18' : 'transparent', color: v.mainScreen === 'shaka' ? '#fff' : '#8a8a82' }}>シャカ</button>
              <button onClick={v.setMainHome} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.mainScreen === 'home' ? '#1b1b18' : 'transparent', color: v.mainScreen === 'home' ? '#fff' : '#8a8a82' }}>記録</button>
            </div>
          </div>
          <div style={row(true)}>
            <span style={{ fontSize: 16 }}>🌀</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>背景のシャカ</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>絵文字を動かすか固定するか</div>
            </div>
            <div style={{ display: 'flex', gap: 0, background: '#efece3', borderRadius: 10, padding: 3, flex: '0 0 auto' }}>
              <button onClick={v.setMotionFixed} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.motionFixedBg, color: v.motionFixedColor }}>固定</button>
              <button onClick={v.setMotionMove} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.motionMoveBg, color: v.motionMoveColor }}>動かす</button>
            </div>
          </div>
          <div style={row(true)}>
            <span style={{ fontSize: 16 }}>🐾</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>キャラクター</div>
            </div>
            <div style={{ display: 'flex', gap: 0, background: '#efece3', borderRadius: 10, padding: 3, flex: '0 0 auto' }}>
              {v.charas.map(c => <button key={c.id} onClick={() => v.setChara(c.id)} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.chara === c.id ? '#1b1b18' : 'transparent', color: v.chara === c.id ? '#fff' : '#8a8a82' }}>{c.name}</button>)}
            </div>
          </div>
          <div style={row(true)}>
            <span style={{ fontSize: 16 }}>🌤️</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>天気の地域</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>天気: Open-Meteo.com</div>
            </div>
            <select value={v.weatherArea} onChange={(e) => v.setWeatherArea(e.target.value)} aria-label="天気の地域"
              style={{ flex: '0 0 auto', border: 'none', borderRadius: 10, background: '#efece3', padding: '7px 10px', fontSize: 13, fontWeight: 700, color: '#1b1b18', fontFamily: 'inherit' }}>
              <option value="">表示しない</option>
              {v.weatherAreas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div style={row(true)}>
            <span style={{ fontSize: 16 }}>🎨</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>カテゴリの色</div>
            </div>
            <div style={{ display: 'flex', gap: 0, background: '#efece3', borderRadius: 10, padding: 3, flex: '0 0 auto' }}>
              <button onClick={v.setCatSoft} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.catPalette === 'soft' ? '#1b1b18' : 'transparent', color: v.catPalette === 'soft' ? '#fff' : '#8a8a82' }}>やさしい</button>
              <button onClick={v.setCatVivid} style={{ border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: v.catPalette === 'vivid' ? '#1b1b18' : 'transparent', color: v.catPalette === 'vivid' ? '#fff' : '#8a8a82' }}>カラフル</button>
            </div>
          </div>
        </div>
        <div style={label}>いぬ</div>
        <div style={card}>
          <div style={row(true)}>
            <span style={{ fontSize: 16 }}>🎂</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>いぬの誕生日</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>前の日に プレゼントをえらべます</div>
            </div>
            <BirthdayBtn v={v} />
          </div>
        </div>
        <div style={label}>サンプル（デモ）</div>
        <div style={card}>
          <div style={row()}>
            <span style={{ fontSize: 16 }}>🎒</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>サンプルデータを表示</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>デザイン学部2年の1年ぶん（毎年くりかえし）</div>
            </div>
            <Toggle on={v.sampleMode} onClick={v.toggleSample} />
          </div>
          <div style={row(true)}>
            <span style={{ fontSize: 16 }}>🩸</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14 }}>生理周期をふくめる</div>
              <div style={{ ...mono, fontSize: 10.5, color: '#8a8a82', marginTop: 1 }}>PMSでメンタル↓・生理中はお腹が痛い</div>
            </div>
            <Toggle on={v.sampleCycleOn} onClick={v.toggleSampleCycle} />
          </div>
        </div>
        {u && (
          <button onClick={v.doLogout} style={{ display: 'block', width: '100%', marginTop: 18, textAlign: 'center', fontSize: 12, color: '#8a8a82', fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer' }}>ログアウト</button>
        )}
      </div>
      {v.authOpen && <AuthGate v={v} />}
      {join && <ResearchJoin v={v} change={join === 'change'} onClose={() => setJoin(false)} />}
    </div>
  );
}

/* いぬの誕生日（年はどれでもOK）: 日付をえらぶ */
function BirthdayBtn({ v }) {
  const ref = React.useRef(null);
  const b = v.dogBirthday, y = new Date().getFullYear();
  const open = () => { const el = ref.current; if (!el) return; try { el.showPicker(); } catch (e) { el.focus(); el.click(); } };
  return (
    <span style={{ position: 'relative', flex: '0 0 auto' }}>
      <button onClick={open} style={{ border: 'none', background: 'none', fontSize: 13, fontWeight: 800, color: '#1b1b18', cursor: 'pointer', fontFamily: 'inherit', padding: '6px 4px' }}>{b ? Number(b.slice(0, 2)) + '月' + Number(b.slice(3)) + '日' : '決める'}</button>
      <input ref={ref} type="date" value={b ? y + '-' + b : ''} onChange={(e) => { const d = e.target.value; if (d) v.setDogBirthday(d.slice(5)); }} aria-label="いぬの誕生日"
        style={{ position: 'absolute', right: 0, bottom: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
    </span>
  );
}

/* ログイン（Google / メール＋パスワード）。ゲスト継続可 */
function AuthGate({ v }) {
  const input = { width: '100%', marginTop: 8, background: '#efece3', border: 'none', borderRadius: 12, padding: '12px 14px', fontFamily: "'Zen Kaku Gothic New',sans-serif", fontSize: 15, color: '#1b1b18', boxSizing: 'border-box', outline: 'none' };
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 10, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
      <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '18px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 900, paddingLeft: 28 }}>ログイン</div>
          <button onClick={v.closeAuth} style={{ width: 28, height: 28, background: 'none', border: 'none', fontSize: 18, color: '#55554e', cursor: 'pointer', flex: '0 0 auto' }}>✕</button>
        </div>
        <button onClick={v.doLoginGoogle} disabled={v.authBusy} style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 16, border: '1.5px solid #e4e1d8', borderRadius: 13, background: '#fff', fontSize: 14, fontWeight: 700, padding: '13px 0', cursor: 'pointer' }}>
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" style={{ width: 18, height: 18 }} />
          Googleでログイン
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0 2px' }}>
          <span style={{ flex: 1, height: 1, background: '#f1efe8' }} />
          <span style={{ ...mono, fontSize: 10, color: '#b4b2a8' }}>OR</span>
          <span style={{ flex: 1, height: 1, background: '#f1efe8' }} />
        </div>
        {/* メール ／ 実験番号 */}
        <div style={{ display: 'flex', background: '#efece3', borderRadius: 999, padding: 3, marginTop: 10 }}>
          {[['email', 'メール'], ['code', '実験番号']].map(([k, n]) => <button key={k} onClick={() => v.setAuthMode(k)} style={{ flex: 1, border: 'none', borderRadius: 999, padding: '7px 0', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', background: v.authMode === k ? '#1b1b18' : 'transparent', color: v.authMode === k ? '#fff' : '#55554e', fontFamily: 'inherit' }}>{n}</button>)}
        </div>
        {v.authMode === 'code' ? <>
          <input value={v.authCode} onChange={v.onAuthCode} onKeyDown={(e) => { if (e.key === 'Enter') v.doLoginCode(); }} placeholder="実験番号（例: A01）" autoCapitalize="characters" style={{ ...input, ...mono, fontWeight: 800 }} />
          {v.authErr && <div style={{ fontSize: 12, color: '#d9534f', marginTop: 10, lineHeight: 1.5 }}>{v.authErr}</div>}
          <button onClick={v.doLoginCode} disabled={v.authBusy} style={{ width: '100%', marginTop: 16, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '13px 0', cursor: 'pointer' }}>ログイン</button>
        </> : <>
          <input type="email" value={v.authEmail} onChange={v.onAuthEmail} placeholder="メールアドレス" style={input} />
          <input type="password" value={v.authPass} onChange={v.onAuthPass} placeholder="パスワード（6文字以上）" style={input} />
          {v.authErr && <div style={{ fontSize: 12, color: '#d9534f', marginTop: 10, lineHeight: 1.5 }}>{v.authErr}</div>}
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button onClick={v.doSignupEmail} disabled={v.authBusy} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '13px 0', cursor: 'pointer' }}>新規登録</button>
            <button onClick={v.doLoginEmail} disabled={v.authBusy} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '13px 0', cursor: 'pointer' }}>ログイン</button>
          </div>
        </>}
        <button onClick={v.closeAuth} style={{ display: 'block', width: '100%', marginTop: 14, textAlign: 'center', fontSize: 12, color: '#8a8a82', fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer' }}>ゲストのままつかう</button>
      </div>
    </div>
  );
}

/* Galaxy Z Flip 用の表示（開発者だけの先行体験）: オン/オフと、サブディスプレイ・折り目の微調整 */
const DevToggle = ({ on }) => (
  <span style={{ width: 40, height: 24, borderRadius: 12, background: on ? '#c4f000' : '#e4e1d8', position: 'relative', flex: '0 0 auto', transition: 'background .2s' }}>
    <span style={{ position: 'absolute', top: 3, left: on ? 19 : 3, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)' }} />
  </span>
);
const KIND = { cover: 'サブ', fold: '折り', null: '通常' };
function FlipSettings({ v }) {
  const c = v.flipCfg, set = v.setFlip;
  const seg = (opts, cur, k) => (
    <div style={{ display: 'flex', background: '#f1efe8', borderRadius: 10, padding: 2, gap: 2 }}>
      {opts.map(([val, text]) => <button key={val} onClick={() => set({ [k]: val })} style={{ border: 'none', borderRadius: 8, padding: '5px 9px', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', background: cur === val ? '#fff' : 'transparent', color: cur === val ? '#1b1b18' : '#8a8a82' }}>{text}</button>)}
    </div>
  );
  const slider = (text, k, min, max, step, unit) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 15px' }}>
      <span style={{ width: 70, fontSize: 12.5, color: '#55554e', flex: '0 0 auto' }}>{text}</span>
      <input type="range" min={min} max={max} step={step} value={c[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} style={{ flex: 1, minWidth: 0, accentColor: '#1b1b18' }} />
      <span style={{ ...mono, width: 44, textAlign: 'right', fontSize: 11, color: '#8a8a82', flex: '0 0 auto' }}>{c[k]}{unit}</span>
    </div>
  );
  return (
    <>
      <button onClick={() => set({ tab: !c.tab })} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
        <span style={{ fontSize: 16 }}>🖥</span>
        <span style={{ flex: 1, fontSize: 14 }}>iPad 表示</span>
        <DevToggle on={c.tab} />
      </button>
      {c.tab && (
        <button onClick={v.goIpadTest} style={{ ...row(), width: '100%', border: 'none', borderBottom: '1px solid #f1efe8', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', paddingLeft: 42 }}>
          <span style={{ flex: 1, fontSize: 13.5 }}>インタラクティブテスト</span>
          <span style={{ fontSize: 16, color: '#c9c7bf' }}>›</span>
        </button>
      )}
      <button onClick={() => set({ on: !c.on })} style={{ ...row(!c.on), width: '100%', border: 'none', borderBottom: c.on ? '1px solid #f1efe8' : 'none', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
        <span style={{ fontSize: 16 }}>📱</span>
        <span style={{ flex: 1, fontSize: 14 }}>Z Flip 表示</span>
        {c.on && <span style={{ ...mono, fontSize: 11, color: '#8a8a82' }}>{KIND[v.flipKind]} {window.innerWidth}×{window.innerHeight}</span>}
        <DevToggle on={c.on} />
      </button>
      {c.on && (
        <div style={{ padding: '6px 0 10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 15px' }}>
            <span style={{ fontSize: 12.5, color: '#55554e' }}>表示</span>
            {seg([['auto', '自動'], ['cover', 'サブ'], ['fold', '折り']], c.mode, 'mode')}
          </div>
          {slider('ナビの幅', 'railW', 40, 90, 2, 'px')}
          {slider('下の帯', 'navH', 0, 140, 2, 'px')}
          {slider('画面の幅', 'baseW', 300, 430, 5, 'px')}
          {slider('折り目', 'foldAdj', -120, 120, 2, 'px')}
          {slider('折り目の余白', 'foldGap', 0, 80, 2, 'px')}
        </div>
      )}
    </>
  );
}
