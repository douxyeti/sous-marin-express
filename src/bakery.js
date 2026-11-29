// Le four à pain : on y enfourne une caisse de pâtons crus, ils cuisent, on sort la plaque à temps.
import * as THREE from 'three';
import { COUNTER_TOP } from './world.js';
import { loafGeometry } from './props.js';

export const BAKE_SECONDS = 20; // cuisson d'une fournée
const BURN_AFTER = 12; // secondes de trop avant que la fournée brûle
const POS = new THREE.Vector3(-2.2, COUNTER_TOP, -3.3);
const BATCH = 6;

export class Bakery {
  constructor(game) {
    this.game = game;
    const { scene, physics, world } = game, M = world.M;
    this.pos = POS;
    this.state = 'vide'; // vide → cuisson → pret → brule
    this.bread = null;
    this.t = 0;
    this.plaques = [];

    const g = new THREE.Group();
    g.position.copy(POS);
    scene.add(g);
    const box = (w, h, d, mat, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    box(0.5, 0.4, 0.52, M.gunmetal, 0, 0.2, 0);
    box(0.5, 0.05, 0.54, M.steel, 0, 0.425, 0);
    // porte vitrée : on voit la lueur de la cuisson
    this.glass = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.1, emissive: 0xff6a1a, emissiveIntensity: 0 });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), this.glass);
    win.position.set(0, 0.17, 0.262);
    g.add(win);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 10), M.chrome);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 0.3, 0.285);
    g.add(handle);
    // afficheur
    this.canvas = document.createElement('canvas');
    this.canvas.width = 160;
    this.canvas.height = 48;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.06), new THREE.MeshStandardMaterial({ map: this.tex, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 1, roughness: 0.3 }));
    disp.position.set(0, 0.355, 0.262);
    g.add(disp);
    this.light = new THREE.PointLight(0xff7a2a, 0, 1.4, 2);
    this.light.position.set(0, 0.2, 0.4);
    g.add(this.light);
    physics.tag(physics.staticBox(POS.x, POS.y + 0.225, POS.z, 0.25, 0.225, 0.27), { type: 'fourpain' });
    this.burnt = new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 0.95 });
    this.shown = '';
    this.draw();
  }

  // Enfourne une caisse de pâtons : la cuisson démarre.
  load(crate) {
    this.bread = crate.food.bread;
    this.game.physics.remove(crate);
    this.state = 'cuisson';
    this.t = 0;
    this.game.sound.play('porte');
    this.game.msg(`Pain ${this.bread.name.toLowerCase()} au four : ${BAKE_SECONDS} secondes de cuisson.`);
    this.game.service.save();
  }

  // Sort la plaque du four : elle arrive dans les mains.
  take() {
    const { scene, physics, world, props } = this.game, R = physics.R;
    const burnt = this.state === 'brule', bread = this.bread;
    const g = new THREE.Group();
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.014, 0.34), world.M.gunmetal);
    tray.castShadow = tray.receiveShadow = true;
    g.add(tray);
    const loaves = new THREE.InstancedMesh(loafGeometry(), burnt ? this.burnt : props.crusts[bread.id], BATCH);
    const o = new THREE.Object3D();
    for (let i = 0; i < BATCH; i++) {
      o.position.set(-0.09 + (i % 2) * 0.18, 0.04, -0.105 + Math.floor(i / 2) * 0.105);
      o.scale.set(0.55, 1, 1); // pains serrés côte à côte sur la plaque
      o.updateMatrix();
      loaves.setMatrixAt(i, o.matrix);
    }
    loaves.castShadow = loaves.receiveShadow = true;
    g.add(loaves);
    g.position.set(POS.x, POS.y + 0.2, POS.z + 0.5);
    scene.add(g);
    const shape = R.ColliderDesc.cuboid(0.26, 0.04, 0.17).setDensity(300).setFriction(0.9).setRestitution(0.02);
    const ent = physics.addBody(g, [shape], {
      kind: 'plaque', bread, burnt, qty: BATCH, hh: 0.05, rad: 0.2,
      label: burnt ? `Plaque de pains brûlés (${bread.short})` : `Plaque de pains cuits : ${bread.short} (${BATCH})`,
    });
    this.plaques.push(ent);
    this.state = 'vide';
    this.bread = null;
    this.t = 0;
    this.game.service.save();
    return ent;
  }

  update(dt) {
    if (this.state === 'cuisson' || this.state === 'pret') {
      this.t += dt;
      if (this.state === 'cuisson' && this.t >= BAKE_SECONDS) {
        this.state = 'pret';
        this.game.sound.play('ding');
        this.game.msg('Les pains sont cuits : sors la plaque du four à pain.');
      } else if (this.state === 'pret' && this.t >= BAKE_SECONDS + BURN_AFTER) {
        this.state = 'brule';
        this.game.sound.play('decu');
        this.game.msg('Les pains ont brûlé dans le four à pain.');
      }
    }
    const hot = this.state === 'cuisson' ? 1 : this.state === 'pret' ? 0.6 : this.state === 'brule' ? 0.25 : 0;
    this.glass.emissiveIntensity += (hot * 1.4 - this.glass.emissiveIntensity) * Math.min(1, dt * 3);
    this.light.intensity = this.glass.emissiveIntensity;
    this.draw();
  }

  status() {
    if (this.state === 'cuisson') return `Four à pain : ${Math.max(0, Math.ceil(BAKE_SECONDS - this.t))} s`;
    if (this.state === 'pret') return 'Four à pain : PRÊT, sors la plaque';
    if (this.state === 'brule') return 'Four à pain : BRÛLÉ';
    return 'Four à pain';
  }

  draw() {
    let text = '--:--', col = '#3dff8a';
    if (this.state === 'cuisson') text = '0:' + String(Math.max(0, Math.ceil(BAKE_SECONDS - this.t))).padStart(2, '0');
    else if (this.state === 'pret') { text = 'PRÊT'; col = '#ffd23a'; }
    else if (this.state === 'brule') { text = 'BRÛLÉ'; col = '#ff4a3a'; }
    if (text === this.shown) return;
    this.shown = text;
    const g = this.canvas.getContext('2d');
    g.fillStyle = '#04100a';
    g.fillRect(0, 0, 160, 48);
    g.fillStyle = col;
    g.font = '700 30px Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 80, 26);
    this.tex.needsUpdate = true;
  }

  list() {
    return this.state === 'vide' ? null : { state: this.state, bread: this.bread.id, t: this.t };
  }
  restore(saved, breads) {
    const bread = saved && breads.find((b) => b.id === saved.bread);
    if (!bread) return;
    Object.assign(this, { state: saved.state, bread, t: saved.t || 0 });
  }
}
