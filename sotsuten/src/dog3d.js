/* やるきーぬの3Dモデル（public/models/corgi_motions.glb）を el の中に表示する。
   モーション: doya happy idle nod relax sad shake think walk wave
   - いつもは base（ふだんは idle）をくり返し、play(name) でそのモーションを何回かやってから base にもどる
   - 背景は透明・カメラは正面に固定（さわっても回らない）
   - 読み込み中・失敗したとき・WebGL が使えないときは透過PNG（dog_3d.png）を出しておく
   - 古い iPad Pro でも重くならないように、画素数は最大2倍・動きは30コマ/秒・pause 中はかかない
   three.js は大きいので、はじめて使うときに読み込む */
import { makePrize } from './plush';
import { todayOutfit } from './items';
export const DOG_PNG = '/chara/dog_3d.png';
export const DOG_RATIO = 456 / 700; // 絵の 横 / 縦
const FADE = 0.35; // モーションの切りかえ（秒）

let modelP = null; // モデルは1回だけ読み込んで、表示する場所ごとに複製する
export function loadModel() {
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
export function makeClips(THREE, model) {
  const bones = []; model.traverse(o => { if (o.isBone) bones.push(o); });
  const key = (n) => n.replace(/[.\s]/g, ''); // three.js は名前の「.」を消す（arm.L → armL）
  const rest = Object.fromEntries(bones.map(b => [b.name, { q: b.quaternion.clone(), p: b.position.clone(), s: b.scale.clone() }]));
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
export function eyeFixer(model, gltf) {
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
/* 服・アクセを骨につける（plush.js の形をそのまま使う）。どこにどの大きさでつけるかは ATTACH */
const ATTACH = { // 骨からの位置。頭は大きい（半径 約0.95）・胴は半径 約0.65
  hat: { bone: 'head', pos: [0, 1.4, 0.12], rot: [-0.18, 0, 0], s: 1.55 },
  muffler: { bone: 'body', pos: [0, 0.25, 0.02], rot: [0, 0, 0], s: 1.85 },
  knit: { bone: 'body', pos: [0, 0.35, 0], rot: [0, 0, 0], s: 1.6 },
  coat: { bone: 'body', pos: [0, 0.47, 0], rot: [0, 0, 0], s: 1.5 },
};
function dressDog(THREE, model) {
  const ids = todayOutfit();
  if (!ids.length) return;
  const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  for (const id of ids) {
    if (id === 'boots') { // 左右の足に1つずつ
      for (const side of ['L', 'R']) {
        const b = bones['foot' + side] || bones['foot.' + side]; if (!b) continue; // three.js は名前の . をとる
        const one = makePrize(THREE, 'boots').children[side === 'L' ? 1 : 0];
        one.position.set(0, 0.46, 0.06); one.rotation.set(0, 0, 0); one.scale.setScalar(1.3);
        b.add(one);
      }
      continue;
    }
    const at = ATTACH[id], b = at && bones[at.bone]; if (!b) continue;
    const o = makePrize(THREE, id);
    o.position.fromArray(at.pos); o.rotation.fromArray(at.rot); o.scale.setScalar(at.s);
    o.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
    b.add(o);
  }
}

export function mountDog(el, { base = 'idle', wide = 1, frame = 'body' } = {}) {
  const img = document.createElement('img');
  img.src = DOG_PNG; img.alt = '';
  Object.assign(img.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center bottom' });
  el.appendChild(img);
  let dead = false, raf = 0, ro = null, renderer = null, canvas = null, paused = false;
  let want = { base, once: null }; // 読み込み前に頼まれたこと
  let api = null; // 読み込み後の本体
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
    makeClips(THREE, model).forEach(c => { acts[c.name] = mixer.clipAction(c); }); // dig ball nap crawl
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
    // 正面から全身が入るように（体を動かす分すこし余白）。大きさは idle の最初のポーズで決める
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    try { dressDog(THREE, model); } catch (e) { console.warn('dressDog', e); } // 今日の服（クレーンゲームで取って「着せる」にしたもの）。大きさの計算のあとにつける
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
      mixer.update(st); fixEyes(); acc = 0;
      model.rotation.y += (yaw - model.rotation.y) * Math.min(1, st * 7);
      draw();
    };
    raf = requestAnimationFrame(tick);
  }).catch((e) => { console.warn('mountDog', e); /* 絵のまま */ });
  const ctl = {
    paused: () => paused,
    play(name, times) { if (api) api.play(name, times); else want.once = { name, times }; },
    setBase(name, now) { if (api) api.setBase(name, now); else want.base = name; },
    motion() { return api ? api.motion() : null; }, // 読み込み前・絵のときは null
    pause(b) { paused = !!b; },
    busy() { return api ? api.busy() : true; }, // 1回きりのモーション中か
    turn(a) { if (api) api.turn(a); else want.yaw = a; },
    dispose() {
      dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect();
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
      if (canvas) canvas.remove(); img.remove();
      delete el.dataset.dog; el.dogCtl = null;
    },
  };
  el.dataset.dog = '1'; el.dogCtl = ctl; // なでる（PetCursor.jsx）が見つけられるように
  return ctl;
}
