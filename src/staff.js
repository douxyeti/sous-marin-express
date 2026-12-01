// Les employés : on les embauche sur la tablette, on leur donne un poste, on paie leur salaire le soir.
//  - « sousmarins » : prend un client du comptoir et fabrique son sous-marin, geste par geste, avec le vrai stock ;
//  - « caisse »     : encaisse, débarrasse les tables, range les accompagnements livrés, emballe, donne un coup de main ;
//  - « preparation »: range la livraison (coupe, cuit, remplit les bacs).
import { evaluate } from './service.js';
import * as THREE from 'three';
import { Sandwich } from './sandwich.js';
import { COUNTER_TOP } from './world.js';
import { LOAF_LEN } from './props.js';
import { BREADS, BOL } from './data.js';
import { BOWL_R } from './sandwich.js';

export const CANDIDATES = [
  { id: 'lea', name: 'Léa', sexe: 'f', look: { rank: 0, tall: 1.66 }, speed: 1.3, wage: 55, care: 0.98, about: 'Rapide et précise' },
  { id: 'marc', name: 'Marc', sexe: 'm', look: { rank: 0, tall: 1.8 }, speed: 1.0, wage: 40, care: 0.93, about: 'Régulier' },
  { id: 'sam', name: 'Sam', sexe: 'm', look: { rank: 1, tall: 1.72 }, speed: 0.75, wage: 28, care: 0.85, about: 'Débutant : lent, oublie parfois un morceau' },
];
export const POSTS = [
  ['sousmarins', 'Sous-marins'],
  ['caisse', 'Caisse'],
  ['preparation', 'Préparation'],
  ['repos', 'En pause'],
];
const POST_NAME = Object.fromEntries(POSTS);
// Les tâches de chaque poste : [clé, description, faite d'office]. C'est le patron qui les assigne, une par une,
// à chaque employé sur la tablette. Un employé ne fait que ce qui lui est assigné.
export const TASKS = {
  sousmarins: [
    ['sousmarins', 'Fait les sous-marins des clients que personne ne sert', true],
    ['salades', 'Fait les salades', true],
    ['monclient', 'Prend aussi mon client si je ne m’en occupe pas après 15 secondes', false],
  ],
  caisse: [
    ['encaisser', 'Encaisse le client et lui remet biscuits, croustilles et verre', true],
    ['plateaux', 'Débarrasse les tables : ramasse les plateaux laissés en salle', false],
    ['ranger', 'Range les livraisons de biscuits, croustilles, verres et bols', false],
    ['emballer', 'Emballe le sous-marin fermé, s’il est complet, et le remet au client à la caisse', false],
    ['aider', 'Caisse vide et client qui attend depuis 20 secondes : fait sa commande', false],
    ['panique', 'Appuie sur le bouton panique si un voleur se présente', false],
    ['plaintes', 'Règle les plaintes simples : il s’excuse (petite faute) ou offre un biscuit (faute moyenne)', false],
  ],
  preparation: [
    ['couper', 'Coupe les viandes, les fromages et les légumes livrés, et remplit les bacs', true],
    ['pains', 'Cuit les pâtons et range les pains', true],
    ['accomp', 'Range les biscuits, croustilles, verres et bols livrés', true],
  ],
  repos: [],
};
// le passage au bout du comptoir, côté caisse : par où l'on va de la cuisine à la salle
const PASS_X = 4.05, LANE_Z = 0.9;
const WALK_SPEED = 1.9; // mètres par seconde, multiplié par la rapidité de l'employé
const SLOT_X = [-2.2, -0.7, 0.8];
// où se tient l'employé selon son poste (côté cuisine)
const SPOT = { caisse: [2.75, -2.05, 0], preparation: [-1.55, -2.6, Math.PI], repos: [3.9, -2.4, -Math.PI / 2] };

export class Staff {
  constructor(game) {
    this.game = game;
    this.team = []; // { def, post, fig, group, job, timer }
    for (const s of game.service.savedStaff || []) {
      const def = CANDIDATES.find((c) => c.id === s.id);
      if (def) this.add(def, s.post, s.tasks, s);
    }
  }

  // Le sous-marin a-t-il tout ce que son billet demande ? Ce qui est en rupture de stock ne compte pas.
  complete(s) {
    const svc = this.game.service, c = s.owner;
    if (!c || !svc.line.includes(c) || c.order.only) return false;
    const out = svc.shortages(c).map((id) => (svc.names[id] || '').toLowerCase()).filter(Boolean);
    return !evaluate(svc.orderOf(c, s), s.summary(), svc.names).notes.some((n) => /^(Il manque|Pas assez|Pas grillé|Mauvais)/.test(n) && !out.some((name) => n.toLowerCase().includes(name)));
  }

  // ----- gestion -----
  has(id) {
    return this.team.some((e) => e.def.id === id);
  }
  add(def, post = 'sousmarins', tasks = {}, sched = {}) {
    const fig = this.game.people ? this.game.people.make(def.sexe, def.look) : null;
    const group = fig ? fig.group : new THREE.Group();
    this.game.scene.add(group);
    // horaire : « plein » (tous les jours), « partiel » (les jours cochés, 0 = lundi), « appel » (les jours où le patron l'appelle)
    const e = { def, post, fig, group, job: null, timer: 0, wait: 0, tasks: { ...tasks }, mode: sched.mode || 'plein', days: Array.isArray(sched.days) ? [...sched.days] : [4, 5, 6], calls: Array.isArray(sched.calls) ? [...sched.calls] : [] };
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
    const today = this.game.service.day;
    return this.team.map((e) => ({ id: e.def.id, post: e.post, tasks: e.tasks, mode: e.mode, days: e.days, calls: e.calls.filter((d) => d >= today) }));
  }
  // Cette tâche est-elle assignée à cet employé ? Sans choix du patron : ce qui est fait d'office.
  can(e, key) {
    if (key in e.tasks) return !!e.tasks[key];
    for (const list of Object.values(TASKS)) for (const [k, , on] of list) if (k === key) return on;
    return false;
  }
  toggleTask(id, key) {
    const e = this.team.find((x) => x.def.id === id);
    if (!e) return;
    e.tasks[key] = !this.can(e, key);
    if (!e.tasks[key]) this.drop(e); // tâche retirée : il lâche ce qu'il faisait
    this.game.service.save();
  }
  // ----- horaires -----
  // Travaille-t-il ce jour-là ?
  present(e, day = this.game.service.day) {
    return e.mode === 'plein' || (e.mode === 'partiel' ? e.days.includes((day - 1) % 7) : e.calls.includes(day));
  }
  // Salaire d'une journée travaillée : sur appel, il coûte 25 % de plus.
  wageOf(e) {
    return e.mode === 'appel' ? Math.round(e.def.wage * 1.25) : e.def.wage;
  }
  setMode(id, mode) {
    const e = this.team.find((x) => x.def.id === id);
    if (!e || e.mode === mode) return;
    e.mode = mode;
    this.game.service.save();
  }
  toggleDay(id, wd) {
    const e = this.team.find((x) => x.def.id === id);
    if (!e) return;
    const i = e.days.indexOf(wd);
    if (i >= 0) e.days.splice(i, 1); else e.days.push(wd);
    this.game.service.save();
  }
  // Appeler un employé sur appel pour un jour (ou annuler). Appelé pour le jour même : une fois sur quatre, il n'est pas libre.
  call(id, day) {
    const e = this.team.find((x) => x.def.id === id), svc = this.game.service;
    if (!e) return;
    const i = e.calls.indexOf(day);
    if (i >= 0) { e.calls.splice(i, 1); this.game.msg(`${e.def.name} : appel annulé.`); }
    else if (day === svc.day && e.noAnswer === day) return;
    else if (day === svc.day && Math.random() < 0.25) { e.noAnswer = day; this.game.msg(`${e.def.name} ne répond pas : appelé trop tard pour aujourd’hui. Appelle la veille pour être sûr.`); }
    else { e.calls.push(day); this.game.msg(`${e.def.name} viendra ${day === svc.day ? 'aujourd’hui' : 'demain'} : ${this.wageOf(e)} $ pour la journée.`); }
    svc.save();
  }
  // Salaires de la journée : seulement ceux qui travaillent ce jour-là.
  wages() {
    return this.team.filter((e) => this.present(e)).reduce((n, e) => n + this.wageOf(e), 0);
  }
  // Fin de journée : chaque salaire est payé et inscrit au journal.
  payDay() {
    const paid = this.wages();
    for (const e of this.team) if (this.present(e)) this.game.service.book('salaire', `Salaire de ${e.def.name}${e.mode === 'appel' ? ' (sur appel)' : e.mode === 'partiel' ? ' (temps partiel)' : ''}`, -this.wageOf(e));
    return paid;
  }

  // Abandonne la tâche en cours : le client redevient libre, le sous-marin commencé reste sur la planche.
  drop(e) {
    if (e.job?.customer) e.job.customer.worker = null;
    if (e.job?.crate) e.job.crate.taken = false;
    if (e.job?.tray) e.job.tray.taken = false;
    e.job = null;
    e.path = null;
  }

  place(e, snap) {
    let x, z, ry;
    const c = e.job?.customer;
    if (c || e.post === 'sousmarins') {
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
      const k = s.pieces.length, a = k * 2.4, r = 0.095 * Math.sqrt(((k % 16) + 0.5) / 16);
      s.place(g.FOOD[step.id], s.bowl ? { x: Math.cos(a) * r, z: Math.sin(a) * r } : { x: -s.L + 0.02 + ((2 * s.L - 0.04) * (step.i + 0.5)) / step.n, z: (Math.random() - 0.5) * 0.03 });
    } else if (step.what === 'four') job.sandwich.setToast(0.95 + Math.random() * 0.12);
    else if (step.what === 'sauce') {
      const s = job.sandwich, n = o.sauceMin + 4;
      for (let i = 0; i < n; i++) s.squirt(step.sauce, s.bowl ? { x: Math.cos(i * 1.1) * 0.012 * (i + 2), z: Math.sin(i * 1.1) * 0.012 * (i + 2) } : { x: -s.L + 0.02 + ((2 * s.L - 0.04) * i) / n, z: (Math.random() - 0.5) * 0.03 });
    } else if (step.what === 'fermer') { if (job.sandwich.bowl) job.sandwich.wrap(); else if (job.sandwich.open) job.sandwich.toggleLid(); }
    else if (step.what === 'emballer') job.sandwich.wrap();
    else if (step.what === 'servir') {
      // il attend que le client soit rendu à la caisse
      // (commande double : le premier sous-marin se remet au comptoir, sans attendre)
      if (!c.queue?.length && (c.readyAt == null || g.service.clock - c.readyAt < 2.5)) return false;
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
      const free = svc.atCounter().filter((x) => x.state === 'commande' && !x.sandwich && !x.worker && this.can(e, x.order.salad ? 'salades' : 'sousmarins'));
      const c = free.find((x) => x !== svc.active) || (this.can(e, 'monclient') ? free.find((x) => svc.clock - (x.orderedAt ?? svc.clock) > 15) : null);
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

  // Rendu à destination : plus de trajet en cours, et arrêté à son but.
  here(e) {
    const p = e.group.position;
    return !e.path?.length && Math.hypot(e.goal.x - p.x, e.goal.z - p.z) < 0.05;
  }

  // La caisse, par ordre de priorité : encaisser, débarrasser les tables, ranger les accompagnements livrés,
  // emballer un sous-marin fermé, puis donner un coup de main au comptoir.
  workCash(e, dt) {
    const g = this.game, svc = g.service, job = e.job;
    e.doing = null;
    if (job?.steps) { this.workSubs(e, dt); return; } // coup de main : il fait un sous-marin
    if (job?.kind === 'plateau') {
      if (job.phase === 'aller') {
        if (!svc.trays.includes(job.tray)) job.t = 0; // le joueur l'a ramassé avant lui
        if (!this.here(e)) return;
        if ((job.t -= dt) > 0) return;
        svc.clearTray(job.tray, true);
        job.phase = 'retour';
        const [x, z, ry] = SPOT.caisse;
        e.path = [...job.way].reverse().slice(0, -1); // même chemin, sans repasser par son point de départ
        e.goal = { x, z, ry };
        return;
      }
      if (this.here(e)) e.job = null;
      return;
    }
    if (job?.kind === 'caisse') {
      if (job.crate.dead) { e.job = null; return; }
      if (job.crate === g.hands.held) { this.drop(e); return; } // le joueur l'a prise
      if ((job.t -= dt) > 0) return;
      g.delivery.empty(job.crate);
      e.job = null;
      return;
    }
    if (job?.kind === 'emballe') {
      const s = job.s;
      if (s.ent.dead || s.open || s.wrapped || s.ent === g.hands.held) { e.job = null; return; }
      if (!this.here(e)) return;
      if ((job.t -= dt) > 0) return;
      s.wrap();
      e.job = null;
      return;
    }
    this.place(e);
    // un vol : s'il en a la consigne, il appuie sur le bouton panique. Les plus vifs réagissent plus vite.
    if (svc.robbery?.state === 'menace' && this.can(e, 'panique')) {
      e.doing = 'cherche le bouton panique';
      e.panicT = (e.panicT || 0) + dt;
      if (this.here(e) && e.panicT > 12 / Math.pow(e.def.speed, 1.6)) { e.panicT = 0; svc.panic(e.def.name); }
      return;
    }
    e.panicT = 0;
    // 0. un client mécontent attend : il règle ce qu'il peut, le reste est la décision du patron
    const pl = this.can(e, 'plaintes') && svc.complaints.find((x) => x.complaint.told && !x.complaint.staff && x.complaint.wait > 3);
    if (pl) {
      e.doing = 'écoute un client mécontent';
      if (this.here(e) && pl.complaint.wait > 6) svc.staffComplaint(pl, e.def.name);
      return;
    }
    // 1. un client à encaisser
    const c = svc.line.filter((x) => x.state === 'paie').sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0))[0];
    if (c && this.can(e, 'encaisser')) {
      e.doing = 'encaisse un client';
      if (!this.here(e)) return;
      // le temps de remettre les accompagnements et de taper la vente
      c.cashWait = (c.cashWait || 0) + dt;
      if (c.cashWait < 2.2 / e.def.speed) return;
      for (const sd of c.order.sides) {
        if (c.given[sd.key] || g.inv.get(sd.id) <= 0) continue;
        g.inv.add(sd.id, -1);
        c.given[sd.key] = 1;
      }
      svc.checkout();
      return;
    }
    // 2. un plateau laissé sur une table
    const tray = this.can(e, 'plateaux') && svc.trays.find((t) => !t.taken);
    if (tray) {
      tray.taken = true;
      const s = tray.seat, p = e.group.position;
      const way = [{ x: p.x, z: p.z }, { x: PASS_X, z: p.z }, { x: PASS_X, z: LANE_Z }, { x: s.mx, z: LANE_Z }];
      e.job = { kind: 'plateau', tray, phase: 'aller', t: 1 / e.def.speed, way };
      e.path = way.slice(1);
      e.goal = { x: s.mx, z: s.mz - 0.62, ry: 0 };
      return;
    }
    // 3. une caisse de biscuits, croustilles, verres ou bols à ranger
    const crate = this.can(e, 'ranger') && g.delivery.alive().find((x) => x.food.isExtra && x !== g.hands.held && !x.taken);
    if (crate) {
      crate.taken = true;
      e.job = { kind: 'caisse', crate, t: 3.5 / e.def.speed };
      return;
    }
    // 4. une commande emballée (ou une salade fermée) : il la remet à son client, rendu à la caisse
    const due = this.can(e, 'emballer') && g.sandwiches.find((s) => s.wrapped && !s.ent.dead && s.ent !== g.hands.held && s.owner && !s.owner.worker
      && svc.line.includes(s.owner) && svc.canServe(s.owner) && (s.owner.queue.length || (s.owner.readyAt != null && svc.clock - s.owner.readyAt > 0.8)));
    if (due) {
      e.doing = 'remet la commande au client';
      if (this.here(e)) svc.serve(due.owner, due);
      return;
    }
    // puis un sous-marin fermé que personne n'emballe. Seulement s'il est complet selon son billet : un sous-marin
    // fermé trop tôt (il manque un ingrédient, la sauce ou la cuisson) reste là, le patron n'a pas fini.
    for (const s of g.sandwiches) {
      const idle = !s.bowl && !s.open && !s.wrapped && !s.ent.dead && s.ent !== g.hands.held && !g.oven.holds(s) && !s.owner?.worker;
      s.shutT = idle ? (s.shutT || 0) + dt : 0;
    }
    const shut = this.can(e, 'emballer') && g.sandwiches.find((s) => s.shutT > 1.5 && !this.team.some((o) => o.job?.s === s) && this.complete(s));
    if (shut) {
      e.job = { kind: 'emballe', s: shut, t: 1 / e.def.speed };
      e.goal = { x: Math.max(-3.2, Math.min(3.3, shut.group.position.x)), z: -2.02, ry: 0 };
      return;
    }
    // 5. coup de main : un client attend depuis 30 secondes et personne ne s'en occupe
    const late = this.can(e, 'aider') && svc.atCounter().find((x) => x.state === 'commande' && !x.sandwich && !x.worker && svc.clock - (x.orderedAt ?? svc.clock) > 20);
    if (late) {
      late.worker = e;
      e.job = { customer: late, steps: this.plan(e, late), i: 0, sandwich: null };
      e.timer = e.job.steps[0].t;
      this.place(e);
    }
  }

  workPrep(e, dt) {
    const g = this.game;
    if (!e.job) {
      const crate = g.delivery.alive().find((x) => x !== g.hands.held && !x.taken && this.can(e, x.food.isBread ? 'pains' : x.food.isExtra ? 'accomp' : 'couper'));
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
      // pas à l'horaire aujourd'hui : il n'est pas au resto
      const here = this.present(e);
      if (e.group.visible !== here) {
        e.group.visible = here;
        if (here) this.place(e, true); else this.drop(e);
      }
      if (!here) continue;
      if (e.post === 'sousmarins') this.workSubs(e, dt);
      else if (e.post === 'caisse') this.workCash(e, dt);
      else if (e.post === 'preparation') this.workPrep(e, dt);
      // déplacement vers son poste
      const p = e.group.position;
      if (e.path?.length && Math.hypot(e.path[0].x - p.x, e.path[0].z - p.z) < 0.04) e.path.shift();
      const gl = e.path?.length ? e.path[0] : e.goal, dx = gl.x - p.x, dz = gl.z - p.z, d = Math.hypot(dx, dz);
      const moving = d > 0.03;
      if (moving) {
        const st = Math.min(d, WALK_SPEED * e.def.speed * dt);
        p.x += (dx / d) * st;
        p.z += (dz / d) * st;
        e.group.rotation.y = Math.atan2(dx, dz);
      } else e.group.rotation.y = gl.ry ?? 0;
      e.fig?.update(dt, moving, WALK_SPEED * e.def.speed);
      e.fig?.setMood(0.2);
    }
  }

  // Ce que fait chacun, pour la tablette et les pastilles.
  status(e) {
    if (e.post === 'repos') return 'en pause';
    const j = e.job;
    if (e.post === 'caisse' && !j?.steps) {
      if (j?.kind === 'plateau') return j.phase === 'aller' ? `débarrasse la table ${this.game.service.tableOf(j.tray.seat)}` : 'rapporte un plateau';
      if (j?.kind === 'caisse') return `range : ${j.crate.food.name.toLowerCase()}`;
      if (j?.kind === 'emballe') return 'emballe un sous-marin';
      return e.doing || 'attend à la caisse';
    }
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
