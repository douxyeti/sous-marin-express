// Les ingrédients : forme, matière et texture de chaque morceau, et remplissage des bacs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './textures.js';
import { BIN_LAYOUT } from './data.js';

// Texture ronde d'une tranche (les UV du dessus d'un cylindre sont un disque).
function sliceTex(o) {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(o.seed || 1), h = S / 2;
  g.fillStyle = o.rim || o.base;
  g.fillRect(0, 0, S, S);
  g.fillStyle = o.base;
  g.beginPath();
  g.arc(h, h, h * (1 - (o.rimW ?? 0.08)), 0, 6.3);
  g.fill();
  if (o.center) {
    const gd = g.createRadialGradient(h, h, 0, h, h, h * 0.8);
    gd.addColorStop(0, o.center);
    gd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gd;
    g.fillRect(0, 0, S, S);
  }
  for (const [col, count, size] of o.specks || []) {
    g.fillStyle = col;
    for (let k = 0; k < count; k++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * h * 0.86;
      g.beginPath();
      g.ellipse(h + Math.cos(a) * d, h + Math.sin(a) * d, size * (0.5 + r()), size * (0.4 + r() * 0.6), r() * 3, 0, 6.3);
      g.fill();
    }
  }
  if (o.seeds) {
    // tomate : loges de pépins autour d'un cœur
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.3;
      g.fillStyle = 'rgba(236,150,90,.85)';
      g.beginPath();
      g.ellipse(h + Math.cos(a) * h * 0.46, h + Math.sin(a) * h * 0.46, h * 0.24, h * 0.15, a + 1.57, 0, 6.3);
      g.fill();
      g.fillStyle = '#f3dc9a';
      for (let j = 0; j < 5; j++) g.fillRect(h + Math.cos(a) * h * 0.46 + (r() - 0.5) * 14, h + Math.sin(a) * h * 0.46 + (r() - 0.5) * 10, 3, 2);
    }
  }
  if (o.stripes) {
    for (let x = 0; x < S; x += 2) {
      g.fillStyle = Math.sin(x * 0.35 + Math.sin(x * 0.09) * 2) > 0.2 ? o.stripes : 'rgba(0,0,0,0)';
      g.fillRect(0, x, S, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
const disc = (r, t) => new THREE.CylinderGeometry(r, r, t, 22);
const ring = (R, tube) => new THREE.TorusGeometry(R, tube, 6, 18).rotateX(Math.PI / 2);

function cluster(seed, n, w, h, d, spread, lift) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.BoxGeometry(w * (0.6 + r() * 0.7), h, d);
    b.rotateZ((r() - 0.5) * 0.5).rotateY(r() * 6.3);
    b.translate((r() - 0.5) * spread, r() * lift, (r() - 0.5) * spread);
    parts.push(b);
  }
  return mergeGeometries(parts);
}

function lumpy(seed, radius, flat) {
  const g = new THREE.SphereGeometry(radius, 10, 8), p = g.attributes.position, r = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const k = 0.82 + r() * 0.36;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * flat, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function bacon() {
  const g = new THREE.PlaneGeometry(0.1, 0.02, 20, 1).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 110) * 0.0028);
  g.computeVertexNormals();
  return g;
}

// r = rayon d'appui sur le pain, t = épaisseur ajoutée, n = morceaux montrés dans le bac.
function defs() {
  const D = {};
  const add = (id, name, cat, geo, mat, r, t, n = 26) => (D[id] = { id, name, cat, geo, mat, r, t, n });
  const sl = (o) => std({ map: sliceTex(o), roughness: o.rough ?? 0.55 });

  add('jambon', 'Jambon', 'viande', disc(0.034, 0.0024), sl({ base: '#e7a0a2', rim: '#d48489', specks: [['rgba(246,206,202,.7)', 26, 6]], seed: 2 }), 0.03, 0.0024);
  add('dinde', 'Dinde', 'viande', disc(0.034, 0.0024), sl({ base: '#ead8c0', rim: '#d6bd9c', specks: [['rgba(250,240,226,.7)', 22, 7]], seed: 3 }), 0.03, 0.0024);
  add('salami', 'Salami', 'viande', disc(0.026, 0.0022), sl({ base: '#a7322e', rim: '#7d2420', specks: [['#f0d9d2', 70, 2.2]], seed: 4 }), 0.023, 0.0022, 34);
  add('pepperoni', 'Pepperoni', 'viande', disc(0.018, 0.0022), sl({ base: '#b9431f', rim: '#8a2a12', specks: [['#e59a68', 34, 2]], seed: 5 }), 0.016, 0.0022, 46);
  add('rosbif', 'Rosbif', 'viande', disc(0.034, 0.0024), sl({ base: '#8f4a44', rim: '#4f2a22', center: 'rgba(196,110,110,.75)', specks: [['rgba(120,60,52,.5)', 18, 7]], seed: 6 }), 0.03, 0.0024);
  add('poulet', 'Poulet grillé', 'viande', new THREE.CapsuleGeometry(0.0085, 0.036, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.62, 1),
    sl({ base: '#e6c48e', stripes: 'rgba(96,58,24,.55)', rimW: 0, seed: 7, rough: 0.7 }), 0.02, 0.008, 30);
  add('steak', 'Steak émincé', 'viande', lumpy(8, 0.016, 0.42), std({ color: 0x6a3d2c, roughness: 0.75 }), 0.016, 0.008, 34);
  add('boulettes', 'Boulettes marinara', 'viande', lumpy(9, 0.0165, 0.95), std({ color: 0x8a2f1c, roughness: 0.38 }), 0.017, 0.022, 22);
  add('bacon', 'Bacon', 'viande', bacon(), std({ map: sliceTex({ base: '#9a3a26', stripes: 'rgba(240,206,170,.8)', rimW: 0, seed: 10 }), roughness: 0.5, side: THREE.DoubleSide }), 0.024, 0.004, 22);
  add('thon', 'Thon', 'viande', lumpy(11, 0.021, 0.5), std({ color: 0xd8c2a6, roughness: 0.85 }), 0.02, 0.012, 20);

  add('cheddar', 'Cheddar', 'fromage', new THREE.BoxGeometry(0.062, 0.003, 0.062), std({ color: 0xf0a322, roughness: 0.45 }), 0.03, 0.003, 20);
  add('suisse', 'Suisse', 'fromage', new THREE.BoxGeometry(0.062, 0.003, 0.062).rotateY(0),
    std({ map: sliceTex({ base: '#f1e3a6', rimW: 0, specks: [['rgba(196,170,96,.9)', 9, 7]], seed: 12 }), roughness: 0.45 }), 0.03, 0.003, 20);
  add('provolone', 'Provolone', 'fromage', disc(0.032, 0.003), std({ color: 0xf3e6c2, roughness: 0.45 }), 0.03, 0.003, 22);
  add('mozzarella', 'Mozzarella râpée', 'fromage', cluster(13, 14, 0.026, 0.0016, 0.0026, 0.036, 0.005), std({ color: 0xf6f0dc, roughness: 0.6 }), 0.024, 0.004, 26);

  add('laitue', 'Laitue', 'legume', cluster(14, 16, 0.03, 0.0012, 0.0034, 0.04, 0.008), std({ color: 0x9ccc5a, roughness: 0.7 }), 0.026, 0.005, 30);
  add('tomates', 'Tomates', 'legume', disc(0.028, 0.005), sl({ base: '#d7402c', rim: '#b8291c', rimW: 0.12, seeds: true, seed: 15, rough: 0.35 }), 0.026, 0.005, 20);
  add('concombres', 'Concombres', 'legume', disc(0.02, 0.003), sl({ base: '#dcebb4', rim: '#3d7a2c', rimW: 0.14, specks: [['rgba(190,214,140,.9)', 12, 3]], seed: 16, rough: 0.4 }), 0.019, 0.003, 34);
  add('oignons', 'Oignons rouges', 'legume', ring(0.02, 0.0024), std({ color: 0xc7a0cc, roughness: 0.4 }), 0.02, 0.003, 34);
  add('poivrons', 'Poivrons verts', 'legume', new THREE.TorusGeometry(0.02, 0.0036, 6, 12, Math.PI * 0.95).rotateX(Math.PI / 2), std({ color: 0x3f8a2e, roughness: 0.35 }), 0.02, 0.004, 34);
  add('poivronsr', 'Poivrons rouges', 'legume', new THREE.TorusGeometry(0.02, 0.0036, 6, 12, Math.PI * 0.95).rotateX(Math.PI / 2), std({ color: 0xc8281e, roughness: 0.35 }), 0.02, 0.004, 34);
  add('radis', 'Radis', 'legume', disc(0.015, 0.003), sl({ base: '#f6f1ee', rim: '#d2345a', rimW: 0.16, seed: 22, rough: 0.4 }), 0.015, 0.003, 44);
  add('olives', 'Olives noires', 'legume', ring(0.0075, 0.0036), std({ color: 0x1b1418, roughness: 0.22 }), 0.01, 0.005, 60);
  add('cornichons', 'Cornichons', 'legume', disc(0.014, 0.003), sl({ base: '#9aae4a', rim: '#4f6a1e', rimW: 0.16, specks: [['rgba(210,220,150,.8)', 8, 2]], seed: 17, rough: 0.35 }), 0.014, 0.003, 46);
  add('jalapenos', 'Jalapeños', 'legume', ring(0.011, 0.003), std({ color: 0x4f9a2e, roughness: 0.35 }), 0.012, 0.004, 46);
  add('epinards', 'Épinards', 'legume', new THREE.CircleGeometry(0.03, 12).rotateX(-Math.PI / 2).scale(1, 1, 0.66), std({ color: 0x2f6a2a, roughness: 0.6, side: THREE.DoubleSide }), 0.026, 0.0014, 30);
  add('bananes', 'Piments bananes', 'legume', ring(0.012, 0.003), std({ color: 0xe2d048, roughness: 0.35 }), 0.013, 0.004, 46);
  add('carottes', 'Carottes râpées', 'legume', cluster(18, 14, 0.026, 0.0016, 0.002, 0.036, 0.005), std({ color: 0xee8a1e, roughness: 0.6 }), 0.024, 0.004, 26);
  add('champignons', 'Champignons', 'legume', disc(0.018, 0.003), sl({ base: '#e2d2ba', rim: '#9c8466', rimW: 0.2, seed: 19 }), 0.017, 0.003, 36);
  add('avocat', 'Avocat', 'legume', lumpy(20, 0.02, 0.45), std({ color: 0x9db648, roughness: 0.5 }), 0.02, 0.009, 20);
  add('mais', 'Maïs', 'legume', cluster(21, 12, 0.006, 0.005, 0.006, 0.03, 0.004), std({ color: 0xf2c93a, roughness: 0.4 }), 0.02, 0.005, 26);
  return D;
}

const BIN_SCALE = 1.3; // les morceaux exposés dans les bacs sont grossis pour être reconnus de loin

export const BIN_CAPACITY = 40; // morceaux quand le bac est plein

// Hauteur du tas affiché dans un bac selon ce qu'il reste (0 = bac vide).
export function showBinLevel(bin, stock) {
  if (!bin.mesh) return;
  bin.mesh.count = stock <= 0 ? 0 : Math.max(2, Math.round(bin.item.n * Math.min(1, stock / BIN_CAPACITY)));
}

export function makePiece(def, mat = def.mat) {
  const m = new THREE.Mesh(def.geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Remplit chaque bac d'un tas de morceaux et note quel ingrédient il contient.
export function stockBins(group, bins) {
  const FOOD = defs();
  const tmp = new THREE.Object3D();
  for (const bin of bins) {
    const def = FOOD[BIN_LAYOUT[bin.well][bin.row][bin.col]];
    if (!def) continue;
    bin.item = def;
    const im = new THREE.InstancedMesh(def.geo, def.mat, def.n);
    im.castShadow = im.receiveShadow = true;
    const r = rng(100 + bin.index);
    const sx = Math.max(0.004, bin.w / 2 - def.r * BIN_SCALE - 0.004), sz = Math.max(0.004, bin.d / 2 - def.r * BIN_SCALE - 0.004);
    for (let i = 0; i < def.n; i++) {
      // tas haut : il affleure le bord du bac, bien visible et bien éclairé
      tmp.position.set(bin.x + (r() * 2 - 1) * sx, bin.floorY + 0.04 + (i / def.n) * 0.05, bin.lz + (r() * 2 - 1) * sz);
      tmp.scale.setScalar(BIN_SCALE);
      tmp.rotation.set((r() - 0.5) * 0.7, r() * 6.3, (r() - 0.5) * 0.7);
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
    }
    group.add(im);
    bin.mesh = im;
  }
  return FOOD;
}
