/* クレーンゲームの景品: ふわふわ絵文字（ローポリのぬいぐるみ）と、いぬの服・アクセサリー。
   3Dモデルのファイルは使わず、three.js の形を組み合わせて作る（容量ほぼ0・ESP32 から配信するときも軽い）。
   どれも まん中（0,0,0）が当たりの球のまん中。大きさは半径 0.6 くらい。正面は +z。
   makePrize(THREE, id) → THREE.Group。id は服（WEARS）か「e:絵文字」。 */

import { CATS, MOODS } from './data';
import { emojiSource } from './items';
import { makeMoko } from './mokomoko';

export const WEARS = [
  { id: 'hat', name: 'ニット帽' },
  { id: 'boots', name: 'ブーツ' },
  { id: 'knit', name: 'ニット' },
  { id: 'coat', name: 'コート' },
  { id: 'muffler', name: 'マフラー' },
  { id: 'pants', name: 'ズボン' },
];
// ふわふわ絵文字にできるもの: 記録で使う絵文字（気分の顔＋行動）で、3Dの絵があるもの。id は 'e:' ＋絵文字
export const EMOJI_PRIZES = [...new Set([...MOODS.map((m) => m.glyph), ...CATS.filter((c) => c.id !== 'health').flatMap((c) => c.items.map((a) => a.glyph))])]; // アプリ版と同じ（気分＋行動。体調は行動選択にないので外す）
export const isEmojiPrize = (id) => id.startsWith('e:');
export const prizeGlyph = (id) => (isEmojiPrize(id) ? id.slice(2) : '');
export const prizeName = (id) => (isEmojiPrize(id) ? 'ニットの' + prizeGlyph(id) : (WEARS.find((p) => p.id === id) || {}).name || '');

/* ---- 手ざわりの絵（キャンバス） ---- */
const texCache = {};
function canvasTex(THREE, key, w, h, draw, rx = 1, ry = 1) {
  const k = key + rx + 'x' + ry;
  if (texCache[k]) return texCache[k];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache[k] = t; return t;
}
// ぬいぐるみの毛（白っぽい点々）: 色にかける
const furTex = (THREE) => canvasTex(THREE, 'fur', 128, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    const v = 215 + Math.random() * 40 | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}, 3, 3);
// 編み目（V字がならぶ）: 色にかける
const knitTex = (THREE, rx, ry) => canvasTex(THREE, 'knit', 64, 64, (g, w, h) => {
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round';
  for (let y = -16; y < h + 16; y += 16) for (let x = 0; x < w; x += 16) {
    g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 8, y + 10); g.lineTo(x + 14, y); g.stroke();
  }
}, rx, ry);
// ゴム編み（たてのすじ）
const ribTex = (THREE, rx) => canvasTex(THREE, 'rib', 32, 8, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, w / 2 - 4, h);
}, rx, 1);

/* ---- 材質 ---- */
function mat(THREE, color, map) {
  return new THREE.MeshStandardMaterial({ color, map: map || null, roughness: 1, metalness: 0, flatShading: true });
}
const ink = (THREE) => new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.6, flatShading: true });

// 手作りっぽく、頂点を少しでこぼこに（同じ場所の頂点は同じだけ動かして、すき間ができないように）
function puff(geo, amt) {
  const pos = geo.attributes.position, seen = {};
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!seen[k]) {
      const s = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5;
      seen[k] = 1 + (s - Math.floor(s) - 0.5) * amt;
    }
    pos.setXYZ(i, x * seen[k], y * seen[k], z * seen[k]);
  }
  geo.computeVertexNormals();
  return geo;
}
function mesh(THREE, geo, m) {
  const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o;
}

/* ---- もこもこ絵文字: 絵文字をそのままの形で立体にして毛をはやす（mokomoko.js）。絵を読みこんだらできる ---- */
function moko(THREE, glyph) {
  const g = new THREE.Group();
  emojiSource(glyph).then((img) => { const o = makeMoko(THREE, img, { size: 1.25, grid: 48 }); g.add(o); }, () => {});
  return g;
}

function heart(THREE, color, s) { // ハート（ニットのもよう）
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.5); sh.bezierCurveTo(-0.15, -0.3, -0.6, -0.1, -0.5, 0.25); sh.bezierCurveTo(-0.42, 0.55, -0.05, 0.55, 0, 0.25);
  sh.bezierCurveTo(0.05, 0.55, 0.42, 0.55, 0.5, 0.25); sh.bezierCurveTo(0.6, -0.1, 0.15, -0.3, 0, -0.5);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 4 });
  geo.center();
  const o = mesh(THREE, geo, mat(THREE, color)); o.scale.setScalar(s); return o;
}

/* ---- 服・アクセサリー ---- */
function hat(THREE) { // ニット帽: 編み目のドーム・ゴム編みのふち・ぼんぼり
  const g = new THREE.Group();
  const dome = mesh(THREE, new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(THREE, 0xd9483b, knitTex(THREE, 6, 3)));
  dome.scale.y = 1.05; dome.position.y = -0.12; g.add(dome);
  const band = mesh(THREE, new THREE.CylinderGeometry(0.53, 0.53, 0.22, 12, 1), mat(THREE, 0xf3ead8, ribTex(THREE, 14)));
  band.position.y = -0.2; g.add(band);
  const pom = mesh(THREE, puff(new THREE.IcosahedronGeometry(0.2, 1), 0.18), mat(THREE, 0xf3ead8, furTex(THREE)));
  pom.position.y = 0.5; g.add(pom);
  g.rotation.z = 0.12;
  return g;
}
function boots(THREE) { // ブーツ（2つで1組）: 筒・つま先・底・ふわふわのふち
  const g = new THREE.Group();
  const leather = mat(THREE, 0x9a6a3e), sole = mat(THREE, 0x3b2a20), fur = mat(THREE, 0xfff4e0, furTex(THREE));
  for (const s of [-1, 1]) {
    const b = new THREE.Group();
    const shaft = mesh(THREE, new THREE.CylinderGeometry(0.15, 0.17, 0.5, 8), leather); shaft.position.y = 0.0; b.add(shaft);
    const toe = mesh(THREE, new THREE.SphereGeometry(0.18, 8, 5), leather); toe.scale.set(1, 0.75, 1.5); toe.position.set(0, -0.26, 0.12); b.add(toe);
    const so = mesh(THREE, new THREE.BoxGeometry(0.34, 0.07, 0.6), sole); so.position.set(0, -0.37, 0.08); b.add(so);
    const cuff = mesh(THREE, puff(new THREE.TorusGeometry(0.17, 0.07, 5, 10), 0.08), fur); cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.26; b.add(cuff);
    b.position.set(s * 0.22, 0.02, 0); b.rotation.y = s * -0.15; g.add(b);
  }
  return g;
}
function knit(THREE) { // ニット（セーター）: 胴・そで・えり・すそ
  const g = new THREE.Group();
  const body = mat(THREE, 0xd04a3c, knitTex(THREE, 5, 3)), rib = mat(THREE, 0xb33a2f, ribTex(THREE, 12));
  const torso = mesh(THREE, new THREE.CylinderGeometry(0.36, 0.42, 0.62, 10), body); g.add(torso);
  const hem = mesh(THREE, new THREE.CylinderGeometry(0.43, 0.43, 0.1, 10), rib); hem.position.y = -0.32; g.add(hem);
  const neck = mesh(THREE, new THREE.TorusGeometry(0.17, 0.06, 4, 10), rib); neck.rotation.x = Math.PI / 2; neck.position.y = 0.32; g.add(neck);
  const shoulder = mesh(THREE, new THREE.SphereGeometry(0.36, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), body); shoulder.scale.y = 0.35; shoulder.position.y = 0.3; g.add(shoulder);
  for (const s of [-1, 1]) {
    const sl = mesh(THREE, new THREE.CylinderGeometry(0.11, 0.13, 0.45, 8), body); sl.position.set(s * 0.46, 0.06, 0); sl.rotation.z = s * 0.5; g.add(sl);
    const cf = mesh(THREE, new THREE.CylinderGeometry(0.115, 0.115, 0.08, 8), rib); cf.position.set(s * 0.57, -0.13, 0); cf.rotation.z = s * 0.5; g.add(cf);
  }
  // 胸のもよう（ハート）
  const h = heart(THREE, 0xf3ead8, 0.16); h.position.set(0, 0.05, 0.4); g.add(h);
  return g;
}
function coat(THREE) { // コート: 長めの胴・えり・ボタン・ベルト
  const g = new THREE.Group();
  const wool = mat(THREE, 0xc89b62, furTex(THREE)), dark = mat(THREE, 0xa57c48, furTex(THREE)), btn = ink(THREE);
  const torso = mesh(THREE, new THREE.CylinderGeometry(0.34, 0.48, 0.82, 10), wool); torso.position.y = -0.06; g.add(torso);
  const shoulder = mesh(THREE, new THREE.SphereGeometry(0.34, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), wool); shoulder.scale.y = 0.35; shoulder.position.y = 0.35; g.add(shoulder);
  for (const s of [-1, 1]) {
    const lap = mesh(THREE, new THREE.BoxGeometry(0.16, 0.3, 0.05), dark); lap.position.set(s * 0.12, 0.26, 0.31); lap.rotation.set(-0.35, 0, s * 0.45); g.add(lap);
    const sl = mesh(THREE, new THREE.CylinderGeometry(0.11, 0.14, 0.55, 8), wool); sl.position.set(s * 0.46, 0.0, 0); sl.rotation.z = s * 0.42; g.add(sl);
    for (let i = 0; i < 2; i++) { const b = mesh(THREE, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 6), btn); b.rotation.x = Math.PI / 2; b.position.set(s * 0.1, 0.06 - i * 0.24, 0.41 + i * 0.03); g.add(b); }
  }
  const belt = mesh(THREE, new THREE.CylinderGeometry(0.43, 0.43, 0.08, 10), dark); belt.position.y = -0.08; belt.scale.z = 1.02; g.add(belt);
  return g;
}
function pants(THREE) { // ズボン: こし・2本の足・すそ
  const g = new THREE.Group();
  const m = mat(THREE, 0x2a2a30, furTex(THREE)), d = mat(THREE, 0x1e1e22, furTex(THREE));
  const waist = mesh(THREE, new THREE.CylinderGeometry(0.4, 0.42, 0.3, 12), m); waist.position.y = 0.22; g.add(waist);
  const band = mesh(THREE, new THREE.CylinderGeometry(0.41, 0.41, 0.07, 12), d); band.position.y = 0.38; g.add(band);
  for (const s of [-1, 1]) {
    const leg = mesh(THREE, new THREE.CylinderGeometry(0.19, 0.21, 0.6, 10), m); leg.position.set(s * 0.2, -0.2, 0); g.add(leg);
    const cuff = mesh(THREE, new THREE.CylinderGeometry(0.215, 0.215, 0.08, 10), d); cuff.position.set(s * 0.2, -0.5, 0); g.add(cuff);
  }
  return g;
}
function muffler(THREE) { // マフラー: ぐるっと輪・たれたはし・フリンジ
  const g = new THREE.Group();
  const m = mat(THREE, 0x3f6fc6, knitTex(THREE, 10, 1)), stripe = mat(THREE, 0xf3ead8, knitTex(THREE, 10, 1));
  const ring = mesh(THREE, puff(new THREE.TorusGeometry(0.36, 0.14, 6, 12), 0.05), m); ring.rotation.x = Math.PI / 2 - 0.25; ring.position.y = 0.2; g.add(ring);
  for (const [x, rz, len] of [[0.16, 0.12, 0.4], [0.32, -0.08, 0.32]]) {
    const tail = mesh(THREE, new THREE.BoxGeometry(0.2, len, 0.08), m); tail.position.set(x, 0.12 - len / 2, 0.36); tail.rotation.z = rz; g.add(tail);
    const st = mesh(THREE, new THREE.BoxGeometry(0.205, 0.06, 0.085), stripe); st.position.set(x + Math.sin(rz) * len * 0.3, 0.12 - len * 0.8, 0.36); st.rotation.z = rz; g.add(st);
    for (let i = -1; i <= 1; i++) {
      const f = mesh(THREE, new THREE.CylinderGeometry(0.018, 0.018, 0.1, 4), stripe);
      f.position.set(x + i * 0.06 + Math.sin(rz) * len * 0.5, 0.12 - len - 0.04, 0.36); f.rotation.z = rz; g.add(f);
    }
  }
  return g;
}

export function makePrize(THREE, id) {
  const fn = { hat, boots, knit, coat, muffler, pants }[id];
  return fn ? fn(THREE) : moko(THREE, prizeGlyph(id));
}

/* 景品をひとつ選ぶ（服は半分くらい・今ある景品と、もう取ったものは出さない）。もう出せるものがなければ null */
export function pickPrize(avoid = []) {
  const wear = WEARS.map((w) => w.id).filter((i) => !avoid.includes(i));
  const em = EMOJI_PRIZES.map((g) => 'e:' + g).filter((i) => !avoid.includes(i));
  const one = (a) => a[Math.floor(Math.random() * a.length)];
  if (wear.length && (Math.random() < 0.45 || !em.length)) return one(wear);
  return em.length ? one(em) : null;
}

/* いぬが着る服の材質（dog3d.js の dressDog）。part: main・rib（ふち）・sub */
export function clothMat(THREE, id, part = 'main') {
  const c = {
    hat: { main: [0xd9483b, 'knit'], rib: [0xf3ead8, 'rib'], sub: [0xf3ead8, 'fur'] },
    knit: { main: [0xd04a3c, 'knit'], rib: [0xb33a2f, 'rib'], sub: [0xf3ead8, 'knit'] },
    pants: { main: [0x2a2a30, 'fur'], rib: [0x1e1e22, 'fur'], sub: [0x2a2a30, ''] },
    coat: { main: [0xc89b62, 'fur'], rib: [0xa57c48, 'fur'], sub: [0x2a2320, ''] },
    boots: { main: [0x9a6a3e, ''], rib: [0xfff4e0, 'fur'], sub: [0x3b2a20, ''] },
  }[id][part];
  const t = c[1] === 'knit' ? knitTex(THREE, 1, 1) : c[1] === 'rib' ? ribTex(THREE, 1) : c[1] === 'fur' ? furTex(THREE) : null;
  const m = mat(THREE, c[0], t); m.flatShading = false; return m;
}
export { makePrize as makeWearPart };
