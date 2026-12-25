import React from 'react';
import Emo from '../fluent';
import { WEARS, EMOJI_PRIZES } from '../plush';
import { gotList, wearList, subscribeItems } from '../items';

/* 図鑑（アプリ版と同じ）: クレーンで取った ニット絵文字と服。まだのものは黒いシルエット */
const BLACK = 'brightness(0) opacity(.85)';

export default function Zukan({ onBack }) {
  const [tab, setTab] = React.useState(0);
  const [, setV] = React.useState(0);
  React.useEffect(() => subscribeItems(setV), []);
  const got = new Set(gotList()), worn = wearList();
  const haveE = EMOJI_PRIZES.filter((g) => got.has('e:' + g)).length, haveW = WEARS.filter((w) => got.has(w.id)).length;
  const tabBtn = (i, label, n) => (
    <button onClick={() => setTab(i)} style={{ flex: 1, height: 44, borderRadius: 999, border: `1.5px solid ${tab === i ? '#1b1b18' : '#e4e1d8'}`, background: tab === i ? '#1b1b18' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer', fontFamily: 'inherit' }}>
      <span style={{ fontSize: 14, fontWeight: 900, color: tab === i ? '#fff' : '#1b1b18' }}>{label}</span>
      <span style={{ fontFamily: "'Space Mono',monospace", fontSize: 12, fontWeight: 700, color: tab === i ? '#c4f000' : '#8a8a82' }}>{n}</span>
    </button>
  );
  const cell = (key, have, art, name, isWorn) => (
    <div key={key} style={{ background: have ? '#fff' : '#ede9dd', borderRadius: 16, padding: '8px 4px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', aspectRatio: tab === 0 ? '0.86' : '0.9', boxSizing: 'border-box' }}>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', filter: have ? 'none' : BLACK }}>{art}</div>
      <div style={{ marginTop: 4, fontSize: 11, fontWeight: 800, color: have ? '#1b1b18' : '#8a8a82', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{name}</div>
      {isWorn && <div style={{ fontSize: 9.5, fontWeight: 800, color: '#2f3a00' }}>着てる</div>}
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#f7f4ec' }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: '8px 12px' }}>
        <button onClick={onBack} aria-label="戻る" style={{ width: 40, height: 40, border: 'none', background: 'none', fontFamily: 'Material Symbols Rounded', fontSize: 24, color: '#1b1b18', cursor: 'pointer' }}>arrow_back</button>
        <div style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: 900, marginRight: 40 }}>図鑑</div>
      </div>
      <div style={{ display: 'flex', gap: 8, padding: '4px 16px 10px' }}>
        {tabBtn(0, 'ニット絵文字', `${haveE}/${EMOJI_PRIZES.length}`)}
        {tabBtn(1, '服', `${haveW}/${WEARS.length}`)}
      </div>
      <div className="nos" style={{ flex: 1, overflowY: 'auto', padding: '4px 14px 30px', display: 'grid', gridTemplateColumns: `repeat(${tab === 0 ? 4 : 3}, 1fr)`, gap: 10, alignContent: 'start' }}>
        {tab === 0
          ? EMOJI_PRIZES.map((g) => cell(g, got.has('e:' + g), <Emo e={g} size={52} />, got.has('e:' + g) ? 'ニットの' + g : '？'))
          : WEARS.map((w) => cell(w.id, got.has(w.id), <img src={'/wear/' + w.id + '.png'} alt="" style={{ width: 78, height: 78, objectFit: 'contain' }} />, got.has(w.id) ? w.name : '？？？', worn.includes(w.id)))}
      </div>
    </div>
  );
}
