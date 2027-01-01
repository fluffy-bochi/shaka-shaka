import React from 'react';
import { makePrize, prizeName, isEmojiPrize, prizeGlyph, WEARS } from './plush';
import { makeFluffy } from './items';

/* クレーンゲームの結果画面（卒展と Web版で同じファイル）。
   カードの絵は drawCard でキャンバスにかく。画面に出すのも、保存する記念写真も、同じ drawCard。
   取れた数で いぬの絵と言葉が変わる（public/crane/dog_0〜3.webp・tools/resultdogs.html で作る。3 はデザインの絵）。
   記念写真: 卒展は QR（photoUrl）。取ったものと時刻が QR の中に入っていて、スマホで開いたページ（CardPage）が同じ絵をかきなおす
   ＝画像はどこにも送らない・iPad がインターネットにつながっていなくても QR は出る。Web版は その場で保存 */
export const CARD_URL = 'https://sotsuten.vercel.app/';
const W = 620, H = 800, CX = 26, CY = 122, CW = 568, CH = 652; // 絵の大きさ・カードの場所
const ROW = { x: CX + 44, y: CY + 338, w: 480, h: 150, gap: 14 }; // 取ったもののならび
const QR = { x: CX + CW - 44 - 112, y: CY + 500, s: 112 };
const INK = '#1b1b18', LIME = '#c4f000', BLUE = '#2f7bff', PINK = '#ff6fb5', AQUA = '#6fe6ff';
export const resultText = (n) => (n >= 3 ? 'いっぱいとれたね！' : n === 2 ? 'ふたつもとれたね！' : n === 1 ? 'ひとつとれたね！' : 'つぎはとれるといいね');

const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const fonts = () => Promise.all(["900 36px 'Zen Kaku Gothic New'", "700 30px 'Space Mono'"].map((f) => document.fonts.load(f, 'いっぱいとれたねふひつぎはるといね！月日記念写真0:').catch(() => {})));

/* 取ったものの絵（透過）。絵文字はニットの写真・服は3Dをその場で写す */
const thumbs = {};
function thumb(id) {
  if (!thumbs[id]) thumbs[id] = (isEmojiPrize(id) ? makeFluffy(prizeGlyph(id)) : import('three').then((THREE) => {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(256, 256);
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfffaf0, 0xbdb39f, 1.4)); const l = new THREE.DirectionalLight(0xffffff, 1.7); l.position.set(1.5, 3, 5); sc.add(l);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); cam.position.set(0, 0.5, 3.7); cam.lookAt(0, 0, 0);
    const m = makePrize(THREE, id); m.rotation.y = -0.35; sc.add(m); r.render(sc, cam);
    const u = r.domElement.toDataURL('image/png'); r.dispose(); r.forceContextLoss(); return u;
  })).then(loadImg).catch(() => null);
  return thumbs[id];
}

/* ---- 絵 ---- */
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], STAR = ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'];
const px = (g, art, x, y, s, col) => { g.fillStyle = col; art.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') g.fillRect(x + i * s, y + j * s, s + 0.3, s + 0.3); })); };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
function grid(g, x, y, s, fx, fy) { // すみの方眼。(fx,fy) のすみから うすくなる
  const n = 7, d = s / n;
  for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) {
    const k = (a, b) => Math.max(0, 1 - Math.hypot((fx ? n - a : a), (fy ? n - b : b)) / (n * 1.15));
    g.lineWidth = 1.2; g.strokeStyle = `rgba(47,123,255,${k(i, j + 0.5)})`; g.beginPath(); g.moveTo(x + i * d, y + j * d); g.lineTo(x + i * d, y + (j + 1) * d); g.stroke();
    g.strokeStyle = `rgba(47,123,255,${k(j + 0.5, i)})`; g.beginPath(); g.moveTo(x + j * d, y + i * d); g.lineTo(x + (j + 1) * d, y + i * d); g.stroke();
  }
}
function slot(g, x, y, s, img, empty) {
  rr(g, x, y, s, s, s * 0.2); g.fillStyle = empty ? 'rgba(255,255,255,.45)' : '#fff'; g.fill();
  g.lineWidth = empty ? 1.5 : 2; g.strokeStyle = empty ? 'rgba(47,123,255,.55)' : INK; g.setLineDash(empty ? [7, 7] : []); g.stroke(); g.setLineDash([]);
  if (img) g.drawImage(img, x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84);
}
/* photo: 記念写真（後ろをぬって、取ったものを全部入れて、QR のかわりに看板を入れる） */
export async function drawCard(cv, { ids, time, photo = false, k = 2 }) {
  const n = ids.length;
  const [dog, sign, pics] = await Promise.all([loadImg(`/crane/dog_${Math.min(3, n)}.webp`), photo ? loadImg('/crane/sign.png') : null, photo ? Promise.all(ids.map(thumb)) : [], fonts()]);
  cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'); g.scale(k, k); g.textBaseline = 'alphabetic';
  if (photo) { g.fillStyle = LIME; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(27,27,24,.1)'; for (let y = 10; y < H; y += 20) for (let x = 10; x < W; x += 20) g.fillRect(x, y, 2.5, 2.5); }
  // カード（左上と右下のかどを切る）
  const cut = 30, card = (dx, dy) => { g.beginPath(); g.moveTo(CX + cut + dx, CY + dy); g.lineTo(CX + CW + dx, CY + dy); g.lineTo(CX + CW + dx, CY + CH - cut + dy); g.lineTo(CX + CW - cut + dx, CY + CH + dy); g.lineTo(CX + dx, CY + CH + dy); g.lineTo(CX + dx, CY + cut + dy); g.closePath(); };
  card(8, 9); g.fillStyle = photo ? 'rgba(27,27,24,.85)' : 'rgba(47,123,255,.3)'; g.fill();
  card(0, 0); g.fillStyle = '#f4feff'; g.fill();
  grid(g, CX + CW - 152, CY + 12, 140, true, false); grid(g, CX + 12, CY + CH - 152, 140, false, true);
  g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(CX + CW - 102, CY + 4); g.lineTo(CX + CW - 4, CY + 4); g.lineTo(CX + CW - 4, CY + 108); g.stroke();
  g.beginPath(); g.moveTo(CX + 4, CY + CH - 108); g.lineTo(CX + 4, CY + CH - 4); g.lineTo(CX + 102, CY + CH - 4); g.stroke();
  // いぬの後ろ: 空色→ピンク→ライム・ドットのハートと星
  const bx = CX + 44, by = CY + 48, bw = 480, bh = 206;
  g.save(); rr(g, bx, by, bw, bh, 34); g.clip();
  const gr = g.createLinearGradient(bx, by, bx + bw, by + bh); gr.addColorStop(0, AQUA); gr.addColorStop(0.52, '#ffc4e2'); gr.addColorStop(1, '#dcff57'); g.fillStyle = gr; g.fillRect(bx, by, bw, bh);
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; for (let x = 0; x <= bw; x += 24) { g.beginPath(); g.moveTo(bx + x, by); g.lineTo(bx + x, by + bh); g.stroke(); } for (let y = 14; y <= bh; y += 24) { g.beginPath(); g.moveTo(bx, by + y); g.lineTo(bx + bw, by + y); g.stroke(); }
  [[22, 30, 6, 0], [88, 128, 4, 1], [26, 158, 4, 0], [424, 120, 7, 0], [408, 28, 4, 1], [446, 62, 3, 0], [104, 22, 3, 1], [372, 172, 3, 1]].forEach(([x, y, s, t]) => { px(g, t ? STAR : HEART, bx + x + s * 0.7, by + y + s * 0.7, s, 'rgba(47,123,255,.35)'); px(g, t ? STAR : HEART, bx + x, by + y, s, t ? '#fff' : PINK); });
  g.restore();
  if (dog) { const dw = 324, dh = dw * dog.height / dog.width; g.drawImage(dog, W / 2 - dw / 2 - 8, by + bh - dh, dw, dh); }
  rr(g, bx, by, bw, bh, 34); g.save(); g.clip(); g.restore();
  // 言葉（青とピンクが少しずれて見える）
  g.font = "900 36px 'Zen Kaku Gothic New', sans-serif"; g.textAlign = 'center'; const tx = W / 2, ty = CY + 306, s = resultText(n);
  g.fillStyle = AQUA; g.fillText(s, tx - 2.5, ty + 1); g.fillStyle = PINK; g.fillText(s, tx + 2.5, ty + 1); g.fillStyle = INK; g.fillText(s, tx, ty);
  // 取ったもの
  if (n <= 3) for (let i = 0; i < 3; i++) { if (photo || i >= n) slot(g, ROW.x + i * (150 + ROW.gap + 1), ROW.y, 150, pics[i], i >= n); }
  else if (photo) { const c = n <= 5 ? n : Math.ceil(n / 2), rows = Math.ceil(n / c), q = Math.min((ROW.w - 10 * (c - 1)) / c, (ROW.h - 8 * (rows - 1)) / rows), x0 = ROW.x + (ROW.w - q * c - 10 * (c - 1)) / 2, y0 = ROW.y + (ROW.h - q * rows - 8 * (rows - 1)) / 2; pics.forEach((p, i) => slot(g, x0 + (i % c) * (q + 10), y0 + Math.floor(i / c) * (q + 8), q, p)); }
  // 時刻
  g.textAlign = 'left'; g.fillStyle = INK; g.font = "700 30px 'Space Mono','Zen Kaku Gothic New', monospace"; const dt = `${time.getMonth() + 1}月${time.getDate()}日`, hm = `${time.getHours()}:${String(time.getMinutes()).padStart(2, '0')}`;
  g.fillText(dt, ROW.x, CY + CH - 50); g.fillText(hm, ROW.x + g.measureText(dt).width + 22, CY + CH - 50);
  if (photo && sign) { const sw = 210, sh = sw * sign.height / sign.width; rr(g, CX + CW - 44 - sw - 20, CY + CH - 84, sw + 28, 50, 25); g.fillStyle = LIME; g.fill(); g.drawImage(sign, CX + CW - 44 - sw - 6, CY + CH - 59 - sh / 2, sw, sh); }
}

/* QR の中身: ?card=日時.取ったもの.取ったもの…（服は名前・絵文字は文字の番号） */
const p2 = (x) => String(x).padStart(2, '0');
export const photoUrl = (ids, t) => `${CARD_URL}?card=${[`${t.getFullYear()}${p2(t.getMonth() + 1)}${p2(t.getDate())}${p2(t.getHours())}${p2(t.getMinutes())}`, ...ids.map((i) => (isEmojiPrize(i) ? [...prizeGlyph(i)].map((c) => c.codePointAt(0).toString(16)).join('-') : i))].join('.')}`;
export function parseCard(s) {
  const [d = '', ...r] = String(s).split('.'), m = d.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/);
  const time = m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : new Date();
  const ids = r.slice(0, 20).map((x) => (WEARS.some((w) => w.id === x) ? x : /^[0-9a-f]{2,5}(-[0-9a-f]{2,5})*$/.test(x) ? 'e:' + String.fromCodePoint(...x.split('-').map((h) => parseInt(h, 16))) : null)).filter(Boolean);
  return { ids, time };
}
const photoBlob = async (ids, time) => { const cv = document.createElement('canvas'); await drawCard(cv, { ids, time, photo: true }); return new Promise((r) => cv.toBlob(r, 'image/png')); };
export async function savePhoto(blob) { // スマホは共有のまど（写真に保存）・だめならダウンロード
  const file = new File([blob], 'hodohodo-crane.png', { type: 'image/png' });
  if (/Android|iPhone|iPad|Macintosh.*Mobile/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---- 画面 ---- qr: 文字列 → 画像URL（卒展だけ渡す） */
export default function CraneResult({ ids, onClose, qr, keyhint }) {
  const box = React.useRef(null), cv = React.useRef(null), row = React.useRef(null);
  const [k, setK] = React.useState(0.5), [now, setNow] = React.useState(() => new Date()), [pics, setPics] = React.useState({}), [code, setCode] = React.useState(''), [busy, setBusy] = React.useState(false);
  const min = Math.floor(now / 60000);
  React.useEffect(() => { const t = setInterval(() => setNow(new Date()), 5000); return () => clearInterval(t); }, []);
  React.useEffect(() => {
    const f = () => { const w = box.current.clientWidth, h = box.current.clientHeight; setK(Math.min(1.3, (w - 20) / W, Math.max(0.5, (h - 90) / H))); };
    f(); const ro = new ResizeObserver(f); ro.observe(box.current); return () => ro.disconnect();
  }, []);
  React.useEffect(() => { const c = document.createElement('canvas'); let dead = false; drawCard(c, { ids, time: now }).then(() => { if (dead || !cv.current) return; cv.current.width = c.width; cv.current.height = c.height; cv.current.getContext('2d').drawImage(c, 0, 0); }); if (qr) qr(photoUrl(ids, now)).then((u) => { if (!dead) setCode(u); }); return () => { dead = true; }; }, [min]);
  React.useEffect(() => { let dead = false; ids.forEach((i) => thumb(i).then((im) => { if (!dead && im) setPics((p) => ({ ...p, [i]: im.src })); })); return () => { dead = true; }; }, []);
  const closeRef = React.useRef(onClose); closeRef.current = onClose;
  React.useEffect(() => { // 決定・戻る＝とじる、左右＝取ったものを送る
    const at = Date.now();
    const f = (e) => {
      if (['Enter', 'Escape', 'Backspace'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && Date.now() - at > 600) closeRef.current(); }
      else if (e.key.startsWith('Arrow')) { e.preventDefault(); e.stopImmediatePropagation(); if (row.current && /Left|Right/.test(e.key)) row.current.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * 164 * k, behavior: 'smooth' }); }
    };
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true);
  }, [k]);
  const save = async () => { if (busy) return; setBusy(true); try { await savePhoto(await photoBlob(ids, now)); } finally { setBusy(false); } };
  const at = (o) => ({ position: 'absolute', left: o.x * k, top: o.y * k });
  return (
    <div ref={box} style={{ position: 'absolute', inset: 0, zIndex: 8, overflowY: 'auto', background: 'rgba(255,255,255,.35)', backdropFilter: 'blur(9px)', WebkitBackdropFilter: 'blur(9px)', display: 'flex' }}>
      <div style={{ margin: 'auto', position: 'relative', width: W * k, flex: '0 0 auto', paddingBottom: 12, animation: 'craneResultIn .35s cubic-bezier(.2,1.3,.4,1)' }}>
        <style>{'@keyframes craneResultIn{from{transform:translateY(40px) scale(.94);opacity:0}}.crane-row::-webkit-scrollbar{display:none}'}</style>
        <canvas ref={cv} role="img" aria-label={resultText(ids.length)} style={{ display: 'block', width: W * k, height: H * k }} />
        {ids.length > 0 && (
          <div ref={row} className="crane-row" style={{ ...at(ROW), width: (ids.length > 3 ? ROW.w + 44 : ROW.w + 2) * k, height: ROW.h * k, display: 'flex', gap: (ROW.gap + 1) * k, overflowX: ids.length > 3 ? 'auto' : 'visible', scrollbarWidth: 'none', pointerEvents: ids.length > 3 ? 'auto' : 'none' }}>
            {ids.map((i, n) => <div key={n} style={{ flex: '0 0 auto', width: 150 * k, height: 150 * k, boxSizing: 'border-box', borderRadius: 30 * k, border: `2px solid ${INK}`, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{pics[i] && <img src={pics[i]} alt={prizeName(i)} style={{ width: '86%', height: '86%', objectFit: 'contain' }} />}</div>)}
          </div>
        )}
        {qr ? <div style={{ ...at(QR), width: QR.s * k, height: QR.s * k, background: '#fff' }}>{code && <img src={code} alt="記念写真のQRコード" style={{ display: 'block', width: '100%', height: '100%', imageRendering: 'pixelated' }} />}</div>
          : <button onClick={save} aria-label="記念写真を保存" style={{ ...at(QR), width: QR.s * k, height: QR.s * k, boxSizing: 'border-box', borderRadius: 26 * k, border: `2px solid ${INK}`, background: LIME, padding: 0, cursor: 'pointer', opacity: busy ? 0.5 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg viewBox="0 0 24 24" width="52%" height="52%" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7 10.5l5 5 5-5M4 20h16" /></svg></button>}
        <div style={{ position: 'absolute', left: (QR.x - 30) * k, width: (QR.s + 60) * k, top: (QR.y + QR.s + 3) * k, textAlign: 'center', fontSize: Math.max(10, 17 * k), fontWeight: 700, color: INK, whiteSpace: 'nowrap', lineHeight: 1.3 }}>記念写真↑</div>
        <button onClick={(e) => { e.currentTarget.blur(); onClose(); }} style={{ marginLeft: CX * k, marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: 999, background: '#fff', color: INK, padding: '9px 18px 9px 12px', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', boxShadow: '0 2px 10px rgba(27,27,24,.15)' }}>
          <span style={{ fontSize: 20, lineHeight: 1 }}>‹</span>戻る{keyhint && <span className="keyhint">Esc</span>}
        </button>
      </div>
    </div>
  );
}

/* スマホで QR を開いたページ（/?card=…） */
export function CardPage({ data }) {
  const [url, setUrl] = React.useState(''), blob = React.useRef(null);
  React.useEffect(() => { const { ids, time } = parseCard(data); photoBlob(ids, time).then((b) => { blob.current = b; const f = new FileReader(); f.onload = () => setUrl(f.result); f.readAsDataURL(b); }); }, [data]);
  return (
    <div style={{ minHeight: '100dvh', background: '#f7f4ec', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '20px 16px calc(24px + env(safe-area-inset-bottom))', boxSizing: 'border-box', color: INK }}>
      {url ? <img src={url} alt="クレーンゲームの記念写真" style={{ width: '100%', maxWidth: 440, borderRadius: 14, WebkitTouchCallout: 'default', WebkitUserSelect: 'auto', userSelect: 'auto', pointerEvents: 'auto' }} /> : <div style={{ fontWeight: 800, height: 400, display: 'flex', alignItems: 'center' }}>写真をかいています…</div>}
      <button disabled={!url} onClick={() => savePhoto(blob.current)} style={{ width: '100%', maxWidth: 440, height: 54, border: 'none', borderRadius: 999, background: LIME, color: INK, fontSize: 18, fontWeight: 900, fontFamily: 'inherit' }}>画像を保存</button>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#55554e' }}>保存できないときは、写真を長押ししてください</div>
    </div>
  );
}
