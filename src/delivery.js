// La livraison : des caisses en carton déposées à la porte d'entrée, à rapporter en cuisine.
import * as THREE from 'three';
import { CASE_SIZE } from './tablet.js';

const W = 0.34, H = 0.24, D = 0.26;
// Emplacements de dépôt, juste à l'intérieur de la porte d'entrée (rangées de 4, sur 2 étages).
const spot = (i) => new THREE.Vector3(1.3 + (i % 4) * 0.4, H / 2 + 0.01 + Math.floor(i / 8) * (H + 0.01), 3.72 - (Math.floor(i / 4) % 2) * 0.32);

export class Delivery {
  constructor(game) {
    this.game = game;
    this.crates = [];
    this.geo = new THREE.BoxGeometry(W, H, D);
    this.mats = new Map();
  }

  // Carton imprimé au nom de l'ingrédient.
  material(def) {
    if (this.mats.has(def.id)) return this.mats.get(def.id);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 180;
    const g = c.getContext('2d');
    g.fillStyle = '#b98c5a';
    g.fillRect(0, 0, 256, 180);
    g.fillStyle = 'rgba(90,60,30,.25)';
    for (let y = 6; y < 180; y += 9) g.fillRect(0, y, 256, 1);
    g.fillStyle = '#e2c79c';
    g.fillRect(0, 76, 256, 28); // ruban adhésif
    g.fillStyle = '#3a2614';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 30px "Arial Black", Impact, sans-serif';
    g.fillText(def.name.toUpperCase(), 128, 42, 240);
    g.font = '700 24px "Segoe UI", Arial, sans-serif';
    g.fillText(def.isBread ? `${def.caseSize} pâtons crus` : def.isExtra ? `${def.caseSize} unités` : `${def.caseSize} morceaux`, 128, 142);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
    this.mats.set(def.id, m);
    return m;
  }

  spawnCrate(def, i) {
    const { scene, physics } = this.game, R = physics.R;
    const m = new THREE.Mesh(this.geo, this.material(def));
    m.position.copy(spot(i));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const shape = R.ColliderDesc.cuboid(W / 2, H / 2, D / 2).setDensity(180).setFriction(0.9).setRestitution(0.02);
    const ent = physics.addBody(m, [shape], { kind: 'caisse', food: def, qty: def.caseSize, label: def.isBread ? `Caisse de pâtons : ${def.bread.short} (${def.caseSize})` : `Caisse : ${def.name} (${def.caseSize})`, hh: H / 2, rad: 0.2 });
    this.crates.push(ent);
    return ent;
  }

  // items : { idIngrédient: morceaux }
  arrive(items) {
    let n = this.alive().length, count = 0;
    for (const [id, qty] of Object.entries(items)) {
      const def = this.game.CATALOG[id];
      for (let k = 0; def && k < Math.round(qty / def.caseSize); k++, count++) this.spawnCrate(def, n++);
    }
    return count;
  }

  alive() {
    this.crates = this.crates.filter((e) => !e.dead);
    return this.crates;
  }

  // Vide une caisse dans le bac : le stock monte, le carton disparaît.
  empty(ent) {
    this.game.inv.add(ent.food.id, ent.qty);
    this.game.physics.remove(ent);
    this.game.sound.play('papier');
    this.game.service.save();
  }

  // Sauvegarde : les caisses pas encore vidées reviennent à la porte au prochain lancement.
  list() {
    return this.alive().map((e) => e.food.id);
  }
  restore(ids) {
    (ids || []).forEach((id, i) => this.game.CATALOG[id] && this.spawnCrate(this.game.CATALOG[id], i));
  }
}
