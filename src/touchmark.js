// Viseur tactile : un anneau suit chaque doigt posé sur l'écran, et une onde marque l'endroit touché.
// Quand la tablette est recopiée sur la télé, on voit ainsi sur quoi on clique.
export function initTouchMarks() {
  const layer = document.createElement('div');
  layer.id = 'touchmarks';
  document.body.appendChild(layer);
  const dots = new Map();
  const place = (el, e) => { el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; };
  const drop = (id) => {
    const el = dots.get(id);
    if (!el) return;
    dots.delete(id);
    el.classList.add('out');
    setTimeout(() => el.remove(), 450);
  };
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    drop(e.pointerId);
    const el = document.createElement('i');
    place(el, e);
    layer.appendChild(el);
    dots.set(e.pointerId, el);
    // onde à l'endroit exact du toucher
    const wave = document.createElement('b');
    place(wave, e);
    layer.appendChild(wave);
    setTimeout(() => wave.remove(), 600);
    // le pouce qui sert à marcher (manette tactile à gauche) n'a pas de viseur : on le retire aussitôt
    el.style.visibility = wave.style.visibility = 'hidden';
    setTimeout(() => {
      if (window.__game?.player.stick.id === e.pointerId) { dots.delete(e.pointerId); el.remove(); wave.remove(); }
      else el.style.visibility = wave.style.visibility = '';
    }, 0);
  }, true);
  addEventListener('pointermove', (e) => { const el = dots.get(e.pointerId); if (el) place(el, e); }, true);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => drop(e.pointerId), true);
  // doigts fantômes : le jeu a constaté qu'un toucher n'existe plus (voir player.js), son rond s'efface
  addEventListener('touchreset', (e) => { for (const id of [...dots.keys()]) if (id !== e.detail?.keep) drop(id); });
  addEventListener('blur', () => { for (const id of [...dots.keys()]) drop(id); });
}
