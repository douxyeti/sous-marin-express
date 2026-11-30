// Un sous-marin : pain ouvert en deux, garnitures posées une à une, sauces, grillage, fermeture, emballage.
import * as THREE from 'three';
import { makePiece } from './food.js';

const RZ = 0.0405; // demi-largeur du pain
const RY_TOP = 0.036, RY_BOT = 0.027;
const CELL = 0.0125;
const OPEN_ANGLE = 2.6;
const MAX_SAUCE = 500;

// Moitié de pain : croûte bombée + face coupée plate (mie). `top` = moitié du dessus.
const halfCache = new Map();
function halfLoafGeo(len, top) {
  const key = len.toFixed(3) + top;
  if (halfCache.has(key)) return halfCache.get(key);
  const L = len / 2, ry = top ? RY_TOP : -RY_BOT, mid = L - RZ;
  const xs = [];
  for (let k = 0; k <= 8; k++) xs.push(-mid - RZ * Math.cos((k / 8) * Math.PI * 0.5));
  for (let k = 1; k < 12; k++) xs.push(-mid + (2 * mid * k) / 12);
  for (let k = 0; k <= 8; k++) xs.push(mid + RZ * Math.sin((k / 8) * Math.PI * 0.5));
  const NA = 12, pos = [], uv = [], idx = [];
  const scale = (x) => (Math.abs(x) <= mid ? 1 : Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - mid) / RZ) ** 2)));
  xs.forEach((x) => {
    const s = scale(x);
    for (let a = 0; a <= NA; a++) {
      const ang = (a / NA) * Math.PI;
      pos.push(x, ry * s * Math.sin(ang), RZ * s * Math.cos(ang));
      uv.push(x / len + 0.5, a / NA);
    }
  });
  const W = NA + 1;
  for (let i = 0; i < xs.length - 1; i++)
    for (let a = 0; a < NA; a++) {
      const p = i * W + a;
      idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W);
    }
  // face coupée : un bord de croûte (on reconnaît la sorte de pain) autour de la mie
  const base = pos.length / 3, IN = 0.8;
  xs.forEach((x) => {
    const s = scale(x), u = x / len + 0.5;
    pos.push(x, 0, RZ * s, x, 0, RZ * s * IN, x, 0, -RZ * s * IN, x, 0, -RZ * s);
    uv.push(u, 0, u, 0.08, u, 0.92, u, 1);
  });
  for (let i = 0; i < xs.length - 1; i++) {
    const p = base + i * 4;
    idx.push(p, p + 1, p + 4, p + 1, p + 5, p + 4, p + 2, p + 3, p + 6, p + 3, p + 7, p + 6);
  }
  const crustCount = idx.length;
  const mieBase = pos.length / 3;
  xs.forEach((x) => {
    const s = scale(x);
    pos.push(x, 0, RZ * s * IN, x, 0, -RZ * s * IN);
    uv.push(x * 6, 0, x * 6, 0.5);
  });
  for (let i = 0; i < xs.length - 1; i++) {
    const p = mieBase + i * 2;
    idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.addGroup(0, crustCount, 0);
  g.addGroup(crustCount, idx.length - crustCount, 1);
  g.computeVertexNormals();
  halfCache.set(key, g);
  return g;
}

// ----- bol à salade -----
export const BOWL_R = 0.13; // rayon du bord : un bol de 26 cm
const BOWL_FLOOR = 0.112; // rayon du fond plat, où se posent les garnitures
const BOWL_H = 0.05;
let bowlGeo = null, domeGeo = null;
function bowlMesh() {
  bowlGeo ||= new THREE.LatheGeometry([[0, -0.004], [BOWL_FLOOR + 0.003, -0.004], [BOWL_R + 0.003, BOWL_H], [BOWL_R, BOWL_H], [BOWL_FLOOR, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const m = new THREE.Mesh(bowlGeo, new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.35, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}
function domeMesh() {
  domeGeo ||= new THREE.SphereGeometry(BOWL_R + 0.002, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1);
  const m = new THREE.Mesh(domeGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.26, roughness: 0.08, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));
  m.position.y = BOWL_H;
  return m;
}

const blobGeo = new THREE.SphereGeometry(0.0052, 8, 6);
const _o = new THREE.Object3D(), _c = new THREE.Color();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Sandwich {
  constructor(game, { bread, len, pos, yaw = 0, bowl = false }) {
    const { scene, physics, T } = game, R = physics.R;
    this.game = game;
    this.bread = bread;
    this.len = len;
    this.L = len / 2;
    this.size = len > 0.2 ? 12 : 6;
    this.open = true;
    this.lidT = 1;
    this.toast = 0;
    this.pieces = [];
    this.sauces = {};
    this.wrapped = false;
    this.cheese = [];
    this.meltMats = new Map();
    this.bowl = !!bowl; // salade dans un bol plutôt que garnitures sur un pain
    this.rz = bowl ? BOWL_R : RZ;

    this.crumbTint = new THREE.Color(bread.crumb ?? 0xffffff); // mie plus foncée pour les pains bruns
    const tex = bowl ? {} : T.crusts[bread.id];
    this.crust = new THREE.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 1.4, roughness: 0.86, side: THREE.DoubleSide });
    this.crumb = new THREE.MeshStandardMaterial({ map: T.crumb, roughness: 0.95, side: THREE.DoubleSide });

    const g = (this.group = new THREE.Group());
    g.position.copy(pos);
    g.rotation.y = yaw;
    g.userData.owner = { sandwich: this };
    const mk = (top) => {
      const m = new THREE.Mesh(halfLoafGeo(len, top), [this.crust, this.crumb]);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    this.base = bowl ? bowlMesh() : mk(false);
    this.layers = new THREE.Group();
    this.lidPivot = new THREE.Group();
    if (!bowl) {
      this.lidPivot.position.set(0, 0, RZ);
      this.lidPivot.userData.part = 'lid';
      this.lid = mk(true);
      this.lid.position.z = -RZ;
      this.lidPivot.add(this.lid);
    }
    this.sauceMesh = new THREE.InstancedMesh(blobGeo, new THREE.MeshStandardMaterial({ roughness: 0.25 }), MAX_SAUCE);
    this.sauceMesh.setColorAt(0, _c.setHex(0xffffff)); // crée le tampon de couleurs avant le premier rendu
    this.sauceMesh.count = 0;
    this.sauceMesh.frustumCulled = false;
    g.add(this.base, this.layers, this.sauceMesh, this.lidPivot);
    scene.add(g);

    this.nx = Math.ceil(len / CELL);
    this.nz = bowl ? Math.ceil((2 * BOWL_R) / CELL) : 7;
    this.hmap = new Float32Array(this.nx * this.nz);
    this.lastBlob = new THREE.Vector3(9, 9, 9);

    const shape = bowl
      ? R.ColliderDesc.cylinder(BOWL_H / 2 + 0.002, BOWL_R).setTranslation(0, BOWL_H / 2 - 0.002, 0).setDensity(260).setFriction(1).setRestitution(0.02)
      : R.ColliderDesc.roundCuboid(this.L - 0.014, 0.0015, 0.028, 0.012)
        .setTranslation(0, -0.0135, 0).setDensity(320).setFriction(1).setRestitution(0.02);
    this.ent = physics.addBody(g, [shape], { kind: 'sandwich', sandwich: this, label: '', hh: bowl ? 0.028 : 0.03, rad: bowl ? BOWL_R + 0.005 : 0.05 });
    this.relabel();
    this.applyLid();
    this.applyToast();
  }

  relabel() {
    this.ent.label = this.bowl ? (this.wrapped ? 'Salade fermée' : 'Salade') : this.wrapped
      ? `Sous-marin ${this.size} po emballé`
      : `Sous-marin ${this.size} po${this.open ? '' : ' fermé'}`;
  }

  // ----- carte des hauteurs : où en est la pile à chaque endroit du pain -----
  cells(lx, lz, r, fn) {
    const i0 = Math.floor((lx - r + this.L) / CELL), i1 = Math.floor((lx + r + this.L) / CELL);
    const j0 = Math.floor((lz - r + this.rz) / CELL), j1 = Math.floor((lz + r + this.rz) / CELL);
    for (let i = Math.max(0, i0); i <= Math.min(this.nx - 1, i1); i++)
      for (let j = Math.max(0, j0); j <= Math.min(this.nz - 1, j1); j++) fn(i * this.nz + j);
  }
  heightAt(lx, lz, r = 0.004) {
    let h = 0;
    this.cells(lx, lz, r, (k) => (h = Math.max(h, this.hmap[k])));
    return h;
  }
  stackTop() {
    let h = 0;
    for (const v of this.hmap) h = Math.max(h, v);
    return h;
  }

  // ----- poser un morceau à l'endroit visé -----
  place(def, local) {
    if (!this.open || this.wrapped || this.pieces.length >= (this.bowl ? 260 : 160)) return false;
    let lx = clamp(local.x, -this.L + 0.012, this.L - 0.012), lz = clamp(local.z, this.bowl ? -BOWL_R : -0.03, this.bowl ? BOWL_R : 0.03);
    if (this.bowl) {
      // dans le bol : le morceau se pose où l’on vise, tant qu’il reste sur le fond plat
      const d = Math.hypot(lx, lz), m = Math.max(0.02, BOWL_FLOOR - def.r * 0.9);
      if (d > m) { lx *= m / d; lz *= m / d; }
    }
    const y = this.heightAt(lx, lz, def.r * 0.75);
    let mat = def.mat;
    if (def.cat === 'fromage') {
      if (!this.meltMats.has(def.id)) this.meltMats.set(def.id, def.mat.clone());
      mat = this.meltMats.get(def.id);
    }
    const m = makePiece(def, mat);
    m.position.set(lx, y + def.t / 2 + 0.0004, lz);
    m.rotation.set((Math.random() - 0.5) * 0.12, Math.random() * 6.28, (Math.random() - 0.5) * 0.12);
    this.layers.add(m);
    this.cells(lx, lz, def.r * 0.75, (k) => (this.hmap[k] = y + def.t));
    this.pieces.push({ id: def.id, cat: def.cat, x: lx, z: lz, def, mesh: m });
    if (def.cat === 'fromage') this.cheese.push(m);
    this.applyToast();
    this.game.sound?.play('pose');
    return true;
  }

  // ----- retirer un morceau posé par erreur ; ceux du dessus redescendent -----
  pieceOf(mesh) {
    return this.pieces.find((p) => p.mesh === mesh) || null;
  }
  countOf(id) {
    return this.pieces.filter((p) => p.id === id).length;
  }
  // Retire un morceau précis, ou tous les morceaux d'un ingrédient (all = vrai).
  removePiece(piece, all = false) {
    if (!this.pieces.includes(piece) || !this.open || this.wrapped) return 0;
    const gone = all ? this.pieces.filter((p) => p.id === piece.id) : [piece];
    this.pieces = this.pieces.filter((p) => !gone.includes(p));
    for (const p of gone) p.mesh.removeFromParent();
    this.cheese = this.cheese.filter((m) => !gone.some((p) => p.mesh === m));
    this.hmap.fill(0);
    for (const p of this.pieces) {
      const y = this.heightAt(p.x, p.z, p.def.r * 0.75);
      p.mesh.position.y = y + p.def.t / 2 + 0.0004;
      this.cells(p.x, p.z, p.def.r * 0.75, (k) => (this.hmap[k] = y + p.def.t));
    }
    this.game.sound?.play('prend');
    return gone.length;
  }

  // ----- une goutte de sauce ; appelée en continu pendant qu'on presse la bouteille -----
  squirt(sauce, local) {
    if (!this.open || this.wrapped || this.sauceMesh.count >= MAX_SAUCE) return false;
    let lx = clamp(local.x, -this.L + 0.008, this.L - 0.008), lz = clamp(local.z, this.bowl ? -BOWL_R : -0.033, this.bowl ? BOWL_R : 0.033);
    if (this.bowl) { const d = Math.hypot(lx, lz); if (d > BOWL_FLOOR) { lx *= BOWL_FLOOR / d; lz *= BOWL_FLOOR / d; } }
    if (Math.hypot(lx - this.lastBlob.x, lz - this.lastBlob.z) < 0.0055) return false;
    this.lastBlob.set(lx, 0, lz);
    // salière : grains fins, éparpillés ; bouteille : gouttes épaisses, en filet
    const k = sauce.shaker ? 0.3 + Math.random() * 0.15 : 0.85 + Math.random() * 0.4;
    const jx = sauce.shaker ? (Math.random() - 0.5) * 0.02 : 0, jz = sauce.shaker ? (Math.random() - 0.5) * 0.02 : 0;
    _o.position.set(lx + jx, this.heightAt(lx, lz) + 0.0018, this.bowl ? lz + jz : clamp(lz + jz, -0.033, 0.033));
    _o.scale.set(k, sauce.shaker ? k : 0.5, k);
    _o.rotation.set(0, 0, 0);
    _o.updateMatrix();
    const n = this.sauceMesh.count++;
    this.sauceMesh.setMatrixAt(n, _o.matrix);
    this.sauceMesh.setColorAt(n, _c.setHex(sauce.color));
    this.sauceMesh.instanceMatrix.needsUpdate = true;
    this.sauceMesh.instanceColor.needsUpdate = true;
    this.sauces[sauce.id] = (this.sauces[sauce.id] || 0) + 1;
    this.game.sound?.play('sauce', 0.05);
    return true;
  }

  // ----- grillage : 1 = parfait, au-delà de 1,3 = brûlé -----
  setToast(v) {
    this.toast = v;
    this.applyToast();
  }
  applyToast() {
    const t = clamp(this.toast, 0, 1), burn = clamp((this.toast - 1.15) / 0.55, 0, 1);
    const mix = (a, b, c) => (a + (b - a) * t) * (1 - burn) + c * burn;
    this.crust.color.setRGB(mix(1, 0.74, 0.1), mix(1, 0.58, 0.07), mix(1, 0.4, 0.05));
    this.crumb.color.setRGB(mix(1, 0.9, 0.12), mix(1, 0.7, 0.08), mix(1, 0.44, 0.05)).multiply(this.crumbTint);
    const melt = clamp(this.toast / 0.7, 0, 1);
    for (const m of this.cheese) m.scale.set(1 + 0.28 * melt, 1 - 0.55 * melt, 1 + 0.28 * melt);
    for (const [, mat] of this.meltMats) {
      mat.roughness = 0.45 - 0.25 * melt;
      const k = 1 - 0.12 * melt - 0.6 * burn;
      mat.color.copy(mat.userData.base || (mat.userData.base = mat.color.clone())).multiplyScalar(k);
    }
  }
  toastState() {
    const v = this.toast;
    return v < 0.15 ? 'non grillé' : v < 0.75 ? 'tiède' : v <= 1.2 ? 'grillé à point' : v <= 1.5 ? 'trop grillé' : 'brûlé';
  }

  toggleLid() {
    if (this.bowl) { if (this.wrapped) this.unwrap(); else this.wrap(); return; }
    if (this.wrapped) return;
    this.open = !this.open;
    this.game.sound?.play('depose');
    this.relabel();
  }
  applyLid() {
    this.lidPivot.rotation.x = this.lidT * OPEN_ANGLE;
    this.lidPivot.position.y = (1 - this.lidT) * Math.max(0, this.stackTop() - 0.002);
  }

  wrap() {
    if (this.bowl) {
      // salade : un couvercle transparent, et elle est prête à remettre
      if (this.wrapped) return false;
      this.wrapped = true;
      this.open = false;
      this.dome = domeMesh();
      this.group.add(this.dome);
      this.game.sound?.play('depose');
      this.relabel();
      return true;
    }
    if (this.open || this.wrapped) return false;
    this.wrapped = true;
    for (const c of [this.base, this.layers, this.sauceMesh, this.lidPivot]) c.visible = false;
    const h = Math.max(0.05, RY_BOT + RY_TOP + this.stackTop());
    const geo = new THREE.CapsuleGeometry(0.044, this.len - 0.07, 6, 16).rotateZ(Math.PI / 2).scale(1, h / 0.088, 1);
    const paper = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.game.T.paper, roughness: 0.9 }));
    paper.position.y = h / 2 - RY_BOT;
    paper.castShadow = paper.receiveShadow = true;
    this.group.add(paper);
    this.paper = paper;
    this.game.sound?.play('papier');
    this.relabel();
    return true;
  }

  // Déballer : le papier s'enlève, le sous-marin réapparaît fermé (on peut ensuite le rouvrir).
  unwrap() {
    if (!this.wrapped) return false;
    if (this.bowl) {
      this.wrapped = false;
      this.open = true;
      this.dome?.removeFromParent();
      this.dome = null;
      this.game.sound?.play('depose');
      this.relabel();
      return true;
    }
    this.wrapped = false;
    this.paper?.removeFromParent();
    this.paper = null;
    for (const c of [this.base, this.layers, this.sauceMesh, this.lidPivot]) c.visible = true;
    this.game.sound?.play('papier');
    this.relabel();
    return true;
  }

  update(dt) {
    const goal = this.open ? 1 : 0;
    if (this.lidT !== goal) {
      this.lidT = goal > this.lidT ? Math.min(goal, this.lidT + dt * 3.2) : Math.max(goal, this.lidT - dt * 3.2);
      this.applyLid();
    }
  }

  // Résumé utilisé pour noter la commande (phase clients).
  summary() {
    const count = {};
    for (const p of this.pieces) count[p.id] = (count[p.id] || 0) + 1;
    return { pain: this.bread.id, taille: this.size, morceaux: count, sauces: { ...this.sauces }, grillage: +this.toast.toFixed(2), ferme: !this.open, emballe: this.wrapped };
  }
}
