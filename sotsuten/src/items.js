/* クレーンゲームで取ったもの（端末に残す・リセットで消す）
   fluffy: 取ったふわふわ絵文字。取ったときから、その絵文字はアプリのどこでも ふわふわの絵で出る（設定なし）
   wear: 取った服・アクセのうち「着せる」にしたもの。毎日いぬがランダムに着がえる（dog3d.js の mountDog）
   ふわふわの絵は Fluent の3D絵文字から キャンバスで作る（毛のふち＋フェルトの点々）。ファイルは足さない */
import { fluentSrc0 } from './fluent';

const KEY = 'kame_sotsuten_items';
let st = load();
function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { fluffy: v.fluffy || [], wear: v.wear || [], outfit: v.outfit || null }; }
  catch (e) { return { fluffy: [], wear: [], outfit: null }; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* noop */ } }

let ver = 0;
const subs = new Set();
const emit = () => { ver++; subs.forEach((f) => f(ver)); };
export const subscribeItems = (f) => { subs.add(f); return () => subs.delete(f); };
export const itemsVersion = () => ver;

export const hasFluffy = (g) => st.fluffy.includes(g);
export function addFluffy(g) {
  if (!st.fluffy.includes(g)) { st.fluffy = [...st.fluffy, g]; save(); }
  makeFluffy(g).then(emit, emit);
}
export const wearList = () => st.wear;
export function addWear(id) { // 着せる: 今日からさっそく着る
  if (!st.wear.includes(id)) st.wear = [...st.wear, id];
  st.outfit = { date: today(), ids: rollOutfit(st.wear, id) };
  save(); emit();
}
export function clearItems() { st = { fluffy: [], wear: [], outfit: null }; save(); emit(); }

/* ---- 今日の服（日付が変わったら選びなおす） ---- */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const TORSO = ['knit', 'coat']; // 胴に着るものは1つだけ
function rollOutfit(have, must) {
  const ids = [];
  const torso = have.filter((i) => TORSO.includes(i));
  if (must && TORSO.includes(must)) ids.push(must);
  else if (torso.length && Math.random() < 0.7) ids.push(torso[Math.floor(Math.random() * torso.length)]);
  for (const i of have) if (!TORSO.includes(i) && (i === must || Math.random() < 0.55)) ids.push(i);
  if (!ids.length && have.length) ids.push(have[Math.floor(Math.random() * have.length)]); // 何か1つは着る
  return ids;
}
export function todayOutfit() {
  if (!st.wear.length) return [];
  if (!st.outfit || st.outfit.date !== today()) { st.outfit = { date: today(), ids: rollOutfit(st.wear) }; save(); }
  return st.outfit.ids.filter((i) => st.wear.includes(i));
}

/* ---- ふわふわの絵 ---- */
const cache = {}; // 絵文字 → dataURL
const making = {};
export const fluffySrc = (g) => (hasFluffy(g) && cache[g]) || null;
export function makeFluffy(g) {
  if (cache[g]) return Promise.resolve(cache[g]);
  if (!making[g]) {
    making[g] = emojiSource(g).then((img) => { cache[g] = fluffyCanvas(img).toDataURL('image/png'); return cache[g]; });
    making[g].catch(() => { delete making[g]; });
  }
  return making[g];
}
/* 絵文字の元の絵: Fluent の3Dの絵。なければ 文字の絵文字をキャンバスにかく */
const srcCache = {};
export function emojiSource(g) {
  if (srcCache[g]) return srcCache[g];
  const src = fluentSrc0(g);
  const textImg = () => {
    const S = 160, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `${S * 0.82}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    c.fillText(g, S / 2, S * 0.54); return cv;
  };
  srcCache[g] = !src ? Promise.resolve(textImg()) : new Promise((res) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => res(img); img.onerror = () => res(textImg()); // 読み込めないときも文字でつくる
    img.src = src;
  });
  return srcCache[g];
}
// 起動したら、もっている絵文字のふわふわを作っておく
setTimeout(() => { st.fluffy.forEach((g) => makeFluffy(g).then(emit, () => {})); }, 0);

/* 毛のふち＋フェルト。返り値はキャンバス（クレーンの景品の模様にも使う） */
export function fluffyCanvas(img, S = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const pad = S * 0.06, w = S - pad * 2;
  // 元の絵（ふちの色を取るため）
  const base = document.createElement('canvas'); base.width = base.height = S;
  const b = base.getContext('2d'); b.drawImage(img, pad, pad, w, w);
  const px = b.getImageData(0, 0, S, S).data;
  const a = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : px[(y * S + x) * 4 + 3]);
  // 1) ふちの毛: ふちの点から外向きに短い毛をかく
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0;
    if (a(x, y) < 160) continue;
    // まわりが透明＝ふち。外向き（透明のほう）を探す
    let dx = 0, dy = 0;
    for (const [ox, oy] of [[5, 0], [-5, 0], [0, 5], [0, -5], [4, 4], [-4, 4], [4, -4], [-4, -4]]) if (a(x + ox, y + oy) < 40) { dx += ox; dy += oy; }
    if (!dx && !dy) continue;
    const d = Math.hypot(dx, dy), len = S * (0.012 + rnd() * 0.022), ang = Math.atan2(dy, dx) + (rnd() - 0.5) * 0.9;
    const k = (y * S + x) * 4;
    g.strokeStyle = `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`; g.lineWidth = S * (0.006 + rnd() * 0.008);
    g.beginPath(); g.moveTo(x - dx / d * 2, y - dy / d * 2); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
  }
  // 2) 本体（少しぼかして やわらかく）
  g.filter = `blur(${S * 0.003}px)`; g.drawImage(base, 0, 0); g.filter = 'none';
  // 3) フェルトの毛並み: 中に短い毛を明るく・暗く
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, ang = rnd() * Math.PI * 2, len = S * (0.006 + rnd() * 0.012);
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(60,40,20,.12)'; g.lineWidth = S * 0.004;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  return cv;
}
// 絵のまん中あたりの色（クレーンの景品の地の色）
export function avgColor(img) {
  const S = 32, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data; let r = 0, gg = 0, bb = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
  return n ? [r / n, gg / n, bb / n] : [255, 210, 90];
}
