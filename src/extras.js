// Assaisonnements (sel, poivre, origan, parmesan) et accompagnements (biscuits, croustilles, verres).
import * as THREE from 'three';
import { CONDIMENTS, SIDES } from './data.js';
import { COUNTER_TOP } from './world.js';
import { rng } from './textures.js';

const CT = COUNTER_TOP;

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
    const station = (side, x, z, build) => {
      const g = new THREE.Group();
      g.position.set(x, CT, z);
      scene.add(g);
      const hand = build(g);
      physics.tag(physics.staticBox(x, CT + 0.09, z, 0.15, 0.09, 0.14), { type: 'extra', side });
      const def = { ...side, isExtra: true, geo: hand.geo, mat: hand.mat, r: 0.03, t: 0.01 };
      this.stations.push({ side, def, pos: new THREE.Vector3(x, CT + 0.24, z) });
      return def;
    };
    this.defs = {};

    // biscuits : plateau de biscuits aux pépites
    const cookieGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.012, 18);
    const cookieMat = std({ color: 0xb9813f, roughness: 0.85 });
    this.defs.biscuits = station(SIDES[0], -3.24, -0.74, (g) => {
      mesh(new THREE.BoxGeometry(0.28, 0.012, 0.26), M.gunmetal, 0, 0.018, 0, g);
      const r = rng(7), im = new THREE.InstancedMesh(cookieGeo, cookieMat, 9), o = new THREE.Object3D();
      for (let i = 0; i < 9; i++) {
        o.position.set(-0.09 + (i % 3) * 0.09, 0.032 + r() * 0.006, -0.08 + Math.floor(i / 3) * 0.08);
        o.rotation.set((r() - 0.5) * 0.2, r() * 6.28, (r() - 0.5) * 0.2);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      }
      im.castShadow = im.receiveShadow = true;
      g.add(im);
      return { geo: cookieGeo, mat: cookieMat };
    });

    // croustilles : panier de sachets colorés
    const bagGeo = new THREE.BoxGeometry(0.1, 0.14, 0.035);
    const bagMat = std({ color: 0xd2412f, roughness: 0.4 });
    this.defs.chips = station(SIDES[1], -2.86, -0.74, (g) => {
      mesh(new THREE.BoxGeometry(0.28, 0.06, 0.24), M.blackMetal, 0, 0.04, 0, g);
      const cols = [0xd2412f, 0x2f6fb5, 0xe8a21c, 0x2e8b57, 0xd2412f, 0xe8a21c];
      cols.forEach((c, i) => {
        const b = mesh(bagGeo, std({ color: c, roughness: 0.4 }), -0.085 + (i % 3) * 0.085, 0.13, -0.045 + Math.floor(i / 3) * 0.09, g);
        b.rotation.x = -0.25;
      });
      return { geo: bagGeo, mat: bagMat };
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
