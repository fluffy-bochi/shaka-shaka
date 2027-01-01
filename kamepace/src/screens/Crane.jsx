import React from 'react';
import CraneResult from '../craneResult';
import { makePrize, pickPrize, prizeName, isEmojiPrize, prizeGlyph } from '../plush';
import { addFluffy, addWear, markGot, gotList, coins as coinCount, spendCoin, subscribeItems } from '../items';
import Zukan from './Zukan';

/* クレーンゲーム（アプリ版と同じ・3D は three.js）。コイン1枚で1回。
   左下のスティック（キーボードの矢印でも）でアームを動かして、右下の「決定」（Enter）でおろす。30秒たつと勝手におりる。
   取り出し口（左手前）に落ちたら GET。服は「いぬに着せる？」をきく。いちど取ったものは もう出てこない。 */
const N_PRIZE = 8;
const HW = 4, HD = 2.4; // 台の中の 半分の幅・半分の奥行き。高さ（天井）は画面の縦横で決まる（手前の床が画面の下・天井が画面の上にくっつく）
const FRONT = HD + 0.12, FW = HW; // 手前の板（緑）の面（z）と、その半分の幅。画面の左右のはし＝横のかべの手前のはし
const CAM_D = 10.8; // カメラから手前の面まで（奥のかべが、手前の約 68% の大きさに見える）
const R = 0.62; // 景品（犬）の当たりの球の半径
const CH = { x0: -HW, x1: -2.3, z0: 0.5, z1: HD, wall: 1.1 }; // 取り出し口（左手前）としきりの高さ
const HOME = { x: (CH.x0 + CH.x1) / 2 + 0.1, z: (CH.z0 + CH.z1) / 2 };
const MOVE = 3.2, DOWN_V = 3.6, UP_V = 3.0; // アームの速さ（1秒あたり）
const GRAV = 16;
const LIMIT = 30; // アームを動かしはじめてから、この秒数で勝手におりる（決定を押したのと同じ）
const INK = 0x1b1b18, LIME = 0xc4f000;

export default function Crane({ onBack, onRecord }) {
  const [coins, setCoins] = React.useState(coinCount());
  React.useEffect(() => subscribeItems(() => setCoins(coinCount())), []);
  const spend = spendCoin;
  const stickRef = React.useRef({ x: 0, y: 0 });
  const dropRef = React.useRef(null);
  const [zukan, setZukan] = React.useState(false);
  const [low, setLow] = React.useState(window.innerHeight < 560); // 背の低い画面（フリップの外側）: 看板なし・ボタン小さめ
  React.useEffect(() => { const f = () => setLow(window.innerHeight < 560); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const wrapRef = React.useRef(null);
  const [win, setWin] = React.useState(0);
  const [got, setGot] = React.useState(''); // GET した景品
  const [msg, setMsg] = React.useState('');
  const [ready, setReady] = React.useState(false);
  const [sec, setSec] = React.useState(null); // のこり秒（動かしはじめてから）
  const coinRef = React.useRef(coins); coinRef.current = coins;
  const spendRef = React.useRef(spend); spendRef.current = spend;
  const recRef = React.useRef(onRecord); recRef.current = onRecord;
  const msgRef = React.useRef(''); msgRef.current = msg;
  const [getOn, setGetOn] = React.useState(false); // GET! の画面（決定でとじる）
  const getRef = React.useRef(false); getRef.current = getOn;
  const gotRef = React.useRef(''); gotRef.current = got;
  // GET の画面をとじる。服なら wear＝着せるか（決定＝着せる・戻る＝しまう）
  const closeGet = (wear) => {
    if (gotRef.current && !isEmojiPrize(gotRef.current) && wear) addWear(gotRef.current);
    getRef.current = false; setGetOn(false); setMsg((m) => (m === 'GET!' ? '' : m));
  };
  // 結果の画面: 1回でも遊んだら、コインを使い終わったとき・戻るをおしたときに出す
  const played = React.useRef(0), gotIds = React.useRef([]);
  const [result, setResult] = React.useState(null), resultRef = React.useRef(false); resultRef.current = !!result;
  const showResult = () => { resultRef.current = true; setMsg(''); setSec(null); setResult([...gotIds.current]); };
  const leave = () => { if (played.current && !resultRef.current) showResult(); else if (onBack) onBack(); };
  const leaveRef = React.useRef(leave); leaveRef.current = leave;
  const showRef = React.useRef(showResult); showRef.current = showResult;
  const closeRef = React.useRef(closeGet); closeRef.current = closeGet;

  React.useEffect(() => {
    const wrap = wrapRef.current;
    let dead = false, raf = 0, ro = null, cleanup = () => {};
    const keys = { l: 0, r: 0, u: 0, d: 0 };
    let drop = null;
    const onKey = (e) => {
      const v = e.type === 'keydown' ? 1 : 0;
      const m = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key];
      if (m) { keys[m] = v; e.preventDefault(); return; }
      if (e.key === 'Enter' && v && !e.repeat) {
        e.preventDefault();
        if (getRef.current) { closeRef.current(!isEmojiPrize(gotRef.current)); return; } // GET! が出ていたら、とじるだけ（服なら着せる）
        if (drop) drop();
      }
    };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
    // GET の画面では 戻る＝着せない（ゲーム画面からは戻らない）
    const onEsc = (e) => { if (getRef.current && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); e.stopImmediatePropagation(); closeRef.current(false); }
      else if (played.current && !resultRef.current && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); e.stopImmediatePropagation(); leaveRef.current(); } };
    window.addEventListener('keydown', onEsc, true);

    import('three').then((THREE) => {
      if (dead) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(0xffffff, 1);
      const canvas = renderer.domElement; canvas.style.display = 'block';
      wrap.appendChild(canvas);
      const scene = new THREE.Scene();
      // ライティング: 天井から真下に照らす（アームの影が真下の床や犬に落ちて、奥行きのどこにアームがあるか分かる）
      // ＋正面から弱い光（顔が暗くならないように・影はつけない）。まわりの光は弱めにして影をはっきり
      scene.add(new THREE.HemisphereLight(0xfffaf0, 0xbdb39f, 0.75));
      const sun = new THREE.DirectionalLight(0xfff6e4, 1.9);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
      sun.shadow.camera.up.set(0, 0, -1); // 真上からの光は up が y だと向きが決まらない（影が出ない）
      scene.add(sun); scene.add(sun.target);
      const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(0, 4, 20); scene.add(fill);
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

      /* ---- 台 ---- */
      const mat = (col, o = {}) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, ...o });
      const box = (w, h, d, m, x, y, z, shadow = true) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
        b.receiveShadow = shadow; scene.add(b); return b;
      };
      // 床（取り出し口のところはあける）
      const floorM = mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.1 }); // 白。影が見えるくらいに
      box(HW - CH.x1, 0.2, HD * 2, floorM, (CH.x1 + HW) / 2, -0.1, 0);
      box(CH.x1 - CH.x0, 0.2, CH.z0 + HD, floorM, (CH.x0 + CH.x1) / 2, -0.1, (CH.z0 - HD) / 2);
      // 奥のかべ＝灰色（景品のチラシをはる）・横のかべ＝白。かべは真上の光が当たらないので少し自分で光らせる
      const wallM = new THREE.MeshBasicMaterial({ color: 0xd9d9d9 }), sideM = new THREE.MeshBasicMaterial({ color: 0xf7f7f2 });
      // チラシ（public/crane/・tools/flyers.html で作る）。季節の景品が変わったら絵をかえる
      const flyerM = ['a', 'b'].map((n) => {
        const t = new THREE.TextureLoader().load(`/crane/flyer_${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        return new THREE.MeshBasicMaterial({ map: t });
      });
      const flyShadeM = new THREE.MeshBasicMaterial({ color: 0x1b1b18, transparent: true, opacity: 0.13 }), tapeM = new THREE.MeshBasicMaterial({ color: 0xfffbe2, transparent: true, opacity: 0.82 });
      const inkM = mat(INK, { roughness: 0.6 });
      box(HW * 2, 2.2, 0.12, floorM, 0, -1.11, HD + 0.06, false); // 手前の床のふち（この前に緑の板が立つ）
      // 高さ H（天井）で変わるもの: 奥・横のかべ・チラシ・天井・レール。layout(H) で作り直す
      let tall = null, H = 0, TOP = 0, RAIL = 0, PAD = 0; // PAD: 上のボタンにかくれる高さ（レールとチラシはその下に）
      let carriage = null;
      const layout = (h, pad) => {
        H = h; PAD = pad; TOP = H - PAD - 1.5; RAIL = H - PAD - 0.55;
        if (tall) { scene.remove(tall); tall.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
        tall = new THREE.Group(); scene.add(tall);
        const add = (w, hh, d, m, x, y, z, rs = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); b.position.set(x, y, z); b.receiveShadow = rs; tall.add(b); return b; };
        add(HW * 2, H, 0.2, wallM, 0, H / 2, -HD - 0.1);
        for (const x of [-HW - 0.1, HW + 0.1]) add(0.2, H, HD * 2 + 0.24, sideM, x, H / 2, 0, false);
        add(HW * 2, 0.2, HD * 2 + 0.24, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.9 }), 0, H + 0.1, 0, false); // 天井（光っている）
        // チラシ2枚。かべの高さに合わせて大きさを決める（下は景品でかくれるので上のほうに）
        const e = H * 0.97, yT = e - (e - RAIL) * 1.39 - 0.12; // yT: 手前のレールが奥のかべで重なって見える高さ。チラシはその下
        const fh = Math.min(4.5, yT - 1.1), fw = fh * 0.75, fy = yT - fh / 2 - Math.max(0, (yT - 1.5 - fh) * 0.2);
        [[-1, 0.035, 0], [1, -0.03, -0.22]].forEach(([s, rot, dy], i) => {
          const g = new THREE.Group(); g.position.set(s * (fw / 2 + 0.24), fy + dy, -HD + 0.02); g.rotation.z = rot; tall.add(g);
          const pl = (w, hh, m, x, y, z, r = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), m); q.position.set(x, y, z); q.rotation.z = r; g.add(q); };
          pl(fw, fh, flyShadeM, 0.06, -0.08, 0); pl(fw, fh, flyerM[i], 0, 0, 0.012);
          pl(0.75, 0.24, tapeM, -fw / 2 + 0.1, fh / 2 - 0.1, 0.024, 0.75); pl(0.75, 0.24, tapeM, fw / 2 - 0.1, fh / 2 - 0.1, 0.024, -0.75);
        });
        add(HW * 2, 0.12, 0.12, inkM, 0, RAIL, -HD + 0.3, false); // レール
        add(HW * 2, 0.12, 0.12, inkM, 0, RAIL, HD - 0.3, false);
        carriage = add(0.7, 0.2, HD * 2 - 0.6, inkM, c ? c.x : 0, RAIL, 0, false);
        sun.position.set(0.15, H + 8, 0.1); sun.target.position.set(0, 0, 0); // ほぼ真上から
        Object.assign(sun.shadow.camera, { left: -HW - 0.5, right: HW + 0.5, top: HD + 0.5, bottom: -HD - 0.5, near: 1, far: H + 12 });
        sun.shadow.camera.updateProjectionMatrix();
      };
      // 取り出し口: 半透明のしきり＋下の箱＋「GET」
      const glassM = new THREE.MeshStandardMaterial({ color: LIME, transparent: true, opacity: 0.45, roughness: 0.3 });
      box(0.08, CH.wall, CH.z1 - CH.z0, glassM, CH.x1, CH.wall / 2, (CH.z0 + CH.z1) / 2, false);
      box(CH.x1 - CH.x0, CH.wall, 0.08, glassM, (CH.x0 + CH.x1) / 2, CH.wall / 2, CH.z0, false);
      // 穴の中（黒い箱）
      const holeM = new THREE.MeshBasicMaterial({ color: INK });
      box(CH.x1 - CH.x0, 2, 0.06, holeM, (CH.x0 + CH.x1) / 2, -1.02, CH.z0 + 0.03, false);
      for (const x of [CH.x0 + 0.03, CH.x1 - 0.03]) box(0.06, 2, CH.z1 - CH.z0, holeM, x, -1.02, (CH.z0 + CH.z1) / 2, false);
      box(CH.x1 - CH.x0, 0.2, CH.z1 - CH.z0, holeM, (CH.x0 + CH.x1) / 2, -2.1, (CH.z0 + CH.z1) / 2, false);
      const lc = document.createElement('canvas'); lc.width = 256; lc.height = 128;
      const l2 = lc.getContext('2d'); l2.fillStyle = '#c4f000'; l2.fillRect(0, 0, 256, 128); l2.fillStyle = '#1b1b18';
      l2.font = '900 84px Archivo, sans-serif'; l2.textAlign = 'center'; l2.textBaseline = 'middle'; l2.fillText('GET', 128, 68);
      const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshBasicMaterial({ map: lt }));
      label.position.set((CH.x0 + CH.x1) / 2, CH.wall + 0.45, CH.z1 + 0.02); scene.add(label);

      /* ---- アーム ---- */
      const claw = new THREE.Group(); scene.add(claw);
      const limeM = mat(LIME, { roughness: 0.5 });
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.42, 20), limeM); hub.castShadow = true; claw.add(hub);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16), inkM); cap.position.y = 0.28; claw.add(cap);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), inkM); cable.castShadow = true; scene.add(cable);
      const prongs = [0, 1, 2].map((i) => {
        const piv = new THREE.Group(); piv.rotation.y = i * Math.PI * 2 / 3; claw.add(piv);
        const hinge = new THREE.Group(); hinge.position.set(0, -0.18, 0.3); piv.add(hinge);
        const up = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), inkM); up.position.y = -0.4; up.castShadow = true; hinge.add(up);
        const tip = new THREE.Group(); tip.position.y = -0.8; hinge.add(tip);
        const lo = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), inkM); lo.position.set(0, -0.2, -0.1); lo.rotation.x = 0.6; lo.castShadow = true; tip.add(lo);
        return hinge;
      });
      // アームの真下の丸い影（真上の光の影。床か、下にいる犬の頭の上に落ちる＝どこにおりるか分かる）
      const sc = document.createElement('canvas'); sc.width = sc.height = 128;
      const s2 = sc.getContext('2d'), gr = s2.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(27,27,24,.55)'); gr.addColorStop(0.55, 'rgba(27,27,24,.35)'); gr.addColorStop(1, 'rgba(27,27,24,0)');
      s2.fillStyle = gr; s2.fillRect(0, 0, 128, 128);
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2; scene.add(blob);
      var c = { x: HOME.x, y: 0, z: HOME.z, open: 0.5, state: 'idle', t: 0, held: null, slipAt: 0 };

      /* ---- 景品（犬） ---- */
      const prizes = [];
      const spawnPos = (p, fromTop) => {
        p.x = CH.x1 + R + 0.2 + Math.random() * (HW - CH.x1 - R * 2 - 0.2);
        p.z = -HD + R + Math.random() * (HD * 2 - R * 2);
        p.y = fromTop ? TOP : R + Math.random() * 3;
        p.vx = p.vy = p.vz = 0; p.inChute = false; p.gone = false;
        p.yaw = (Math.random() - 0.5) * 1.6;
      };
      // 景品の見た目を入れかえる（取り出し口から出たら、別の景品になって上から落ちてくる）
      const dress = (p) => {
        if (p.model) { p.holder.remove(p.model); p.model.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
        p.model = null;
        p.id = pickPrize([...prizes.filter((q) => q !== p).map((q) => q.id), ...gotList()]);
        if (!p.id) { p.id = ''; p.gone = true; p.holder.visible = false; return false; } // もう出せるものがない
        p.model = makePrize(THREE, p.id); p.holder.add(p.model);
        return true;
      };
      for (let i = 0; i < N_PRIZE; i++) {
        const holder = new THREE.Group(); scene.add(holder);
        const p = { holder, model: null, id: '', anim: '', animT: 0, ph: Math.random() * 6 };
        p.play = (name) => { p.anim = name; p.animT = 0; }; // happy＝つかまれてよろこぶ・sad＝落ちてしょんぼり・wave＝はなされる
        prizes.push(p);
        spawnPos(p, false); if (!dress(p)) p.gone = true;
      }

      /* ---- うごき ---- */
      drop = () => {
        if (c.state !== 'idle' || resultRef.current) return;
        if (coinRef.current <= 0) { setMsg('nocoin'); return; }
        if (spendRef.current) spendRef.current(); setMsg('');
        played.current++; c.doneAt = 0;
        c.state = 'down'; c.timerAt = 0; setSec(null);
      };
      dropRef.current = drop;
      const inChuteXZ = (x, z, m = 0) => x < CH.x1 + m && z > CH.z0 - m;
      const physics = (dt) => {
        for (const p of prizes) {
          if (p.gone || p === c.held) continue;
          p.vy -= GRAV * dt;
          p.vx *= 1 - Math.min(1, dt * 0.6); p.vz *= 1 - Math.min(1, dt * 0.6);
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        }
        for (let it = 0; it < 3; it++) {
          // 球どうし
          for (let i = 0; i < prizes.length; i++) for (let j = i + 1; j < prizes.length; j++) {
            const a = prizes[i], b = prizes[j];
            if (a.gone || b.gone) continue;
            const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz), m = R * 2;
            if (d >= m || d < 1e-6) continue;
            const nx = dx / d, ny = dy / d, nz = dz / d, o = m - d;
            const ka = a === c.held ? 0 : (b === c.held ? 1 : 0.5), kb = 1 - ka;
            a.x -= nx * o * ka; a.y -= ny * o * ka; a.z -= nz * o * ka;
            b.x += nx * o * kb; b.y += ny * o * kb; b.z += nz * o * kb;
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
            if (rv < 0) {
              const imp = -rv * 0.6;
              if (a !== c.held) { a.vx -= nx * imp * ka * 2; a.vy -= ny * imp * ka * 2; a.vz -= nz * imp * ka * 2; }
              if (b !== c.held) { b.vx += nx * imp * kb * 2; b.vy += ny * imp * kb * 2; b.vz += nz * imp * kb * 2; }
            }
          }
          // 床・かべ・取り出し口
          for (const p of prizes) {
            if (p.gone || p === c.held) continue;
            p.x = Math.max(-HW + R, Math.min(HW - R, p.x));
            p.z = Math.max(-HD + R, Math.min(HD - R, p.z));
            if (!p.inChute && inChuteXZ(p.x, p.z) && p.y > CH.wall) p.inChute = true; // 上から入った
            if (p.inChute) continue; // 取り出し口の中は床なし
            if (inChuteXZ(p.x, p.z, R) && p.y < CH.wall + R) { // しきりに当たる: 外へ押し出す
              const ox = CH.x1 + R - p.x, oz = p.z - (CH.z0 - R);
              if (ox < oz) { p.x = CH.x1 + R; p.vx = Math.max(0, p.vx); } else { p.z = CH.z0 - R; p.vz = Math.min(0, p.vz); }
            }
            if (p.y < R) {
              p.y = R;
              if (p.vy < 0) p.vy = -p.vy * 0.15;
              p.vx *= 0.9; p.vz *= 0.9; // 床でとまる
            }
          }
        }
        // GET
        for (const p of prizes) {
          if (!p.gone && p.inChute && p.y < -1.2) {
            p.gone = true; p.holder.visible = false;
            gotIds.current.push(p.id); markGot(p.id); if (isEmojiPrize(p.id)) addFluffy(prizeGlyph(p.id)); setGot(p.id); gotRef.current = p.id; setWin((n) => n + 1); setMsg('GET!'); getRef.current = true; setGetOn(true);
            setTimeout(() => { if (dead) return; spawnPos(p, true); if (dress(p)) { p.holder.visible = true; p.play(''); } }, 2400);
          }
        }
      };
      // アームの下の景品の上（なければ床）。ハブがどこで止まるか
      const stopY = () => {
        let y = R + 0.95;
        for (const p of prizes) {
          if (p.gone) continue;
          if (Math.hypot(p.x - c.x, p.z - c.z) < R * 1.1) y = Math.max(y, p.y + 0.95);
        }
        return y;
      };
      const step = (dt) => {
        if (c.state === 'idle') {
          let dx = keys.r - keys.l, dz = keys.d - keys.u;
          if (!dx && Math.abs(stickRef.current.x) > 0.2) dx = stickRef.current.x;
          if (!dz && Math.abs(stickRef.current.y) > 0.2) dz = stickRef.current.y;
          if (!c.doneAt) c.doneAt = performance.now();
          if (played.current && coinRef.current <= 0 && !getRef.current && !resultRef.current && performance.now() - c.doneAt > 1300) showRef.current(); // コインを使い終わった
          if (getRef.current || resultRef.current) { dx = 0; dz = 0; } // GET! の画面中は動かさない
          if ((dx || dz) && !c.timerAt && coinRef.current > 0) c.timerAt = performance.now(); // 動かしはじめた
          if (c.timerAt) {
            const left = LIMIT - (performance.now() - c.timerAt) / 1000;
            const n = Math.max(0, Math.ceil(left));
            if (n !== c.secShown) { c.secShown = n; setSec(n); }
            if (left <= 0) { drop(); return; } // 時間切れ: 勝手に決定
          }
          c.x = Math.max(-HW + 0.6, Math.min(HW - 0.6, c.x + dx * MOVE * dt));
          c.z = Math.max(-HD + 0.6, Math.min(HD - 0.6, c.z + dz * MOVE * dt));
          c.open += (0.5 - c.open) * Math.min(1, dt * 6);
        } else if (c.state === 'down') {
          c.open = Math.min(1, c.open + dt * 2.5);
          c.y -= DOWN_V * dt;
          const sy = stopY();
          if (c.y <= sy) { c.y = sy; c.state = 'grab'; c.t = 0; }
        } else if (c.state === 'grab') {
          c.t += dt; c.open = Math.max(0, 1 - c.t * 2.6);
          if (c.t > 0.5) {
            let best = null, bd = Infinity;
            for (const p of prizes) {
              if (p.gone) continue;
              const d = Math.hypot(p.x - c.x, p.z - c.z), dy = c.y - p.y;
              if (d < R * 1.35 && dy > 0.2 && dy < 1.8 && d < bd) { bd = d; best = p; }
            }
            if (best) {
              const k = 1 - bd / (R * 1.35); // 1＝まん中
              const chance = 0.5 + 0.48 * k; // 12-24: 弱すぎた → まん中ならほぼ取れる・はしでも半分
              c.held = best; best.play('happy');
              c.slipAt = Math.random() < chance ? Infinity : 0.3 + Math.random() * 0.7;
            }
            c.state = 'up'; c.t = 0;
          }
        } else if (c.state === 'up') {
          c.t += dt; c.y += UP_V * dt;
          if (c.held && c.t > c.slipAt) { const p = c.held; c.held = null; p.vy = 0; p.play('sad'); }
          if (c.y >= TOP) { c.y = TOP; c.state = c.held ? 'carry' : 'back'; c.t = 0; }
        } else if (c.state === 'carry' || c.state === 'back') {
          const dx = HOME.x - c.x, dz = HOME.z - c.z, d = Math.hypot(dx, dz), v = MOVE * dt;
          if (d <= v) { c.x = HOME.x; c.z = HOME.z; if (c.state === 'carry') { c.state = 'release'; c.t = 0; } else { c.state = 'idle'; } }
          else { c.x += dx / d * v; c.z += dz / d * v; }
        } else if (c.state === 'release') {
          c.t += dt; c.open = Math.min(1, c.t * 3);
          if (c.t > 0.2 && c.held) { const p = c.held; c.held = null; p.vx = p.vy = p.vz = 0; p.play('wave'); }
          if (c.t > 0.8) c.state = 'idle';
        }
        if (c.held) { // つかんでいる犬はアームの下
          const p = c.held;
          p.x += (c.x - p.x) * Math.min(1, dt * 12); p.z += (c.z - p.z) * Math.min(1, dt * 12); p.y = c.y - 0.95;
          p.vx = p.vy = p.vz = 0;
        }
      };
      const draw = (dt) => {
        claw.position.set(c.x, c.y, c.z);
        prongs.forEach((h) => { h.rotation.x = 0.2 - c.open * 0.75; }); // 0＝とじる・1＝ひらく
        const top = RAIL - 0.05, len = top - (c.y + 0.3);
        cable.scale.y = Math.max(0.01, len); cable.position.set(c.x, c.y + 0.3 + len / 2, c.z);
        carriage.position.x = c.x;
        // 丸い影: アームの下でいちばん高いところ（犬の頭か床）。アームが近いほど小さく濃く
        let sy = 0.01;
        for (const p of prizes) if (!p.gone && p !== c.held && Math.hypot(p.x - c.x, p.z - c.z) < R * 0.9) sy = Math.max(sy, p.y + 0.8);
        const gap = Math.max(0.2, (c.held ? c.y - 1.8 : c.y - 1.1) - sy);
        blob.visible = sy > 0.02 || !inChuteXZ(c.x, c.z); // 穴の上には影を出さない
        blob.position.set(c.x, sy, c.z); blob.scale.setScalar(0.75 + Math.min(0.6, gap * 0.08)); blob.material.opacity = Math.max(0.45, 1 - gap * 0.05);
        for (const p of prizes) {
          if (p.gone) continue;
          // ぬいぐるみの動き: ふだんはゆっくり息をするように・落ちたらしょんぼり（つかまれても ふるえない）
          p.animT += dt; p.ph += dt;
          let sq = c.held === p ? 1 : 1 + Math.sin(p.ph * 2.2) * 0.025, tilt = 0; const wob = 0;
          if (p.anim === 'sad') { tilt = Math.min(0.35, p.animT * 1.2); if (p.animT > 2.5) p.anim = ''; }
          else if (p.anim === 'wave') { sq = 1 + Math.sin(p.animT * 14) * 0.12 * Math.max(0, 1 - p.animT); if (p.animT > 1) p.anim = ''; }
          p.holder.position.set(p.x, p.y, p.z);
          p.holder.rotation.set(tilt, p.yaw, wob);
          p.model.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
        }
        renderer.render(scene, camera);
      };
      // 手前の面（z=FRONT）が画面にぴったり: 床のふち（y=0）が画面の下、天井（y=H）が画面の上、横のかべが画面の左右。
      // カメラは天井の近くから、まっすぐ奥を見る（レンズをずらして床を見せる）＝奥のかべの上のふちは、ほぼ画面の上
      const fit = () => {
        const w = wrap.clientWidth || 1, h = wrap.clientHeight || 1;
        renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        const a = w / h, top = (wrap.previousElementSibling || {}).offsetHeight || 0, nh = Math.max(5.4 / (1 - Math.min(0.4, top / h)), FW * 2 / a), pad = nh * top / h;
        if (Math.abs(nh - H) > 0.01 || Math.abs(pad - PAD) > 0.01) { layout(nh, pad); if (c.state === 'idle' || !c.y) c.y = TOP; }
        const vw = H * a, camY = H * 0.97, near = 0.1, k = near / CAM_D;
        camera.position.set(0, camY, FRONT + CAM_D); camera.rotation.set(0, 0, 0); camera.updateMatrixWorld();
        camera.projectionMatrix.makePerspective(-vw / 2 * k, vw / 2 * k, (H - camY) * k, (0 - camY) * k, near, 100);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      };
      fit();
      ro = new ResizeObserver(fit); ro.observe(wrap);
      let last = performance.now();
      const loop = (now) => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        step(dt);
        for (let i = 0; i < 2; i++) physics(dt / 2);
        draw(dt);
      };
      raf = requestAnimationFrame(loop);
      setReady(true);
      window.__crane = { c, prizes, sun, renderer, scene }; // 確認用（開発ツールから）
      cleanup = () => { renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); };
    }).catch((e) => { console.warn('crane', e); });

    return () => {
      dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); cleanup();
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('keydown', onEsc, true);
    };
  }, []);

  const ink = '#1b1b18';
  const pill = { height: 38, display: 'flex', alignItems: 'center', gap: 5, padding: '0 12px', border: 'none', borderRadius: 999, background: '#fff', color: ink, whiteSpace: 'nowrap', fontSize: 14, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', boxShadow: '0 2px 10px rgba(27,27,24,.15)' };
  if (zukan) return <Zukan onBack={() => setZukan(false)} />;
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: '#fff' }}>
      {!low && <Sign style={{ flex: '1 1 64px', minHeight: 56 }} />}
      <div style={{ position: 'relative', flex: '1000 1 0', minHeight: 0, maxHeight: '142vw' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 3, display: 'flex', alignItems: 'center', padding: low ? '6px 12px' : '10px 14px', gap: 8 }}>
        <button onClick={(e) => { e.currentTarget.blur(); leave(); }} style={pill}><span style={{ fontSize: 20, lineHeight: 1 }}>‹</span>戻る</button>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
          {sec != null && <div style={{ background: sec <= 5 ? '#e5484d' : '#fff', color: sec <= 5 ? '#fff' : ink, borderRadius: 999, padding: '4px 16px', fontFamily: "'Space Mono',monospace", fontSize: 22, fontWeight: 700 }}>{sec}</div>}
        </div>
        <div style={{ ...pill, cursor: 'default' }}><CoinIcon size={20} /><span style={{ fontFamily: "'Space Mono',monospace", fontSize: 16, fontWeight: 700 }}>{coins}</span></div>
        <button onClick={() => setZukan(true)} style={pill}><span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 18 }}>auto_stories</span>図鑑</button>
      </div>
        <div ref={wrapRef} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} />
        {!ready && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15 }}>じゅんび中…</div>}
        {msg === 'nocoin' && (
          <div onClick={() => setMsg('')} style={{ position: 'absolute', inset: 0, zIndex: 6, background: 'rgba(27,27,24,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ margin: '0 30px', width: '100%', background: '#fff', borderRadius: 24, padding: '24px 24px 18px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <CoinIcon size={44} />
              <div style={{ fontSize: 19, fontWeight: 900, marginTop: 10 }}>コインがないよ</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#55554e', marginTop: 6, lineHeight: 1.6 }}>朝・日中・夜の記録で<br />1まいずつ もらえるよ</div>
              {onRecord && <button onClick={() => onRecord()} style={{ width: '100%', height: 46, marginTop: 16, border: 'none', borderRadius: 999, background: '#c4f000', color: ink, fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer' }}>記録する</button>}
              <button onClick={() => setMsg('')} style={{ marginTop: 6, border: 'none', background: 'none', padding: '8px 0', fontSize: 13, fontWeight: 700, color: '#8a8a82', fontFamily: 'inherit', cursor: 'pointer' }}>とじる</button>
            </div>
          </div>
        )}
      </div>
      <Board h={low ? 16 : 26} />
      <div style={{ flex: '0 0 auto', height: low ? 104 : 168, display: 'flex', alignItems: 'center', padding: '0 26px calc(env(safe-area-inset-bottom))', background: '#fffff8' }}>
        <Joystick size={low ? 92 : 132} onChange={(o) => { stickRef.current = o; }} />
        <div style={{ flex: 1 }} />
        <Decide size={low ? 84 : 108} enabled={!getOn} onTap={() => dropRef.current && dropRef.current()} />
      </div>
      {getOn && <Get key={win} id={got} onClose={closeGet} />}
      {result && <CraneResult ids={result} onClose={() => onBack && onBack()} />}
    </div>
  );
}

/* コインのしるし（黄色いまるに C） */
export function CoinIcon({ size = 22 }) {
  return <span style={{ width: size, height: size, flex: '0 0 auto', boxSizing: 'border-box', borderRadius: '50%', background: '#f0c24b', border: `${size * 0.11}px solid #1b1b18`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.5, fontWeight: 900, fontFamily: "'Archivo','Space Mono',sans-serif", color: '#1b1b18', lineHeight: 1 }}>C</span>;
}

/* 上の看板（ライム・ロゴ） */
function Sign({ style }) {
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#c4f000', overflow: 'hidden', ...style }}><img src="/crane/sign.png" alt="HodoHodo Effort" style={{ display: 'block', width: '78%', maxWidth: 560, height: '48%', objectFit: 'contain' }} /></div>;
}

/* 手前に立っている緑の板。上のふち（厚み）だけ少し光る */
function Board({ h }) {
  return <div style={{ flex: '0 0 auto', height: h, boxSizing: 'border-box', background: 'linear-gradient(90deg,#d8e89a,#9abd00 51%,#eef7cc 88%) top/100% 5px no-repeat, #c4f000', position: 'relative', zIndex: 2 }}><div style={{ position: 'absolute', left: 0, right: 0, top: 4, height: 1, background: '#597200' }} /></div>;
}

/* 左下のスティック。指をはなすと まん中にもどる */
function Joystick({ onChange, size = 136 }) {
  const [k, setK] = React.useState({ x: 0, y: 0 });
  const ref = React.useRef(null), on = React.useRef(false);
  const set = (e) => {
    const b = ref.current.getBoundingClientRect(), r = size * 0.34;
    let dx = e.clientX - (b.left + size / 2), dy = e.clientY - (b.top + size / 2);
    const d = Math.hypot(dx, dy); if (d > r) { dx = dx / d * r; dy = dy / d * r; }
    setK({ x: dx, y: dy }); onChange({ x: dx / r, y: dy / r });
  };
  const end = () => { on.current = false; setK({ x: 0, y: 0 }); onChange({ x: 0, y: 0 }); };
  const arrow = (st, ic) => <span style={{ position: 'absolute', ...st, fontFamily: 'Material Symbols Rounded', fontSize: 22, color: 'rgba(27,27,24,.45)', pointerEvents: 'none' }}>{ic}</span>;
  return (
    <div ref={ref} onPointerDown={(e) => { on.current = true; e.currentTarget.setPointerCapture(e.pointerId); set(e); }} onPointerMove={(e) => { if (on.current) set(e); }} onPointerUp={end} onPointerCancel={end}
      style={{ position: 'relative', width: size, height: size, flex: '0 0 auto', borderRadius: '50%', background: '#efeddf', border: '2px solid #d9d6c5', boxSizing: 'border-box', touchAction: 'none', cursor: 'grab' }}>
      {arrow({ top: 4, left: '50%', transform: 'translateX(-50%)' }, 'keyboard_arrow_up')}
      {arrow({ bottom: 4, left: '50%', transform: 'translateX(-50%)' }, 'keyboard_arrow_down')}
      {arrow({ left: 4, top: '50%', transform: 'translateY(-50%)' }, 'keyboard_arrow_left')}
      {arrow({ right: 4, top: '50%', transform: 'translateY(-50%)' }, 'keyboard_arrow_right')}
      <span style={{ position: 'absolute', left: '50%', top: '50%', width: size * 0.44, height: size * 0.44, marginLeft: -size * 0.22, marginTop: -size * 0.22, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #fff, #dcd8cc)', boxShadow: '0 3px 8px rgba(27,27,24,.28)', transform: `translate(${k.x}px, ${k.y}px)`, pointerEvents: 'none' }} />
    </div>
  );
}

/* 右下の大きい「決定」ボタン */
function Decide({ onTap, enabled, size }) {
  const [down, setDown] = React.useState(false);
  return (
    <button onPointerDown={() => setDown(true)} onPointerUp={() => setDown(false)} onPointerLeave={() => setDown(false)} onClick={(e) => { e.currentTarget.blur(); if (enabled) onTap(); }}
      style={{ width: size, height: size, borderRadius: '50%', border: '4px solid #1b1b18', background: enabled ? '#c4f000' : '#dedccf', color: '#1b1b18', fontSize: size * 0.21, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', transform: `scale(${down ? 0.92 : 1})`, transition: 'transform .09s', boxShadow: `0 ${down ? 2 : 6}px ${down ? 4 : 14}px rgba(27,27,24,.22)`, flex: '0 0 auto' }}>決定</button>
  );
}

/* GET したとき: 取った景品を大きく くるくる回して見せる。服は「いぬに着せる？」 */
function Get({ id, onClose }) {
  const emoji = isEmojiPrize(id);
  const ref = React.useRef(null);
  React.useEffect(() => {
    let dead = false, raf = 0, stop = () => {};
    import('three').then((THREE) => {
      if (dead || !ref.current) return;
      const el = ref.current, w = el.clientWidth, h = el.clientHeight;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h);
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfffaf0, 0xbdb39f, 1.1));
      const l = new THREE.DirectionalLight(0xffffff, 1.6); l.position.set(2, 4, 5); scene.add(l);
      const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 50); cam.position.set(0, 0.5, 4.2); cam.lookAt(0, 0, 0);
      const m = makePrize(THREE, id); scene.add(m);
      const t0 = performance.now();
      const loop = () => {
        if (dead) return;
        const t = (performance.now() - t0) / 1000;
        m.rotation.y = Math.sin(t * 1.4) * 0.9;
        renderer.render(scene, cam); raf = requestAnimationFrame(loop);
      };
      loop();
      stop = () => { renderer.dispose(); renderer.domElement.remove(); };
    });
    return () => { dead = true; cancelAnimationFrame(raf); stop(); };
  }, [id]);
  const btn = (label, v, bg) => <button onClick={(e) => { e.stopPropagation(); onClose(v); }} style={{ width: 130, height: 50, border: 'none', borderRadius: 999, background: bg, color: '#1b1b18', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer' }}>{label}</button>;
  return (
    <div onClick={emoji ? () => onClose(false) : undefined} style={{ position: 'absolute', inset: 0, zIndex: 7, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(27,27,24,.7)', cursor: emoji ? 'pointer' : 'default' }}>
      <div style={{ fontFamily: "'Archivo','Space Mono',sans-serif", fontWeight: 900, fontSize: 54, color: '#c4f000', letterSpacing: 2 }}>GET!</div>
      <div ref={ref} style={{ width: 240, height: 240, marginTop: 6 }} />
      <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', marginTop: 8 }}>{prizeName(id)}</div>
      {emoji ? (
        <div style={{ marginTop: 18, fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,.8)', textAlign: 'center', lineHeight: 1.6 }}>これから記録すると ニットになるよ<br />タップでとじる</div>
      ) : (<>
        <div style={{ marginTop: 18, fontSize: 16, fontWeight: 800, color: '#fff' }}>いぬに着せる？</div>
        <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>{btn('着せない', false, '#fff')}{btn('着せる', true, '#c4f000')}</div>
      </>)}
    </div>
  );
}
