// La préparation sur le comptoir arrière : on ouvre une caisse sur la planche, on tranche
// l'ingrédient entier au couteau, puis on porte le bac préparé jusqu'au comptoir avant.
import * as THREE from 'three';
import { COUNTER_TOP } from './world.js';
import { CASE_SIZE } from './tablet.js';
import { knifeRest } from './props.js';

const CUTS = 5; // coups de couteau pour trancher une caisse entière
const BOARD = new THREE.Vector3(-1.55, COUNTER_TOP + 0.03, -3.27);
const PAN = { w: 0.3, h: 0.07, d: 0.2 };

export class Prep {
  constructor(game) {
    this.game = game;
    const { scene, physics, world } = game, R = physics.R, M = world.M;
    this.pos = BOARD;
    this.item = null; // { def, left } : ingrédient entier en cours de découpe
    this.pans = [];

    // planche à découper en bois
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.36), M.wood);
    board.position.set(BOARD.x, COUNTER_TOP + 0.015, BOARD.z);
    board.castShadow = board.receiveShadow = true;
    scene.add(board);
    physics.tag(physics.staticBox(BOARD.x, COUNTER_TOP + 0.015, BOARD.z, 0.28, 0.015, 0.18), { type: 'planche' });

    // ce qui est sur la planche : l'ingrédient entier (à gauche) et les tranches (à droite)
    this.group = new THREE.Group();
    this.group.position.copy(BOARD);
    this.group.userData.owner = { prep: this };
    scene.add(this.group);
    this.whole = null;
    this.pile = null;

    // couteau de chef, posé à côté de la planche
    const knife = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.042, 0.002), new THREE.MeshStandardMaterial({ color: 0xe6e8ea, metalness: 1, roughness: 0.18 }));
    blade.position.x = 0.06;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.02), new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55 }));
    handle.position.x = -0.095;
    for (const m of [blade, handle]) { m.castShadow = m.receiveShadow = true; knife.add(m); }
    knife.position.set(BOARD.x + 0.45, COUNTER_TOP + 0.02, BOARD.z);
    knife.rotation.x = Math.PI / 2;
    scene.add(knife);
    this.knife = physics.addBody(knife, [R.ColliderDesc.cuboid(0.16, 0.021, 0.01).setDensity(900).setFriction(0.7).setRestitution(0.05)],
      { label: 'Couteau de chef', kind: 'couteau', hh: 0.012, rad: 0.02 });
    knifeRest(scene, physics, this.knife);
  }

  get busy() {
    return !!this.item;
  }

  // L'ingrédient entier, avant découpe : bûche pour les charcuteries, bloc pour le fromage, boule pour le reste.
  wholeGeometry(def) {
    if (def.cat === 'fromage') return new THREE.BoxGeometry(0.2, 0.07, 0.09);
    if (def.cat === 'viande') return new THREE.CylinderGeometry(0.045, 0.045, 0.2, 20).rotateZ(Math.PI / 2);
    return new THREE.SphereGeometry(0.06, 18, 14).scale(1.5, 0.85, 0.95);
  }

  // Ouvre une caisse sur la planche : l'ingrédient entier y est posé, prêt à couper.
  load(crate) {
    const def = crate.food;
    this.game.physics.remove(crate);
    this.item = { def, left: CUTS };
    this.whole = new THREE.Mesh(this.wholeGeometry(def), def.whole || def.mat);
    this.whole.position.set(-0.11, 0.05, 0);
    this.whole.castShadow = this.whole.receiveShadow = true;
    this.pile = new THREE.InstancedMesh(def.geo, def.mat, CASE_SIZE);
    this.pile.count = 0;
    this.pile.castShadow = this.pile.receiveShadow = true;
    this.pile.frustumCulled = false;
    this.group.add(this.whole, this.pile);
    this.game.sound.play('papier');
    this.game.service.save();
  }

  // Un coup de couteau : une part de l'ingrédient devient des tranches.
  cut() {
    const it = this.item;
    if (!it || it.left <= 0) return;
    it.left--;
    const done = CUTS - it.left, per = CASE_SIZE / CUTS, o = new THREE.Object3D();
    for (let i = this.pile.count; i < done * per; i++) {
      o.position.set(0.13 + (Math.random() - 0.5) * 0.12, 0.012 + (i / CASE_SIZE) * 0.05, (Math.random() - 0.5) * 0.14);
      o.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6.28, (Math.random() - 0.5) * 0.5);
      o.updateMatrix();
      this.pile.setMatrixAt(i, o.matrix);
    }
    this.pile.count = done * per;
    this.pile.instanceMatrix.needsUpdate = true;
    const k = it.left / CUTS;
    this.whole.scale.x = Math.max(0.001, k);
    this.whole.position.x = -0.11 - (1 - k) * 0.07;
    this.whole.visible = it.left > 0;
    this.game.sound.play('coupe');
    if (it.left <= 0) this.finish();
  }

  // Tout est tranché : les morceaux passent dans un bac en inox, à porter au comptoir avant.
  finish() {
    const def = this.item.def;
    this.group.remove(this.whole, this.pile);
    this.item = this.whole = this.pile = null;
    this.spawnPan(def, new THREE.Vector3(BOARD.x, COUNTER_TOP + 0.03 + PAN.h / 2 + 0.01, BOARD.z));
    this.game.msg(`${def.name} : ${CASE_SIZE} morceaux prêts. Porte le bac au comptoir avant.`);
    this.game.service.save();
  }

  spawnPan(def, pos) {
    const { scene, physics, world } = this.game, R = physics.R;
    const g = new THREE.Group();
    const t = 0.004, steel = world.M.steel;
    const part = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    part(PAN.w, t, PAN.d, 0, -PAN.h / 2, 0);
    part(t, PAN.h, PAN.d, -PAN.w / 2, 0, 0);
    part(t, PAN.h, PAN.d, PAN.w / 2, 0, 0);
    part(PAN.w, PAN.h, t, 0, 0, -PAN.d / 2);
    part(PAN.w, PAN.h, t, 0, 0, PAN.d / 2);
    const food = new THREE.InstancedMesh(def.geo, def.mat, CASE_SIZE);
    const o = new THREE.Object3D();
    for (let i = 0; i < CASE_SIZE; i++) {
      o.position.set((Math.random() - 0.5) * (PAN.w - 0.08), -PAN.h / 2 + 0.012 + (i / CASE_SIZE) * 0.045, (Math.random() - 0.5) * (PAN.d - 0.07));
      o.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6.28, (Math.random() - 0.5) * 0.5);
      o.updateMatrix();
      food.setMatrixAt(i, o.matrix);
    }
    food.castShadow = food.receiveShadow = true;
    g.add(food);
    g.position.copy(pos);
    scene.add(g);
    const shape = R.ColliderDesc.cuboid(PAN.w / 2, PAN.h / 2, PAN.d / 2).setDensity(400).setFriction(0.9).setRestitution(0.02);
    const ent = physics.addBody(g, [shape], { kind: 'prepare', food: def, qty: CASE_SIZE, label: `Bac préparé : ${def.name} (${CASE_SIZE})`, hh: PAN.h / 2, rad: 0.17 });
    this.pans.push(ent);
    return ent;
  }

  // Sauvegarde : ce qui est sur la planche redevient une caisse ; les bacs préparés restent des bacs.
  list() {
    this.pans = this.pans.filter((e) => !e.dead);
    return { board: this.item ? this.item.def.id : null, pans: this.pans.map((e) => e.food.id) };
  }
  restore(saved) {
    if (!saved) return;
    (saved.pans || []).forEach((id, i) => this.game.FOOD[id] && this.spawnPan(this.game.FOOD[id], new THREE.Vector3(BOARD.x - 0.9 + i * 0.34, COUNTER_TOP + 0.03 + PAN.h / 2, BOARD.z)));
  }

  // Texte de la pastille au-dessus de la planche.
  status() {
    if (!this.item) return 'Planche à découper';
    return `${this.item.def.name} : ${this.item.left} coup${this.item.left > 1 ? 's' : ''} de couteau`;
  }
}
