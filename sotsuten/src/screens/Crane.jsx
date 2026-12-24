import React from 'react';
import DogModel from '../DogModel';
import { loadModel, makeClips, eyeFixer } from '../dog3d';
import { stickState } from '../gamepad';

/* 卒展のミニゲーム: やるきーぬキャッチャー（3Dのクレーンゲーム・three.js）。
   スティック（ESP32 の上下左右＝W/A/S/D・ゲームコントローラー・キーボードの矢印）で
   アームを左右（←→）と奥・手前（↑↓）に動かし、決定（Enter）でおろす。
   アームが下まで行ってつかみ、上がって左手前の取り出し口まで運んで、はなす。取り出し口に落ちたら GET。
   つかめるかは、景品のまん中にどれだけ近いか（まん中ほどつかみやすい・上がる途中で落ちることもある）。
   1回コイン1枚（記録するとコインがもらえる・Interactive.jsx）。戻る（Esc・左上のボタン）でゲージにもどる。
   景品は やるきーぬ（3Dモデル corgi_motions.glb を複製）。当たりは球で、物理は自前（球どうし・床・かべ・取り出し口）。
   台の座標: x 左右（-HW〜HW）・y 上・z 手前が＋（-HD〜HD）。床 y=0 */
const N_PRIZE = 8;
const HW = 4, HD = 2.4, TOP = 5.6; // 台の中の 半分の幅・半分の奥行き・アームの高さ
const R = 0.62; // 景品（犬）の当たりの球の半径
const DOG_S = 0.5; // 犬の大きさ（モデルの高さ 3.09 → 約1.55）
const DOG_MID = 0.74; // 犬の足もとから当たりの球のまん中まで
const CH = { x0: -HW, x1: -2.3, z0: 0.5, z1: HD, wall: 1.1 }; // 取り出し口（左手前）としきりの高さ
const HOME = { x: (CH.x0 + CH.x1) / 2 + 0.1, z: (CH.z0 + CH.z1) / 2 };
const MOVE = 3.2, DOWN_V = 3.0, UP_V = 2.4; // アームの速さ（1秒あたり）
const GRAV = 16;
const INK = 0x1b1b18, LIME = 0xc4f000;
const BASES = ['idle', 'idle', 'relax', 'nap', 'ball', 'sad', 'think'];

export default function Crane({ coins = 0, spend, onBack }) {
  const wrapRef = React.useRef(null);
  const [win, setWin] = React.useState(0);
  const [msg, setMsg] = React.useState('');
  const [ready, setReady] = React.useState(false);
  const coinRef = React.useRef(coins); coinRef.current = coins;
  const spendRef = React.useRef(spend); spendRef.current = spend;

  React.useEffect(() => {
    const wrap = wrapRef.current;
    let dead = false, raf = 0, ro = null, cleanup = () => {};
    const keys = { l: 0, r: 0, u: 0, d: 0 };
    let drop = null;
    const onKey = (e) => {
      const v = e.type === 'keydown' ? 1 : 0;
      const m = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key];
      if (m) { keys[m] = v; e.preventDefault(); return; }
      if (e.key === 'Enter' && v && !e.repeat) { e.preventDefault(); if (drop) drop(); }
    };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);

    loadModel().then(({ THREE, SkeletonUtils, gltf }) => {
      if (dead) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(INK, 1); // 台のまわり（画面のあまり）も台の黒にして、画面いっぱいが台に見えるように
      const canvas = renderer.domElement; canvas.style.display = 'block';
      wrap.appendChild(canvas);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc0, 2.0));
      const sun = new THREE.DirectionalLight(0xffffff, 1.7);
      sun.position.set(2, 10, 6); sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 });
      sun.shadow.bias = -0.0008;
      scene.add(sun);
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

      /* ---- 台 ---- */
      const mat = (col, o = {}) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, ...o });
      const box = (w, h, d, m, x, y, z, shadow = true) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
        b.receiveShadow = shadow; scene.add(b); return b;
      };
      // 床（取り出し口のところはあける）
      const floorM = mat(0xfffbea);
      box(HW - CH.x1, 0.2, HD * 2, floorM, (CH.x1 + HW) / 2, -0.1, 0);
      box(CH.x1 - CH.x0, 0.2, CH.z0 + HD, floorM, (CH.x0 + CH.x1) / 2, -0.1, (CH.z0 - HD) / 2);
      // 奥のかべ: ライムの水玉
      const tc = document.createElement('canvas'); tc.width = tc.height = 128;
      const g2 = tc.getContext('2d'); g2.fillStyle = '#fffdf3'; g2.fillRect(0, 0, 128, 128); g2.fillStyle = 'rgba(196,240,0,.45)';
      [[32, 32], [96, 96]].forEach(([x, y]) => { g2.beginPath(); g2.arc(x, y, 13, 0, Math.PI * 2); g2.fill(); });
      const tex = new THREE.CanvasTexture(tc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(7, 5); tex.colorSpace = THREE.SRGBColorSpace;
      box(HW * 2, TOP + 1.6, 0.2, mat(0xffffff, { map: tex }), 0, (TOP + 1.6) / 2 - 0.2, -HD - 0.1);
      const sideM = mat(0xf1ecd9);
      box(0.2, TOP + 1.6, HD * 2, sideM, -HW - 0.1, (TOP + 1.6) / 2 - 0.2, 0);
      box(0.2, TOP + 1.6, HD * 2, sideM, HW + 0.1, (TOP + 1.6) / 2 - 0.2, 0);
      // わく（黒）
      const inkM = mat(INK, { roughness: 0.6 });
      for (const x of [-HW - 0.15, HW + 0.15]) box(0.3, TOP + 2, 0.3, inkM, x, (TOP + 2) / 2 - 0.4, HD + 0.15, false);
      box(HW * 2 + 0.6, 0.6, 0.3, inkM, 0, TOP + 1.3, HD + 0.15, false);
      box(HW * 2 + 0.6, 2.2, 0.3, inkM, 0, -1.3, HD + 0.15, false); // 下のわく（取り出し口の下の箱をかくす）
      // レール
      box(HW * 2, 0.12, 0.12, inkM, 0, TOP + 0.9, -HD + 0.3, false);
      box(HW * 2, 0.12, 0.12, inkM, 0, TOP + 0.9, HD - 0.3, false);
      // 取り出し口: 半透明のしきり＋下の箱＋「GET」
      const glassM = new THREE.MeshStandardMaterial({ color: LIME, transparent: true, opacity: 0.45, roughness: 0.3 });
      box(0.08, CH.wall, CH.z1 - CH.z0, glassM, CH.x1, CH.wall / 2, (CH.z0 + CH.z1) / 2, false);
      box(CH.x1 - CH.x0, CH.wall, 0.08, glassM, (CH.x0 + CH.x1) / 2, CH.wall / 2, CH.z0, false);
      box(CH.x1 - CH.x0, 0.2, CH.z1 - CH.z0, mat(INK), (CH.x0 + CH.x1) / 2, -1.6, (CH.z0 + CH.z1) / 2, false);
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
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), inkM); scene.add(cable);
      const carriage = box(0.7, 0.2, HD * 2 - 0.6, inkM, 0, TOP + 0.9, 0, false);
      const prongs = [0, 1, 2].map((i) => {
        const piv = new THREE.Group(); piv.rotation.y = i * Math.PI * 2 / 3; claw.add(piv);
        const hinge = new THREE.Group(); hinge.position.set(0, -0.18, 0.3); piv.add(hinge);
        const up = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), inkM); up.position.y = -0.4; up.castShadow = true; hinge.add(up);
        const tip = new THREE.Group(); tip.position.y = -0.8; hinge.add(tip);
        const lo = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), inkM); lo.position.set(0, -0.2, -0.1); lo.rotation.x = 0.6; lo.castShadow = true; tip.add(lo);
        return hinge;
      });
      const c = { x: HOME.x, y: TOP, z: HOME.z, open: 0.5, state: 'idle', t: 0, held: null, slipAt: 0 };

      /* ---- 景品（犬） ---- */
      const prizes = [];
      const spawnPos = (p, fromTop) => {
        p.x = CH.x1 + R + 0.2 + Math.random() * (HW - CH.x1 - R * 2 - 0.2);
        p.z = -HD + R + Math.random() * (HD * 2 - R * 2);
        p.y = fromTop ? TOP + 1 : R + Math.random() * 3;
        p.vx = p.vy = p.vz = 0; p.inChute = false; p.gone = false;
        p.yaw = (Math.random() - 0.5) * 1.6;
      };
      for (let i = 0; i < N_PRIZE; i++) {
        const model = SkeletonUtils.clone(gltf.scene);
        model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } if (/^(chair|book_rig)$/.test(o.name)) o.visible = false; });
        model.scale.setScalar(DOG_S);
        const holder = new THREE.Group(); holder.add(model); scene.add(holder);
        const mixer = new THREE.AnimationMixer(model);
        const acts = {};
        gltf.animations.forEach((a) => { acts[a.name] = mixer.clipAction(a); });
        makeClips(THREE, model).forEach((a) => { acts[a.name] = mixer.clipAction(a); });
        const fixEyes = eyeFixer(model, gltf);
        const p = { holder, model, mixer, acts, fixEyes, cur: null, base: BASES[i % BASES.length] };
        p.play = (name) => {
          const a = p.acts[name] || p.acts.idle;
          if (p.cur === a) return;
          a.reset().setEffectiveWeight(1).play();
          if (p.cur) a.crossFadeFrom(p.cur, 0.3, false);
          p.cur = a;
        };
        p.play(p.base); p.mixer.update(Math.random() * 3);
        spawnPos(p, false);
        prizes.push(p);
      }

      /* ---- うごき ---- */
      drop = () => {
        if (c.state !== 'idle') return;
        if (coinRef.current <= 0) { setMsg('nocoin'); return; }
        if (spendRef.current) spendRef.current(); setMsg('');
        c.state = 'down';
      };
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
            setWin((n) => n + 1); setMsg('GET!');
            setTimeout(() => { if (dead) return; spawnPos(p, true); p.holder.visible = true; p.play(p.base); }, 2400);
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
          if (!dx && Math.abs(stickState.x) > 0.2) dx = stickState.x;
          if (!dz && Math.abs(stickState.y) > 0.2) dz = stickState.y;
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
              if (d < R * 1.05 && dy > 0.3 && dy < 1.6 && d < bd) { bd = d; best = p; }
            }
            if (best) {
              const k = 1 - bd / (R * 1.05); // 1＝まん中
              const chance = 0.15 + 0.75 * k * k;
              c.held = best; best.play('happy');
              c.slipAt = Math.random() < chance ? Infinity : 0.3 + Math.random() * 0.7;
            }
            c.state = 'up'; c.t = 0;
          }
        } else if (c.state === 'up') {
          c.t += dt; c.y += UP_V * dt;
          if (c.held && c.t > c.slipAt) { const p = c.held; c.held = null; p.vy = 0; p.play('sad'); setTimeout(() => p.play(p.base), 2500); setMsg('おしい！'); }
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
        const top = TOP + 0.85, len = top - (c.y + 0.3);
        cable.scale.y = Math.max(0.01, len); cable.position.set(c.x, c.y + 0.3 + len / 2, c.z);
        carriage.position.x = c.x;
        for (const p of prizes) {
          if (p.gone) continue;
          p.holder.position.set(p.x, p.y - DOG_MID, p.z);
          p.holder.rotation.y = p.yaw;
          p.mixer.update(dt); p.fixEyes();
        }
        renderer.render(scene, camera);
      };
      const fit = () => {
        const w = wrap.clientWidth || 1, h = wrap.clientHeight || 1;
        renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        camera.aspect = w / h;
        const dist = 14.5, halfW = HW + 0.9, halfH = (TOP + 2.6) / 2;
        camera.fov = 2 * Math.atan(Math.max(halfH, halfW / camera.aspect) / dist) * 180 / Math.PI;
        camera.position.set(0, 4.6, HD + dist * 0.92);
        camera.lookAt(0, (TOP + 0.4) / 2, 0);
        camera.updateProjectionMatrix();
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
      window.__crane = { c, prizes }; // 確認用（開発ツールから）
      cleanup = () => { renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); };
    }).catch((e) => { console.warn('crane', e); });

    return () => {
      dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); cleanup();
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
    };
  }, []);

  const ink = '#1b1b18';
  return (
    <div ref={wrapRef} style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', background: '#1b1b18' }}>
      {!ready && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: '#fff' }}>じゅんび中…</div>}
      <button onClick={(e) => { e.currentTarget.blur(); if (onBack) onBack(); }} style={{ position: 'absolute', left: 14, top: 14, zIndex: 5, display: 'flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: 999, background: '#fff', color: ink, padding: '9px 18px 9px 12px', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', boxShadow: '0 2px 10px rgba(27,27,24,.15)' }}>
        <span style={{ fontSize: 20, lineHeight: 1 }}>‹</span>戻る<span className="keyhint">Esc</span>
      </button>
      <div style={{ position: 'absolute', right: 14, top: 14, zIndex: 5 }}><CoinPill n={coins} /></div>
      {msg && msg !== 'GET!' && (
        <div style={{ position: 'absolute', left: '50%', top: '30%', transform: 'translate(-50%,-50%)', zIndex: 4, background: '#fff', border: `3px solid ${ink}`, borderRadius: 999, padding: '10px 26px', fontSize: 24, fontWeight: 900, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
          {msg === 'nocoin' ? 'コインがないよ・記録すると3枚もらえる' : msg}
        </div>
      )}
      {win > 0 && <Get key={win} onEnd={() => setMsg((m) => (m === 'GET!' ? '' : m))} />}
    </div>
  );
}

/* 右上のコインの数 */
export function CoinPill({ n }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fff', borderRadius: 999, padding: '7px 14px 7px 8px', fontSize: 17, fontWeight: 900, fontFamily: "'Space Mono',monospace", boxShadow: '0 2px 10px rgba(27,27,24,.12)', pointerEvents: 'none' }}>
      <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#f0c24b', border: '2.5px solid #1b1b18', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontFamily: "'Archivo',sans-serif" }}>C</span>{n}
    </div>
  );
}

/* GET したときのお祝い: 3Dのやるきーぬがよろこぶ */
function Get({ onEnd }) {
  React.useEffect(() => { const t = setTimeout(onEnd, 2600); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = React.useMemo(() => ({ name: 'happy' }), []);
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(247,244,236,.72)', pointerEvents: 'none' }}>
      <div style={{ fontFamily: "'Archivo',sans-serif", fontWeight: 900, fontSize: 64, color: '#1b1b18', textShadow: '4px 4px 0 #c4f000' }}>GET!</div>
      <DogModel act={act} times={2} style={{ height: '42%' }} />
    </div>
  );
}
