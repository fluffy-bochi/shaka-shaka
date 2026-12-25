/* ニット絵文字（あみぐるみ）: 絵文字の絵（Fluent の3D絵・なければ文字）を、形のままふくらませて立体にし、
   表面を毛糸で編んだような模様（V字の編み目・目ごとに絵文字の色）にする。
   1) 絵の不透明なところを、ふちから遠いほど厚くふくらませる（前と後ろ）。ふちはならして なめらかに
   2) 編み目の絵（色）と、編み目のでこぼこ（バンプ）をキャンバスで作ってはる
   makeMoko(THREE, img, { size }) → THREE.Group（まん中が原点・高さ約 size） */

function maskOf(img, GRID) {
  const S = GRID, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data, m = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) m[i] = d[i * 4 + 3] / 255;
  return m;
}
// ふちからの距離（内側）
function distIn(m, GRID) {
  const S = GRID, INF = 1e9, d = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) d[i] = m[i] > 0.5 ? INF : 0;
  const pass = (x, y, ox, oy, w) => { const X = x + ox, Y = y + oy; const v = X < 0 || Y < 0 || X >= S || Y >= S ? 0 : d[Y * S + X]; if (v + w < d[y * S + x]) d[y * S + x] = v + w; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { pass(x, y, -1, 0, 1); pass(x, y, 0, -1, 1); pass(x, y, -1, -1, 1.414); pass(x, y, 1, -1, 1.414); }
  for (let y = S - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--) { pass(x, y, 1, 0, 1); pass(x, y, 0, 1, 1); pass(x, y, 1, 1, 1.414); pass(x, y, -1, 1, 1.414); }
  return d;
}

function inflate(THREE, img, size, GRID) {
  const S = GRID, m = maskOf(img, GRID), dist = distIn(m, GRID);
  let dmax = 1; for (const v of dist) if (v < 1e8) dmax = Math.max(dmax, v);
  const h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) { const t = Math.max(0, Math.min(1, (dist[i] - 1) / (dmax - 1 || 1))); h[i] = m[i] > 0.5 ? Math.sqrt(t * (2 - t)) : 0; } // まるくふくらむ（ふちは厚さ0）
  const pos = [], uv = [], idx = [], id = new Int32Array(S * S).fill(-1);
  const k = size / S, depth = size * 0.36;
  const add = (x, y, side) => {
    const i = y * S + x;
    pos.push((x - S / 2 + 0.5) * k, (S / 2 - y - 0.5) * k, side * (h[i] * depth + 0.004));
    uv.push((x + 0.5) / S, 1 - (y + 0.5) / S);
    return pos.length / 3 - 1;
  };
  const back = new Int32Array(S * S).fill(-1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (m[y * S + x] > 0.5) { id[y * S + x] = add(x, y, 1); back[y * S + x] = add(x, y, -1); }
  const ins = (x, y) => x >= 0 && y >= 0 && x < S && y < S && id[y * S + x] >= 0;
  for (let y = 0; y < S - 1; y++) for (let x = 0; x < S - 1; x++) {
    const a = y * S + x, b = a + 1, c = a + S, d = c + 1;
    const q = [ins(x, y), ins(x + 1, y), ins(x, y + 1), ins(x + 1, y + 1)];
    const tri = (p, r, s) => { idx.push(id[p], id[s], id[r]); idx.push(back[p], back[r], back[s]); };
    if (q[0] && q[1] && q[2]) tri(a, b, c);
    if (q[1] && q[3] && q[2]) tri(b, d, c);
    if (q[0] && q[1] && q[3] && !q[2]) tri(a, b, d);
    if (q[0] && q[3] && q[2] && !q[1]) tri(a, d, c);
  }
  // ふちを前と後ろでつなぐ（すき間をなくす）
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!ins(x, y)) continue;
    for (const [ox, oy] of [[1, 0], [0, 1]]) {
      if (!ins(x + ox, y + oy)) continue;
      const a = y * S + x, b = (y + oy) * S + x + ox;
      // 片側が外なら、ふち
      const nx = oy ? 1 : 0, ny = ox ? 1 : 0;
      const edge1 = !ins(x + nx, y + ny) || !ins(x + ox + nx, y + oy + ny);
      const edge2 = !ins(x - nx, y - ny) || !ins(x + ox - nx, y + oy - ny);
      if (edge1) { idx.push(id[a], back[a], id[b]); idx.push(id[b], back[a], back[b]); }
      if (edge2) { idx.push(id[a], id[b], back[a]); idx.push(id[b], back[b], back[a]); }
    }
  }
  // ふちのギザギザ（マス目の段々）をならす: となりの頂点の平均に寄せる（前・後ろとも・たて横だけ）
  const nb = Array.from({ length: pos.length / 3 }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; nb[a].add(b); nb[b].add(a); }
  for (let it = 0; it < 6; it++) {
    const nx = new Float32Array(nb.length), ny = new Float32Array(nb.length);
    for (let v = 0; v < nb.length; v++) { let sx = 0, sy = 0; nb[v].forEach((u) => { sx += pos[u * 3]; sy += pos[u * 3 + 1]; }); const n = nb[v].size || 1; nx[v] = sx / n; ny[v] = sy / n; }
    for (let v = 0; v < nb.length; v++) { pos[v * 3] = pos[v * 3] * 0.5 + nx[v] * 0.5; pos[v * 3 + 1] = pos[v * 3 + 1] * 0.5 + ny[v] * 0.5; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

/* 編み目の絵: 目ごとに絵文字の色をとって、V字の2つのループをかく。color＝色・bump＝でこぼこ */
function knitTextures(THREE, img, cols = 22) {
  const T = 512, rows = Math.round(cols * 1.15), cw = T / cols, ch = T / rows;
  // 色をとる元: ふちの外も近い色になるように、ぼかした絵の上に絵をのせる
  const src = document.createElement('canvas'); src.width = src.height = 64;
  const sg = src.getContext('2d'); sg.filter = 'blur(4px)'; sg.drawImage(img, 0, 0, 64, 64); sg.drawImage(img, 0, 0, 64, 64); sg.filter = 'none'; sg.drawImage(img, 0, 0, 64, 64);
  const sd = sg.getImageData(0, 0, 64, 64).data;
  const pick = (u, v) => { const x = Math.min(63, u * 64 | 0), y = Math.min(63, v * 64 | 0), k = (y * 64 + x) * 4; return sd[k + 3] > 10 ? [sd[k], sd[k + 1], sd[k + 2]] : [120, 110, 100]; };
  const col = document.createElement('canvas'), bump = document.createElement('canvas'); col.width = col.height = bump.width = bump.height = T;
  const c = col.getContext('2d'), b = bump.getContext('2d');
  c.fillStyle = '#9a8f80'; c.fillRect(0, 0, T, T); b.fillStyle = '#000'; b.fillRect(0, 0, T, T);
  const rgb = (a, k) => `rgb(${Math.min(255, a[0] * k) | 0},${Math.min(255, a[1] * k) | 0},${Math.min(255, a[2] * k) | 0})`;
  // 編み目のすきま・ふちの色: その目の色から 彩度を少し下げて、明るさを下げる（黒っぽくしない）
  const shade = (a, sat, lit) => {
    const g = (a[0] + a[1] + a[2]) / 3;
    return `rgb(${(g + (a[0] - g) * sat) * lit | 0},${(g + (a[1] - g) * sat) * lit | 0},${(g + (a[2] - g) * sat) * lit | 0})`;
  };
  for (let r = -1; r <= rows; r++) for (let q = 0; q < cols; q++) {
    const cx = (q + 0.5) * cw, cy = (r + 0.5) * ch, base = pick(cx / T, cy / T);
    c.fillStyle = shade(base, 0.75, 0.68); c.fillRect(q * cw, r * ch, cw + 1, ch + 1); // すきま
    for (const side of [-1, 1]) { // V の左と右のループ
      const x = cx + side * cw * 0.23, ang = side * 0.5;
      const loop = (g, fill, sx, sy) => { g.save(); g.translate(x, cy); g.rotate(ang); g.beginPath(); g.ellipse(0, 0, cw * 0.27 * sx, ch * 0.62 * sy, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.restore(); };
      loop(c, shade(base, 0.85, 0.82), 1, 1); loop(c, rgb(base, 0.92), 0.82, 0.86); loop(c, rgb(base, 1.12), 0.45, 0.55); // ふちは暗く・まん中は明るく（毛糸のまるみ）
      loop(b, '#555', 1, 1); loop(b, '#aaa', 0.8, 0.84); loop(b, '#fff', 0.45, 0.55);
    }
  }
  // 毛糸の細い毛羽（すじ）
  c.globalAlpha = 0.18; c.strokeStyle = '#fff'; c.lineWidth = 0.8;
  for (let i = 0; i < 900; i++) { const x = Math.random() * T, y = Math.random() * T, a = Math.random() * Math.PI; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); c.stroke(); }
  c.globalAlpha = 1;
  const tc = new THREE.CanvasTexture(col); tc.colorSpace = THREE.SRGBColorSpace; tc.anisotropy = 4;
  const tb = new THREE.CanvasTexture(bump);
  return { tc, tb };
}

export function makeMoko(THREE, img, { size = 1.2, grid = 72, cols = 22 } = {}) {
  const g = new THREE.Group();
  const geo = inflate(THREE, img, size, grid);
  const { tc, tb } = knitTextures(THREE, img, cols);
  const m = new THREE.MeshStandardMaterial({ map: tc, bumpMap: tb, bumpScale: 2.2, roughness: 0.95 });
  const core = new THREE.Mesh(geo, m);
  core.castShadow = true; core.receiveShadow = true; g.add(core);
  return g;
}

/* ニット絵文字の「写真」（透過PNG）: ゲージや記録で使う（3Dのまま たくさん出すと重いので） */
let shot = null;
export async function mokoPhoto(img, S = 256) {
  const THREE = await import('three');
  if (!shot) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(S, S); r.setClearColor(0x000000, 0);
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xfffaf0, 0xbdb39f, 1.25));
    const l = new THREE.DirectionalLight(0xffffff, 1.5); l.position.set(1.5, 3, 5); sc.add(l);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); cam.position.set(0, 0, 3.3); cam.lookAt(0, 0, 0);
    shot = { r, sc, cam };
  }
  const o = makeMoko(THREE, img, { size: 1.18 });
  o.rotation.set(0.12, -0.22, 0); // 少しななめから（立体だとわかるように）
  shot.sc.add(o);
  shot.r.render(shot.sc, shot.cam);
  const url = shot.r.domElement.toDataURL('image/png');
  shot.sc.remove(o);
  o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); });
  return url;
}
