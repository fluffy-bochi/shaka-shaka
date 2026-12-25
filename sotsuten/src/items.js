/* クレーンゲームで取ったもの（端末に残す・リセットで消す）
   fluffy: 取ったふわふわ絵文字。取ったときから、その絵文字はアプリのどこでも ふわふわの絵で出る（設定なし）
   wear: 取った服・アクセのうち「着せる」にしたもの。毎日いぬがランダムに着がえる（dog3d.js の mountDog）
   もこもこの絵は、絵文字を3Dにふくらませて毛をはやしたもの（mokomoko.js）を透過の写真にしたもの。ファイルは足さない */
import { fluentSrc0 } from './fluent';
import { mokoPhoto } from './mokomoko';

const KEY = 'kame_sotsuten_items';
let st = load();
function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { fluffy: v.fluffy || [], wear: v.wear || [], got: v.got || [], outfit: v.outfit || null }; }
  catch (e) { return { fluffy: [], wear: [], got: [], outfit: null }; }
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
  // 今着ているものはそのまま、新しいのを足す（胴に着るものは入れかえ）
  const now = st.outfit && st.outfit.date === today() ? st.outfit.ids : [];
  st.outfit = { date: today(), ids: [...now.filter((i) => i !== id && !(TORSO.includes(id) && TORSO.includes(i))), id] };
  save(); emit();
}
export function clearItems() { st = { fluffy: [], wear: [], got: [], outfit: null }; save(); emit(); }
/* 取ったもの（着せなかった服も）。景品にはもう出さない（plush.js の id: 服の id か 'e:絵文字'） */
export function markGot(id) { if (!st.got.includes(id)) { st.got = [...st.got, id]; save(); } }
export const gotList = () => [...st.got, ...st.fluffy.map((g) => 'e:' + g), ...st.wear];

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
    making[g] = emojiSource(g).then((img) => mokoPhoto(img)).then((url) => { cache[g] = url; return url; }); // 3Dのもこもこを写真にする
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
