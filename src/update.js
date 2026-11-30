// Mises à jour : un panneau liste ce qui a changé depuis ta dernière visite et reste affiché
// jusqu'à ce que tu le fermes ; un bandeau propose de recharger quand une version plus récente est en ligne.
const KEY = 'sous-marin-express.version';
const CHECK_EVERY_MS = 20 * 1000; // le bandeau apparaît en direct, au plus 20 s après une publication
const el = () => document.getElementById('update');

const read = async (fresh) => {
  const r = await fetch(fresh ? `version.json?t=${Date.now()}` : 'version.json', fresh ? { cache: 'no-store' } : undefined);
  return r.ok ? r.json() : null;
};

// Installe la version en ligne, puis recharge seulement quand elle est prête.
async function install(b) {
  b.textContent = 'Installation de la mise à jour…';
  b.classList.add('on');
  b.onclick = null;
  const wait = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(res, ms))]);
  try {
    // 1. les fichiers déjà chargés par cette page sont redemandés au site, sans passer par la mémoire du navigateur
    const mine = performance.getEntriesByType('resource').map((e) => e.name)
      .filter((u) => u.startsWith(location.origin) && /\.(js|css|json|html|webmanifest)(\?|$)/.test(u)).map((u) => u.split('?')[0]);
    const urls = [...new Set([location.origin + location.pathname, new URL('version.json', location.href).href, ...mine])];
    await wait(Promise.all(urls.map((u) => fetch(u, { cache: 'reload' }).catch(() => null))), 12000);
    // 2. le nouveau service worker est installé et activé avant de recharger
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await wait(reg.update().catch(() => null), 8000);
      const w = reg.installing || reg.waiting;
      if (w) await wait(new Promise((res) => w.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'redundant') res(); })), 15000);
    }
  } catch { /* on recharge quand même */ }
  location.reload();
}

function banner(text, action) {
  const b = el();
  b.textContent = text;
  b.classList.add('on');
  b.onclick = () => {
    if (action) action(b);
    else b.classList.remove('on');
  };
}

// Panneau « Quoi de neuf » : une rubrique par version manquée, la plus récente en premier.
// Aucune fermeture automatique : seul le bouton « Fermer » le retire.
function whatsNew(mine, seen) {
  const box = document.getElementById('whatsnew');
  const list = (mine.history || []).filter((h) => h.v > seen && h.v <= mine.version);
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const body = list.length
    ? list.map((h) => `<h3>Version ${h.v}</h3><ul>${h.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')
    : `<h3>Version ${mine.version}</h3><ul><li>${esc(mine.notes || '')}</li></ul>`;
  box.querySelector('.liste').innerHTML = body;
  box.querySelector('h2').textContent = `Jeu mis à jour — version ${mine.version}`;
  box.classList.add('on');
  box.querySelector('button').onclick = () => box.classList.remove('on');
}

export async function initUpdates() {
  const mine = await read(false).catch(() => null);
  if (!mine) return { version: 0, check: async () => false };
  let seen = 0;
  try { seen = Number(localStorage.getItem(KEY)) || 0; } catch { /* stockage indisponible */ }
  // une version plus récente que la dernière vue vient d'être installée
  if (seen && seen < mine.version) whatsNew(mine, seen);
  try { localStorage.setItem(KEY, String(mine.version)); } catch { /* stockage indisponible */ }

  // une version plus récente est en ligne pendant qu'on joue
  let offered = 0;
  const check = async () => {
    const live = await read(true).catch(() => null);
    if (!live || live.version <= mine.version || live.version === offered) return false;
    offered = live.version;
    banner(`Mise à jour disponible (version ${live.version}) — touche ici pour l'installer`, install);
    // Sans rien toucher : dès qu'on est sur l'écran d'accueil ou en pause (pas en plein service), elle s'installe toute seule.
    // Un seul essai automatique par version, pour ne jamais recharger en boucle.
    let tried = 0;
    try { tried = Number(sessionStorage.getItem(KEY + '.auto')) || 0; } catch { /* stockage indisponible */ }
    if (tried !== live.version) {
      const timer = setInterval(() => {
        if (document.getElementById('start').classList.contains('gone')) return; // en jeu : on attend la pause
        clearInterval(timer);
        try { sessionStorage.setItem(KEY + '.auto', String(live.version)); } catch { /* stockage indisponible */ }
        install(el());
      }, 1500);
    }
    return true;
  };
  setInterval(check, CHECK_EVERY_MS);
  addEventListener('online', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return { version: mine.version, check, show: (since = 0) => whatsNew(mine, since) };
}
