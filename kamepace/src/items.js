/* クレーンゲームまわり（アプリ版 hodohodo_flutter と同じ。この端末に残す）
   coins: コイン（起床後の記録・就寝前の記録・その日最初の手作業の記録で1まいずつ・クレーンゲーム1回1まい）。coinDays: 日付 → もらった区分 ['asa','day','yoru']
   fluffy: 取ったニット絵文字。取ったときから、その絵文字はアプリのどこでも ニットの絵で出る
   wear: 取った服のうち「着せる」にしたもの。毎日いぬがランダムに着がえる（dog3d.js の mountDog）
   got: 取ったもの（着せなかった服も）。景品にはもう出さない
   birthday: いぬの誕生日 'MM-DD'・gifts: わたしたプレゼント [{key, id, date}] */
import { fluentSrc0 } from './fluent';
import { mokoPhoto } from './mokomoko';

const KEY = 'kame_items';
const blank = () => ({ fluffy: [], wear: [], got: [], outfit: null, coins: 0, coinDays: {}, birthday: null, gifts: [] });
let st = load();
function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch (e) { return blank(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* noop */ } }

let ver = 0;
const subs = new Set();
const emit = () => { ver++; subs.forEach((f) => f(ver)); };
export const subscribeItems = (f) => { subs.add(f); return () => subs.delete(f); };
export const itemsVersion = () => ver;

const pad2 = (n) => String(n).padStart(2, '0');
const dstr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const today = () => dstr(new Date());

/* ---- コイン ---- */
export const coins = () => st.coins || 0;
export const coinGroup = (slotId) => (slotId === 'asa' ? 'asa' : slotId === 'yoru' ? 'yoru' : 'day'); // 午前・午後は「日中」で1まい
// 起床後の記録(asa)・就寝前の記録(yoru)・その日最初の手作業の記録(day)で1まい。もらえたら true
// anyDay: 就寝前の記録（0時すぎでも今夜＝前の日の分としてもらえる）
export function earnCoin(date, slotId, anyDay = false) {
  if (!anyDay && date !== today()) return false;
  const g = coinGroup(slotId), l = st.coinDays[date] || [];
  if (l.includes(g)) return false;
  const old = dstr(new Date(Date.now() - 14 * 86400000));
  const days = {}; Object.keys(st.coinDays).forEach((k) => { if (k >= old) days[k] = st.coinDays[k]; }); // 古い日は消す
  st.coinDays = { ...days, [date]: [...l, g] };
  st.coins = (st.coins || 0) + 1;
  save(); emit();
  return true;
}
export function spendCoin() { if (st.coins > 0) { st.coins--; save(); emit(); } }

/* ---- 取ったもの ---- */
export const hasFluffy = (g) => st.fluffy.includes(g);
export function addFluffy(g) {
  if (!st.fluffy.includes(g)) { st.fluffy = [...st.fluffy, g]; save(); }
  makeFluffy(g).then(emit, emit);
}
export const wearList = () => st.wear;
export function addWear(id) { // 着せる: 今着ているものはそのまま、新しいのを足す
  if (!st.wear.includes(id)) st.wear = [...st.wear, id];
  const now = st.outfit && st.outfit.date === today() ? st.outfit.ids : [];
  st.outfit = { date: today(), ids: [...now.filter((i) => i !== id), id] };
  markGot(id);
  save(); emit();
}
export function markGot(id) { if (!st.got.includes(id)) { st.got = [...st.got, id]; save(); emit(); } }
export const gotList = () => [...st.got, ...st.fluffy.map((g) => 'e:' + g), ...st.wear];

/* ---- 今日の服（日付が変わったら選びなおす。1つずつ半分くらい・何か1つは着る） ---- */
export function todayOutfit() {
  if (!st.wear.length) return [];
  if (!st.outfit || st.outfit.date !== today()) {
    const ids = st.wear.filter(() => Math.random() < 0.55);
    if (!ids.length) ids.push(st.wear[Math.floor(Math.random() * st.wear.length)]);
    st.outfit = { date: today(), ids }; save();
  }
  return st.outfit.ids.filter((i) => st.wear.includes(i));
}

/* ---- いぬの誕生日・プレゼント（クリスマス＝12/24・25、誕生日の前日に3つから1つ） ---- */
export const dogBirthday = () => st.birthday || null;
export function setDogBirthday(md) { st.birthday = md || null; save(); emit(); }
export function giftEventToday() {
  const d = new Date(), md = `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, ev = [];
  if (md === '12-24' || md === '12-25') ev.push({ key: 'xmas-' + d.getFullYear(), kind: 'xmas' });
  if (st.birthday) {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); // あしたが誕生日
    if (`${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}` === st.birthday) ev.push({ key: 'bday-' + t.getFullYear(), kind: 'bday' });
  }
  return ev.find((e) => !st.gifts.some((g) => g.key === e.key)) || null;
}
export function giveGift(key, id) { st.gifts = [...st.gifts, { key, id, date: today() }]; save(); emit(); }

/* ---- ニットの絵 ---- */
const cache = {}; // 絵文字 → dataURL
const making = {};
export const fluffySrc = (g) => (hasFluffy(g) && cache[g]) || null;
export function makeFluffy(g) {
  if (cache[g]) return Promise.resolve(cache[g]);
  if (!making[g]) {
    making[g] = emojiSource(g).then((img) => mokoPhoto(img)).then((url) => { cache[g] = url; return url; });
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
    img.onload = () => res(img); img.onerror = () => res(textImg());
    img.src = src;
  });
  return srcCache[g];
}
// 起動したら、もっている絵文字のニットを作っておく
setTimeout(() => { st.fluffy.forEach((g) => makeFluffy(g).then(emit, () => {})); }, 0);
