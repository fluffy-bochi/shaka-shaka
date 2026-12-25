/* もこもこ絵文字: 絵文字の絵（Fluent の3D絵・なければ文字）を、形のままふくらませて立体にし、毛をはやす。
   1) 絵の不透明なところを、ふちから遠いほど厚くふくらませる（前と後ろ）
   2) 同じ形を少しずつ外に広げた「毛の層」を重ねる（シェルファー）。外の層ほど毛先だけが残る
   makeMoko(THREE, img, { size, fur }) → THREE.Group（まん中が原点・高さ約 size） */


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
  for (let i = 0; i < S * S; i++) { const t = Math.min(1, dist[i] / dmax); h[i] = m[i] > 0.5 ? Math.sqrt(t * (2 - t)) : 0; } // まるくふくらむ
  const pos = [], uv = [], idx = [], id = new Int32Array(S * S).fill(-1);
  const k = size / S, depth = size * 0.28;
  const add = (x, y, side) => {
    const i = y * S + x;
    pos.push((x - S / 2 + 0.5) * k, (S / 2 - y - 0.5) * k, side * (h[i] * depth + 0.01));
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
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// 毛の点々（毛先の位置）: 明るい点ほど長い毛
let furNoise = null;
function furTex(THREE) {
  if (furNoise) return furNoise;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const v = Math.random() ** 1.4 * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  furNoise = new THREE.CanvasTexture(cv); furNoise.wrapS = furNoise.wrapT = THREE.RepeatWrapping; furNoise.repeat.set(2.2, 2.2);
  furNoise.magFilter = THREE.NearestFilter;
  return furNoise;
}

export function makeMoko(THREE, img, { size = 1.2, fur = 0.11, layers = 18, grid = 72 } = {}) {
  const g = new THREE.Group();
  const geo = inflate(THREE, img, size, grid);
  const map = new THREE.CanvasTexture((() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; cv.getContext('2d').drawImage(img, 0, 0, 256, 256); return cv; })());
  map.colorSpace = THREE.SRGBColorSpace;
  const core = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 1 }));
  core.castShadow = true; core.receiveShadow = true; g.add(core);
  // 毛の層: 法線の向きに少しずつ広げる。外ほど毛が細く少なく（alphaTest を上げる）・根元は暗め
  const P = geo.attributes.position, N = geo.attributes.normal, nt = furTex(THREE);
  for (let i = 1; i <= layers; i++) {
    const t = i / layers, lg = geo.clone(), lp = lg.attributes.position;
    const off = fur * t, droop = fur * 0.35 * t * t; // 毛先は少したれる
    for (let v = 0; v < lp.count; v++) lp.setXYZ(v, P.getX(v) + N.getX(v) * off, P.getY(v) + N.getY(v) * off - droop, P.getZ(v) + N.getZ(v) * off);
    const shade = 0.84 + 0.16 * t;
    const mm = new THREE.MeshStandardMaterial({ map, alphaMap: nt, transparent: false, alphaTest: 0.15 + t * 0.75, roughness: 1, color: new THREE.Color(shade, shade, shade), side: THREE.DoubleSide });
    const s = new THREE.Mesh(lg, mm); s.castShadow = i === 1; g.add(s);
  }
  return g;
}

/* もこもこ絵文字の「写真」（透過PNG）: ゲージや記録で使う（3Dのまま たくさん出すと重いので） */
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
  const o = makeMoko(THREE, img, { size: 1.18, fur: 0.085 });
  o.rotation.set(0.12, -0.22, 0); // 少しななめから（立体だとわかるように）
  shot.sc.add(o);
  shot.r.render(shot.sc, shot.cam);
  const url = shot.r.domElement.toDataURL('image/png');
  shot.sc.remove(o);
  o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); });
  return url;
}
