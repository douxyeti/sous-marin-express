// Assaisonnements (sel, poivre, origan, parmesan) et accompagnements (biscuits, croustilles, verres).
import * as THREE from 'three';
import { CONDIMENTS, SIDES, BOWLS, COOKIES } from './data.js';
import { COUNTER_TOP } from './world.js';
import { rng } from './textures.js';

const CT = COUNTER_TOP;
const _col = new THREE.Color();

// Biscuit : galette bosselée, bord plus cuit, pépites en relief.
function cookieGeo(seed, dough, edge, chip) {
  const r = rng(seed), R = 0.038;
  const g = new THREE.SphereGeometry(R, 44, 20), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const chips = Array.from({ length: 17 }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * R * 0.8; return [Math.cos(a) * d, Math.sin(a) * d, 0.0028 + r() * 0.0018, Math.floor(r() * 97)]; });
  // `chip` : une couleur, ou plusieurs (bonbons colorés, plus gros et plus bombés)
  const cDough = new THREE.Color(dough), cEdge = new THREE.Color(edge), many = Array.isArray(chip), cChips = (many ? chip : [chip]).map((c) => new THREE.Color(c));
  if (many) for (const c of chips) c[2] *= 1.35;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const wob = 1 + Math.sin(Math.atan2(z, x) * 5 + seed) * 0.035 + (r() - 0.5) * 0.03;
    x *= wob; z *= wob;
    const d = Math.hypot(x, z) / R;
    // dessus bombé et craquelé, dessous plat
    y = y > 0 ? y * 0.26 + Math.sin(x * 260 + seed) * Math.cos(z * 240) * 0.0009 * (1 - d) + 0.004 : Math.max(y * 0.12, -0.0015) + 0.004;
    _col.copy(cDough).lerp(cEdge, Math.min(1, d * d * 1.1)).multiplyScalar(0.92 + r() * 0.14);
    if (y > 0.004) for (const [cx, cz, s, ci] of chips) {
      const k = Math.hypot(x - cx, z - cz);
      if (k < s) { y += (s - k) * (many ? 0.8 : 0.55); _col.copy(cChips[ci % cChips.length]); }
    }
    p.setXYZ(i, x, y, z);
    col[i * 3] = _col.r; col[i * 3 + 1] = _col.g; col[i * 3 + 2] = _col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Sachet de croustilles : coussin gonflé au milieu, pincé et gaufré aux deux soudures.
function bagGeometry() {
  const W = 0.1, H = 0.14, T = 0.042;
  const g = new THREE.BoxGeometry(W, H, T, 14, 18, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (W / 2), v = p.getY(i) / (H / 2), seal = Math.abs(v) > 0.84;
    const puff = seal ? 0.06 : Math.sqrt(Math.max(0, 1 - u * u * 0.92)) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v) / 0.84, 2.6)), 0.6) * 0.94 + 0.06;
    let z = p.getZ(i) * puff;
    if (seal) z += Math.sin(p.getX(i) * 520) * 0.0011;
    else z += Math.sin(u * 5 + v * 7) * 0.0012; // plis du film
    p.setZ(i, z);
    p.setX(i, p.getX(i) * (1 - 0.05 * (1 - Math.abs(v)) * 0));
  }
  g.computeVertexNormals();
  return g;
}

// Impression du sachet : couleur de la saveur, soudures, écusson, croustilles dessinées.
function bagTex(flavor, c1, c2, seed) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 360;
  const g = c.getContext('2d'), r = rng(seed);
  const gd = g.createLinearGradient(0, 0, 256, 360);
  gd.addColorStop(0, c1);
  gd.addColorStop(1, c2);
  g.fillStyle = gd;
  g.fillRect(0, 0, 256, 360);
  // reflets du film brillant
  for (const x of [38, 196]) {
    const sh = g.createLinearGradient(x - 26, 0, x + 26, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.5, 'rgba(255,255,255,.22)');
    sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh;
    g.fillRect(x - 26, 0, 52, 360);
  }
  // soudures gaufrées en haut et en bas
  for (const y of [0, 331]) {
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.fillRect(0, y, 256, 29);
    g.fillStyle = 'rgba(0,0,0,.18)';
    for (let x = 0; x < 256; x += 6) g.fillRect(x, y, 2, 29);
  }
  // écusson de la marque
  g.fillStyle = '#fff8e6';
  g.beginPath();
  g.ellipse(128, 104, 100, 46, -0.08, 0, 6.3);
  g.fill();
  g.strokeStyle = c2;
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = c2;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 30px "Arial Black", Impact, sans-serif';
  g.fillText('CROUSTILLES', 128, 96, 176);
  g.font = 'italic 700 19px Georgia, serif';
  g.fillText('du comptoir', 128, 122);
  g.fillStyle = '#fff';
  g.font = '900 27px "Arial Black", Impact, sans-serif';
  g.fillText(flavor.toUpperCase(), 128, 176, 228);
  // quelques croustilles dorées
  for (let k = 0; k < 6; k++) {
    const x = 50 + (k % 3) * 78 + (r() - 0.5) * 22, y = 232 + Math.floor(k / 3) * 46 + (r() - 0.5) * 12, a = r() * 3;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const cg = g.createRadialGradient(-6, -5, 2, 0, 0, 36);
    cg.addColorStop(0, '#fbe08a');
    cg.addColorStop(0.7, '#e9b23f');
    cg.addColorStop(1, '#b97a1c');
    g.fillStyle = cg;
    g.beginPath();
    g.ellipse(0, 0, 34, 22, 0, 0, 6.3);
    g.fill();
    g.strokeStyle = 'rgba(150,90,20,.5)';
    g.lineWidth = 1.5;
    for (let j = -2; j <= 2; j++) { g.beginPath(); g.ellipse(j * 6, 0, 3, 19, 0, 0, 6.3); g.stroke(); }
    g.restore();
  }
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.font = '700 15px Arial, sans-serif';
  g.fillText('40 g', 216, 318);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Extras {
  constructor(game) {
    this.game = game;
    const { scene, physics, world, props } = game, R = physics.R, M = world.M;
    this.stations = [];
    const mesh = (geo, mat, x, y, z, parent = scene) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });

    // ----- salières : petite rangée DEVANT le rail des sauces, bien visibles et à portée de main -----
    const jar = new THREE.CylinderGeometry(0.024, 0.026, 0.085, 20);
    const cap = new THREE.CylinderGeometry(0.026, 0.026, 0.02, 20).translate(0, 0.052, 0);
    CONDIMENTS.forEach((s, i) => {
      const g = new THREE.Group();
      const glass = new THREE.MeshPhysicalMaterial({ color: s.color, roughness: 0.25, clearcoat: 0.6 });
      for (const m of [new THREE.Mesh(jar, glass), new THREE.Mesh(cap, M.chrome)]) { m.castShadow = m.receiveShadow = true; g.add(m); }
      g.position.set(1.13 + i * 0.2, CT + 0.045, -0.915);
      scene.add(g);
      const shape = R.ColliderDesc.cylinder(0.052, 0.026).setDensity(700).setFriction(0.9).setRestitution(0.05);
      props.bottles.push(physics.addBody(g, [shape], { label: s.name, kind: 'sauce', sauce: s, hh: 0.055, rad: 0.03 }));
    });

    // ----- postes d'accompagnements : un toucher prend une unité -----
    const station = (side, x, z, build, zones) => {
      const g = new THREE.Group();
      g.position.set(x, CT, z);
      scene.add(g);
      const hand = build(g);
      // un poste, ou plusieurs zones (une par sorte) : la zone touchée dit quelle sorte on prend
      if (zones) for (const zn of zones) physics.tag(physics.staticBox(x + zn.x, CT + 0.09, z + zn.z, 0.075, 0.09, 0.07), { type: 'extra', side, flavor: zn.flavor });
      else physics.tag(physics.staticBox(x, CT + 0.09, z, 0.15, 0.09, 0.14), { type: 'extra', side });
      const def = { ...side, isExtra: true, geo: hand.geo, mat: hand.mat, r: 0.03, t: 0.01 };
      this.stations.push({ side, def, pos: new THREE.Vector3(x, CT + 0.24, z) });
      return def;
    };
    this.defs = {};

    // biscuits : quatre sortes, chacune dans son coin du plateau, sur papier parchemin
    const cookieMat = std({ vertexColors: true, roughness: 0.88 });
    this.cookies = COOKIES.map((k, i) => ({ ...k, geo: cookieGeo(7 + i, k.dough, k.edge, k.chip), x: (i % 2 ? 1 : -1) * 0.075, z: (i < 2 ? -1 : 1) * 0.0675 }));
    this.defs.biscuits = station(SIDES[0], 3.02, -1.2, (g) => {
      mesh(new THREE.BoxGeometry(0.3, 0.012, 0.27), M.gunmetal, 0, 0.018, 0, g);
      mesh(new THREE.BoxGeometry(0.285, 0.002, 0.255), std({ color: 0xe9dcc0, roughness: 0.95 }), 0, 0.0255, 0, g);
      const r = rng(7), o = new THREE.Object3D();
      for (const k of this.cookies) {
        const im = new THREE.InstancedMesh(k.geo, cookieMat, 3);
        [[-0.034, -0.02], [0.034, -0.02], [0, 0.03]].forEach(([dx, dz], i) => {
          o.position.set(k.x + dx + (r() - 0.5) * 0.006, 0.0275 + (i === 2 ? 0.008 : 0), k.z + dz + (r() - 0.5) * 0.006);
          o.rotation.set(i === 2 ? 0.12 : 0, r() * 6.28, 0);
          o.scale.setScalar(0.86 + r() * 0.06);
          o.updateMatrix();
          im.setMatrixAt(i, o.matrix);
        });
        im.castShadow = im.receiveShadow = true;
        g.add(im);
      }
      return { geo: this.cookies[0].geo, mat: cookieMat };
    }, this.cookies.map((k) => ({ x: k.x, z: k.z, flavor: k })));

    // croustilles : vrais sachets gonflés, soudés en haut et en bas, imprimés selon la saveur
    const bagGeo = bagGeometry();
    const FLAVORS = [['Nature', '#e2a81c', '#b9780f'], ['BBQ', '#a3261a', '#6a130d'], ['Sel et vinaigre', '#2a66ad', '#173f73'], ['Crème sure', '#2c8452', '#17502f']];
    const bagMats = FLAVORS.map(([name, c1, c2], i) => std({ map: bagTex(name, c1, c2, 40 + i), roughness: 0.32, metalness: 0.15 }));
    this.defs.chips = station(SIDES[1], 3.4, -1.2, (g) => {
      // présentoir en fil : fond, rebord avant bas, dossier
      mesh(new THREE.BoxGeometry(0.3, 0.012, 0.24), M.blackMetal, 0, 0.018, 0, g);
      mesh(new THREE.BoxGeometry(0.3, 0.035, 0.008), M.blackMetal, 0, 0.04, -0.116, g);
      mesh(new THREE.BoxGeometry(0.3, 0.1, 0.008), M.blackMetal, 0, 0.07, 0.116, g);
      const r = rng(11);
      for (let row = 0; row < 2; row++) for (let c = 0; c < 3; c++) {
        const b = mesh(bagGeo, bagMats[(c + row * 3) % bagMats.length], -0.095 + c * 0.095 + (r() - 0.5) * 0.008, 0.1, 0.045 - row * 0.085, g);
        b.rotation.set(0.2 + (r() - 0.5) * 0.08, Math.PI + (r() - 0.5) * 0.12, (r() - 0.5) * 0.06);
      }
      return { geo: bagGeo, mat: bagMats[0] };
    });

    // bols à salade : une pile de bols noirs et une pile de couvercles transparents, au bout droit du comptoir
    const bowlGeoS = new THREE.CylinderGeometry(0.13, 0.112, 0.05, 32, 1, true);
    const bowlMatS = std({ color: 0x1b1c1f, roughness: 0.35, side: THREE.DoubleSide });
    this.defs.bols = station(BOWLS, -2.5, -0.74, (g) => {
      for (let i = 0; i < 6; i++) mesh(bowlGeoS, bowlMatS, 0, 0.028 + i * 0.012, 0, g);
      const lidMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.08, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
      // les couvercles, empilés sur les bols
      for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(0.075, 0.132, 0.03, 32, 1, true), lidMat, 0, 0.13 + i * 0.008, 0, g);
      return { geo: bowlGeoS, mat: bowlMatS };
    });

    // verres : pile de gobelets pour la fontaine à boissons
    const cupGeo = new THREE.CylinderGeometry(0.038, 0.028, 0.11, 20, 1, true);
    const cupMat = std({ color: 0xf2f2f0, roughness: 0.5, side: THREE.DoubleSide });
    this.defs.verres = station(SIDES[2], 2.79, -0.63, (g) => {
      for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) mesh(cupGeo, cupMat, -0.05 + k * 0.1, 0.06 + i * 0.022, 0, g);
      for (let k = 0; k < 2; k++) mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.012, 20, 1, true), std({ color: 0xd2412f, side: THREE.DoubleSide }), -0.05 + k * 0.1, 0.19, 0, g);
      return { geo: cupGeo, mat: cupMat };
    });
  }

  defOf(sideId) {
    return Object.values(this.defs).find((d) => d.id === sideId) || null;
  }
}
