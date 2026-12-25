import React from 'react';
import Emo from '../fluent';
import { giftEventToday, giveGift } from '../items';

/* いぬへのプレゼント（アプリ版と同じ）: クリスマス（12/24・25）と いぬの誕生日の前日に、3つから1つえらんでわたす */
export const GIFT_CHOICES = {
  xmas: [{ id: 'plush', glyph: '🧸', name: 'ぬいぐるみ' }, { id: 'ball', glyph: '⚽', name: 'ボール' }, { id: 'cake', glyph: '🍰', name: 'ケーキ' }],
  bday: [{ id: 'cake', glyph: '🎂', name: 'バースデーケーキ' }, { id: 'balloon', glyph: '🎈', name: 'ふうせん' }, { id: 'box', glyph: '🎁', name: 'ないしょの箱' }],
};
const TITLE = { xmas: 'メリークリスマス！', bday: 'あしたは いぬの誕生日' };
const ASK = { xmas: 'いぬに プレゼントをあげよう', bday: 'なにをあげる？' };

export default function GiftPopup({ onClose }) {
  const [ev] = React.useState(giftEventToday);
  const [given, setGiven] = React.useState(null);
  if (!ev) return null;
  const gs = GIFT_CHOICES[ev.kind];
  const give = (g) => { giveGift(ev.key, g.id); setGiven(g); };
  return (
    <div onClick={() => onClose()} style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(27,27,24,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 22px' }}>
      <style>{'@keyframes giftpop{0%{transform:scale(.3)}60%{transform:scale(1.12)}80%{transform:scale(.95)}100%{transform:scale(1)}}'}</style>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: '#fff', borderRadius: 24, padding: '22px 18px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        {!given ? (<>
          <Emo e="🎁" size={56} />
          <div style={{ fontSize: 18, fontWeight: 900, marginTop: 8 }}>{TITLE[ev.kind]}</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#55554e', marginTop: 4 }}>{ASK[ev.kind]}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 16, width: '100%' }}>
            {gs.map((g) => (
              <button key={g.id} onClick={() => give(g)} style={{ flex: 1, border: 'none', borderRadius: 16, background: '#efece3', padding: '14px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', fontFamily: 'inherit' }}>
                <Emo e={g.glyph} size={46} />
                <span style={{ marginTop: 8, fontSize: 12, fontWeight: 800, color: '#1b1b18' }}>{g.name}</span>
              </button>
            ))}
          </div>
          <button onClick={() => onClose()} style={{ marginTop: 6, border: 'none', background: 'none', padding: '10px 0', fontSize: 13, fontWeight: 700, color: '#8a8a82', cursor: 'pointer', fontFamily: 'inherit' }}>あとで</button>
        </>) : (<>
          <div style={{ position: 'relative', width: 120, height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'giftpop .52s ease-out' }}>
            <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#c4f000' }} />
            <span style={{ position: 'relative' }}><Emo e={given.glyph} size={70} /></span>
          </div>
          <div style={{ fontSize: 18, fontWeight: 900, marginTop: 14 }}>わあ、ありがとう！</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#55554e', marginTop: 4 }}>{given.name}を わたしました</div>
          <button onClick={() => onClose(true)} style={{ width: '100%', height: 46, marginTop: 14, border: 'none', borderRadius: 14, background: '#1b1b18', color: '#fff', fontSize: 15, fontWeight: 900, cursor: 'pointer', fontFamily: 'inherit' }}>とじる</button>
        </>)}
      </div>
    </div>
  );
}
