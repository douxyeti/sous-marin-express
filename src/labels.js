// Étiquettes des bacs : le nom de chaque ingrédient, affiché à l'écran sous son bac,
// lisible au doigt comme à la souris.
import * as THREE from 'three';

const SHORT = { bananes: 'Piments', boulettes: 'Boulettes', mozzarella: 'Mozzarella', epinards: 'Épinards', jalapenos: 'Jalapeños' };
const MAX_DIST = 2.3;

export class BinLabels {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('binlabels');
    this.v = new THREE.Vector3();
    this.items = game.world.bins.filter((b) => b.item).map((b) => {
      const el = document.createElement('span');
      el.textContent = SHORT[b.item.id] || b.item.name.split(' ')[0];
      this.root.appendChild(el);
      // point d'ancrage : le bord avant du bac, côté employé
      const world = new THREE.Vector3(b.x, b.topY + 0.012, b.lz - b.d / 2 - 0.004).applyMatrix4(game.world.binGroup.matrixWorld);
      return { el, world, shown: false };
    });
  }

  update() {
    const cam = this.game.camera, w = innerWidth, h = innerHeight;
    for (const it of this.items) {
      const d = it.world.distanceTo(cam.position);
      const p = this.v.copy(it.world).project(cam);
      const on = d < MAX_DIST && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      if (on) {
        const k = Math.max(0.72, Math.min(1.25, 1.25 / d)); // plus on est près, plus c'est gros
        it.el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, 0) scale(${k.toFixed(2)})`;
      }
      if (on !== it.shown) {
        it.shown = on;
        it.el.style.display = on ? 'block' : 'none';
      }
    }
  }
}
