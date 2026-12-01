// Objets qu'on peut prendre en main : pains, bouteilles de sauce, couteau.
import * as THREE from 'three';
import { SAUCES, BREADS } from './data.js';

export const LOAF_LEN = 0.303; // 12 pouces

const loafGeos = new Map();
export function loafGeometry(len = LOAF_LEN) {
  const key = len.toFixed(3);
  if (!loafGeos.has(key)) {
    const g = new THREE.CapsuleGeometry(0.039, len - 0.078, 12, 32);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 0.84, 1.04);
    loafGeos.set(key, g);
  }
  return loafGeos.get(key);
}

export function spawnProps({ scene, physics, T }) {
  const R = physics.R;
  const out = { loaves: [], bottles: [], knife: null };

  // ----- pains : un type par rangée de la plaque, réapprovisionnés quand on en prend un -----
  const crusts = {};
  for (const b of BREADS)
    crusts[b.id] = new THREE.MeshStandardMaterial({
      map: T.crusts[b.id].map, bumpMap: T.crusts[b.id].bump, bumpScale: 1.4, roughness: 0.86,
    });

  out.makeLoaf = (bread, len, pos, quat) => {
    const m = new THREE.Mesh(loafGeometry(len), crusts[bread.id]);
    m.position.copy(pos);
    if (quat) m.quaternion.copy(quat);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    // dessous plat comme un vrai pain : il glisse, il ne roule pas
    const shape = R.ColliderDesc.roundCuboid(len / 2 - 0.0215, 0.013, 0.02, 0.019).setDensity(260).setFriction(0.9).setRestitution(0.02);
    const ent = physics.addBody(m, [shape], {
      label: `Pain ${bread.name.toLowerCase()} (${len > 0.2 ? 12 : 6} po)`, kind: 'pain', bread, len, hh: 0.034, rad: 0.045,
    });
    out.loaves.push(ent);
    return ent;
  };

  const slots = BREADS.map((bread, i) => ({ bread, home: new THREE.Vector3(-3.05, 0.975, -0.88 + i * 0.094), ent: null, wait: 0 }));
  out.crusts = crusts;

  out.slots = slots;
  out.update = (dt) => {
    // les pains viennent maintenant de l'armoire à pain : rien ne réapparaît tout seul
    out.loaves = out.loaves.filter((e) => !e.dead);
  };

  // ----- bouteilles de sauce -----
  const body = new THREE.LatheGeometry(
    [
      [0, -0.105], [0.029, -0.105], [0.032, -0.098], [0.032, 0.03], [0.03, 0.046], [0.02, 0.06], [0.018, 0.064], [0.018, 0.072], [0, 0.072],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    28,
  );
  const cap = new THREE.CylinderGeometry(0.0035, 0.019, 0.034, 20);
  cap.translate(0, 0.089, 0);
  const ring = new THREE.CylinderGeometry(0.0205, 0.0205, 0.012, 20);
  ring.translate(0, 0.068, 0);
  const makeBottle = (s, i) => {
    const g = new THREE.Group();
    const bm = new THREE.Mesh(
      body,
      new THREE.MeshPhysicalMaterial({ color: s.color, roughness: 0.34, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
    );
    const capMat = new THREE.MeshStandardMaterial({ color: s.cap, roughness: 0.45 });
    const cm = new THREE.Mesh(cap, capMat);
    const rm = new THREE.Mesh(ring, capMat);
    for (const m of [bm, cm, rm]) {
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    // les sept sauces de base sur le premier support ; les sauces maison sur le deuxième, en gradin derrière
    if (i < 7) g.position.set(1.06 + i * 0.125, 1.03, -0.78);
    else g.position.set(1.06 + ((i - 7) % 7) * 0.125, 1.09, -0.62);
    scene.add(g);
    const shape = R.ColliderDesc.cylinder(0.105, 0.032).setDensity(520).setFriction(0.8).setRestitution(0.05);
    const ent = physics.addBody(g, [shape], { label: 'Sauce ' + s.name.toLowerCase(), kind: 'sauce', sauce: s, hh: 0.107, rad: 0.036 });
    out.bottles.push(ent);
    return ent;
  };
  SAUCES.forEach(makeBottle);
  out.addBottle = makeBottle; // les sauces maison du patron s'ajoutent au bout de la rangée

  // ----- couteau à pain -----
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.028, 0.0016),
    new THREE.MeshStandardMaterial({ color: 0xe6e8ea, metalness: 1, roughness: 0.18 }),
  );
  blade.position.x = 0.055;
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.026, 0.018),
    new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55 }),
  );
  handle.position.x = -0.1;
  for (const m of [blade, handle]) {
    m.castShadow = m.receiveShadow = true;
    knife.add(m);
  }
  knife.position.set(-2.62, 0.94, -1.4);
  knife.rotation.x = Math.PI / 2;
  scene.add(knife);
  out.knife = physics.addBody(
    knife,
    [R.ColliderDesc.cuboid(0.157, 0.014, 0.009).setDensity(900).setFriction(0.7).setRestitution(0.05)],
    { label: 'Couteau à pain', kind: 'couteau', hh: 0.012, rad: 0.02 },
  );
  knifeRest(scene, physics, out.knife);

  return out;
}

// Porte-couteau : une réglette de bois à la place du couteau. La toucher fait revenir le couteau en main,
// même s'il est tombé hors de portée.
export function knifeRest(scene, physics, ent) {
  const p = ent.home.p, y = p.y - 0.02;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.085), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 }));
  m.position.set(p.x, y + 0.006, p.z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  physics.tag(physics.staticBox(p.x, y + 0.006, p.z, 0.17, 0.006, 0.0425), { type: 'portecouteau', ent });
  p.y += 0.012;
  physics.reset(ent);
}
