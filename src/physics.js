// Enveloppe autour de Rapier : monde physique, corps dynamiques, lancer de rayon.
import RAPIER from '../vendor/rapier.es.js';
import * as THREE from 'three';

const STEP = 1 / 60;
// (appartenance << 16) | filtre. Décor : tous les groupes (valeur par défaut de Rapier).
const FREE = (0x0004 << 16) | 0xffff; // objet libre : heurte tout
const HELD = (0x0002 << 16) | 0x0001; // objet tenu : heurte seulement le décor (seul à porter le groupe 1)

export class Physics {
  static async create() {
    await RAPIER.init();
    return new Physics();
  }

  constructor() {
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.ents = [];
    this.byHandle = new Map();
    this.acc = 0;
    this.beforeStep = null;
    this.tags = new Map(); // décor cliquable : collider → { type }
  }

  tag(collider, info) {
    this.tags.set(collider.handle, info);
    return collider;
  }

  // Un objet tenu en main ne bouscule plus les autres objets (bouteilles voisines, pains…) :
  // il ne touche que le décor. Relâché, il redevient un objet comme les autres.
  setHeld(ent, held) {
    ent.inHand = held;
    for (const c of ent.colliders || []) c.setCollisionGroups(held ? HELD : FREE);
  }

  remove(ent) {
    const i = this.ents.indexOf(ent);
    if (i < 0) return;
    this.ents.splice(i, 1);
    this.byHandle.delete(ent.body.handle);
    this.world.removeRigidBody(ent.body);
    ent.mesh.removeFromParent();
    ent.dead = true;
  }

  // ----- décor fixe -----
  staticBox(x, y, z, hx, hy, hz, rx = 0) {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9).setRestitution(0.05);
    if (rx) d.setRotation({ x: Math.sin(rx / 2), y: 0, z: 0, w: Math.cos(rx / 2) });
    return this.world.createCollider(d);
  }

  staticCylinder(x, y, z, halfHeight, radius) {
    return this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(x, y, z).setFriction(0.9),
    );
  }

  // ----- objets qu'on peut prendre -----
  // `shapes` : liste de ColliderDesc déjà configurés (voir props.js).
  addBody(mesh, shapes, info = {}) {
    const p = mesh.position, q = mesh.quaternion;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setLinearDamping(0.25)
        .setAngularDamping(1.2)
        .setCcdEnabled(true),
    );
    // groupes de collision : les objets libres portent le groupe 4 ; le décor garde tous les groupes
    const colliders = shapes.map((s) => this.world.createCollider(s.setCollisionGroups(FREE), body));
    const ent = {
      colliders,
      mesh,
      body,
      label: info.label || 'Objet',
      kind: info.kind || 'objet',
      home: { p: p.clone(), q: q.clone() },
      // état avant / après le dernier pas physique, pour lisser l'affichage entre les deux
      p0: p.clone(), p1: p.clone(), q0: q.clone(), q1: q.clone(),
      ...info,
    };
    this.ents.push(ent);
    this.byHandle.set(body.handle, ent);
    return ent;
  }

  reset(ent) {
    const { p, q } = ent.home;
    ent.body.setTranslation({ x: p.x, y: p.y + 0.02, z: p.z }, true);
    ent.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    ent.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    ent.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    ent.p0.set(p.x, p.y + 0.02, p.z);
    ent.p1.copy(ent.p0);
    ent.q0.copy(q);
    ent.q1.copy(q);
  }

  step(dt) {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= STEP && n < 6) {
      if (this.beforeStep) this.beforeStep(STEP);
      this.world.step();
      for (const e of this.ents) {
        const t = e.body.translation(), r = e.body.rotation();
        e.p0.copy(e.p1);
        e.q0.copy(e.q1);
        e.p1.set(t.x, t.y, t.z);
        e.q1.set(r.x, r.y, r.z, r.w);
      }
      this.acc -= STEP;
      n++;
    }
    if (n === 6) this.acc = 0;
    const a = Math.min(1, this.acc / STEP); // où l'on se trouve entre deux pas
    for (const e of this.ents) {
      const t = e.p1;
      // objet tombé hors du monde : retour à sa place
      if (t.y < -3 || Math.abs(t.x) > 12 || Math.abs(t.z) > 12) this.reset(e);
      // couteau, bouteille ou salière resté par terre 3 secondes : il revient tout seul à sa place
      if ((e.kind === 'couteau' || e.kind === 'sauce') && !e.inHand && t.y < 0.3) {
        if ((e.floorT = (e.floorT || 0) + dt) > 3) { e.floorT = 0; this.reset(e); this.onReturn?.(e); }
      } else e.floorT = 0;
      // un saut brusque (téléportation, rangement) ne se lisse pas
      if (e.p0.distanceToSquared(e.p1) > 0.09) {
        e.mesh.position.copy(e.p1);
        e.mesh.quaternion.copy(e.q1);
      } else {
        e.mesh.position.lerpVectors(e.p0, e.p1, a);
        e.mesh.quaternion.slerpQuaternions(e.q0, e.q1, a);
      }
    }
  }

  // Premier obstacle le long du rayon. `ent` est nul si c'est du décor.
  raycast(origin, dir, max, exclude = null) {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRay(ray, max, true, undefined, undefined, undefined, exclude ? exclude.body : undefined);
    if (!hit) return null;
    const toi = hit.timeOfImpact ?? hit.toi;
    const body = hit.collider.parent();
    return {
      toi,
      ent: body ? this.byHandle.get(body.handle) || null : null,
      tag: this.tags.get(hit.collider.handle) || null,
      point: { x: origin.x + dir.x * toi, y: origin.y + dir.y * toi, z: origin.z + dir.z * toi },
    };
  }
}
