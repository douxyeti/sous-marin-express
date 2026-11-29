// Fabrique assets/people/ à partir des personnages Rocketbox bruts de assets-src/ :
// copie le modèle et les animations, convertit les textures TGA (12 Mo) en WebP légers.
// Usage : node tools/build-people.js
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'assets-src'), OUT = path.join(ROOT, 'assets', 'people');
const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP_PORT = 5192, DBG_PORT = 9342;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const people = fs.readdirSync(SRC).filter((d) => /^(Female|Male)_/.test(d));
  fs.mkdirSync(OUT, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sous-marin-people-'));
  const server = spawn(process.execPath, [path.join(ROOT, 'serve.js')], { env: { ...process.env, PORT: String(APP_PORT) }, stdio: 'ignore' });
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG_PORT}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let target;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(250);
      try { target = (await (await fetch(`http://127.0.0.1:${DBG_PORT}/json`)).json()).find((t) => t.type === 'page'); } catch { /* Chrome démarre */ }
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
    const send = (method, params = {}) => new Promise((res) => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
      return r.result.result.value;
    };
    await send('Page.navigate', { url: `http://localhost:${APP_PORT}/tools/convert-people.html` });
    for (let i = 0; i < 40 && !(await evaluate('!!window.ready').catch(() => false)); i++) await sleep(250);

    const manifest = [];
    for (const name of people) {
      const dir = path.join(SRC, name), out = path.join(OUT, name);
      fs.mkdirSync(out, { recursive: true });
      fs.copyFileSync(path.join(dir, `${name}.fbx`), path.join(out, 'model.fbx'));
      for (const [part, size, q] of [['body', 1024, 0.82], ['head', 1024, 0.86], ['opacity', 512, 0.9]]) {
        const tga = fs.readdirSync(dir).find((f) => f.endsWith(`_${part}_color.tga`));
        const url = await evaluate(`convert(${JSON.stringify(`../assets-src/${name}/${tga}`)}, ${size}, ${q})`);
        fs.writeFileSync(path.join(out, `${part}.webp`), Buffer.from(url.split(',')[1], 'base64'));
      }
      const kb = fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024;
      manifest.push({ id: name, sexe: name.startsWith('Female') ? 'f' : 'm' });
      console.log(`${name} : ${Math.round(kb)} Ko`);
    }
    for (const a of ['f_walk', 'm_walk', 'f_idle', 'm_idle']) fs.copyFileSync(path.join(SRC, 'anim', `${a}.fbx`), path.join(OUT, `${a}.fbx`));
    fs.writeFileSync(path.join(OUT, 'people.json'), JSON.stringify(manifest, null, 2));
    ws.close();
  } finally {
    server.kill();
    chrome.kill();
    await sleep(400);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* profil encore verrouillé */ }
  }
  const total = fs.readdirSync(OUT, { recursive: true }).reduce((n, f) => { const p = path.join(OUT, f); return n + (fs.statSync(p).isFile() ? fs.statSync(p).size : 0); }, 0);
  console.log(`Total assets/people : ${(total / 1048576).toFixed(1)} Mo`);
}

main().catch((e) => { console.error(e); process.exit(1); });
