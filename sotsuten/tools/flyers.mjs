/* クレーンゲームの壁のチラシ（tools/flyers.html）を画像にする。npm run flyers
   書き出し先: 卒展 public/crane/・Web版 ../kamepace/public/crane/・アプリ版 ../hodohodo_flutter/assets/crane/ の flyer_a.webp と flyer_b.webp */
import { createServer } from 'vite'; import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url'; import sharp from 'sharp';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), sl = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await createServer({ root: ROOT, server: { port: 5299 }, logLevel: 'error' }); await srv.listen();
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'flyer-'));
const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9388', '--user-data-dir=' + prof, '--use-angle=metal', 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 40 && !t; i++) { await sl(300); try { t = (await (await fetch('http://127.0.0.1:9388/json')).json()).find((x) => x.type === 'page'); } catch { /* まだ */ } }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const P = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) P[m.id](m); };
const c = (method, params = {}) => new Promise((r) => { P[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (x) => (await c('Runtime.evaluate', { expression: x, returnByValue: true })).result.result.value;
await c('Page.enable'); await c('Emulation.setDeviceMetricsOverride', { width: 860, height: 560, deviceScaleFactor: 2, mobile: false });
await c('Page.navigate', { url: `http://localhost:${srv.config.server.port}/tools/flyers.html` });
for (let i = 0; i < 60 && !(await ev('window.__ready')); i++) await sl(500);
await sl(5000); console.log('使った絵文字', await ev('__used.join(" ")'), '／選べる絵文字', await ev('__all.join(" ")'));
for (const [name, x] of [['flyer_a', 0], ['flyer_b', 440]]) {
  const b = Buffer.from((await c('Page.captureScreenshot', { format: 'png', clip: { x, y: 0, width: 420, height: 560, scale: 1 } })).result.data, 'base64');
  const o = await sharp(b).resize(540, 720).webp({ quality: 78, effort: 6 }).toBuffer();
  for (const d of ['public/crane', '../kamepace/public/crane', '../hodohodo_flutter/assets/crane']) { fs.mkdirSync(path.join(ROOT, d), { recursive: true }); fs.writeFileSync(path.join(ROOT, d, name + '.webp'), o); }
  console.log(name, o.length);
}
ch.kill(); await srv.close(); await sl(300); fs.rmSync(prof, { recursive: true, force: true }); process.exit(0);
