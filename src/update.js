// Bandeau de mise à jour : annonce une version installée, et propose de recharger quand une plus récente est en ligne.
const KEY = 'sous-marin-express.version';
const CHECK_EVERY_MS = 20 * 1000; // le bandeau apparaît en direct, au plus 20 s après une publication
const el = () => document.getElementById('update');

const read = async (fresh) => {
  const r = await fetch(fresh ? `version.json?t=${Date.now()}` : 'version.json', fresh ? { cache: 'no-store' } : undefined);
  return r.ok ? r.json() : null;
};

function show(text, action) {
  const b = el();
  b.textContent = text;
  b.classList.add('on');
  b.onclick = () => {
    b.classList.remove('on');
    action?.();
  };
}

export async function initUpdates() {
  const mine = await read(false).catch(() => null);
  if (!mine) return { version: 0, check: async () => false };
  let seen = 0;
  try { seen = Number(localStorage.getItem(KEY)) || 0; } catch { /* stockage indisponible */ }
  // une version plus récente que la dernière vue vient d'être installée
  if (seen && seen < mine.version) {
    show(`Jeu mis à jour — version ${mine.version} : ${mine.notes}  ✕`);
    setTimeout(() => el().classList.remove('on'), 12000);
  }
  try { localStorage.setItem(KEY, String(mine.version)); } catch { /* stockage indisponible */ }

  // une version plus récente est en ligne pendant qu'on joue
  let offered = 0;
  const check = async () => {
    const live = await read(true).catch(() => null);
    if (!live || live.version <= mine.version || live.version === offered) return false;
    offered = live.version;
    show(`Mise à jour disponible (version ${live.version}) — touche ici pour l'installer`, () => location.reload());
    return true;
  };
  setInterval(check, CHECK_EVERY_MS);
  addEventListener('online', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return { version: mine.version, check };
}
