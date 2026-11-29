// Vérifie le socle PWA dans un vrai Chrome (sans fenêtre) :
// 1) le service worker s'installe et met le jeu en cache ;
// 2) serveur coupé, la page se recharge et le jeu redémarre depuis le cache.
// Usage : node tools/check-pwa.js
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP_PORT = 5191, DBG_PORT = 9341;
// node tools/check-pwa.js <adresse> : vérifie un site déjà en ligne (sans l'étape « serveur coupé »)
const REMOTE = process.argv[2] || '';
const URL = REMOTE || `http://localhost:${APP_PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sous-marin-pwa-'));
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'serve.js')], {
    env: { ...process.env, PORT: String(APP_PORT) },
    stdio: 'ignore',
  });
  const chrome = spawn(
    CHROME,
    ['--headless=new', `--remote-debugging-port=${DBG_PORT}`, `--user-data-dir=${profile}`, '--no-first-run',
      '--enable-unsafe-swiftshader', '--window-size=1280,720', 'about:blank'],
    { stdio: 'ignore' },
  );
  const result = {};
  try {
    let target;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(250);
      try {
        const list = await (await fetch(`http://127.0.0.1:${DBG_PORT}/json`)).json();
        target = list.find((t) => t.type === 'page');
      } catch { /* Chrome démarre */ }
    }
    if (!target) throw new Error('Chrome ne répond pas');

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    };
    const send = (method, params = {}) =>
      new Promise((res) => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) return 'EXCEPTION: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
      return r.result?.result?.value;
    };
    const state = `({ jeu: !!window.__game, titre: document.title, bouton: !document.getElementById('play')?.hidden,
      message: document.getElementById('loading')?.hidden ? '' : document.getElementById('loading')?.textContent })`;

    await send('Page.enable');
    await send('Page.navigate', { url: URL });
    // le jeu charge ses modèles 3D : on attend jusqu'à 60 s qu'il soit prêt
    const t0 = Date.now();
    do { await sleep(1000); result.enLigne = await evaluate(state); } while (!result.enLigne?.jeu && !result.enLigne?.message?.startsWith('Erreur') && Date.now() - t0 < 60000);
    result.pretEnSecondes = Math.round((Date.now() - t0) / 1000);
    result.serviceWorker = await evaluate(
      `Promise.race([navigator.serviceWorker.ready.then(r => 'actif : ' + r.scope), new Promise(r => setTimeout(() => r('ABSENT après 15 s'), 15000))])`,
    );
    await sleep(1500);
    result.cache = await evaluate(
      `caches.keys().then(async ks => { const out = {}; for (const k of ks) out[k] = (await (await caches.open(k)).keys()).length; return out; })`,
    );
    result.manifeste = await evaluate(
      `fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json()).then(m => ({ nom: m.name, affichage: m.display, icones: m.icons.length }))`,
    );

    // critères d'installation jugés par Chrome lui-même (liste vide = installable)
    const inst = await send('Page.getInstallabilityErrors');
    result.erreursInstallation = (inst.result?.installabilityErrors || []).map((e) => e.errorId);
    result.boutonInstaller = await evaluate(`!document.getElementById('install').hidden`);

    if (REMOTE) {
      ws.close();
      console.log(JSON.stringify(result, null, 2));
      const good = result.enLigne?.jeu && String(result.serviceWorker).startsWith('actif') && result.erreursInstallation.length === 0;
      console.log(good ? 'RÉSULTAT : site en ligne OK (le jeu démarre, service worker actif, installable)' : 'RÉSULTAT : ÉCHEC');
      process.exitCode = good ? 0 : 1;
      return;
    }
    server.kill();
    await sleep(800);
    // preuve prise hors du navigateur (le service worker masquerait la panne)
    result.serveurCoupe = await fetch(URL).then(() => 'ENCORE JOIGNABLE', () => 'coupé');
    await send('Page.reload', { ignoreCache: false });
    await sleep(6000);
    result.horsLigne = await evaluate(state);
    ws.close();
  } finally {
    server.kill();
    chrome.kill();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* profil encore verrouillé */ }
  }
  console.log(JSON.stringify(result, null, 2));
  const ok = result.enLigne?.jeu && String(result.serviceWorker).startsWith('actif') && result.serveurCoupe === 'coupé' && result.horsLigne?.jeu && result.erreursInstallation.length === 0;
  console.log(ok ? 'RÉSULTAT : PWA OK (installe le cache et démarre hors ligne)' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
