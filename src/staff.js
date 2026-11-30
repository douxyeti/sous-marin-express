// Les employés : on les embauche sur la tablette, on leur donne un poste, on paie leur salaire le soir.
//  - « sousmarins » : prend un client du comptoir et fabrique son sous-marin, geste par geste, avec le vrai stock ;
//  - « caisse »     : remet les accompagnements et encaisse ;
//  - « preparation »: range la livraison (coupe, cuit, remplit les bacs).
import * as THREE from 'three';
import { Sandwich } from './sandwich.js';
import { COUNTER_TOP } from './world.js';
import { LOAF_LEN } from './props.js';
import { BREADS, BOL } from './data.js';
import { BOWL_R } from './sandwich.js';

export const CANDIDATES = [
  { id: 'lea', name: 'Léa', sexe: 'f', speed: 1.3, wage: 55, care: 0.98, about: 'Rapide et précise' },
  { id: 'marc', name: 'Marc', sexe: 'm', speed: 1.0, wage: 40, care: 0.93, about: 'Régulier' },
  { id: 'sam', name: 'Sam', sexe: 'm', speed: 0.75, wage: 28, care: 0.85, about: 'Débutant : lent, oublie parfois un morceau' },
];
export const POSTS = [
  ['sousmarins', 'Sous-marins'],
  ['caisse', 'Caisse'],
  ['preparation', 'Préparation'],
  ['repos', 'En pause'],
];
const POST_NAME = Object.fromEntries(POSTS);
const SLOT_X = [-2.2, -0.7, 0.8];
// où se tient l'employé selon son poste (côté cuisine)
const SPOT = { caisse: [2.75, -2.05, 0], preparation: [-1.55, -2.6, Math.PI], repos: [3.9, -2.4, -Math.PI / 2] };

export class Staff {
  constructor(game) {
    this.game = game;
    this.team = []; // { def, post, fig, group, job, timer }
    for (const s of game.service.savedStaff || []) {
      const def = CANDIDATES.find((c) => c.id === s.id);
      if (def) this.add(def, s.post);
    }
  }

  // ----- gestion -----
  has(id) {
    return this.team.some((e) => e.def.id === id);
  }
  add(def, post = 'sousmarins') {
    const fig = this.game.people ? this.game.people.make(def.sexe) : null;
    const group = fig ? fig.group : new THREE.Group();
    this.game.scene.add(group);
    const e = { def, post, fig, group, job: null, timer: 0, wait: 0 };
    this.team.push(e);
    this.place(e, true);
    return e;
  }
  hire(id) {
    const def = CANDIDATES.find((c) => c.id === id);
    if (!def || this.has(id)) return;
    this.add(def);
    this.game.msg(`${def.name} est embauché·e : ${def.wage} $ par jour.`);
    this.game.service.save();
  }
  fire(id) {
    const e = this.team.find((x) => x.def.id === id);
    if (!e) return;
    this.drop(e);
    e.group.removeFromParent();
    e.fig?.dispose();
    this.team.splice(this.team.indexOf(e), 1);
    this.game.msg(`${e.def.name} ne travaille plus ici.`);
    this.game.service.save();
  }
  setPost(id, post) {
    const e = this.team.find((x) => x.def.id === id);
    if (!e || e.post === post) return;
    this.drop(e);
    e.post = post;
    this.place(e, true);
    this.game.service.save();
  }
  list() {
    return this.team.map((e) => ({ id: e.def.id, post: e.post }));
  }
  wages() {
    return this.team.reduce((n, e) => n + e.def.wage, 0);
  }
  // Fin de journée : chaque salaire est payé et inscrit au journal.
  payDay() {
    for (const e of this.team) this.game.service.book('salaire', `Salaire de ${e.def.name}`, -e.def.wage);
    return this.wages();
  }

  // Abandonne la tâche en cours : le client redevient libre, le sous-marin commencé reste sur la planche.
  drop(e) {
    if (e.job?.customer) e.job.customer.worker = null;
    e.job = null;
  }

  place(e, snap) {
    let x, z, ry;
    if (e.post === 'sousmarins') {
      const c = e.job?.customer;
      x = c && c.slot != null ? SLOT_X[c.slot] : SLOT_X[this.team.filter((t) => t.post === 'sousmarins').indexOf(e) % 3];
      z = -2.02;
      ry = 0;
    } else [x, z, ry] = SPOT[e.post] || SPOT.repos;
    e.goal = { x, z, ry };
    if (snap) { e.group.position.set(x, 0, z); e.group.rotation.y = ry; }
  }

  // ----- sous-marins : la liste des gestes pour une commande -----
  plan(e, c) {
    const o = c.order, k = e.def.speed, steps = [];
    steps.push({ t: 2.5 / k, what: 'pain' });
    const veg = (id) => this.game.FOOD[id].cat === 'legume';
    const pieces = (list) => { for (const [id, n] of list) for (let i = 0; i < n; i++) steps.push({ t: 0.7 / k, what: 'piece', id, i, n }); };
    // comme le joueur : viande et fromage, four, puis légumes
    pieces(Object.entries(o.needs).filter(([id]) => !veg(id)));
    if (o.toasted) steps.push({ t: 10, what: 'four' });
    pieces(Object.entries(o.needs).filter(([id]) => veg(id)));
    for (const s of o.sauces) steps.push({ t: 2.2 / k, what: 'sauce', sauce: s });
    steps.push({ t: 1.2 / k, what: 'fermer' }, { t: 2 / k, what: 'emballer' }, { t: 1, what: 'servir' });
    return steps;
  }

  doStep(e, step) {
    const g = this.game, job = e.job, c = job.customer, o = c.order;
    if (step.what === 'pain' && o.salad) {
      // salade : un bol de la pile
      if (g.inv.get('x_bols') <= 0) return false; // plus de bols : il attend
      g.inv.add('x_bols', -1);
      const s = new Sandwich(g, { bread: BOL, len: BOWL_R * 2, pos: new THREE.Vector3(SLOT_X[c.slot], COUNTER_TOP + 0.02, -1.5), bowl: true });
      s.ent.home.q.identity();
      g.sandwiches.push(s);
      s.owner = c;
      c.sandwich = s;
      job.sandwich = s;
      g.sound.play('depose');
    } else if (step.what === 'pain') {
      // le bon pain s'il en reste, sinon n'importe lequel (le client le remarquera)
      const pick = [o.bread, ...BREADS].find((b) => g.inv.get('pain_' + b.id) > 0);
      if (!pick) return false; // plus aucun pain : il attend
      g.inv.add('pain_' + pick.id, -1);
      const s = new Sandwich(g, { bread: pick, len: o.size === 12 ? LOAF_LEN : LOAF_LEN / 2, pos: new THREE.Vector3(SLOT_X[c.slot], COUNTER_TOP + 0.03, -1.5), yaw: 0 });
      s.ent.home.q.identity();
      g.sandwiches.push(s);
      s.owner = c;
      c.sandwich = s;
      job.sandwich = s;
      g.sound.play('coupe');
    } else if (step.what === 'piece') {
      const s = job.sandwich;
      if (g.inv.get(step.id) <= 0) return true; // rupture : il passe au suivant
      if (Math.random() > e.def.care) return true; // oubli d'un débutant
      g.inv.add(step.id, -1);
      s.place(g.FOOD[step.id], { x: -s.L + 0.02 + ((2 * s.L - 0.04) * (step.i + 0.5)) / step.n, z: (Math.random() - 0.5) * (s.bowl ? s.L * 1.3 : 0.03) });
    } else if (step.what === 'four') job.sandwich.setToast(0.95 + Math.random() * 0.12);
    else if (step.what === 'sauce') {
      const s = job.sandwich, n = o.sauceMin + 4;
      for (let i = 0; i < n; i++) s.squirt(step.sauce, { x: -s.L + 0.02 + ((2 * s.L - 0.04) * i) / n, z: (Math.random() - 0.5) * (s.bowl ? s.L : 0.03) });
    } else if (step.what === 'fermer') { if (job.sandwich.bowl) job.sandwich.wrap(); else if (job.sandwich.open) job.sandwich.toggleLid(); }
    else if (step.what === 'emballer') job.sandwich.wrap();
    else if (step.what === 'servir') {
      // il attend que le client soit rendu à la caisse
      if (c.readyAt == null || g.service.clock - c.readyAt < 2.5) return false;
      if (g.service.canServe(c)) g.service.serve(c, job.sandwich);
      c.worker = null;
      e.job = null;
    }
    return true;
  }

  workSubs(e, dt) {
    const svc = this.game.service;
    if (!e.job) {
      // un client du comptoir sans sous-marin, que personne n'a pris, et qui n'est pas celui du joueur
      // d'abord un client qui n'est pas celui du joueur ; celui du joueur seulement s'il attend depuis 15 secondes
      const free = svc.atCounter().filter((x) => x.state === 'commande' && !x.sandwich && !x.worker);
      const c = free.find((x) => x !== svc.active) || free.find((x) => svc.clock - (x.orderedAt ?? svc.clock) > 15);
      if (!c) return;
      c.worker = e;
      e.job = { customer: c, steps: this.plan(e, c), i: 0, sandwich: null };
      e.timer = e.job.steps[0].t;
      this.place(e);
      return;
    }
    const job = e.job, c = job.customer;
    // client parti, ou sous-marin jeté par le joueur : on abandonne
    if (!svc.line.includes(c) || (job.sandwich && job.sandwich.ent.dead)) { this.drop(e); return; }
    e.timer -= dt;
    if (e.timer > 0) return;
    const step = job.steps[job.i];
    if (!this.doStep(e, step)) { e.timer = 1; return; }
    if (!e.job) return;
    job.i++;
    e.timer = job.steps[job.i]?.t ?? 0;
  }

  workCash(e, dt) {
    e.timer -= dt;
    if (e.timer > 0) return;
    e.timer = 0.5;
    const g = this.game, svc = g.service;
    const c = svc.line.filter((x) => x.state === 'paie').sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0))[0];
    if (!c) return;
    // le temps de remettre les accompagnements et de taper la vente
    c.cashWait = (c.cashWait || 0) + 0.5;
    if (c.cashWait < 5 / e.def.speed) return;
    for (const sd of c.order.sides) {
      if (c.given[sd.key] || g.inv.get(sd.id) <= 0) continue;
      g.inv.add(sd.id, -1);
      c.given[sd.key] = 1;
    }
    svc.checkout();
  }

  workPrep(e, dt) {
    const g = this.game;
    if (!e.job) {
      const crate = g.delivery.alive().find((x) => x !== g.hands.held && !x.taken);
      if (!crate) return;
      crate.taken = true;
      e.job = { crate };
      e.timer = (crate.food.isBread ? 24 : crate.food.isExtra ? 6 : 14) / e.def.speed;
      return;
    }
    if (e.job.crate.dead) { e.job = null; return; }
    if (e.job.crate === g.hands.held) { e.job.crate.taken = false; e.job = null; return; } // le joueur l'a prise
    e.timer -= dt;
    if (e.timer > 0) return;
    g.delivery.empty(e.job.crate); // coupé, cuit ou rangé : le stock monte
    e.job = null;
  }

  update(dt) {
    for (const e of this.team) {
      if (e.post === 'sousmarins') this.workSubs(e, dt);
      else if (e.post === 'caisse') this.workCash(e, dt);
      else if (e.post === 'preparation') this.workPrep(e, dt);
      // déplacement vers son poste
      const p = e.group.position, gl = e.goal, dx = gl.x - p.x, dz = gl.z - p.z, d = Math.hypot(dx, dz);
      const moving = d > 0.03;
      if (moving) {
        const st = Math.min(d, 1.3 * dt);
        p.x += (dx / d) * st;
        p.z += (dz / d) * st;
        e.group.rotation.y = Math.atan2(dx, dz);
      } else e.group.rotation.y = gl.ry;
      e.fig?.update(dt, moving, 1.3);
      e.fig?.setMood(0.2);
    }
  }

  // Ce que fait chacun, pour la tablette et les pastilles.
  status(e) {
    if (e.post === 'repos') return 'en pause';
    if (e.post === 'caisse') return 'à la caisse';
    if (e.post === 'preparation') return e.job ? `prépare : ${e.job.crate.food.name.toLowerCase()}` : 'attend une livraison';
    if (!e.job) return 'attend un client';
    const s = e.job.steps[e.job.i];
    const txt = { pain: e.job.customer.order.salad ? 'prend un bol' : 'prend le pain', piece: 'garnit', four: 'grille au four', sauce: 'met la sauce', fermer: 'ferme', emballer: 'emballe', servir: 'sert le client' }[s?.what] || 'travaille';
    return `client ${e.job.customer.slot + 1} : ${txt}`;
  }
  tags() {
    return this.team.map((e) => ({ key: e, text: `${e.def.name} · ${this.status(e)}`, color: '#3a3f47', x: e.group.position.x, y: 1.98, z: e.group.position.z, small: true }));
  }
  postName(p) {
    return POST_NAME[p];
  }
}
