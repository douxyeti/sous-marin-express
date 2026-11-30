// Les produits entiers, tels qu'ils sortent de la caisse : chacun a sa vraie forme (pièce de charcuterie,
// pomme de laitue, bocal d'olives…). `makeWhole(def)` rend un groupe posé sur la planche (y = 0) ;
// `group.userData.setLeft(k)` montre ce qu'il en reste, de 1 (entier) à 0 (tout est tranché).
import * as THREE from 'three';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const rng = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const GREEN = 0x3f7a2a;

function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent?.add(m);
  return m;
}

// ----- trois façons de diminuer -----
// Une pièce qui raccourcit sous le couteau : le bout gauche reste, le bout coupé montre la tranche.
function log(r, len, skin, faceMat, sy = 1) {
  const g = new THREE.Group(), inner = new THREE.Group();
  inner.scale.y = sy;
  inner.position.y = r * sy;
  g.add(inner);
  const body = mesh(new THREE.CylinderGeometry(r, r, len, 28, 1, true).rotateZ(Math.PI / 2).translate(len / 2, 0, 0), skin, -len / 2, 0, 0, inner);
  mesh(new THREE.SphereGeometry(r, 24, 14).scale(0.5, 1, 1), skin, -len / 2, 0, 0, inner);
  const face = mesh(new THREE.CircleGeometry(r * 0.995, 28).rotateY(Math.PI / 2), faceMat, len / 2, 0, 0, inner);
  return { g, set: (k) => { body.scale.x = Math.max(0.001, k); face.position.x = -len / 2 + k * len; } };
}
// Un bloc qui raccourcit (fromage, bacon, pièce de bœuf).
function block(geo, mat, w, y, deco) {
  const g = new THREE.Group();
  const m = mesh(geo.translate(w / 2, 0, 0), mat, -w / 2, y, 0, g);
  deco?.(m);
  return { g, set: (k) => { m.scale.x = Math.max(0.001, k); } };
}
// Plusieurs pièces entières : il en part une à la fois.
function many(n, cols, dx, dz, make) {
  const g = new THREE.Group(), items = [], rows = Math.ceil(n / cols), r = rng(n * 131 + cols);
  for (let i = 0; i < n; i++) {
    const m = make(i, r);
    m.position.x += ((i % cols) - (cols - 1) / 2) * dx + (r() - 0.5) * 0.008;
    m.position.z += (Math.floor(i / cols) - (rows - 1) / 2) * dz + (r() - 0.5) * 0.008;
    g.add(m);
    items.push(m);
  }
  return { g, set: (k) => { const keep = Math.ceil(k * n - 1e-6); items.forEach((m, i) => (m.visible = i < keep)); } };
}
// Un bocal de verre : le contenu baisse.
function jar(color, bit, brine, lidColor) {
  const g = new THREE.Group(), R = 0.055, H = 0.13, N = 70, r = rng(77);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  mesh(new THREE.CylinderGeometry(R, R, H, 28, 1, true), glass, 0, H / 2, 0, g);
  mesh(new THREE.CylinderGeometry(R, R, 0.004, 28), std(0xdfe6e8, { transparent: true, opacity: 0.5 }), 0, 0.002, 0, g);
  // le couvercle, posé à côté
  mesh(new THREE.CylinderGeometry(R + 0.003, R + 0.003, 0.014, 28), std(lidColor, { metalness: 0.7, roughness: 0.35 }), 0.02, 0.007, 0.105, g);
  const liquid = mesh(new THREE.CylinderGeometry(R - 0.003, R - 0.003, H * 0.84, 24).translate(0, H * 0.42, 0), new THREE.MeshStandardMaterial({ color: brine, transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false }), 0, 0.004, 0, g);
  const im = new THREE.InstancedMesh(bit, std(color, { roughness: 0.3 }), N), o = new THREE.Object3D();
  const spots = Array.from({ length: N }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * (R - 0.016); return [Math.cos(a) * d, 0.012 + r() * H * 0.74, Math.sin(a) * d]; }).sort((p, q) => p[1] - q[1]);
  spots.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(r() * 3, r() * 3, r() * 3); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  g.add(im);
  return { g, set: (k) => { im.count = Math.ceil(k * N); liquid.scale.y = Math.max(0.02, k); } };
}

// ----- les formes -----
const stem = (h = 0.02, r = 0.005) => new THREE.CylinderGeometry(r * 0.8, r, h, 7).translate(0, h / 2, 0);
function tomato() {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.036, 22, 16).scale(1, 0.84, 1), std(0xc9281c, { roughness: 0.22 }), 0, 0.03, 0, g);
  mesh(new THREE.ConeGeometry(0.014, 0.005, 5), std(GREEN), 0, 0.061, 0, g);
  mesh(stem(0.012, 0.003), std(GREEN), 0, 0.061, 0, g);
  return g;
}
function onion() {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.034, 22, 16).scale(1, 0.92, 1), std(0x7a2f66, { roughness: 0.35 }), 0, 0.031, 0, g);
  mesh(new THREE.ConeGeometry(0.008, 0.018, 8), std(0xb98aa6, { roughness: 0.8 }), 0, 0.068, 0, g);
  mesh(new THREE.CylinderGeometry(0.007, 0.004, 0.004, 8), std(0xd9c9a8, { roughness: 0.9 }), 0, 0.001, 0, g);
  return g;
}
function pepper(color) {
  const geo = new THREE.SphereGeometry(0.042, 28, 18), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / 0.042;
    const k = (1 + 0.11 * Math.cos(a * 3)) * (1 - 0.18 * Math.max(0, -t)); // trois lobes, plus étroit en bas
    p.setXYZ(i, x * k, y * 1.22 - (t > 0.75 ? (t - 0.75) * 0.05 : 0), z * k);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  mesh(geo, std(color, { roughness: 0.2 }), 0, 0.05, 0, g);
  mesh(stem(0.024, 0.007), std(0x2f5a1e), 0, 0.088, 0, g);
  return g;
}
function chili(color, len) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.013, 0.004, len, 12).rotateZ(Math.PI / 2), std(color, { roughness: 0.25 }), 0, 0.013, 0, g);
  mesh(new THREE.SphereGeometry(0.013, 12, 8), std(color, { roughness: 0.25 }), -len / 2, 0.013, 0, g);
  mesh(stem(0.016, 0.004).rotateZ(Math.PI / 2), std(0x2f5a1e), -len / 2 - 0.008, 0.013, 0, g);
  return g;
}
function cucumber() {
  const g = new THREE.Group();
  mesh(new THREE.CapsuleGeometry(0.02, 0.15, 8, 16).rotateX(Math.PI / 2), std(0x2a5f20, { roughness: 0.45 }), 0, 0.02, 0, g);
  return g;
}
function carrot() {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.016, 0.004, 0.17, 12).rotateX(Math.PI / 2), std(0xee7d1a, { roughness: 0.55 }), 0, 0.016, 0, g);
  for (const dx of [-0.008, 0, 0.008]) mesh(new THREE.ConeGeometry(0.006, 0.05, 6).rotateX(-Math.PI / 2), std(GREEN, { roughness: 0.8 }), dx, 0.018 + Math.abs(dx), -0.108, g);
  return g;
}
function mushroom() {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.025, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), std(0xe2d6c2, { roughness: 0.8 }), 0, 0.02, 0, g);
  mesh(new THREE.CircleGeometry(0.0245, 18).rotateX(Math.PI / 2), std(0x8a6a52, { roughness: 0.9 }), 0, 0.02, 0, g);
  mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.022, 10), std(0xf0e8da, { roughness: 0.8 }), 0, 0.011, 0, g);
  return g;
}
function avocado() {
  const geo = new THREE.SphereGeometry(0.034, 22, 16), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), t = (z / 0.034 + 1) / 2, k = 0.72 + 0.28 * (1 - t); // en poire : un bout plus fin
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, z * 1.4);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  mesh(geo, std(0x2c421b, { roughness: 0.85 }), 0, 0.03, 0, g);
  return g;
}
// Canne de maïs en grains : boîte de conserve, étiquette jaune et verte.
function corn() {
  const g = new THREE.Group(), R = 0.037, H = 0.105;
  const tin = std(0xc9ccd0, { metalness: 0.85, roughness: 0.3 });
  mesh(new THREE.CylinderGeometry(R, R, H, 28), tin, 0, H / 2, 0, g);
  for (const y of [0.004, H - 0.004]) mesh(new THREE.TorusGeometry(R, 0.0022, 6, 28).rotateX(Math.PI / 2), tin, 0, y, 0, g);
  mesh(new THREE.CylinderGeometry(R + 0.0006, R + 0.0006, H * 0.8, 28, 1, true), std(0xf2c93a, { roughness: 0.55 }), 0, H / 2, 0, g);
  mesh(new THREE.CylinderGeometry(R + 0.001, R + 0.001, H * 0.2, 28, 1, true), std(0x2f7a3f, { roughness: 0.55 }), 0, H * 0.24, 0, g);
  // les grains dessinés sur l'étiquette
  const r = rng(21);
  for (let i = 0; i < 16; i++) { const an = r() * 6.28, d = mesh(new THREE.SphereGeometry(0.0042, 8, 6).scale(1, 1.2, 0.4), std(0xf8dc62, { roughness: 0.4 }), Math.cos(an) * (R + 0.0012), H * (0.45 + r() * 0.36), Math.sin(an) * (R + 0.0012), g); d.rotation.y = -an + Math.PI / 2; }
  return g;
}
function lettuce() {
  const g = new THREE.Group(), r = rng(14), cols = [0xd9eeb0, 0xa8d46a, 0x7fb347, 0xbfe08a, 0x8cc257];
  mesh(new THREE.SphereGeometry(0.058, 18, 14), std(0xcfe6a0, { roughness: 0.7 }), 0, 0, 0, g);
  for (let i = 0; i < 18; i++) {
    const leaf = mesh(new THREE.SphereGeometry(0.064 + r() * 0.014, 14, 10, r() * 6.28, 1.5 + r(), 0.35, 1.7), std(cols[i % cols.length], { roughness: 0.7, side: THREE.DoubleSide }), 0, 0, 0, g);
    leaf.rotation.set((r() - 0.5) * 0.9, r() * 6.28, (r() - 0.5) * 0.9);
  }
  const wrap = new THREE.Group();
  g.position.set(0.075, 0.066, 0);
  wrap.add(g);
  const pivot = new THREE.Group();
  pivot.position.x = -0.075;
  pivot.add(wrap);
  const out = new THREE.Group();
  out.add(pivot);
  return { g: out, set: (k) => { pivot.scale.x = Math.max(0.001, k); } };
}

// ----- le produit entier de chaque ingrédient -----
export function makeWhole(def) {
  const id = def.id, face = def.mat;
  let w;
  switch (id) {
    case 'jambon': w = log(0.052, 0.22, std(0xc77a86, { roughness: 0.5 }), face, 0.86); break;
    case 'dinde': w = log(0.052, 0.22, std(0xb98a55, { roughness: 0.6 }), face, 0.86); break;
    case 'rosbif': w = log(0.05, 0.22, std(0x45261a, { roughness: 0.7 }), face, 0.8); break;
    case 'salami': w = log(0.034, 0.24, std(0x74201c, { roughness: 0.6 }), face); break;
    case 'pepperoni': w = log(0.024, 0.24, std(0x86260f, { roughness: 0.55 }), face); break;
    case 'provolone': w = log(0.046, 0.2, std(0xe6d49c, { roughness: 0.45 }), face); break;
    case 'poulet':
      w = many(4, 2, 0.11, 0.085, () => { const g = new THREE.Group(); mesh(new THREE.SphereGeometry(0.05, 20, 14).scale(1, 0.36, 0.7), def.mat, 0, 0.018, 0, g); return g; });
      break;
    case 'steak':
      w = block(new THREE.SphereGeometry(1, 24, 14).scale(0.105, 0.02, 0.07), std(0x8a3b34, { roughness: 0.45 }), 0.21, 0.02, (m) => {
        mesh(new THREE.TorusGeometry(1, 0.06, 6, 30, Math.PI).rotateX(Math.PI / 2).scale(0.1, 0.016, 0.066), std(0xf0e2cf, { roughness: 0.6 }), 0.105, 0, 0, m);
      });
      break;
    case 'boulettes': {
      w = many(8, 4, 0.052, 0.06, (i, r) => { const g = new THREE.Group(); const b = mesh(def.geo, def.mat, 0, 0.034, 0, g); b.scale.setScalar(1.55); b.rotation.set(r() * 3, r() * 3, r() * 3); return g; });
      mesh(new THREE.BoxGeometry(0.25, 0.03, 0.16), std(0xb9bcc0, { metalness: 0.8, roughness: 0.4 }), 0, 0.015, 0, w.g);
      mesh(new THREE.BoxGeometry(0.236, 0.004, 0.146), std(0x9a2a17, { roughness: 0.3 }), 0, 0.03, 0, w.g);
      break;
    }
    case 'bacon': {
      w = block(new THREE.BoxGeometry(0.2, 0.012, 0.12), def.mat, 0.2, 0.012);
      mesh(new THREE.BoxGeometry(0.22, 0.005, 0.14), std(0xf4f1ea, { roughness: 0.4 }), 0, 0.0025, 0, w.g);
      break;
    }
    case 'thon': {
      const g = new THREE.Group(), H = 0.06;
      mesh(new THREE.CylinderGeometry(0.07, 0.07, H, 32, 1, true), std(0xc9ccd0, { metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }), 0, H / 2, 0, g);
      mesh(new THREE.CylinderGeometry(0.0705, 0.0705, H * 0.62, 32, 1, true), std(0x1f5fa8, { roughness: 0.5 }), 0, H / 2, 0, g);
      mesh(new THREE.CircleGeometry(0.07, 32).rotateX(-Math.PI / 2), std(0xb9bcc0, { metalness: 0.8, roughness: 0.35 }), 0, 0.001, 0, g);
      const top = mesh(new THREE.CircleGeometry(0.068, 32).rotateX(-Math.PI / 2), std(0xd8c2a6, { roughness: 0.85 }), 0, H - 0.006, 0, g);
      w = { g, set: (k) => { top.position.y = 0.006 + (H - 0.012) * k; } };
      break;
    }
    case 'cheddar': w = block(new THREE.BoxGeometry(0.2, 0.06, 0.085), std(0xf0a322, { roughness: 0.45 }), 0.2, 0.03); break;
    case 'mozzarella': w = block(new THREE.BoxGeometry(0.2, 0.055, 0.09), std(0xf6f0dc, { roughness: 0.5 }), 0.2, 0.0275); break;
    case 'suisse': {
      const r = rng(42), hole = std(0xbfa85a, { roughness: 0.6 });
      w = block(new THREE.BoxGeometry(0.2, 0.065, 0.085), std(0xf1e3a6, { roughness: 0.42 }), 0.2, 0.0325, (m) => {
        // les trous, sur le dessus et sur le côté
        for (let i = 0; i < 9; i++) mesh(new THREE.CircleGeometry(0.005 + r() * 0.006, 12).rotateX(-Math.PI / 2), hole, 0.02 + r() * 0.16, 0.0328, (r() - 0.5) * 0.06, m);
        for (let i = 0; i < 7; i++) mesh(new THREE.CircleGeometry(0.005 + r() * 0.006, 12), hole, 0.02 + r() * 0.16, (r() - 0.5) * 0.04, 0.0428, m);
        for (let i = 0; i < 7; i++) mesh(new THREE.CircleGeometry(0.005 + r() * 0.006, 12).rotateY(Math.PI), hole, 0.02 + r() * 0.16, (r() - 0.5) * 0.04, -0.0428, m);
      });
      break;
    }
    case 'laitue': w = lettuce(); break;
    case 'tomates': w = many(5, 3, 0.082, 0.082, tomato); break;
    case 'oignons': w = many(5, 3, 0.08, 0.08, onion); break;
    case 'concombres': w = many(3, 3, 0.055, 0, cucumber); break;
    case 'poivrons': w = many(3, 2, 0.1, 0.1, () => pepper(0x2c7a22)); break;
    case 'poivronsr': w = many(3, 2, 0.1, 0.1, () => pepper(0xc4201a)); break;
    case 'jalapenos': w = many(8, 2, 0.1, 0.034, () => chili(0x2f7a22, 0.07)); break;
    case 'bananes': w = many(8, 2, 0.115, 0.034, () => chili(0xdcc83e, 0.09)); break;
    case 'carottes': w = many(5, 5, 0.04, 0, carrot); break;
    case 'champignons': w = many(9, 3, 0.062, 0.062, mushroom); break;
    case 'avocat': w = many(4, 2, 0.085, 0.11, avocado); break;
    case 'mais': w = many(4, 2, 0.092, 0.092, corn); break;
    case 'olives': w = jar(0x17110f, new THREE.SphereGeometry(0.0085, 10, 8).scale(1, 1, 1.25), 0x3a2f2a, 0x1c1c1e); break;
    case 'olivesv': w = jar(0x7c8a22, new THREE.SphereGeometry(0.0085, 10, 8).scale(1, 1, 1.25), 0xb9b45a, 0xc9a227); break;
    case 'cornichons': w = jar(0x5f7a22, new THREE.CapsuleGeometry(0.008, 0.03, 4, 8), 0xa9b24a, 0x2f6a2a); break;
    case 'epinards': {
      w = many(14, 7, 0.016, 0.03, (i, r) => { const g = new THREE.Group(); const m = mesh(def.geo, def.mat, 0, 0.01 + (i % 5) * 0.004, 0, g); m.scale.setScalar(2.6); m.rotation.set((r() - 0.5) * 0.5, (r() - 0.5) * 1.6, (r() - 0.5) * 0.4); return g; });
      break;
    }
    default: {
      // ingrédient inconnu : on garde une forme simple, à sa couleur
      w = block(new THREE.BoxGeometry(0.18, 0.06, 0.09), std(def.color ?? 0xcccccc), 0.18, 0.03);
    }
  }
  w.g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  w.g.userData.setLeft = w.set;
  w.set(1);
  return w.g;
}
