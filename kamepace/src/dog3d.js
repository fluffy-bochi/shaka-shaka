/* やるきーぬの3Dモデル（public/models/corgi_motions.glb）を el の中に表示する。
   モーション: doya happy idle nod relax sad shake think walk wave readbook（椅子で本を読む・本と椅子もモデルに入っている）
   - いつもは base（ふだんは idle）をくり返し、play(name) でそのモーションを何回かやってから base にもどる
   - 背景は透明・カメラは正面に固定（さわっても回らない）
   - 読み込み中・失敗したとき・WebGL が使えないときは透過PNG（dog_3d.png）を出しておく
   - 古い iPad Pro でも重くならないように、画素数は最大2倍・動きは30コマ/秒・pause 中はかかない
   three.js は大きいので、はじめて使うときに読み込む */
import { makeWearPart, clothMat } from './plush';
import { todayOutfit, subscribeItems } from './items';

export const DOG_PNG = '/chara/dog_3d.png';
export const DOG_RATIO = 456 / 700; // 絵の 横 / 縦
const FADE = 0.35; // モーションの切りかえ（秒）

let modelP = null; // モデルは1回だけ読み込んで、表示する場所ごとに複製する
function loadModel() {
  if (!modelP) {
    modelP = Promise.all([import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/utils/SkeletonUtils.js')])
      .then(([THREE, { GLTFLoader }, SkeletonUtils]) => new Promise((res, rej) => new GLTFLoader().load('/models/corgi_motions.glb', (g) => res({ THREE, SkeletonUtils, gltf: g }), undefined, rej)));
    modelP.catch(() => { modelP = null; }); // 失敗したら次はもう一度ためす
  }
  return modelP;
}

/* ---- Claude Code で作った追加のモーション（骨を回して作る。モデルのファイルはそのまま） ----
   dig: 四つ足で前足で交互に土を掘る・ball: 四つ足のまま足をたたんで丸まる（ゴロゴロ用）
   nap: 四つ足のまま伏せて寝る（ゆっくり息をする）・crawl: 四つ足で歩く
   骨: body（腰が回転の中心）の子に arm.L/R・head・tail、root の子に foot.L/R（後ろ足）。
   回転は「体の向き」での角度（ラジアン）を、もとの姿勢の前にかける */
const Q4 = 1.35; // 四つ足のときに体を前にたおす角度
/* 前足の角度: bp＝体をたおした角度、x＝真下から前へどれだけ（0＝真下・1.57＝まっすぐ前・マイナスは後ろ）。体をたおしたぶんを打ち消してから回す */
const arm = (bp, x) => [-bp - x, 0, 0];
const POSES = {
  dig: { dur: 0.6, f: (t) => { const s = Math.sin(t * Math.PI * 4), c = Math.cos(t * Math.PI * 4), bp = Q4 + 0.15;
    return { body: { r: [bp + 0.04 * c, 0, 0.05 * s], p: [0, 0.03, -0.28] }, head: { r: [-bp * 0.5 + 0.1 * c, 0.1 * s, 0] },
      'arm.L': { r: arm(bp, 0.25 + 0.8 * s) }, 'arm.R': { r: arm(bp, 0.25 - 0.8 * s) },
      tail: { r: [0.3, 0.6 * Math.sin(t * Math.PI * 6), 0] } }; } },
  ball: { dur: 0.8, f: (t) => { const s = Math.sin(t * Math.PI * 2), bp = Q4;
    return { body: { r: [bp, 0, 0], p: [0, 0.08, -0.28] }, head: { r: [-bp * 0.8, 0, 0.08 * s] },
      'arm.L': { r: arm(bp, -0.7 + 0.2 * s) }, 'arm.R': { r: arm(bp, -0.7 - 0.2 * s) },
      'foot.L': { r: [0.9 + 0.2 * s, 0, 0], p: [0, 0.1, 0.1] }, 'foot.R': { r: [0.9 - 0.2 * s, 0, 0], p: [0, 0.1, 0.1] }, tail: { r: [0.6, 0, 0] } }; } },
  nap: { dur: 3.2, f: (t) => { const b = Math.sin(t * Math.PI * 2), bp = Q4 + 0.2;
    return { body: { r: [bp, 0, 0], p: [0, -0.06 + 0.008 * b, -0.28], s: [1 + 0.02 * b, 1, 1 + 0.02 * b] }, head: { r: [-bp * 0.72 + 0.04 * b, 0, 0.12] },
      'arm.L': { r: arm(bp, 1.3) }, 'arm.R': { r: arm(bp, 1.3) },
      tail: { r: [0.2, 0.25 * b, 0] },
      // 目をとじる（目を横に細くつぶして、光を消す）
      'eye.L': { s: [1.1, 0.12, 1] }, 'eye.R': { s: [1.1, 0.12, 1] }, 'hl.L': { s: [0.01, 0.01, 0.01] }, 'hl.R': { s: [0.01, 0.01, 0.01] }, 'spark.L': { s: [0.01, 0.01, 0.01] }, 'spark.R': { s: [0.01, 0.01, 0.01] }, 'eyew.L': { s: [0.01, 0.01, 0.01] }, 'eyew.R': { s: [0.01, 0.01, 0.01] } }; } },
  // beg: おすわりで前足をそろえて上げ、首をかしげて「もっとなでて」（しっぽを速くふる。目の大きさは変えない）
  beg: { dur: 1.6, f: (t) => { const s = Math.sin(t * Math.PI * 2), q = Math.sin(t * Math.PI * 8), bp = -0.12;
    return { body: { r: [bp + 0.04 * s, 0, 0.05 * s], p: [0, -0.04, 0] }, head: { r: [0.12, 0, 0.28 * s] },
      'arm.L': { r: arm(bp, 1.85 + 0.2 * q) }, 'arm.R': { r: arm(bp, 1.85 - 0.2 * q) },
      tail: { r: [0.2, 0.8 * Math.sin(t * Math.PI * 10), 0] } }; } },
  /* ---- 実行中の画面（Run.jsx）で、行動に合わせて犬がする動き。runDog.js で行動から選ぶ ---- */
  type: { dur: 0.5, f: (t) => { const q = Math.sin(t * Math.PI * 4); // パソコン: 前足でかたかた
    return { body: { r: [0.06, 0, 0] }, head: { r: [0.2, 0.05 * q, 0] }, 'arm.L': { r: arm(0.06, 1.25 + 0.14 * q) }, 'arm.R': { r: arm(0.06, 1.25 - 0.14 * q) }, tail: { r: [0.2, 0.3 * Math.sin(t * Math.PI * 2), 0] } }; } },
  write: { dur: 1.2, f: (t) => { const s = Math.sin(t * Math.PI * 4), c = Math.cos(t * Math.PI * 4); // 書く: 片手でくるくる
    return { body: { r: [0.1, 0, 0.03 * s] }, head: { r: [0.28, 0.08 * Math.sin(t * Math.PI * 2), 0.06] }, 'arm.L': { r: [-0.1 - 1.15, 0, 0.1] }, 'arm.R': { r: [-0.1 - 1.15 - 0.12 * c, 0, -0.15 * s] } }; } },
  read: { dur: 4, f: (t) => { const s = Math.sin(t * Math.PI * 2), flip = t > 0.85 ? Math.sin((t - 0.85) / 0.15 * Math.PI) : 0; // 読む: ゆっくり・ときどきページをめくる
    return { body: { r: [0.04, 0, 0] }, head: { r: [0.22 + 0.03 * s, 0.12 * s, 0.05] }, 'arm.L': { r: arm(0.04, 1.4) }, 'arm.R': { r: [-0.04 - 1.4 - 0.4 * flip, 0, -0.5 * flip] } }; } },
  eat: { dur: 1.0, f: (t) => { const s = Math.sin(t * Math.PI * 2), u = Math.max(0, s), d = Math.max(0, -s); // 食べる: 交互に口へ
    return { body: { r: [0.02, 0, 0] }, head: { r: [0.08 - 0.12 * (u + d), 0, 0.04 * s] }, 'arm.L': { r: arm(0.02, 1.0 + 1.0 * u) }, 'arm.R': { r: arm(0.02, 1.0 + 1.0 * d) }, tail: { r: [0.2, 0.5 * Math.sin(t * Math.PI * 4), 0] } }; } },
  talk: { dur: 1.6, f: (t) => { const s = Math.sin(t * Math.PI * 2), q = Math.sin(t * Math.PI * 6); // 話す: 身ぶり手ぶり・うなずく
    return { body: { r: [0, 0.12 * s, 0] }, head: { r: [0.08 * q, 0.15 * s, 0] }, 'arm.L': { r: [-0.9 - 0.5 * Math.max(0, s), 0, 0.5 * Math.max(0, s)] }, 'arm.R': { r: [-0.9 - 0.5 * Math.max(0, -s), 0, -0.5 * Math.max(0, -s)] } }; } },
  sweep: { dur: 1.2, f: (t) => { const s = Math.sin(t * Math.PI * 2); // 掃除: 前かがみで左右にはく
    return { body: { r: [0.3, 0.2 * s, 0.08 * s], p: [0, -0.03, 0] }, head: { r: [0.05, -0.15 * s, 0] }, 'arm.L': { r: [-0.3 - 0.7, 0, 0.45 * s] }, 'arm.R': { r: [-0.3 - 0.7, 0, 0.45 * s] }, tail: { r: [0.2, 0.4 * s, 0] } }; } },
  stir: { dur: 1.0, f: (t) => { const s = Math.sin(t * Math.PI * 2), c = Math.cos(t * Math.PI * 2); // 料理: なべをぐるぐる
    return { body: { r: [0.12, 0.05 * s, 0] }, head: { r: [0.25, 0, 0.05 * s] }, 'arm.L': { r: arm(0.12, 1.1) }, 'arm.R': { r: [-0.12 - 1.1 - 0.25 * c, 0, -0.3 * s] }, tail: { r: [0.2, 0.3 * s, 0] } }; } },
  jog: { dur: 0.5, f: (t) => { const s = Math.sin(t * Math.PI * 2), c = Math.abs(Math.cos(t * Math.PI * 2)); // 走る: 大きく腕と足をふる
    return { body: { r: [0.15, 0, 0.05 * s], p: [0, 0.07 * c, 0] }, head: { r: [-0.1, 0, 0.04 * s] }, 'arm.L': { r: arm(0.15, 0.9 * s) }, 'arm.R': { r: arm(0.15, -0.9 * s) }, 'foot.L': { r: [-0.7 * s, 0, 0], p: [0, 0.06 * Math.max(0, s), 0] }, 'foot.R': { r: [0.7 * s, 0, 0], p: [0, 0.06 * Math.max(0, -s), 0] }, tail: { r: [0.4, 0.5 * s, 0] } }; } },
  ride: { dur: 0.8, f: (t) => { const s = Math.sin(t * Math.PI * 2), b = Math.abs(Math.sin(t * Math.PI * 4)); // 乗る: 前足でつかまって、がたごと
    return { body: { r: [0.05, 0, 0.04 * s], p: [0, 0.025 * b, 0] }, head: { r: [-0.05, 0.1 * s, 0.03 * s] }, 'arm.L': { r: arm(0.05, 1.35) }, 'arm.R': { r: arm(0.05, 1.35) }, 'foot.L': { r: [-0.5, 0, 0] }, 'foot.R': { r: [-0.5, 0, 0] }, tail: { r: [0.3, 0.3 * s, 0] } }; } },
  sing: { dur: 1.4, f: (t) => { const s = Math.sin(t * Math.PI * 2), q = Math.sin(t * Math.PI * 4); // 歌う: マイクを口もとに・ゆれる
    return { body: { r: [-0.05, 0, 0.12 * s] }, head: { r: [-0.15, 0.1 * s, 0.15 * s] }, 'arm.R': { r: [0.05 - 2.1, 0, 0.35] }, 'arm.L': { r: [0.05 - 1.2 - 0.6 * Math.max(0, q), 0, 0.5 * Math.max(0, q)] }, tail: { r: [0.3, 0.6 * s, 0] } }; } },
  carry: { dur: 0.7, f: (t) => { const s = Math.sin(t * Math.PI * 2), c = Math.abs(Math.cos(t * Math.PI * 2)); // 運ぶ: 頭の上に持ちあげて歩く
    return { body: { r: [-0.04, 0, 0.05 * s], p: [0, 0.03 * c, 0] }, head: { r: [-0.05, 0, 0.03 * s] }, 'arm.L': { r: arm(-0.04, 2.7) }, 'arm.R': { r: arm(-0.04, 2.7) }, 'foot.L': { r: [-0.4 * s, 0, 0] }, 'foot.R': { r: [0.4 * s, 0, 0] } }; } },
  crawl: { dur: 0.6, f: (t) => { const s = Math.sin(t * Math.PI * 2), c = Math.abs(Math.cos(t * Math.PI * 2)), bp = Q4;
    return { body: { r: [bp, 0, 0.04 * s], p: [0, 0.07 + 0.03 * c, -0.28] }, head: { r: [-bp * 0.8 + 0.05 * c, 0.06 * s, 0] },
      'arm.L': { r: arm(bp, 0.55 * s) }, 'arm.R': { r: arm(bp, -0.55 * s) },
      'foot.L': { r: [-0.5 * s, 0, 0] }, 'foot.R': { r: [0.5 * s, 0, 0] }, tail: { r: [0.3, 0.5 * s, 0] } }; } },
};
function makeClips(THREE, model, gltf) {
  const bones = []; model.traverse(o => { if (o.isBone) bones.push(o); });
  const key = (n) => n.replace(/[.\s]/g, ''); // three.js は名前の「.」を消す（arm.L → armL）
  const rest = Object.fromEntries(bones.map(b => [b.name, { q: b.quaternion.clone(), p: b.position.clone(), s: b.scale.clone() }]));
  // まぶた（lid）は休みの姿勢だと目の上にまつげが出るので、idle の最初の形（開き切って頭の中に隠れた形）をもとにする
  const idle = gltf.animations.find(c => c.name === 'idle');
  bones.forEach(b => {
    if (!/^lid[LR]$/.test(key(b.name)) || !idle) return;
    const t = idle.tracks.find(t => t.name === b.name + '.quaternion');
    if (t) rest[b.name].q.set(t.values[0], t.values[1], t.values[2], t.values[3]);
  });
  const qd = new THREE.Quaternion(), e = new THREE.Euler();
  return Object.entries(POSES).map(([name, { dur, f }]) => {
    const N = 24, times = [], tr = {};
    bones.forEach(b => { tr[b.name] = { q: [], p: [], s: [] }; });
    for (let i = 0; i <= N; i++) {
      const t = i / N; times.push(t * dur);
      const pose = {}; Object.entries(f(t)).forEach(([k, v]) => { pose[key(k)] = v; });
      bones.forEach(b => {
        const R = rest[b.name], v = pose[key(b.name)] || {}, o = tr[b.name];
        const q = R.q.clone();
        if (v.r) { qd.setFromEuler(e.set(v.r[0], v.r[1], v.r[2])); q.premultiply(qd); }
        o.q.push(q.x, q.y, q.z, q.w);
        o.p.push(R.p.x + (v.p ? v.p[0] : 0), R.p.y + (v.p ? v.p[1] : 0), R.p.z + (v.p ? v.p[2] : 0));
        o.s.push(R.s.x * (v.s ? v.s[0] : 1), R.s.y * (v.s ? v.s[1] : 1), R.s.z * (v.s ? v.s[2] : 1));
      });
    }
    const tracks = [];
    bones.forEach(b => {
      const o = tr[b.name];
      tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, o.q));
      tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', times, o.p));
      tracks.push(new THREE.VectorKeyframeTrack(b.name + '.scale', times, o.s));
    });
    return new THREE.AnimationClip(name, dur, tracks);
  });
}

/* ---- 目のハイライト → しいたけ ----
   モデルでは、ふだんのハイライト（hl）は目の前、しいたけ（spark）は頭の中に隠れていて、happy などで位置を入れかえている。
   そのまま切りかえると途中で両方とも頭の中に入ってハイライトが消えるので、毎コマ「どれくらいしいたけか（k）」を spark の位置から求めて、
   ハイライトを黒目の真ん中（しいたけの場所）へ動かしながら小さく、同じ場所でしいたけを大きくする（形がかわっていくように見える） */
function eyeFixer(model, gltf) {
  const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name.replace(/[.\s]/g, '')] = o; });
  const happy = gltf.animations.find(c => c.name === 'happy');
  const sides = ['L', 'R'].map(S => {
    const hl = bones['hl' + S], sp = bones['spark' + S]; if (!hl || !sp) return null;
    const tr = happy && happy.tracks.find(t => t.name === 'spark' + S + '.position');
    if (!tr) return null;
    return { hl, sp, hlRest: hl.position.clone(), spIn: sp.position.clone(), spOut: hl.position.clone().set(tr.values[0], tr.values[1], tr.values[2]) };
  }).filter(Boolean);
  return () => sides.forEach(({ hl, sp, hlRest, spIn, spOut }) => {
    const k = Math.max(0, Math.min(1, (sp.position.z - spIn.z) / ((spOut.z - spIn.z) || 1)));
    const hs = hl.scale.x; // 目を閉じるモーション（relax・nap）で 0 にしているぶんはそのまま
    hl.position.lerpVectors(hlRest, spOut, k); hl.scale.setScalar(hs * (1 - k));
    if (k > 0.001) { sp.position.copy(spOut); sp.scale.setScalar(k); } else sp.scale.setScalar(0.001);
  });
}

/* 返り値: { play(name, times), setBase(name), pause(bool), busy(), dispose() }。読み込み前に呼んでも、読み込み後に反映する */
/* wide: 絵の四角より横に広くかく（横を向いたり転がったりしてもはみ出さないように。大きさは同じ）
   frame: 'face' で顔のアップ（中継のワイプ用） */
/* 服・アクセを着せる。コートの中はニット・ズボンを取っていれば見える（前があいている）。服は いぬの体の形をそのまま写して少しふくらませ、同じ骨で動かす（体にぴったり・いっしょに動く）
   体のメッシュ: Sphere＝胴（body の骨）・Sphere_2＝頭・Sphere_3＝白いところ（むね毛・腕・足）
   マフラー・ぼんぼり・ボタンは骨にくっつける。返り値: つけたもの（着がえるときに外す） */
function dressDog(THREE, model, ids) {
  const out = [];
  if (!ids.length) return out;
  const meshes = {}, bones = {};
  model.traverse((o) => { if (o.isSkinnedMesh && !o.userData.cloth) meshes[o.name] = o; if (o.isBone) bones[o.name] = o; });
  // src のメッシュから、keep(頂点) な三角形だけを、法線の向きに off（関数でも）ふくらませて写す
  const skinCopy = (src, keep, off, m, uvY = 1) => {
    if (!src) return;
    const g0 = src.geometry, P = g0.attributes.position, N = g0.attributes.normal, SI = g0.attributes.skinIndex, SW = g0.attributes.skinWeight;
    const main = new Int32Array(P.count);
    for (let v = 0; v < P.count; v++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (SW.getComponent(v, k) > w) { w = SW.getComponent(v, k); b = SI.getComponent(v, k); } main[v] = b; }
    const info = (v) => ({ x: P.getX(v), y: P.getY(v), z: P.getZ(v), bone: src.skeleton.bones[main[v]].name });
    const idx = g0.index ? g0.index.array : [...Array(P.count).keys()], keepIdx = [];
    for (let t = 0; t < idx.length; t += 3) if (keep(info(idx[t])) && keep(info(idx[t + 1])) && keep(info(idx[t + 2]))) keepIdx.push(idx[t], idx[t + 1], idx[t + 2]);
    if (!keepIdx.length) return;
    // 同じ場所の頂点（角ばった面で分かれている）は、法線をならしてから広げる（すき間ができないように）
    const key = (v) => `${P.getX(v).toFixed(4)},${P.getY(v).toFixed(4)},${P.getZ(v).toFixed(4)}`, acc = {};
    for (let v = 0; v < P.count; v++) { const k = key(v); const a = acc[k] || (acc[k] = [0, 0, 0]); a[0] += N.getX(v); a[1] += N.getY(v); a[2] += N.getZ(v); }
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(P.count * 3), uv = new Float32Array(P.count * 2);
    for (let v = 0; v < P.count; v++) {
      const d = typeof off === 'function' ? off(info(v)) : off;
      const a = acc[key(v)], l = Math.hypot(a[0], a[1], a[2]) || 1;
      const x = P.getX(v) + a[0] / l * d, y = P.getY(v) + a[1] / l * d, z = P.getZ(v) + a[2] / l * d;
      pos.set([x, y, z], v * 3);
      uv.set([(Math.atan2(x, z) / (Math.PI * 2) + 0.5) * 6, y * 4 * uvY], v * 2); // まわりを一周して6目・たて4目
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', SI.clone()); g.setAttribute('skinWeight', SW.clone());
    g.setIndex(keepIdx); g.computeVertexNormals();
    const sm = new THREE.SkinnedMesh(g, m);
    sm.userData.cloth = true; sm.frustumCulled = false;
    sm.position.copy(src.position); sm.quaternion.copy(src.quaternion); sm.scale.copy(src.scale);
    src.parent.add(sm); sm.bind(src.skeleton, src.bindMatrix);
    out.push(sm);
  };
  const stick = (bone, o, pos, s) => { const b = bones[bone]; if (!b) return; o.position.fromArray(pos); o.scale.setScalar(s); o.traverse((m) => { if (m.isMesh) m.frustumCulled = false; }); b.add(o); out.push(o); };
  const body = meshes.Sphere, head = meshes.Sphere_2, cream = meshes.Sphere_3;
  const isArm = (v) => /^arm/.test(v.bone), isFoot = (v) => /^foot/.test(v.bone);
  for (const id of ids) {
    if (id === 'knit') {
      const th = 0.045;
      skinCopy(body, (v) => v.y > 0.38, th, clothMat(THREE, id)); // 胴（おしりの下まではつつまない）
      skinCopy(cream, (v) => isArm(v) && v.y > 0.72, th * 0.8, clothMat(THREE, id)); // そで（手は出す）
      skinCopy(cream, (v) => isArm(v) && v.y > 0.66 && v.y < 0.8, th * 0.8 + 0.02, clothMat(THREE, id, 'rib')); // そで口
      skinCopy(body, (v) => v.y > 0.38 && v.y < 0.5, th + 0.025, clothMat(THREE, id, 'rib')); // すそのゴム編み
    } else if (id === 'coat') {
      // コート: 胴の上半分（まえは少しあいて むね毛が見える）＋ こしから下は まっすぐ広がるすそ（おしりを丸くつつまない）
      const th = 0.07, open = (v) => v.z > 0.25 && Math.abs(v.x) < 0.1 + (0.95 - v.y) * 0.12;
      skinCopy(body, (v) => v.y > 0.55 && !open(v), th, clothMat(THREE, id));
      skinCopy(cream, (v) => isArm(v) && v.y > 0.7, th * 0.8, clothMat(THREE, id)); // そで
      skinCopy(cream, (v) => isArm(v) && v.y > 0.64 && v.y < 0.78, th * 0.8 + 0.02, clothMat(THREE, id, 'rib')); // そで口
      // すそ: こし（y 0.6）から下へ広がる筒。まえは あいている
      const gap = 0.42, skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.86, 0.62, 20, 1, true, gap, Math.PI * 2 - gap * 2), clothMat(THREE, id));
      skirt.material.side = THREE.DoubleSide;
      stick('body', skirt, [0, 0.13, -0.03], 1); // body の骨は y 0.3。すそは y 0.12〜0.74（上の胴と重ねて すきまをなくす）
      // えり（左右に折りかえし）
      for (const sx of [-1, 1]) {
        const lap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.05), clothMat(THREE, id, 'rib'));
        lap.rotation.set(-0.5, sx * 0.25, sx * 0.55);
        stick('body', lap, [sx * 0.17, 0.62, 0.55], 1);
      }
      // ボタン: 右の前たての上に、コートの表面にそってならべる（胴は だ円 中心 y0.85 z-0.05・半径 x0.66 y0.65 z0.66 ＋厚み）
      const btn = (x, y, z, ry) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10), clothMat(THREE, 'coat', 'sub'));
        b.rotation.set(Math.PI / 2, 0, 0); const g = new THREE.Group(); g.add(b); g.rotation.y = ry;
        stick('body', g, [x, y - 0.3, z], 1); // body の骨は y 0.3
      };
      for (const y of [0.9, 0.74]) {
        const x = 0.1 + (0.95 - y) * 0.12 + 0.09, R = 0.66 + th, dy = (y - 0.85) / (0.65 + th), dx = x / R;
        const z = -0.05 + R * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) + 0.01;
        btn(x, y, z, Math.atan2(x, z + 0.05));
      }
      { const r = 0.81, a = 0.6; btn(Math.sin(a) * r, 0.45, Math.cos(a) * r - 0.02 + 0.01, a); } // すその上
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.73, 0.09, 20, 1, true, gap * 0.6, Math.PI * 2 - gap * 1.2), clothMat(THREE, id, 'rib'));
      belt.material.side = THREE.DoubleSide;
      stick('body', belt, [0, 0.42, -0.03], 1);
    } else if (id === 'pants') { // ズボン: 胴の下のほう（おしり）と足の上
      skinCopy(body, (v) => v.y < 0.62, 0.035, clothMat(THREE, 'pants'));
      skinCopy(cream, (v) => isFoot(v) && v.y > 0.14, 0.03, clothMat(THREE, 'pants'));
      skinCopy(cream, (v) => isFoot(v) && v.y > 0.14 && v.y < 0.24, 0.045, clothMat(THREE, 'pants', 'rib')); // すそ
    } else if (id === 'hat') {
      skinCopy(head, (v) => v.bone === 'head' && v.y > 2.02, 0.06, clothMat(THREE, 'hat'));
      skinCopy(head, (v) => v.bone === 'head' && v.y > 1.98 && v.y < 2.16, 0.09, clothMat(THREE, 'hat', 'rib')); // ふち
      stick('head', makeWearPart(THREE, 'hat').children[2], [0, 1.6, -0.05], 1.6); // ぼんぼり
    } else if (id === 'boots') {
      skinCopy(cream, (v) => isFoot(v), 0.05, clothMat(THREE, 'boots'));
      skinCopy(cream, (v) => isFoot(v) && v.y > 0.16 && v.y < 0.26, 0.08, clothMat(THREE, 'boots', 'rib')); // ふわふわのふち
    } else if (id === 'muffler') {
      stick('body', makeWearPart(THREE, 'muffler'), [0, 0.25, 0.02], 1.85);
    }
  }
  return out;
}

export function mountDog(el, { base = 'idle', wide = 1, frame = 'body' } = {}) {
  const img = document.createElement('img');
  img.src = DOG_PNG; img.alt = '';
  Object.assign(img.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center bottom' });
  el.appendChild(img);
  let dead = false, raf = 0, ro = null, renderer = null, canvas = null, paused = false;
  let want = { base, once: null }; // 読み込み前に頼まれたこと
  let api = null; // 読み込み後の本体
  let unsubItems = () => {};
  loadModel().then(({ THREE, SkeletonUtils, gltf }) => {
    if (dead) return;
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    canvas = renderer.domElement;
    Object.assign(canvas.style, { position: 'absolute', top: 0, left: (-(wide - 1) / 2 * 100) + '%', width: wide * 100 + '%', height: '100%', opacity: 0 });
    el.appendChild(canvas);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc0, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(1.5, 3, 4); scene.add(sun);
    const model = SkeletonUtils.clone(gltf.scene);
    scene.add(model);
    model.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); // 手や体を動かしたときに消えないように
    const mixer = new THREE.AnimationMixer(model);
    const fixEyes = eyeFixer(model, gltf);
    const acts = {};
    gltf.animations.forEach(c => { acts[c.name] = mixer.clipAction(c); });
    makeClips(THREE, model, gltf).forEach(c => { acts[c.name] = mixer.clipAction(c); }); // dig ball nap crawl
    // 本と椅子（readbook のときだけ出す）。ほかのモーションでは隠す
    const props = []; model.traverse(o => { if (/^(book_rig|chair)$/.test(o.name)) props.push(o); });
    props.forEach(p => { p.visible = false; });
    let readK = 0; // readbook の出ぐあい（0〜1）。すわって椅子のぶん背が高くなるので、そのぶん小さくして枠に入れる
    let cur = null, curAt = 0, baseName = null, onceT = 0, oneShot = false, yaw = 0;
    const go = (name, times) => {
      const a = acts[name] || acts.idle; if (!a) return;
      clearTimeout(onceT);
      a.reset(); a.setEffectiveWeight(1);
      a.setLoop(THREE.LoopRepeat, Infinity);
      if (cur && cur !== a) a.crossFadeFrom(cur, FADE, false); else a.fadeIn(cur ? 0 : 0.0001);
      a.play(); cur = a; curAt = performance.now(); oneShot = !!times;
      if (times) onceT = setTimeout(() => { if (!dead && cur === a) go(baseName); }, a.getClip().duration * times * 1000 - FADE * 500);
    };
    api = {
      play: (name, times = 2) => { if (acts[name]) go(name, times); },
      busy: () => oneShot,
      turn: (a) => { yaw = a; }, // 向き（0＝正面・＋で右を向く）。少しずつまわる
      // 1回きりのモーション中なら、終わってから。now: 1回きりのモーションを止めてすぐ（歩き出すときなど・体の移動とずれないように）
      setBase: (name, now) => { baseName = acts[name] ? name : 'idle'; if ((now || !oneShot) && cur !== acts[baseName]) go(baseName); },
      // いま出ているモーションの名前と、出始めてからの秒（切りかえの途中かどうかを見る）
      motion: () => (cur ? { name: cur.getClip().name, t: (performance.now() - curAt) / 1000 } : null),
    };
    baseName = acts[want.base] ? want.base : 'idle';
    go(baseName);
    if (want.once) api.play(want.once.name, want.once.times);
    if (want.yaw != null) { yaw = want.yaw; model.rotation.y = yaw; }
    mixer.update(0); fixEyes();
    // 正面から全身が入るように（体を動かす分すこし余白）。大きさは idle の最初のポーズで決める（本と椅子は入れない）
    const parents = props.map(p => p.parent); props.forEach(p => p.parent && p.parent.remove(p));
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    // 今日の服（クレーンゲームで取って「着せる」にしたもの）。大きさの計算のあとにつける。着せたらすぐ着がえる
    let worn = [];
    const redress = () => {
      worn.forEach((o) => { if (o.parent) o.parent.remove(o); if (o.geometry && o.userData.cloth) o.geometry.dispose(); });
      try { worn = dressDog(THREE, model, todayOutfit()); } catch (e) { console.warn('dressDog', e); worn = []; }
    };
    redress();
    unsubItems = subscribeItems(redress);
    props.forEach((p, i) => parents[i] && parents[i].add(p));
    const READ_S = 3.11 / 3.534; // idle の高さ ÷ 椅子にすわった読書の高さ（Blender で測った値）
    const propsTick = (st) => {
      const want = cur && cur.getClip().name === 'readbook' ? 1 : 0;
      readK += (want - readK) * Math.min(1, st * 6);
      const s = 1 + (READ_S - 1) * readK; model.scale.setScalar(s);
      const show = readK > 0.5; props.forEach(p => { p.visible = show; });
    };
    propsTick(1);
    const camera = new THREE.PerspectiveCamera(20, 1, 0.01, 100);
    const fit = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setSize(w * wide, h, false);
      camera.aspect = (w * wide) / h;
      // 縦か横、はみ出しそうなほうに合わせる（横は絵の四角の幅で決める＝wide でも大きさは同じ）。顔のアップは頭のあたり
      const vh = frame === 'face' ? size.y * 0.66 : Math.max(size.y * 1.06, (size.x * 1.2) / (w / h));
      const cy = frame === 'face' ? c.y + size.y * 0.04 : c.y;
      const dist = vh / 2 / Math.tan((camera.fov * Math.PI) / 360) + size.z / 2;
      camera.position.set(c.x, cy, c.z + dist);
      camera.lookAt(c.x, cy, c.z);
      camera.updateProjectionMatrix();
    };
    fit();
    const draw = () => { renderer.render(scene, camera); };
    draw();
    canvas.style.opacity = 1; img.style.visibility = 'hidden'; // 3Dが出たら絵は隠す
    ro = new ResizeObserver(() => { fit(); draw(); });
    ro.observe(el);
    let last = performance.now(), acc = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = (now - last) / 1000; last = now;
      if (paused) return;
      acc += dt;
      if (acc < 1 / 31) return; // 30コマ/秒
      const st = Math.min(acc, 0.1);
      mixer.update(st); fixEyes(); propsTick(st); acc = 0;
      model.rotation.y += (yaw - model.rotation.y) * Math.min(1, st * 7);
      draw();
    };
    raf = requestAnimationFrame(tick);
  }).catch(() => { /* 絵のまま */ });
  const ctl = {
    paused: () => paused,
    play(name, times) { if (api) api.play(name, times); else want.once = { name, times }; },
    setBase(name, now) { if (api) api.setBase(name, now); else want.base = name; },
    motion() { return api ? api.motion() : null; }, // 読み込み前・絵のときは null
    pause(b) { paused = !!b; },
    busy() { return api ? api.busy() : true; }, // 1回きりのモーション中か
    turn(a) { if (api) api.turn(a); else want.yaw = a; },
    dispose() {
      dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); unsubItems();
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
      if (canvas) canvas.remove(); img.remove();
      delete el.dataset.dog; el.dogCtl = null;
    },
  };
  el.dataset.dog = '1'; el.dogCtl = ctl; // なでる（PetCursor.jsx）が見つけられるように
  return ctl;
}
