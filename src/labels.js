// Étiquettes des bacs : le nom de chaque ingrédient, affiché à l'écran sous son bac,
// lisible au doigt comme à la souris.
import * as THREE from 'three';

const SHORT = {
  bananes: 'Piments', boulettes: 'Boulettes', mozzarella: 'Mozzarella', epinards: 'Épinards', jalapenos: 'Jalapeños',
  poivrons: 'Poiv. verts', poivronsr: 'Poiv. rouges',
};
const SAUCE = { mayo: 'Mayo', moutarde: 'Moutarde', miel: 'Miel', chipotle: 'Chipotle', ranch: 'Ranch', bbq: 'BBQ', oignon: 'Oignon' };
const MAX_DIST = 2.3;

export class BinLabels {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('binlabels');
    this.v = new THREE.Vector3();
    this.tags = new Map();
    this.items = game.world.bins.filter((b) => b.item).map((b) => {
      const el = document.createElement('span');
      el.textContent = SHORT[b.item.id] || b.item.name.split(' ')[0];
      this.root.appendChild(el);
      // point d'ancrage : le bord avant du bac, côté employé
      const world = new THREE.Vector3(b.x, b.topY + 0.012, b.lz - b.d / 2 - 0.004).applyMatrix4(game.world.binGroup.matrixWorld);
      return { el, world, shown: false, bin: b, name: el.textContent, last: -1, product: true };
    });
    const tag = (text, cls, extra) => {
      const el = document.createElement('span');
      el.textContent = text;
      el.className = cls;
      this.root.appendChild(el);
      this.items.push({ el, world: new THREE.Vector3(), shown: false, above: true, ...extra });
      return this.items[this.items.length - 1];
    };
    // bouteilles de sauce : l'étiquette suit la bouteille, où qu'elle soit posée
    game.props.bottles.forEach((ent, i) => {
      const it = tag(SAUCE[ent.sauce.id] || ent.sauce.name, 'sauce', { ent, lift: (i % 2) * 17, product: true });
      if (ent.sauce.shaker) Object.assign(it, { above: false, lift: 0 }); // salières : le nom dessous, pour ne pas croiser ceux des sauces
    }); // une sur deux plus haut : les noms ne se chevauchent pas
    tag('Poubelle', 'sauce').world.copy(game.world.trash);
    this.boardTag = tag('Planche à découper', 'sauce');
    this.boardTag.world.copy(game.prep.pos).y += 0.2;
    tag('Tablette', 'sauce').world.copy(game.world.tablet);
    tag('Pancarte', 'sauce').world.copy(game.world.sign.pos).y += 0.17;
    if (game.world.panic) tag('Bouton panique', 'sauce').world.copy(game.world.panic).y += 0.1;
    // sortes de pain : une étiquette fixe au bout de chaque rangée de la plaque
    this.shelfTags = game.world.cabinet.shelves.map((s) => {
      const it = tag(s.bread.short, 'pain');
      it.world.set(game.world.cabinet.pos.x + 0.36, s.y + 0.02, game.world.cabinet.pos.z + 0.02);
      it.above = false;
      return Object.assign(it, { shelf: s, last: -1, product: true });
    });
    this.sideTags = game.extras.stations.map((st) => {
      const it = tag(st.side.plural, 'pain');
      it.world.copy(st.pos);
      return Object.assign(it, { side: st.side, last: -1, product: true });
    });
    this.ovenTag = tag('Four à pain', 'sauce');
    this.ovenTag.world.copy(game.bakery.pos).y += 0.52;
  }

  // Pastilles « 1 », « 2 », « 3 » : créées et retirées au fil des clients et des sous-marins.
  updateTags(cam, w, h) {
    const live = [...(this.game.service?.running ? this.game.service.tags() : []), ...(this.game.staff ? this.game.staff.tags() : [])];
    const seen = new Set();
    for (const t of live) {
      seen.add(t.key);
      let el = this.tags.get(t.key);
      if (!el) {
        el = document.createElement('span');
        el.className = t.small ? 'num nom' : 'num';
        this.root.appendChild(el);
        this.tags.set(t.key, el);
      }
      if (el.textContent !== t.text) el.textContent = t.text;
      el.style.background = t.color;
      const p = this.v.set(t.x, t.y, t.z).project(cam);
      const on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      el.style.display = on ? 'block' : 'none';
      if (on) el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -100%)`;
    }
    for (const [key, el] of this.tags) if (!seen.has(key)) { el.remove(); this.tags.delete(key); }
  }

  // une sauce maison vient d'être créée (ou retirée) : son étiquette suit
  addBottle(ent) {
    const el = document.createElement('span');
    el.textContent = ent.sauce.name;
    el.className = 'sauce';
    this.root.appendChild(el);
    this.items.push({ el, world: new THREE.Vector3(), shown: false, above: true, ent, lift: 36, product: true }); // plus haut : au-dessus des noms du premier support
  }
  removeBottle(ent) {
    const i = this.items.findIndex((it) => it.ent === ent);
    if (i < 0) return;
    this.items[i].el.remove();
    this.items.splice(i, 1);
  }

  update() {
    const cam = this.game.camera, w = innerWidth, h = innerHeight;
    cam.updateMatrixWorld(); // position de la caméra de CETTE image (sinon l'étiquette a une image de retard)
    this.updateTags(cam, w, h);
    for (const it of this.shelfTags) {
      const n = this.game.inv.get('pain_' + it.shelf.bread.id);
      if (n !== it.last) { it.last = n; it.el.textContent = `${it.shelf.bread.short} ${n}`; it.el.classList.toggle('vide', n <= 0); }
    }
    for (const it of this.sideTags) {
      const n = this.game.inv.get(it.side.id);
      if (n !== it.last) { it.last = n; it.el.textContent = `${it.side.plural} ${n}`; it.el.classList.toggle('vide', n <= 0); }
    }
    const bs = this.game.bakery.status();
    if (this.ovenTag.el.textContent !== bs) this.ovenTag.el.textContent = bs;
    const st = this.game.prep.status();
    if (this.boardTag.el.textContent !== st) this.boardTag.el.textContent = st;
    for (const it of this.items) {
      if (it.ent) it.world.copy(it.ent.mesh.position).y += it.ent.sauce.shaker ? -0.05 : 0.135;
      if (it.bin) {
        const n = this.game.inv.get(it.bin.item.id);
        if (n !== it.last) {
          it.last = n;
          it.el.textContent = `${it.name} ${n}`;
          it.el.classList.toggle('vide', n <= 0);
          it.el.classList.toggle('bas', n > 0 && n <= 8);
        }
      }
      const d = it.world.distanceTo(cam.position);
      const p = this.v.copy(it.world).project(cam);
      // un produit n'affiche son étiquette en permanence que s'il est en rupture ; sinon c'est la bulle au survol
      const on = d < MAX_DIST && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 && (!it.product || it.el.classList.contains('vide'));
      if (on) {
        const k = Math.max(this.game.quality?.small ? 0.95 : 0.72, Math.min(1.25, 1.25 / d)); // plus on est près, plus c'est gros
        it.el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, ${it.above ? `calc(-100% - ${it.lift || 0}px)` : '0'}) scale(${k.toFixed(2)})`;
      }
      if (on !== it.shown) {
        it.shown = on;
        it.el.style.display = on ? 'block' : 'none';
      }
    }
  }
}
