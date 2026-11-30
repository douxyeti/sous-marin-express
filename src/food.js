// Les ingrédients : forme, matière et texture de chaque morceau, et remplissage des bacs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './textures.js';
import { BIN_LAYOUT } from './data.js';

const S = 256, K = S / 128; // textures de tranche en 256 px

// Texture ronde d'une tranche (les UV du dessus d'un cylindre sont un disque).
function sliceTex(o) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(o.seed || 1), h = S / 2;
  g.fillStyle = o.rim || o.base;
  g.fillRect(0, 0, S, S);
  g.fillStyle = o.base;
  g.beginPath();
  g.arc(h, h, h * (1 - (o.rimW ?? 0.08)), 0, 6.3);
  g.fill();
  const inner = h * (1 - (o.rimW ?? 0.08));
  // marbrures : taches douces, plus claires ou plus foncées que la chair
  for (const [col, count, size] of o.mottle || []) {
    for (let k = 0; k < count; k++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * inner * 0.92, x = h + Math.cos(a) * d, y = h + Math.sin(a) * d, s = size * K * (0.5 + r());
      const gd = g.createRadialGradient(x, y, 0, x, y, s);
      gd.addColorStop(0, col);
      gd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gd;
      g.save();
      g.translate(x, y);
      g.rotate(r() * 3);
      g.scale(1, 0.45 + r() * 0.5);
      g.translate(-x, -y);
      g.fillRect(x - s, y - s, s * 2, s * 2);
      g.restore();
    }
  }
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
      const a = r() * 6.3, d = Math.sqrt(r()) * inner * 0.94;
      g.beginPath();
      g.ellipse(h + Math.cos(a) * d, h + Math.sin(a) * d, size * K * (0.5 + r()), size * K * (0.4 + r() * 0.6), r() * 3, 0, 6.3);
      g.fill();
    }
  }
  if (o.seeds) {
    // tomate : paroi charnue, loges de gelée avec leurs pépins, cœur pâle
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 6.3 + 0.5, x = h + Math.cos(a) * h * 0.43, y = h + Math.sin(a) * h * 0.43;
      g.fillStyle = 'rgba(226,120,60,.9)';
      g.beginPath();
      g.ellipse(x, y, h * 0.3, h * 0.2, a + 1.57, 0, 6.3);
      g.fill();
      g.fillStyle = 'rgba(244,170,90,.55)';
      g.beginPath();
      g.ellipse(x, y, h * 0.2, h * 0.12, a + 1.57, 0, 6.3);
      g.fill();
      g.fillStyle = '#f6e3a4';
      for (let j = 0; j < 7; j++) {
        g.beginPath();
        g.ellipse(x + (r() - 0.5) * h * 0.4 * Math.abs(Math.sin(a)) + (r() - 0.5) * 10, y + (r() - 0.5) * h * 0.4 * Math.abs(Math.cos(a)) + (r() - 0.5) * 10, 4, 2.2, r() * 3, 0, 6.3);
        g.fill();
      }
    }
    g.strokeStyle = 'rgba(240,150,120,.55)';
    g.lineWidth = 5;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 6.3 + 0.5 + 0.785;
      g.beginPath();
      g.moveTo(h, h);
      g.lineTo(h + Math.cos(a) * h * 0.72, h + Math.sin(a) * h * 0.72);
      g.stroke();
    }
  }
  if (o.pips) {
    // concombre, cornichon : couronne de pépins dans une chair plus translucide
    g.fillStyle = o.pipsBg || 'rgba(205,228,160,.7)';
    g.beginPath();
    g.arc(h, h, h * 0.52, 0, 6.3);
    g.fill();
    for (let k = 0; k < o.pips; k++) {
      const a = (k / o.pips) * 6.3 + r() * 0.2, d = h * (0.3 + (k % 2) * 0.12);
      g.fillStyle = 'rgba(244,240,200,.95)';
      g.beginPath();
      g.ellipse(h + Math.cos(a) * d, h + Math.sin(a) * d, 7, 3.4, a, 0, 6.3);
      g.fill();
    }
  }
  if (o.rays) {
    g.strokeStyle = o.rays;
    g.lineWidth = 1.5;
    for (let k = 0; k < 40; k++) {
      const a = r() * 6.3;
      g.beginPath();
      g.moveTo(h + Math.cos(a) * h * 0.1, h + Math.sin(a) * h * 0.1);
      g.lineTo(h + Math.cos(a) * inner, h + Math.sin(a) * inner);
      g.stroke();
    }
  }
  if (o.stripes) {
    for (let x = 0; x < S; x += 2) {
      g.fillStyle = Math.sin(x * 0.175 + Math.sin(x * 0.045) * 2) > (o.stripeT ?? 0.2) ? o.stripes : 'rgba(0,0,0,0)';
      g.fillRect(0, x, S, 2);
    }
  }
  // bord légèrement plus sombre : la tranche prend du relief
  if (o.edge) {
    const gd = g.createRadialGradient(h, h, inner * 0.72, h, h, inner);
    gd.addColorStop(0, 'rgba(0,0,0,0)');
    gd.addColorStop(1, o.edge);
    g.fillStyle = gd;
    g.beginPath();
    g.arc(h, h, inner, 0, 6.3);
    g.fill();
  }
  // grain fin : casse l'aplat de couleur
  const img = g.getImageData(0, 0, S, S), d = img.data, amt = o.grain ?? 9;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  // trous du fromage suisse : vraiment percés (la matière utilise alphaTest)
  if (o.holes) {
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < o.holes; k++) {
      const a = r() * 6.3, dd = Math.sqrt(r()) * h * 0.42;
      g.beginPath();
      g.arc(h + Math.cos(a) * dd, h + Math.sin(a) * dd, (5 + r() * 9) * K * 0.5, 0, 6.3);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Bande de bacon : viande et gras en longues veines irrégulières.
function baconTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d'), r = rng(31);
  g.fillStyle = '#8f2f20';
  g.fillRect(0, 0, 256, 64);
  for (const [col, y0, w] of [['#f1d9b8', 8, 9], ['#b5472c', 22, 6], ['#f3dfc4', 36, 11], ['#a33a25', 50, 5], ['#edd2ae', 58, 6]]) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    for (let x = -4; x <= 260; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.05 + y0) * 3 + (r() - 0.5) * 3);
    g.stroke();
  }
  g.fillStyle = 'rgba(60,20,10,.28)';
  for (let k = 0; k < 90; k++) g.fillRect(r() * 256, r() * 64, 2 + r() * 5, 1.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
const _c = new THREE.Color(), _n = new THREE.Vector3();

// Couleur par sommet : fn(x, y, z, nx, ny, nz) retourne une couleur (nombre ou chaîne).
function tint(geo, fn) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    _c.set(fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)));
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// Tranche souple : un disque dont le bord ondule un peu, comme une vraie tranche posée.
function slice(r, t, seed, wave = t * 0.55, sides = 28) {
  const g = new THREE.CylinderGeometry(r, r, t, sides, 1), p = g.attributes.position, rr = rng(seed);
  const a1 = rr() * 6.3, a2 = rr() * 6.3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / r, a = Math.atan2(z, x);
    p.setY(i, p.getY(i) + (Math.sin(a * 2 + a1) * 0.6 + Math.sin(a * 3 + a2) * 0.4) * wave * d * d);
  }
  g.computeVertexNormals();
  return g;
}

// Rondelle creuse (oignon, piment, olive) : peau à l'extérieur, chair à l'intérieur.
function hoop(ro, ri, h, skin, flesh) {
  const pts = [[ri, -h / 2], [ro, -h / 2], [ro, h / 2], [ri, h / 2], [ri, -h / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 26);
  g.computeVertexNormals();
  return tint(g, (x, y, z) => (Math.hypot(x, z) > ro * 0.97 ? skin : flesh));
}

// Lanière courbée (poivron, avocat) : une bande pliée en arc, peau sur le bord extérieur.
function strip(len, h, w, R, skin, flesh, mid) {
  const g = new THREE.BoxGeometry(len, h, w, 12, 1, 3), p = g.attributes.position;
  const z0 = [];
  for (let i = 0; i < p.count; i++) z0.push(p.getZ(i));
  g.computeVertexNormals();
  tint(g, (x, y, z) => (z > w * 0.3 ? skin : mid && z > -w * 0.1 ? mid : flesh));
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / R, rad = R + z0[i];
    p.setX(i, Math.sin(a) * rad);
    p.setZ(i, rad * Math.cos(a) - R);
  }
  g.center();
  g.computeVertexNormals();
  return g;
}

// Tas de brins ou de petits morceaux (laitue, carottes, fromage râpé, maïs, thon, steak émincé).
function shreds(seed, n, o) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < n; i++) {
    const len = o.len * (0.6 + r() * 0.7), wid = o.wid * (0.7 + r() * 0.6);
    const b = o.plane ? new THREE.PlaneGeometry(len, wid, 7, 1).rotateX(-Math.PI / 2) : new THREE.BoxGeometry(len, o.thick, wid, 5, 1, 1);
    const p = b.attributes.position, ph = r() * 6.3, curl = (r() - 0.5) * (o.curl ?? 0);
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      p.setY(k, p.getY(k) + Math.sin((x / len) * (o.waves ?? 5) + ph) * (o.wave ?? 0));
      p.setZ(k, p.getZ(k) + x * x * curl);
    }
    const col = o.colors[Math.floor(r() * o.colors.length)], dark = o.plane ? 0.82 : 1;
    b.computeVertexNormals();
    tint(b, (x) => _c.set(col).multiplyScalar(Math.abs(x) > len * 0.42 ? dark : 1).getHex());
    b.rotateZ((r() - 0.5) * 0.5).rotateY(r() * 6.3);
    b.translate((r() - 0.5) * o.spread, r() * o.lift, (r() - 0.5) * o.spread);
    parts.push(b);
  }
  return mergeGeometries(parts);
}

function lumpy(seed, radius, flat, stretch = 1) {
  const g = new THREE.SphereGeometry(radius, 12, 9), p = g.attributes.position, r = rng(seed);
  for (let i = 0; i < p.count; i++) {
    const k = 0.84 + r() * 0.32;
    p.setXYZ(i, p.getX(i) * k * stretch, p.getY(i) * k * flat, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

// Feuille d'épinard : ovale pointu, un peu creusé, nervure centrale plus claire.
function leaf() {
  const L = 0.062, W = 0.04, g = new THREE.PlaneGeometry(L, W, 10, 6).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / L + 0.5, z = p.getZ(i), prof = Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.07)), 0.7);
    p.setZ(i, z * prof);
    p.setY(i, (z * prof) ** 2 * 9 + Math.sin(u * 7) * 0.0012);
  }
  g.computeVertexNormals();
  return tint(g, (x, y, z) => (Math.abs(z) < 0.0025 ? '#6fae4c' : Math.abs(z) > 0.013 ? '#27591f' : '#2f6d27'));
}

// Tranche de champignon : le profil chapeau + pied, découpé dans l'épaisseur.
function mushroom(t) {
  const s = new THREE.Shape();
  s.moveTo(-0.006, -0.018);
  s.lineTo(0.006, -0.018);
  s.lineTo(0.005, -0.002);
  s.bezierCurveTo(0.012, -0.004, 0.02, -0.002, 0.02, 0.004);
  s.bezierCurveTo(0.02, 0.016, 0.01, 0.02, 0, 0.02);
  s.bezierCurveTo(-0.01, 0.02, -0.02, 0.016, -0.02, 0.004);
  s.bezierCurveTo(-0.02, -0.002, -0.012, -0.004, -0.005, -0.002);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
  g.translate(0, -t / 2, 0);
  g.computeVertexNormals();
  // faces : chair crème, lamelles brunes sous le chapeau ; tranche : peau beige
  return tint(g, (x, y, z, nx, ny) => (Math.abs(ny) < 0.5 ? '#b89f80' : z > -0.001 && z < 0.006 && Math.abs(x) > 0.005 ? '#8a6c50' : '#efe4d0'));
}

function bacon() {
  const g = new THREE.PlaneGeometry(0.1, 0.022, 28, 3).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, Math.sin(x * 105) * 0.003 + Math.sin(x * 37 + z * 160) * 0.0009);
    p.setZ(i, z + Math.sin(x * 60) * 0.0012);
  }
  g.computeVertexNormals();
  return g;
}

// r = rayon d'appui sur le pain, t = épaisseur ajoutée, n = morceaux montrés dans le bac.
// fan : tranches rangées en éventail dans le bac (sinon, en tas). whole : couleur de l'ingrédient entier, avant découpe.
function defs() {
  const D = {};
  const add = (id, name, cat, geo, mat, r, t, n = 26, o = {}) => (D[id] = { id, name, cat, geo, mat, r, t, n, ...o, whole: std({ color: o.color ?? 0x999999, roughness: 0.6 }) });
  const sl = (o) => std({ map: sliceTex(o), roughness: o.rough ?? 0.55 });
  const vc = (o = {}) => std({ vertexColors: true, ...o });

  add('jambon', 'Jambon', 'viande', slice(0.034, 0.0024, 2), sl({ base: '#e8a3a6', rim: '#d58a90', rimW: 0.05, mottle: [['rgba(248,214,210,.6)', 22, 13], ['rgba(196,104,116,.3)', 16, 15]], edge: 'rgba(150,70,84,.3)', seed: 2 }), 0.03, 0.0024, 26, { fan: true, color: 0xe39aa0 });
  add('dinde', 'Dinde', 'viande', slice(0.034, 0.0024, 3), sl({ base: '#ecdcc6', rim: '#b98a55', rimW: 0.045, mottle: [['rgba(252,244,232,.7)', 20, 14], ['rgba(206,178,140,.35)', 14, 14]], edge: 'rgba(170,120,70,.35)', seed: 3 }), 0.03, 0.0024, 26, { fan: true, color: 0xe8d6bc });
  add('salami', 'Salami', 'viande', slice(0.026, 0.0022, 4), sl({ base: '#a3302c', rim: '#6f1c1a', rimW: 0.06, specks: [['#f3dfd8', 120, 2.4], ['#6a1917', 70, 2.6]], edge: 'rgba(60,10,10,.35)', seed: 4, rough: 0.45 }), 0.023, 0.0022, 34, { fan: true, color: 0x9a2d29 });
  add('pepperoni', 'Pepperoni', 'viande', slice(0.018, 0.0022, 5), sl({ base: '#b8401d', rim: '#7d2410', rimW: 0.08, specks: [['#e9a777', 46, 2.4], ['#7a2410', 40, 2.2]], edge: 'rgba(70,16,6,.4)', seed: 5, rough: 0.4 }), 0.016, 0.0022, 46, { fan: true, color: 0xb03c1c });
  add('rosbif', 'Rosbif', 'viande', slice(0.034, 0.0024, 6), sl({ base: '#8c4842', rim: '#3d1f17', rimW: 0.07, center: 'rgba(206,112,112,.8)', mottle: [['rgba(120,58,50,.45)', 18, 13], ['rgba(226,150,146,.3)', 10, 10]], edge: 'rgba(50,24,16,.5)', seed: 6 }), 0.03, 0.0024, 26, { fan: true, color: 0x7a3c34 });
  add('poulet', 'Poulet grillé', 'viande', new THREE.CapsuleGeometry(0.0085, 0.036, 5, 12).rotateZ(Math.PI / 2).scale(1, 0.5, 1.35),
    sl({ base: '#e8c892', stripes: 'rgba(84,48,18,.7)', stripeT: 0.8, mottle: [['rgba(250,232,196,.6)', 30, 12], ['rgba(190,140,80,.35)', 20, 10]], rimW: 0, seed: 7, rough: 0.7 }), 0.02, 0.008, 34, { color: 0xe2c08a });
  add('steak', 'Steak émincé', 'viande', shreds(8, 5, { len: 0.03, wid: 0.009, thick: 0.003, spread: 0.02, lift: 0.005, wave: 0.0012, colors: ['#6a3d2c', '#7b4a34', '#55301f', '#86543c'] }), vc({ roughness: 0.7 }), 0.016, 0.008, 30, { color: 0x6a3d2c });
  add('boulettes', 'Boulettes marinara', 'viande', tint(lumpy(9, 0.0165, 0.95), (x, y, z) => (Math.sin(x * 900) * Math.cos(z * 800) + y * 90 > 0.25 ? '#6b3a22' : '#9a2a17')), vc({ roughness: 0.3 }), 0.017, 0.022, 22, { color: 0x8a2f1c });
  add('bacon', 'Bacon', 'viande', bacon(), std({ map: baconTex(), roughness: 0.45, side: THREE.DoubleSide }), 0.024, 0.004, 22, { fan: true, flat: true, color: 0x9a3a26 });
  add('thon', 'Thon', 'viande', shreds(11, 9, { len: 0.012, wid: 0.009, thick: 0.005, spread: 0.026, lift: 0.008, colors: ['#dcc6aa', '#c9ae90', '#e8d8c0', '#d2b79a'] }), vc({ roughness: 0.85 }), 0.02, 0.012, 22, { color: 0xd8c2a6 });

  // fromages : tranches triangulaires pour le cheddar et le suisse, rondes pour le provolone
  const tri = (seed) => slice(0.041, 0.003, seed, 0.0008, 3);
  add('cheddar', 'Cheddar', 'fromage', tri(41), sl({ base: '#f2a326', mottle: [['rgba(250,190,80,.5)', 16, 16], ['rgba(214,128,20,.25)', 12, 14]], rimW: 0, seed: 11, rough: 0.42, grain: 6 }), 0.03, 0.003, 20, { fan: true, flat: true, color: 0xf0a322 });
  add('suisse', 'Suisse', 'fromage', tri(42), std({ map: sliceTex({ base: '#f3e6ae', mottle: [['rgba(252,244,206,.6)', 14, 16]], rimW: 0, holes: 9, seed: 12, grain: 6 }), roughness: 0.42, alphaTest: 0.5 }), 0.03, 0.003, 20, { fan: true, flat: true, color: 0xf1e3a6 });
  add('provolone', 'Provolone', 'fromage', slice(0.032, 0.003, 43), sl({ base: '#f5ead0', rim: '#e2cb95', rimW: 0.05, mottle: [['rgba(255,250,236,.6)', 14, 16]], seed: 13, rough: 0.42, grain: 6 }), 0.03, 0.003, 22, { fan: true, color: 0xf3e6c2 });
  add('mozzarella', 'Mozzarella râpée', 'fromage', shreds(13, 16, { len: 0.03, wid: 0.0026, thick: 0.0016, spread: 0.034, lift: 0.005, wave: 0.0012, curl: 3, colors: ['#f7f1de', '#efe6c6', '#fbf7ea'] }), vc(), 0.024, 0.004, 30, { color: 0xf6f0dc });

  add('laitue', 'Laitue', 'legume', shreds(14, 18, { plane: true, len: 0.04, wid: 0.006, spread: 0.038, lift: 0.009, wave: 0.0022, waves: 9, curl: 4, colors: ['#d9eeb0', '#a8d46a', '#7fb347', '#eaf5cf', '#bfe08a'] }), vc({ roughness: 0.65, side: THREE.DoubleSide }), 0.026, 0.005, 34, { color: 0x9ccc5a });
  add('tomates', 'Tomates', 'legume', slice(0.028, 0.005, 15, 0.0006), sl({ base: '#d8402c', rim: '#b3261a', rimW: 0.1, seeds: true, edge: 'rgba(150,20,12,.35)', seed: 15, rough: 0.3, grain: 6 }), 0.026, 0.005, 20, { fan: true, color: 0xc93a28 });
  add('concombres', 'Concombres', 'legume', slice(0.02, 0.003, 16, 0.0005), sl({ base: '#e4f0c4', rim: '#2f6b24', rimW: 0.09, pips: 12, seed: 16, rough: 0.35, grain: 5 }), 0.019, 0.003, 34, { fan: true, color: 0x3d7a2c });
  add('oignons', 'Oignons rouges', 'legume', hoop(0.021, 0.0172, 0.004, '#8d3f7c', '#f3e6f0'), vc({ roughness: 0.38 }), 0.02, 0.003, 36, { color: 0x7d3a70 });
  add('poivrons', 'Poivrons verts', 'legume', strip(0.046, 0.0045, 0.007, 0.026, '#2c7a22', '#86c452'), vc({ roughness: 0.3 }), 0.02, 0.004, 34, { color: 0x3f8a2e });
  add('poivronsr', 'Poivrons rouges', 'legume', strip(0.046, 0.0045, 0.007, 0.026, '#bd1f18', '#ea6a52'), vc({ roughness: 0.3 }), 0.02, 0.004, 34, { color: 0xc8281e });
  add('radis', 'Radis', 'legume', slice(0.015, 0.003, 22, 0.0004), sl({ base: '#f8f4f1', rim: '#d2345a', rimW: 0.13, rays: 'rgba(210,200,200,.5)', seed: 22, rough: 0.38, grain: 5 }), 0.015, 0.003, 44, { fan: true, color: 0xd2345a });
  add('olives', 'Olives noires', 'legume', hoop(0.0085, 0.0036, 0.005, '#17110f', '#3d2b2c'), vc({ roughness: 0.22 }), 0.01, 0.005, 60, { color: 0x1b1418 });
  add('cornichons', 'Cornichons', 'legume', slice(0.014, 0.003, 17, 0.0004), sl({ base: '#aebd58', rim: '#4f6a1e', rimW: 0.13, pips: 8, pipsBg: 'rgba(150,170,70,.6)', seed: 17, rough: 0.32, grain: 6 }), 0.014, 0.003, 46, { fan: true, color: 0x6f8a2a });
  add('jalapenos', 'Jalapeños', 'legume', hoop(0.011, 0.0066, 0.004, '#2c7520', '#a4d474'), vc({ roughness: 0.32 }), 0.012, 0.004, 46, { color: 0x4f9a2e });
  add('epinards', 'Épinards', 'legume', leaf(), vc({ roughness: 0.55, side: THREE.DoubleSide }), 0.026, 0.0014, 30, { color: 0x2f6a2a });
  add('bananes', 'Piments bananes', 'legume', hoop(0.012, 0.0076, 0.004, '#d6bf34', '#f3eaa6'), vc({ roughness: 0.32 }), 0.013, 0.004, 46, { color: 0xe2d048 });
  add('carottes', 'Carottes râpées', 'legume', shreds(18, 16, { len: 0.03, wid: 0.002, thick: 0.0016, spread: 0.034, lift: 0.005, wave: 0.001, curl: 3, colors: ['#f08a1c', '#e2761a', '#f6a23a'] }), vc(), 0.024, 0.004, 30, { color: 0xee8a1e });
  add('champignons', 'Champignons', 'legume', mushroom(0.003), vc({ roughness: 0.6 }), 0.017, 0.003, 36, { fan: true, flat: true, fr: 0.02, color: 0xd8c8ae });
  add('avocat', 'Avocat', 'legume', strip(0.05, 0.008, 0.015, 0.04, '#5f8a2c', '#f0e58c', '#b9cf58'), vc({ roughness: 0.45 }), 0.02, 0.009, 22, { color: 0x4a6a24 });
  add('mais', 'Maïs', 'legume', shreds(21, 12, { len: 0.0062, wid: 0.0052, thick: 0.0044, spread: 0.028, lift: 0.004, colors: ['#f4cf3e', '#eebb2a', '#f8dc62'] }), vc({ roughness: 0.35 }), 0.02, 0.005, 30, { color: 0xf2c93a });
  return D;
}

const BIN_SCALE = 1.3; // les morceaux exposés dans les bacs sont grossis pour être reconnus de loin
const FAN_TILT = 0.5; // inclinaison des tranches rangées en éventail (radians)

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

// Remplit chaque bac et note quel ingrédient il contient.
// Tranches : rangées en éventail, comme dans un vrai comptoir. Le reste : en tas.
export function stockBins(group, bins) {
  const FOOD = defs();
  const tmp = new THREE.Object3D(), shade = new THREE.Color();
  for (const bin of bins) {
    const def = FOOD[BIN_LAYOUT[bin.well][bin.row][bin.col]];
    if (!def) continue;
    bin.item = def;
    const r = rng(100 + bin.index);
    const rr = (def.fr || def.r) * BIN_SCALE;
    let place;
    if (def.fan) {
      const reach = rr * Math.cos(FAN_TILT);
      const cols = Math.max(1, Math.min(4, Math.round(bin.w / (rr * 1.75))));
      const z0 = bin.lz - bin.d / 2 + 0.008 + reach, z1 = bin.lz + bin.d / 2 - 0.008 - reach;
      const rows = Math.max(4, Math.min(13, Math.round((z1 - z0) / 0.011) + 1));
      const xs = Math.max(0, bin.w / 2 - rr - 0.006);
      def.n = cols * rows;
      place = (i) => {
        const col = i % cols, k = Math.floor(i / cols);
        tmp.position.set(
          bin.x + (cols === 1 ? 0 : -xs + (2 * xs * col) / (cols - 1)) + (r() - 0.5) * 0.006,
          bin.floorY + 0.047 + rr * Math.sin(FAN_TILT) + (r() - 0.5) * 0.003,
          z0 + ((z1 - z0) * k) / (rows - 1) + (r() - 0.5) * 0.003);
        // penchées vers l'employé : la première tranche est entière, les suivantes dépassent derrière
        tmp.rotation.set(-FAN_TILT + (r() - 0.5) * 0.12, def.flat ? (r() - 0.5) * 0.3 : r() * 6.3, (r() - 0.5) * 0.1);
      };
    } else {
      const sx = Math.max(0.004, bin.w / 2 - def.r * BIN_SCALE - 0.004), sz = Math.max(0.004, bin.d / 2 - def.r * BIN_SCALE - 0.004);
      place = (i) => {
        // tas haut : il affleure le bord du bac, bien visible et bien éclairé
        tmp.position.set(bin.x + (r() * 2 - 1) * sx, bin.floorY + 0.04 + (i / def.n) * 0.05, bin.lz + (r() * 2 - 1) * sz);
        tmp.rotation.set((r() - 0.5) * 0.7, r() * 6.3, (r() - 0.5) * 0.7);
      };
    }
    const im = new THREE.InstancedMesh(def.geo, def.mat, def.n);
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    for (let i = 0; i < def.n; i++) {
      place(i);
      tmp.scale.setScalar(BIN_SCALE);
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
      // chaque morceau a sa nuance : aucun n'est exactement de la même couleur que son voisin
      im.setColorAt(i, shade.setScalar(0.84 + r() * 0.16));
    }
    im.instanceColor.needsUpdate = true;
    group.add(im);
    bin.mesh = im;
  }
  return FOOD;
}
