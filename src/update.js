// Mises à jour : un panneau liste ce qui a changé depuis ta dernière visite et reste affiché
// jusqu'à ce que tu le fermes ; un bandeau propose de recharger quand une version plus récente est en ligne.
const KEY = 'sous-marin-express.version';
const CHECK_EVERY_MS = 20 * 1000; // le bandeau apparaît en direct, au plus 20 s après une publication
const el = () => document.getElementById('update');

const read = async (fresh) => {
  const r = await fetch(fresh ? `version.json?t=${Date.now()}` : 'version.json', fresh ? { cache: 'no-store' } : undefined);
  return r.ok ? r.json() : null;
};

function banner(text, action) {
  const b = el();
  b.textContent = text;
  b.classList.add('on');
  b.onclick = () => {
    b.classList.remove('on');
    action?.();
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
    banner(`Mise à jour disponible (version ${live.version}) — touche ici pour l'installer`, () => location.reload());
    return true;
  };
  setInterval(check, CHECK_EVERY_MS);
  addEventListener('online', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return { version: mine.version, check, show: (since = 0) => whatsNew(mine, since) };
}
