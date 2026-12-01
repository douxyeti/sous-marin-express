// Le service : clients qui entrent, commandes, patience, note, caisse, journée et sauvegarde.
import * as THREE from 'three';
import { showBinLevel } from './food.js';
import { refreshMenuPrices } from './textures.js';
import { CONDIMENTS, SIDES, BOL, SALAD_EXTRA, SALAD_LETTUCE, SALAD_CHANCE, COOKIES, TRIO_PRICE, TRIO_CHANCE, ONLY_CHANCE, DOUBLE_CHANCE } from './data.js';
import { SAUCE_BASES, SAUCE_INGREDIENTS, MAX_SAUCES } from './data.js';
import { MENU, BREADS, FROMAGES, SAUCES, RECIPES, CHEESE_PORTION, VEG_PORTION, SAUCE_MIN, MAX_CREATIONS, prix } from './data.js';
// Le menu de départ. MENU, lui, est le menu du moment : sans les sous-marins retirés, avec les créations du patron.
export const BASE_MENU = [...MENU];

const SAVE_KEY = 'sous-marin-express.v1';
// Achalandage selon le jour : calme en début de semaine, fort le vendredi et le samedi.
const WEEK = [['Lundi', 0.7], ['Mardi', 0.8], ['Mercredi', 0.9], ['Jeudi', 1.0], ['Vendredi', 1.4], ['Samedi', 1.5], ['Dimanche', 1.1]];
const BASE_CLIENTS = 7;
// Jours achalandés : un jour férié tous les 11 jours (presque le double de clients), une semaine de vacances par mois.
const HOLIDAYS = ['Fête nationale', 'Fête du Travail', 'Action de grâce', 'Congé de Pâques', 'Journée des Patriotes', 'Fête du Canada'];
const ROB_CHANCE = 1 / 6; // un jour sur six, un voleur se présente
const ROB_SECONDS = 30; // temps pour appuyer sur le bouton panique
const ROB_FLOOR = 40; // caisse vidée : l'assurance verse de quoi recommander du stock
const SPECIAL_MAX = 2; // spéciaux en même temps
const BUS_CHANCE = 0.25; // un matin sur quatre, un organisme appelle pour un autobus le lendemain
const BUS_BONUS = 2; // prime par client de l'autobus, si aucun ne repart sans être servi
const MORNING_STOCK = 24; // morceaux par bac le tout premier jour ; ensuite, c'est au joueur de commander
const START_CASH = 60;
const LANE = 0.9; // couloir de la salle, parallèle au comptoir
const COUNTER_Z = 0.22; // où se tient le client servi
const DOOR = { x: 2.97, z: 4.7 };
const QUEUE = [{ x: -3.0, z: 0.95 }, { x: -3.0, z: 1.6 }];
const REGISTER_X = 2.72;
const SLOT_X = [-2.2, -0.7, 0.8]; // les trois places au comptoir
// Les six chaises de la salle (voir world.js) : où marcher, où s'asseoir, vers où regarder, où poser le plateau.
const SEATS = [[-3.1, 2.3], [-0.9, 3.15], [1.2, 2.3]].flatMap(([tx, tz]) => [-1, 1].map((k) => ({
  x: tx + k * 0.66, z: tz, ry: (-k * Math.PI) / 2, px: tx + k * 0.74, pz: tz, mx: tx + k * 0.24, mz: tz,
})));
const EAT_SECONDS = 40;
// ----- plaintes -----
const COMPLAIN_CHANCE = 0.5; // un client mal servi (note sous 60 %) revient une fois sur deux
const COMPLAIN_PATIENCE = 75; // secondes qu'il attend qu'on s'occupe de lui
const COMPLAINT_X = 3.38; // au bout du comptoir, passé la caisse
const SORRY_MIN = 45, GIFT_MIN = 25; // note à partir de laquelle des excuses, ou un cadeau, suffisent
const HERE_CHANCE = 0.5; // un client sur deux mange sur place
export const SLOT_COLORS = ['#d2412f', '#2f6fb5', '#2f7a3f'];
const CHEESE_ID = { Cheddar: 'cheddar', Suisse: 'suisse', Provolone: 'provolone', Mozzarella: 'mozzarella' };
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- personnage ----------
const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68d5e, 0x9a6a44, 0x6e4a30];
const SHIRT = [0x2f5d8a, 0x8a2f3a, 0x3d7a4f, 0xd9a02c, 0x5a4a8a, 0xe8e4da, 0x2b2b2e, 0xc2562b];
const HAIR = [0x1c1410, 0x3a2416, 0x6b4423, 0xb08a4a, 0x8a8a8a, 0x5a1e12];

function makeFigure() {
  const g = new THREE.Group();
  const M = (c, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const skin = M(pickOne(SKIN), 0.6), shirt = M(pickOne(SHIRT)), pants = M(pickOne([0x26303f, 0x1b1b1d, 0x4a4338, 0x30405a]));
  const add = (geo, mat, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const limbs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.09, 0.82, 0);
    g.add(hip);
    add(new THREE.CapsuleGeometry(0.072, 0.62, 4, 10), pants, 0, -0.4, 0, hip);
    add(new THREE.BoxGeometry(0.1, 0.06, 0.22), M(0x1a1a1a), 0, -0.79, 0.04, hip);
    const sh = new THREE.Group();
    sh.position.set(sx * 0.2, 1.36, 0);
    g.add(sh);
    add(new THREE.CapsuleGeometry(0.048, 0.5, 4, 8), shirt, 0, -0.27, 0, sh);
    add(new THREE.SphereGeometry(0.05, 10, 8), skin, 0, -0.58, 0, sh);
    limbs.push({ hip, sh, sx });
  }
  const torso = add(new THREE.CapsuleGeometry(0.15, 0.38, 6, 14), shirt, 0, 1.13, 0);
  torso.scale.z = 0.66;
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), skin, 0, 1.45, 0);
  add(new THREE.SphereGeometry(0.108, 18, 14), skin, 0, 1.59, 0).scale.set(0.92, 1.08, 1);
  add(new THREE.SphereGeometry(0.115, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), M(pickOne(HAIR), 0.9), 0, 1.6, -0.012).scale.set(0.95, 1.1, 1.03);
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.012, 8, 6), M(0x15110f, 0.3), sx * 0.038, 1.6, 0.097);
  g.scale.setScalar(0.95 + Math.random() * 0.1);
  g.userData.limbs = limbs;
  return g;
}

// ---------- commande ----------
// Un biscuit commandé a sa sorte : le client la nomme.
const withFlavor = (sd) => {
  if (sd.key !== 'biscuits') return sd;
  const f = pickOne(COOKIES);
  return { ...sd, flavor: f.id, name: f.name };
};
const TRIO_DISCOUNT = Math.round((SIDES[1].price + SIDES[2].price - TRIO_PRICE) * 100) / 100;
// Comment le client dit ce qu'il veut.
const say = (o) => (o.special ? 'le spécial : ' : '') + (o.salad ? `une ${o.label.toLowerCase()}` : `${o.item.name}, ${o.size} pouces`);
// Le client qui ne veut qu'un seul article : un biscuit, des croustilles ou un breuvage. Pas de sous-marin.
function onlyOrder() {
  const sd = withFlavor(pickOne(SIDES));
  return { only: true, here: false, item: { id: 'seul', name: sd.name }, label: sd.name, size: 6, bread: BREADS[0], toasted: false, needs: {}, sides: [sd], sauces: [], sauceMin: 0, price: 0 };
}
// `plain` : sans accompagnement (le deuxième sous-marin d'une commande double).
function makeOrder(day, svc, forced, plain) {
  const item = forced || svc.pickItem(); // un sous-marin en spécial est choisi trois fois plus souvent
  const size = Math.random() < 0.7 ? 6 : 12, k = size / 6;
  const bread = pickOne(BREADS);
  // une création du patron peut imposer son fromage ; sinon le client choisit (ou n'en prend pas)
  const cheeseId = item.cheese || (Math.random() < 0.85 ? CHEESE_ID[pickOne(FROMAGES)] : null);
  const toasted = Math.random() < (item.grille ? 0.9 : 0.35);
  // les légumes de la recette d'abord, puis ceux que le client ajoute
  const own = (item.veg || []).filter((id) => id in VEG_PORTION);
  const vegIds = [...own, ...Object.keys(VEG_PORTION).filter((id) => !own.includes(id)).sort(() => Math.random() - 0.5)];
  const nVeg = Math.max(own.length, item.id === 'jardinier' ? 5 : Math.min(5, 2 + Math.floor(Math.random() * 2) + (day > 2 ? 1 : 0)));
  // une création du patron peut imposer sa sauce ; sinon le client en choisit zéro, une ou deux
  const sienne = item.sauce && SAUCES.find((s) => s.id === item.sauce);
  const sauces = sienne ? [sienne] : [...SAUCES].sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.15 ? 0 : Math.random() < 0.8 ? 1 : 2);
  // une fois sur trois, un assaisonnement en plus (sel, poivre, origan ou parmesan)
  if (Math.random() < 0.35) sauces.push(pickOne(CONDIMENTS));
  // une fois sur deux, un à trois accompagnements
  const salad = Math.random() < SALAD_CHANCE;
  // un sur quatre : le trio (croustilles + boisson, à prix réduit) ; sinon, une fois sur trois, un à trois accompagnements
  const rs = Math.random(), trio = !plain && rs < TRIO_CHANCE;
  const sides = plain ? [] : trio ? [SIDES[1], SIDES[2]] : rs < 0.55 ? [...SIDES].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 3)).map(withFlavor) : [];
  const needs = {};
  for (const [id, n] of Object.entries(RECIPES[item.id] || item.meats || {})) needs[id] = n * k;
  if (cheeseId) needs[cheeseId] = CHEESE_PORTION * k;
  for (const id of vegIds.slice(0, nVeg)) needs[id] = VEG_PORTION[id] * k;
  if (salad) {
    // salade : un bol, portions du 6 pouces, pas de four, et de la laitue quoi qu'il arrive
    const n6 = {};
    for (const [id, n] of Object.entries(needs)) n6[id] = Math.max(1, Math.round(n / k));
    n6.laitue = SALAD_LETTUCE;
    return { here: Math.random() < HERE_CHANCE, trio, special: !!svc.specialOf(item), item, salad: true, label: `Salade ${item.name.toLowerCase()}`, size: 6, bread: BOL, toasted: false, needs: n6, sides, sauces, sauceMin: SAUCE_MIN, price: svc.priceOf(item, 6) + SALAD_EXTRA };
  }
  return { here: Math.random() < HERE_CHANCE, trio, special: !!svc.specialOf(item), item, label: item.name, size, bread, toasted, needs, sides, sauces, sauceMin: SAUCE_MIN * k, price: svc.priceOf(item, size) };
}

// Note sur 100 et liste de ce qui cloche.
export function evaluate(order, sum, names) {
  const notes = [];
  let score = 0;
  if (sum.pain === order.bread.id) score += 10; else notes.push(order.salad ? 'Le client voulait une salade' : sum.pain === 'bol' ? 'Le client voulait un sous-marin' : 'Mauvais pain');
  if (sum.taille === order.size) score += 10; else notes.push('Mauvaise taille');
  // garnitures demandées : 50 points
  const ids = Object.keys(order.needs);
  let fill = 0;
  for (const id of ids) {
    const have = sum.morceaux[id] || 0, need = order.needs[id];
    let r = Math.min(1, have / need);
    if (have > need * (order.salad ? 3 : 1.6)) { r = 0.7; notes.push(`Trop de ${names[id].toLowerCase()}`); } // une salade généreuse n'est pas une faute
    else if (have === 0) notes.push(`Il manque : ${names[id].toLowerCase()}`);
    else if (have < need * 0.75) notes.push(`Pas assez de ${names[id].toLowerCase()}`);
    fill += r;
  }
  score += ids.length ? (50 * fill) / ids.length : 50;
  // garnitures non demandées : −4 chacune
  const extras = Object.keys(sum.morceaux).filter((id) => !(id in order.needs));
  for (const id of extras.slice(0, 5)) notes.push(`Non demandé : ${names[id].toLowerCase()}`);
  score -= Math.min(20, extras.length * 4);
  // grillage : 15 points
  const t = sum.grillage;
  if (order.toasted) {
    if (t >= 0.75 && t <= 1.2) score += 15;
    else if (t > 1.5) notes.push('Brûlé');
    else if (t > 1.2) { score += 7; notes.push('Trop grillé'); }
    else if (t >= 0.3) { score += 8; notes.push('Pas assez grillé'); }
    else notes.push('Pas grillé');
  } else if (t < 0.15) score += 15;
  else { score += t > 1.2 ? 0 : 6; notes.push('Grillé sans le demander'); }
  // sauces : 15 points
  const wanted = order.sauces.map((s) => s.id);
  let sOk = 0;
  for (const s of order.sauces) {
    const n = sum.sauces[s.id] || 0;
    if (n >= order.sauceMin) sOk += 1;
    else if (n > 0) { sOk += 0.5; notes.push(`Pas assez de ${s.shaker ? '' : 'sauce '}${s.name.toLowerCase()}`); }
    else notes.push(`Il manque ${s.shaker ? 'le ' : 'la sauce '}${s.name.toLowerCase()}`);
  }
  score += wanted.length ? (15 * sOk) / wanted.length : 15;
  const wrong = Object.keys(sum.sauces).filter((id) => !wanted.includes(id));
  if (wrong.length) { score -= Math.min(10, wrong.length * 5); notes.push('Sauce ou assaisonnement non demandé'); }
  return { score: Math.max(0, Math.min(100, Math.round(score))), notes };
}

// Couleur d'une sauce maison : la base compte pour la moitié, les ingrédients se partagent le reste.
export function mixColor(base, ing) {
  const ch = (sh) => {
    const b = (base.color >> sh) & 255;
    if (!ing.length) return b;
    return Math.round(b * 0.5 + (ing.reduce((n, x) => n + ((x.color >> sh) & 255), 0) / ing.length) * 0.5);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export class Service {
  constructor(game) {
    this.game = game;
    this.line = []; // clients présents, le premier est servi
    this.leaving = [];
    this.eating = []; // clients assis en salle, ou en route vers leur table
    this.trays = []; // plateaux laissés sur les tables : { seat, mesh, taken }
    this.complaints = []; // clients mécontents revenus au comptoir
    this.plaintes = { ok: 0, ko: 0 }; // plaintes réglées et perdues aujourd'hui
    this.running = false;
    this.names = Object.fromEntries(Object.values(game.CATALOG).map((f) => [f.id, f.name]));
    const save = this.load();
    this.day = save.day || 1;
    this.cash = save.cash ?? START_CASH; // un fonds de départ pour la première commande
    this.best = save.best || 0;
    this.prices = { ...(save.prices || {}) }; // prix de vente du 6 pouces, par sous-marin
    this.sales = save.sales || {}; // ventes et refus depuis le dernier changement de prix
    this.specials = Array.isArray(save.specials) ? save.specials : []; // { id, pct, until, sold } : rabais jusqu'au jour `until` compris
    this.bus = save.bus || null; // { day, n, ok, came, left, gone } : visite d'un autobus
    this.spDay = 0; // sous-marins vendus en spécial aujourd'hui
    this.lastRob = save.lastRob || 0; // jour du dernier vol
    this.robbery = null; // vol en cours : { group, fig, state, t, cop }
    this.robAt = -1; // aujourd'hui, le voleur entre après ce nombre de clients (−1 : pas de vol)
    this.robStat = null; // { stopped } ou { lost } : ce qui s'est passé aujourd'hui
    this.robEl = document.createElement('div');
    this.robEl.id = 'vol';
    document.body.appendChild(this.robEl);
    this.lost = save.lost || null; // { day, n } : clients en moins ce jour-là, à cause des plaintes mal réglées la veille
    // le menu du patron : ses créations, et les sous-marins de départ qu'il a retirés
    this.menu = { custom: Array.isArray(save.menu?.custom) ? save.menu.custom : [], off: Array.isArray(save.menu?.off) ? save.menu.off : [], next: save.menu?.next || 1,
      sauces: Array.isArray(save.menu?.sauces) ? save.menu.sauces : [], nextSauce: save.menu?.nextSauce || 1 }; // sauces : { id, name, color, cap, mix, custom }
    this.applyMenu();
    this.applySauces();
    this.savedCrates = save.crates || [];
    this.savedPrep = save.prep || null; // planche et bacs préparés // caisses livrées mais pas encore vidées
    // journal comptable : repris de la sauvegarde, sinon ouvert avec la caisse actuelle
    this.ledger = Array.isArray(save.ledger) && save.ledger.length ? save.ledger : [{ d: this.day, type: 'report', label: save.cash == null ? 'Fonds de départ' : 'Solde reporté', a: this.cash }];
    // stock des bacs : repris de la sauvegarde, sinon le réassort de départ
    for (const def of Object.values(game.CATALOG)) game.inv.stock[def.id] = save.stock?.[def.id] ?? (def.isExtra ? def.start : def.isBread ? 6 : MORNING_STOCK);
    // redémarrage en pleine journée : les ingrédients sortis mais pas vendus retournent au stock
    for (const [id, n] of Object.entries(save.wip || {})) if (id in game.inv.stock) game.inv.stock[id] += n;
    this.savedProg = save.prog || null; // avancement de la journée en cours
    this.savedBakery = save.bakery || null;
    this.savedStaff = save.staff || []; // employés embauchés et leur poste
    for (const b of game.world.bins) if (b.item) showBinLevel(b, game.inv.get(b.item.id));
    this.ticketEl = document.getElementById('ticket');
    this.statsEl = document.getElementById('stats');
    this.ticketEl.addEventListener('click', (e) => {
      const chip = e.target.closest('button[data-slot]');
      if (chip) this.select(this.line.find((c) => c.slot === Number(chip.dataset.slot)));
      // le titre replie tout le billet en une simple barre, comme un accordéon, pour dégager la vue ; un toucher le rouvre
      else if (this.ticketEl.classList.contains('plie') || e.target.closest('h2')) this.ticketEl.classList.toggle('plie');
      else this.ticketEl.classList.toggle('open');
    });
    // clavier (souris verrouillée) : B replie ou rouvre le billet
    addEventListener('keydown', (e) => { if (e.code === 'KeyB' && this.running && !e.repeat && !/INPUT|TEXTAREA/.test(e.target.tagName || '')) this.ticketEl.classList.toggle('plie'); });
    // Tab : passer au billet suivant (souris verrouillée)
    addEventListener('keydown', (e) => {
      if (e.code !== 'Tab' || !this.running) return;
      e.preventDefault();
      const list = this.atCounter();
      if (list.length) this.select(list[(list.indexOf(this.active) + 1) % list.length]);
    });
    this.selected = null;
    // écran de caisse vivant
    this.posCanvas = document.createElement('canvas');
    this.posCanvas.width = 512;
    this.posCanvas.height = 340;
    this.posTex = new THREE.CanvasTexture(this.posCanvas);
    this.posTex.colorSpace = THREE.SRGBColorSpace;
    const m = game.world.pos.screen.material;
    m.map = m.emissiveMap = this.posTex;
    m.needsUpdate = true;
    this.posShown = '';
    this.drawPos();
    this.refreshMenus();
  }

  load() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
  }
  // Tout ce qui est gardé d'une visite à l'autre.
  payload() {
    return { day: this.day, cash: this.cash, best: this.best, stock: this.game.inv.stock, ledger: this.ledger, prices: this.prices, sales: this.sales, menu: this.menu, lost: this.lost, lastRob: this.lastRob, specials: this.specials, bus: this.bus, crates: this.game.delivery ? this.game.delivery.list() : this.savedCrates, prep: this.game.prep ? this.game.prep.list() : this.savedPrep, bakery: this.game.bakery ? this.game.bakery.list() : this.savedBakery, staff: this.game.staff ? this.game.staff.list() : this.savedStaff,
      // la journée en cours : les clients présents ne sont pas comptés, ils reviendront après un redémarrage
      prog: this.running ? { day: this.day, total: this.total, spawned: Math.max(0, this.spawned - this.line.length), results: this.results, dayCash: this.dayCash, dayTips: this.dayTips, spent: this.spent || 0, plaintes: this.plaintes, spDay: this.spDay, open: this.open } : this.savedProg || null,
      wip: this.wip() };
  }
  // Ce qui est sorti du stock sans être encore vendu (sous-marins commencés, pains sur le comptoir, poignée en main,
  // commande servie mais pas encaissée) : rendu au stock si le jeu redémarre, pour que l'inventaire suive les ventes.
  wip() {
    const g = this.game, out = {}, bread = {};
    const add = (id, n) => { if (n) out[id] = (out[id] || 0) + n; };
    const loaf = (id, size) => { bread[id] = (bread[id] || 0) + (size > 6 ? 1 : 0.5); };
    const sub = (sum) => {
      for (const [id, n] of Object.entries(sum.morceaux)) add(id, n);
      if (sum.pain === 'bol') add('x_bols', 1); else loaf(sum.pain, sum.taille);
    };
    for (const s of g.sandwiches || []) if (!s.ent.dead) sub(s.summary());
    for (const l of g.props?.loaves || []) if (!l.dead) loaf(l.bread.id, l.len > 0.2 ? 12 : 6);
    if (g.hands?.item) add(g.hands.item.id, g.hands.count);
    for (const c of this.line) {
      for (const p of c.parts || []) sub(p.used); // sous-marins déjà remis, pas encore encaissés
      for (const sd of c.order.sides) if (c.given[sd.key]) add(sd.id, c.given[sd.key]);
    }
    for (const [id, n] of Object.entries(bread)) add('pain_' + id, Math.floor(n));
    return out;
  }
  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.payload())); } catch { /* stockage indisponible */ }
  }
  // ----- recommencer la journée -----
  // Une photo de la sauvegarde est prise au matin de chaque jour (une seule fois par jour, même si le jeu redémarre).
  morning() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY + '.matin')); } catch { return null; }
  }
  canRestartDay() {
    return this.morning()?.day === this.day;
  }
  // Remet la sauvegarde comme au matin ; le jeu doit ensuite être rechargé.
  restartDay() {
    const snap = this.morning();
    if (!snap || snap.day !== this.day) return false;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snap)); } catch { return false; }
    this.save = () => {}; // plus aucune écriture avant le rechargement
    return true;
  }

  // ----- comptabilité -----
  // Seule porte d'entrée pour changer la caisse : chaque mouvement est écrit dans le journal.
  book(type, label, amount) {
    const a = Math.round(amount * 100) / 100;
    if (!a) return;
    this.cash = Math.round((this.cash + a) * 100) / 100;
    this.ledger.push({ d: this.day, type, label, a });
    // journal trop long : les plus vieilles lignes sont fondues en un « solde reporté »
    if (this.ledger.length > 260) {
      const old = this.ledger.splice(0, 80);
      const sum = Math.round(old.reduce((n, e) => n + e.a, 0) * 100) / 100;
      this.ledger.unshift({ d: old[old.length - 1].d, type: 'report', label: 'Solde reporté', a: sum });
    }
  }
  // Les comptes balancent quand la somme du journal égale la caisse, au cent près.
  accounts() {
    const sum = Math.round(this.ledger.reduce((n, e) => n + e.a, 0) * 100) / 100;
    const days = new Map();
    for (const e of this.ledger) {
      if (e.type === 'report') continue;
      const row = days.get(e.d) || { jour: e.d, recettes: 0, depenses: 0 };
      if (e.a > 0) row.recettes += e.a; else row.depenses -= e.a;
      days.set(e.d, row);
    }
    return { sum, cash: this.cash, balanced: Math.abs(sum - this.cash) < 0.005, days: [...days.values()] };
  }

  // ----- semaine -----
  weekday(day) {
    const [name, base] = WEEK[(day - 1) % 7], ev = this.eventOf(day);
    return { name, factor: base * (ev ? ev.factor : 1), event: ev ? ev.name : '' };
  }
  // Jour férié ou vacances : plus de monde ce jour-là. Connu d'avance, comme un vrai calendrier.
  eventOf(day) {
    if (day > 3 && day % 11 === 0) return { name: HOLIDAYS[(day / 11 - 1) % HOLIDAYS.length], factor: 1.8 };
    if (day > 7 && (day - 1) % 28 >= 16 && (day - 1) % 28 <= 20) return { name: 'Vacances scolaires', factor: 1.4 };
    return null;
  }
  // Secondes avant le prochain client : au hasard, comme dans un vrai resto. Souvent un creux, parfois
  // deux personnes qui entrent ensemble, de temps en temps une longue accalmie. Jour occupé : plus serré.
  nextArrival() {
    if (this.bus?.day === this.day && this.bus.left > 0) return 1.5 + Math.random() * 2; // l'autobus se vide : ils entrent à la file
    const f = this.weekday(this.day).factor;
    if (Math.random() < 0.12) return 3 + Math.random() * 3; // deux clients arrivés ensemble
    return Math.min(90, 10 - Math.log(1 - Math.random()) * 26) / f;
  }
  forecast(day) {
    // un spécial attire du monde : 1 client de plus par tranche de 10 % de rabais
    const sp = this.specials.filter((s) => s.until >= day).reduce((n, s) => n + s.pct / 10, 0);
    const bus = this.bus && this.bus.day === day && this.bus.ok ? this.bus.n : 0;
    return Math.round(BASE_CLIENTS * this.weekday(day).factor + sp) + bus;
  }

  // ----- spéciaux : un rabais pour un temps limité -----
  specialOf(item) {
    return this.specials.find((s) => s.id === item.id && s.until >= this.day) || null;
  }
  untilText(sp) {
    return sp.until <= this.day ? 'aujourd’hui seulement' : `jusqu’à ${this.weekday(sp.until).name.toLowerCase()}`;
  }
  startSpecial(id, pct, days) {
    if (!MENU.some((m) => m.id === id)) return 'Ce sous-marin n’est plus au menu.';
    const others = this.specials.filter((s) => s.id !== id && s.until >= this.day);
    if (others.length >= SPECIAL_MAX) return `${SPECIAL_MAX} spéciaux au plus en même temps. Arrêtes-en un d’abord.`;
    this.specials = [...others, { id, pct, until: this.day + days - 1, sold: 0 }];
    if (this.running && this.open) this.total += pct / 10; // lancé en pleine journée : les clients de plus viennent dès aujourd'hui
    this.refreshMenus();
    this.save();
    return '';
  }
  stopSpecial(id) {
    this.specials = this.specials.filter((s) => s.id !== id);
    this.refreshMenus();
    this.save();
  }
  // Le sous-marin qu'un client choisit : au hasard, trois fois plus souvent un spécial.
  pickItem() {
    const w = MENU.map((m) => (this.specialOf(m) ? 3 : 1));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < MENU.length; i++) if ((r -= w[i]) < 0) return MENU[i];
    return MENU[MENU.length - 1];
  }
  // ----- vol à la caisse : 30 secondes pour appuyer sur le bouton panique -----
  startRobbery() {
    const g = this.game;
    this.robAt = -1;
    this.lastRob = this.day;
    const fig = g.people ? g.people.make('m') : null;
    const group = fig ? fig.group : makeFigure();
    group.position.set(DOOR.x, 0, DOOR.z);
    g.scene.add(group);
    this.robbery = { group, fig, phase: 0, state: 'vient', t: ROB_SECONDS, cop: null, clock: 0 };
    fig?.setMood(-1);
    g.sound?.play('alarme');
    g.msg('Un homme entre en courant et fonce vers la caisse…');
    this.save();
  }
  // Le bouton panique. Renvoie vrai si la police est appelée.
  panic(who) {
    const r = this.robbery, g = this.game;
    if (!r || (r.state !== 'vient' && r.state !== 'menace')) {
      if (!who) g.msg(r ? 'La police est déjà en route.' : 'Bouton panique : à utiliser seulement en cas de vol.');
      return false;
    }
    r.state = 'police';
    const fig = g.people ? g.people.make('m') : null;
    const group = fig ? fig.group : makeFigure();
    group.position.set(DOOR.x, 0, DOOR.z);
    g.scene.add(group);
    r.cop = { group, fig, phase: 0 };
    r.wait = 4; // la sirène approche : l'auto-patrouille arrive, puis le policier entre
    r.siren = 0;
    group.visible = false;
    g.msg(`${who ? who + ' a appuyé sur le bouton panique' : 'Bouton panique enfoncé'} : la police arrive !`);
    return true;
  }
  updateRobbery(dt) {
    const r = this.robbery, g = this.game, el = this.robEl;
    r.clock += dt;
    const out = (o) => { o.group.removeFromParent(); o.fig?.dispose(); };
    if (r.state === 'vient') {
      if (this.walk(r, REGISTER_X + 0.3, COUNTER_Z, dt)) {
        r.state = 'menace';
        r.group.rotation.y = Math.PI;
        g.sound?.play('alarme');
        g.msg('VOLEUR : « Donne-moi le contenu de la caisse ! » Appuie sur le bouton panique, sous le comptoir à droite de la caisse.');
      }
    } else if (r.state === 'menace') {
      r.fig?.update(dt, false, 1);
      r.t -= dt;
      if (r.t <= 0) {
        // trop tard : il vide la caisse et se sauve
        const lost = this.cash;
        this.book('vol', 'Vol à la caisse', -lost);
        if (this.cash < ROB_FLOOR) this.book('assurance', 'Assurance (vol)', ROB_FLOOR - this.cash);
        this.robStat = { lost };
        r.state = 'fuite';
        g.sound?.play('decu');
        g.msg(`Le voleur a vidé la caisse : ${prix(lost)} de perdu. L’assurance te laisse ${prix(ROB_FLOOR)} pour continuer.`);
        this.save();
      }
    } else if (r.state === 'police') {
      // la sirène approche, l'auto-patrouille se gare devant la vitrine, puis le policier entre et marche jusqu'au voleur
      r.fig?.update(dt, false, 1);
      g.world.police?.tick(r.clock);
      if ((r.wait -= dt) > 0) { if (r.wait < 2) g.world.police?.set(true); }
      else if (!r.cop.group.visible) { r.cop.group.visible = true; g.world.police?.set(true); }
      else if (this.walk(r.cop, r.group.position.x - 0.55, r.group.position.z + 0.25, dt)) {
        r.state = 'arrete';
        this.robStat = { stopped: true };
        g.sound?.play('servi');
        g.msg('Le voleur est arrêté. Ta caisse est intacte.');
        this.save();
      }
    } else if (r.state === 'arrete') {
      // ils sortent ensemble
      g.world.police?.tick(r.clock);
      const a = this.walk(r, DOOR.x, DOOR.z, dt), b = this.walk(r.cop, DOOR.x + 0.4, DOOR.z, dt);
      if (a && b) { out(r); out(r.cop); g.world.police?.set(false); this.robbery = null; }
    } else if (r.state === 'fuite') {
      if (this.walk(r, DOOR.x, DOOR.z, dt * 1.8)) { out(r); this.robbery = null; }
    }
    // la sirène hurle tant que la police est là
    if (this.robbery && (r.state === 'police' || r.state === 'arrete') && (r.siren -= dt) <= 0) { r.siren = 2.5; g.sound?.play('sirene'); }
    // bandeau : le compte à rebours, bien visible
    const show = this.robbery && (r.state === 'vient' || r.state === 'menace' || r.state === 'police');
    el.className = show ? (r.state === 'police' ? 'on police' : 'on') : '';
    if (show) el.textContent = r.state === 'police' ? 'La police arrive…' : r.state === 'vient' ? 'VOL ! Bouton panique, sous le comptoir à droite de la caisse' : `VOL ! Bouton panique : ${Math.max(0, Math.ceil(r.t))} s`;
  }
  // ----- autobus : un organisme appelle la veille, le patron accepte ou refuse -----
  answerBus(ok) {
    if (!this.bus || this.bus.ok != null) return;
    this.bus.ok = !!ok;
    this.game.msg(ok ? `Autobus accepté : ${this.bus.n} clients de plus demain. Prévois du stock et du renfort.` : 'Autobus refusé : le groupe ira ailleurs.');
    this.save();
  }

  // ----- prix de vente, fixés par le joueur -----
  // prix normal, fixé par le patron
  basePrice(item, size = 6) {
    const p6 = this.prices[item.id] ?? item.p6;
    return size === 6 ? p6 : Math.round(p6 * (item.p12 / item.p6) * 100) / 100;
  }
  // prix demandé au client : le prix normal, moins le rabais s'il est en spécial
  priceOf(item, size = 6) {
    const p = this.basePrice(item, size), sp = this.specialOf(item);
    return sp ? Math.round(p * (100 - sp.pct)) / 100 : p;
  }
  setPrice(id, p6) {
    const p = Math.max(1, Math.min(30, Math.round(p6 * 4) / 4)); // par tranches de 25 cents
    if (p === this.prices[id]) return;
    this.prices[id] = p;
    this.sales[id] = { v: 0, r: 0 }; // on recompte ventes et refus à partir de ce nouveau prix
    this.refreshMenus();
    this.save();
  }
  // ----- le menu, composé par le patron -----
  // Reconstruit le menu du moment à partir du menu de départ, des retraits et des créations.
  applyMenu() {
    const off = new Set(this.menu.off);
    MENU.length = 0;
    for (const m of BASE_MENU) if (!off.has(m.id)) MENU.push(m);
    for (const c of this.menu.custom) { RECIPES[c.id] = c.meats; MENU.push(c); }
    this.specials = this.specials.filter((s) => MENU.some((m) => m.id === s.id)); // un sous-marin retiré n'est plus en spécial
  }
  // ----- sauces maison : un mélange de deux ou trois sauces de base, dans sa propre bouteille -----
  // Remet sur le comptoir (et dans la liste des sauces que les clients demandent) les sauces du patron.
  applySauces() {
    const g = this.game, props = g.props;
    for (let i = SAUCES.length - 1; i >= 0; i--) if (SAUCES[i].custom) SAUCES.splice(i, 1);
    const base = SAUCES.length;
    for (const ent of this.sauceEnts || []) {
      if (g.hands?.held === ent) g.hands.letGo();
      g.labels?.removeBottle(ent);
      const i = props.bottles.indexOf(ent);
      if (i >= 0) props.bottles.splice(i, 1);
      g.physics.remove(ent);
    }
    this.sauceEnts = this.menu.sauces.map((s, k) => {
      SAUCES.push(s);
      const ent = props.addBottle(s, base + k);
      g.labels?.addBottle(ent);
      return ent;
    });
  }
  // `d` : { id, name, base, ing: [ingrédients] }. Renvoie un message d'erreur, ou rien.
  saveSauce(d) {
    const name = String(d.name || '').replace(/[<>&"]/g, '').trim().slice(0, 26);
    const base = SAUCE_BASES.find((b) => b.id === d.base);
    const ing = (d.ing || []).map((id) => SAUCE_INGREDIENTS.find((x) => x.id === id)).filter(Boolean);
    if (!name) return 'Donne un nom à ta sauce.';
    if (!base) return 'Choisis la base de ta sauce.';
    if (ing.length < 1 || ing.length > 3) return 'Ajoute un, deux ou trois ingrédients.';
    if (SAUCES.some((s) => s.id !== d.id && s.name.toLowerCase() === name.toLowerCase())) return 'Ce nom de sauce existe déjà.';
    let it = this.menu.sauces.find((s) => s.id === d.id);
    if (!it) {
      if (this.menu.sauces.length >= MAX_SAUCES) return `Pas plus de ${MAX_SAUCES} sauces maison : le support est plein.`;
      it = { id: 'maison' + this.menu.nextSauce++, custom: true };
      this.menu.sauces.push(it);
    }
    const color = mixColor(base, ing);
    const dark = (c) => (Math.round(((c >> 16) & 255) * 0.6) << 16) | (Math.round(((c >> 8) & 255) * 0.6) << 8) | Math.round((c & 255) * 0.6);
    Object.assign(it, { name, base: base.id, ing: ing.map((x) => x.id), color, cap: dark(color) });
    delete it.mix;
    this.applySauces();
    this.save();
    return '';
  }
  removeSauce(id) {
    this.menu.sauces = this.menu.sauces.filter((s) => s.id !== id);
    for (const c of this.menu.custom) if (c.sauce === id) c.sauce = null; // les créations qui l'imposaient redeviennent « au choix »
    this.applySauces();
    this.save();
  }
  // Crée ou modifie une création. `d` : { id, name, meats, cheese, veg, grille, price, fair }. Renvoie un message d'erreur, ou rien.
  saveSub(d) {
    const name = String(d.name || '').replace(/[<>&"]/g, '').trim().slice(0, 24);
    const meats = Object.fromEntries(Object.entries(d.meats || {}).filter(([id, n]) => n > 0 && this.names[id]));
    const veg = (d.veg || []).filter((id) => id in VEG_PORTION);
    if (!name) return 'Donne un nom à ton sous-marin.';
    if (!Object.keys(meats).length && !veg.length) return 'Choisis au moins une viande ou un légume.';
    if (MENU.some((m) => m.id !== d.id && m.name.toLowerCase() === name.toLowerCase())) return 'Ce nom est déjà au menu.';
    let it = this.menu.custom.find((c) => c.id === d.id);
    if (!it) {
      if (this.menu.custom.length >= MAX_CREATIONS) return `Pas plus de ${MAX_CREATIONS} créations.`;
      it = { id: 'perso' + this.menu.next++, custom: true };
      this.menu.custom.push(it);
    }
    const sauce = SAUCES.find((s) => s.id === d.sauce) || null;
    const parts = [...Object.keys(meats), ...(d.cheese ? [d.cheese] : []), ...veg].map((id) => this.names[id].toLowerCase());
    if (sauce) parts.push('sauce ' + sauce.name.toLowerCase());
    // la description tient sur une ligne du tableau : on arrête la liste à un mot entier
    let desc = '';
    for (const p of parts) { if (desc && (desc + ', ' + p).length > 44) { desc += '…'; break; } desc += (desc ? ', ' : '') + p; }
    // p6 et p12 : le juste prix, celui que les clients trouvent normal. Le prix demandé, lui, est dans this.prices.
    Object.assign(it, { name, desc: desc[0].toUpperCase() + desc.slice(1), meats, cheese: d.cheese || null, sauce: sauce ? sauce.id : null, veg, grille: !!d.grille, p6: d.fair, p12: Math.round(d.fair * 1.57 * 100) / 100 });
    this.prices[it.id] = Math.max(1, Math.min(30, Math.round(d.price * 4) / 4));
    this.sales[it.id] = { v: 0, r: 0 };
    this.applyMenu();
    this.refreshMenus();
    this.save();
    return '';
  }
  removeSub(id) {
    if (MENU.length <= 1) return 'Il doit rester au moins un sous-marin au menu.';
    this.menu.custom = this.menu.custom.filter((c) => c.id !== id);
    delete this.prices[id];
    delete this.sales[id];
    this.applyMenu();
    this.refreshMenus();
    this.save();
    return '';
  }
  // Retire du menu un sous-marin de départ, ou le remet.
  toggleBase(id) {
    const i = this.menu.off.indexOf(id);
    if (i >= 0) this.menu.off.splice(i, 1);
    else if (MENU.length <= 1) return 'Il doit rester au moins un sous-marin au menu.';
    else this.menu.off.push(id);
    this.applyMenu();
    this.refreshMenus();
    this.save();
    return '';
  }
  refreshMenus() {
    const items = MENU.map((m) => {
      const sp = this.specialOf(m);
      return { ...m, p6: this.priceOf(m, 6), p12: this.priceOf(m, 12), special: sp ? { pct: sp.pct, was6: this.basePrice(m, 6), until: this.untilText(sp) } : null };
    });
    refreshMenuPrices(this.game.T, items);
    // l'affiche de la vitrine, lisible de la rue
    this.game.world?.poster?.set(items.filter((m) => m.special).map((m) => ({ name: m.name, price: prix(m.p6), pct: m.special.pct, until: m.special.until })));
  }
  count(id, key) {
    const s = this.sales[id] || (this.sales[id] = { v: 0, r: 0 });
    s[key]++;
  }
  // Le client lit le menu en arrivant au comptoir. Trop cher pour lui : il prend moins cher, ou il repart.
  acceptsPrice(c) {
    const fits = (item) => this.priceOf(item, c.order.size) <= (c.order.size === 6 ? item.p6 : item.p12) * c.budget + 0.05;
    if (fits(c.order.item)) return true;
    this.count(c.order.item.id, 'r');
    const wanted = c.order.item.name;
    const cheaper = MENU.filter((m) => m !== c.order.item && fits(m));
    if (cheaper.length && Math.random() < 0.6) {
      c.order = makeOrder(this.day, this, cheaper[Math.floor(Math.random() * cheaper.length)]);
      this.game.msg(`Client ${c.slot + 1} : « ${wanted}, c’est trop cher. Je vais prendre autre chose. »`);
      this.save();
      return true;
    }
    c.fig?.setMood(-1);
    this.line.splice(this.line.indexOf(c), 1);
    this.leaving.push(c);
    this.results.push({ score: 0, left: true, price: true });
    this.game.sound?.play('decu');
    this.game.msg(`Un client repart : « ${wanted}, c’est trop cher ! »`);
    this.save();
    return false;
  }

  startDay() {
    // le jeu a redémarré en pleine journée : elle continue où elle était
    const p = this.savedProg;
    this.savedProg = null;
    if (p && p.day === this.day) {
      Object.assign(this, { total: p.total, spawned: p.spawned, results: p.results || [], dayCash: p.dayCash || 0, dayTips: p.dayTips || 0, spent: p.spent || 0, plaintes: p.plaintes || { ok: 0, ko: 0 }, spDay: p.spDay || 0 });
      if (!p.open && p.spawned > 0) this.total = this.spawned; // resto déjà refermé : plus personne n'entre
      this.spawnIn = 3;
      this.running = true;
      this.setOpen(!!p.open);
      this.game.msg(`La journée continue : ${this.results.length} client${this.results.length > 1 ? 's' : ''} déjà passé${this.results.length > 1 ? 's' : ''} sur ${this.total}.`);
      return;
    }
    if (this.morning()?.day !== this.day) { try { localStorage.setItem(SAVE_KEY + '.matin', JSON.stringify(this.payload())); } catch { /* stockage indisponible */ } }
    // les clients repartis fâchés hier en ont parlé : autant de clients en moins aujourd'hui
    const less = this.lost?.day === this.day ? this.lost.n : 0;
    let extra = '';
    // spéciaux terminés : le prix normal revient
    const ended = this.specials.filter((s) => s.until < this.day);
    if (ended.length) {
      this.specials = this.specials.filter((s) => s.until >= this.day);
      extra += ` Spécial terminé : ${ended.map((s) => (MENU.find((m) => m.id === s.id)?.name || 'sous-marin') + ` (${s.sold} vendu${s.sold > 1 ? 's' : ''})`).join(', ')}.`;
    }
    this.spDay = 0;
    // autobus : une offre restée sans réponse est perdue ; un matin sur quatre, un organisme appelle pour demain
    if (this.bus && (this.bus.day < this.day || (this.bus.day === this.day && !this.bus.ok))) this.bus = null;
    if (this.bus?.day === this.day) extra += ` Aujourd’hui : l’autobus de ${this.bus.n} clients.`;
    else if (!this.bus && this.day >= 2 && Math.random() < BUS_CHANCE) {
      this.bus = { day: this.day + 1, n: 10 + Math.floor(Math.random() * 9), ok: null };
      extra += ` ☎ Un organisme appelle : un autobus de ${this.bus.n} clients demain. Réponds sur la tablette.`;
    }
    // un voleur aujourd'hui ? Jamais les deux premiers jours, jamais deux jours de suite.
    this.robStat = null;
    this.robAt = this.day >= 3 && this.lastRob < this.day - 1 && Math.random() < ROB_CHANCE ? Math.max(1, Math.floor(this.total * (0.3 + Math.random() * 0.4))) : -1;
    const ev = this.eventOf(this.day);
    if (ev) extra += ` ${ev.name} : journée achalandée.`;
    this.refreshMenus();
    this.total = Math.max(1, this.forecast(this.day) - less);
    this.plaintes = { ok: 0, ko: 0 };
    this.spawned = 0;
    this.results = [];
    this.dayCash = 0;
    this.dayTips = 0;
    this.spent = 0;
    this.spawnIn = 2.5;
    this.running = true;
    this.setOpen(false);
    this.game.msg(`${this.weekday(this.day).name}, jour ${this.day} : environ ${this.total} clients attendus${less ? ` (${less} de moins : plainte${less > 1 ? 's' : ''} mal réglée${less > 1 ? 's' : ''} hier)` : ''}. Le resto est fermé.${extra}`);
  }

  // ----- pancarte de la porte -----
  setOpen(v) {
    this.open = !!v;
    this.game.world.sign.set(this.open);
  }
  toggleOpen() {
    this.setOpen(!this.open);
    this.game.sound?.play('porte');
    if (this.open) {
      this.spawnIn = Math.min(this.spawnIn, 4);
      this.game.msg(`Ouvert ! ${this.total - this.spawned} clients attendus aujourd’hui.`);
    } else if (this.spawned > 0) {
      // fermer en cours de journée : plus personne n'entre, on finit ceux qui sont là
      this.total = this.spawned;
      this.game.msg('Fermé : tu finis les clients déjà entrés, puis la journée se termine.');
    } else this.game.msg('Le resto reste fermé.');
  }

  // Le client dont le billet est au premier plan.
  get active() {
    return this.selected && this.line.includes(this.selected) ? this.selected : null;
  }
  atCounter() {
    return this.line.filter((c) => c.slot != null);
  }
  select(c) {
    if (c && this.line.includes(c)) this.selected = c;
  }

  spawn() {
    const only = Math.random() < ONLY_CHANCE;
    const order = only ? onlyOrder() : makeOrder(this.day, this);
    // vrai modèle humain ; le personnage simplifié ne sert que si les modèles n'ont pas pu être chargés
    const fig = this.game.people ? this.game.people.make() : null;
    const group = fig ? fig.group : makeFigure();
    group.position.set(DOOR.x, 0, DOOR.z);
    // budget : ce client accepte de payer de 100 % à 150 % du prix habituel
    const budget = 1 + Math.random() * 0.5;
    const c = { group, fig, hit: fig ? fig.hit : group, order, budget, state: 'entre', phase: Math.random() * 6, result: null, slot: null, sandwich: null, readyAt: null, given: {},
      parts: [], // sous-marins déjà remis : { order, used, res }
      queue: !only && Math.random() < DOUBLE_CHANCE ? [makeOrder(this.day, this, null, true)] : [] }; // le deuxième sous-marin d'une commande double
    // temps généreux : 7 minutes pour un 6 pouces, 10 pour un 12 pouces
    c.patienceMax = (order.size === 6 ? 420 : 600) * Math.max(0.75, 1 - (this.day - 1) * 0.04) * (c.queue.length ? 1.7 : 1);
    c.patience = c.patienceMax;
    c.hit.userData.owner = { customer: c };
    if (this.bus?.day === this.day && this.bus.left > 0) { this.bus.left--; c.bus = true; } // un passager de l'autobus
    this.game.scene.add(group);
    this.line.push(c);
    this.spawned++;
    this.game.sound?.play('clochette');
  }

  // Le client libre qui attend ce type de commande (salade ou sous-marin) : le billet choisi d'abord.
  freeFor(salad) {
    const free = (c) => c && c.slot != null && c.state === 'commande' && !c.sandwich && !c.worker && !!c.order.salad === salad;
    return free(this.selected) ? this.selected : this.atCounter().find(free) || null;
  }

  // Un pain vient d'être ouvert : il devient le sous-marin du billet choisi (ou du premier client sans sous-marin).
  assign(s) {
    const bowl = !!s.bowl;
    let c = this.freeFor(bowl);
    if (c) {
      // commande double : si ce pain est celui du deuxième sous-marin (et pas du premier), le billet commence par celui-là
      if (c.queue.length && !this.fits(c.order, s) && this.fits(c.queue[0], s)) this.swapOrder(c);
      c.sandwich = s;
      s.owner = c;
      return c;
    }
    // commande double : le premier est déjà en route, celui-ci est le deuxième du même client
    const second = (x) => x && x.slot != null && x.state === 'commande' && !x.worker && x.queue.length && !x.sandwich2 && !!x.queue[0].salad === bowl;
    c = second(this.selected) ? this.selected : this.atCounter().find(second);
    if (!c) return null;
    c.sandwich2 = s;
    s.owner = c;
    return c;
  }
  // Ce pain (ou ce bol) est-il celui que cette commande demande ?
  fits(o, s) {
    if (!!o.salad !== !!s.bowl) return false;
    if (s.bowl) return true;
    const sum = s.summary();
    return sum.pain === o.bread.id && sum.taille === o.size;
  }
  // Commande double : le sous-marin en attente passe devant, l'autre attend. Les accompagnements suivent le billet du moment.
  swapOrder(c, k = 0) {
    const cur = c.order, next = c.queue[k];
    Object.assign(next, { sides: cur.sides, trio: cur.trio, here: cur.here });
    c.queue[k] = cur;
    c.order = next;
  }
  // La commande que ce sous-marin doit remplir, chez son client.
  orderOf(c, s) {
    return s === c.sandwich2 && c.queue.length ? c.queue[0] : c.order;
  }

  // Pastilles numérotées affichées au-dessus des clients servis et de leurs sous-marins.
  tags() {
    const out = [];
    if (this.robbery && this.robbery.state !== 'arrete') out.push({ key: this.robbery, text: 'VOLEUR', small: true, color: '#d2412f', x: this.robbery.group.position.x, y: 1.95, z: this.robbery.group.position.z });
    if (this.robbery?.cop?.group.visible) out.push({ key: this.robbery.cop, text: 'POLICE', small: true, color: '#1b4fd6', x: this.robbery.cop.group.position.x, y: 1.95, z: this.robbery.cop.group.position.z });
    for (const c of this.complaints) out.push({ key: c, text: '!', color: '#d2412f', x: c.group.position.x, y: 1.93, z: c.group.position.z });
    for (const c of this.atCounter()) {
      out.push({ key: c, text: String(c.slot + 1), color: SLOT_COLORS[c.slot], x: c.group.position.x, y: 1.93, z: c.group.position.z });
      const s = c.sandwich;
      for (const x of [s, c.sandwich2]) if (x && !x.ent.dead) out.push({ key: x, text: String(c.slot + 1), color: SLOT_COLORS[c.slot], x: x.group.position.x, y: x.group.position.y + 0.13, z: x.group.position.z });
    }
    return out;
  }

  walk(c, gx, gz, dt) {
    const p = c.group.position, speed = 1.35 * dt;
    let dx = 0, dz = 0;
    if (Math.abs(p.x - gx) > 0.02) {
      if (p.z < 0.5 && gz < 0.5) dx = gx - p.x;
      else if (Math.abs(p.z - LANE) > 0.02) dz = LANE - p.z;
      else dx = gx - p.x;
    } else dz = gz - p.z;
    const d = Math.abs(dx) + Math.abs(dz);
    const moving = d > 0.02;
    if (moving) {
      const step = Math.min(speed, d);
      p.x += Math.sign(dx) * Math.min(Math.abs(dx), step);
      p.z += Math.sign(dz) * Math.min(Math.abs(dz), step);
      c.group.rotation.y = Math.atan2(dx, dz);
      c.phase += dt * 8;
    }
    if (c.fig) c.fig.update(dt, moving, 1.35);
    else {
      const sw = moving ? Math.sin(c.phase) * 0.55 : 0;
      for (const l of c.group.userData.limbs) {
        l.hip.rotation.x = sw * l.sx;
        l.sh.rotation.x = -sw * l.sx * 0.7;
      }
    }
    return !moving;
  }

  update(dt) {
    if (!this.running) return;
    this.clock = (this.clock || 0) + dt;
    // sauvegarde régulière : l'avancement de la journée est toujours à jour
    if ((this.autosave = (this.autosave || 0) + dt) > 4) { this.autosave = 0; this.save(); }
    // arrivées
    // un vol : tout le monde fige tant que le voleur est là
    if (this.robAt >= 0 && !this.robbery && this.open && this.spawned >= this.robAt) this.startRobbery();
    if (this.robbery) {
      this.updateRobbery(dt);
      this.drawTicket();
      return;
    }
    // l'autobus : vers le milieu de la journée, tout le groupe entre à la file
    const bus = this.bus && this.bus.day === this.day && this.bus.ok ? this.bus : null;
    if (bus && !bus.came && this.open && this.spawned >= Math.floor((this.total - bus.n) * 0.4)) {
      Object.assign(bus, { came: true, left: bus.n, gone: 0 });
      this.spawnIn = Math.min(this.spawnIn, 2);
      this.game.sound?.play('clochette');
      this.game.msg(`L’autobus arrive : ${bus.n} clients d’un coup !`);
    }
    if (this.open && this.spawned < this.total && this.line.length < 5) {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0) {
        this.spawn();
        this.spawnIn = this.nextArrival();
      }
    }
    // places libres au comptoir : attribuées dans l'ordre d'arrivée, 3 clients servis en même temps
    for (const c of this.line) {
      if (c.slot != null) continue;
      const free = [0, 1, 2].find((i) => !this.line.some((o) => o.slot === i));
      if (free === undefined) break;
      c.slot = free;
      if (c.order.only) {
        // un seul article : pas de sous-marin, il va droit à la caisse
        c.state = 'paie';
        c.result = { score: 100, notes: [], tip: 0, stars: 5 };
        this.game.msg(`Client ${c.slot + 1} : « Juste ${c.order.sides[0].key === 'chips' ? 'des croustilles' : c.order.sides[0].key === 'verres' ? 'un breuvage' : 'un ' + c.order.label.toLowerCase()}, s’il vous plaît. » Il attend à la caisse.`);
      }
    }
    for (const c of this.line) {
      if (c.sandwich?.ent.dead) c.sandwich = null; // sous-marin jeté
      if (c.sandwich2?.ent.dead) c.sandwich2 = null;
      // commande double : il ne reste que le deuxième en route, il devient le sous-marin du moment
      if (!c.sandwich && c.sandwich2 && c.queue.length) { this.swapOrder(c); c.sandwich = c.sandwich2; c.sandwich2 = null; }
      else if (c.sandwich2 && !c.queue.length) { c.sandwich2.owner = null; c.sandwich2 = null; }
    }
    // un sous-marin sans client (ouvert avant son tour, ou son client est parti) va au client qui en attend un
    for (const s of this.game.sandwiches) {
      if (s.ent.dead) continue;
      const o = s.owner;
      if (o && (!this.line.includes(o) || (o.sandwich !== s && o.sandwich2 !== s))) s.owner = null;
      if (!s.owner) this.assign(s);
    }
    if (!this.active || this.active.slot == null)
      this.selected = this.line.find((c) => c.slot != null && c.state === 'commande' && !c.worker) || this.line.find((c) => c.slot != null && c.state === 'commande') || this.line.find((c) => c.slot != null) || null;
    // un employé vient de prendre mon client : mon billet passe au client libre suivant
    if (this.active?.worker && !this.active.sandwich) {
      const mine = this.line.find((c) => c.slot != null && c.state === 'commande' && !c.worker);
      if (mine) this.selected = mine;
    }
    // ceux dont le sous-marin est emballé (ou déjà servi) passent à la caisse, dans l'ordre où ils sont prêts
    // commande double : il vient à la caisse dès qu'un de ses deux sous-marins est emballé, et il y reste jusqu'au deuxième
    const ready = this.line.filter((c) => c.slot != null && (c.state === 'paie' || c.sandwich?.wrapped || c.sandwich2?.wrapped || (c.state === 'commande' && c.parts.length > 0)));
    for (const c of this.line) c.readyAt = ready.includes(c) ? (c.readyAt ?? this.clock) : null;
    ready.sort((a, b) => a.readyAt - b.readyAt);
    let q = 0;
    for (const c of [...this.line]) {
      let gx, gz = COUNTER_Z;
      const waiting = c.slot == null;
      if (waiting) ({ x: gx, z: gz } = QUEUE[Math.min(q++, QUEUE.length - 1)]);
      else if (ready.includes(c)) gx = REGISTER_X - ready.indexOf(c) * 0.6;
      else gx = SLOT_X[c.slot];
      const arrived = this.walk(c, gx, gz, dt);
      if (arrived) c.group.rotation.y = Math.PI; // face à l'employé
      if (!waiting && arrived && c.state === 'entre') {
        if (!c.redo && !this.acceptsPrice(c)) continue; // trop cher : il est reparti
        c.state = 'commande';
        c.orderedAt = this.clock;
        const lieu = c.order.here ? 'pour manger ici' : 'pour emporter';
        const dit = say(c.order) + (c.queue.length ? `, et ${say(c.queue[0])}` : '') + (c.order.trio ? ', en trio' : '');
        this.game.msg(`Client ${c.slot + 1} : « ${dit[0].toUpperCase() + dit.slice(1)}, ${lieu}. »`);
      }
      if (c.state === 'commande' || (waiting && arrived)) c.patience -= dt * (waiting ? 0.15 : 1);
      c.fig?.setMood(this.mood(c));
      if (c.patience <= 0 && c.state !== 'paie') this.walkOut(c);
    }
    // en salle : marcher jusqu'à sa chaise, s'asseoir, manger, puis se lever et sortir
    this.eating = this.eating.filter((c) => {
      const s = c.seat;
      if (!c.seated) {
        if (!this.walk(c, s.x, s.z, dt)) return true;
        c.seated = true;
        c.group.position.set(s.px, 0, s.pz);
        c.group.rotation.y = s.ry;
        c.fig.sit(true);
        c.meal = this.mealMesh(c);
        return true;
      }
      c.fig.update(dt, false, 1);
      c.fig.setMood(this.mood(c));
      // quelques bouchées, et le client mal servi se lève pour se plaindre
      if (c.willComplain && c.eat > 6) {
        c.fig.sit(false);
        this.leaveTray(c);
        c.group.position.set(s.x, 0, s.z);
        this.startComplaint(c);
        return false;
      }
      if ((c.eat += dt) < EAT_SECONDS) return true;
      c.fig.sit(false);
      this.leaveTray(c);
      c.group.position.set(s.x, 0, s.z);
      this.leaving.push(c);
      return false;
    });
    // départs
    // plaintes : le client mécontent revient au bout du comptoir et attend qu'on s'occupe de lui
    for (const c of [...this.complaints]) {
      const k = c.complaint;
      if (!this.walk(c, COMPLAINT_X, COUNTER_Z + this.complaints.indexOf(c) * 0.6, dt)) continue;
      c.group.rotation.y = Math.PI;
      c.fig?.setMood(-1);
      if (!k.told) {
        k.told = true;
        this.game.sound?.play('clochette');
        this.game.msg(`Un client revient se plaindre : « ${k.text} » Touche-le, au bout du comptoir.`);
      }
      if ((k.wait += dt) > COMPLAIN_PATIENCE) this.settle(c, false, 'Le client mécontent est reparti fâché : personne ne s’est occupé de lui.');
    }
    this.leaving = this.leaving.filter((c) => {
      // « pour emporter » : quelques pas vers la porte, puis il fait demi-tour
      if (c.willComplain && (c.complainIn -= dt) <= 0) { this.startComplaint(c); return false; }
      if (!this.walk(c, DOOR.x, DOOR.z, dt)) return true;
      c.group.removeFromParent();
      c.fig?.dispose();
      return false;
    });
    if (this.spawned >= this.total && !this.line.length && !this.leaving.length && !this.eating.length && !this.complaints.length) this.endDay();
    this.drawTicket();
    this.drawPos();
  }

  // Humeur de −1 (fâché) à +1 (ravi) : selon la note une fois servi, selon la patience avant.
  // Ingrédients de la commande qu'on ne peut plus fournir : bac vide et pas assez sur le sous-marin.
  shortages(c) {
    const have = c.sandwich?.summary().morceaux || {};
    const out = Object.keys(c.order.needs).filter((id) => this.game.inv.get(id) <= 0 && (have[id] || 0) < c.order.needs[id]);
    const pain = 'pain_' + c.order.bread.id;
    if (c.order.salad) { if (!c.sandwich && this.game.inv.get('x_bols') <= 0) out.push('x_bols'); }
    else if (!c.sandwich && this.game.inv.get(pain) <= 0 && !this.game.props.loaves.some((l) => !l.dead && l.bread === c.order.bread)) out.push(pain);
    return out;
  }

  mood(c) {
    if (c.result) return c.result.rupture ? -1 : c.result.score >= 80 ? 1 : c.result.score >= 60 ? 0.4 : -1;
    if (c.state === 'commande' && this.shortages(c).length) return -0.8; // « vous n'en avez plus ? »
    const r = c.patience / c.patienceMax;
    return r > 0.5 ? 0.15 : r > 0.2 ? 0.15 - ((0.5 - r) / 0.3) * 0.85 : -1;
  }

  walkOut(c) {
    c.fig?.setMood(-1);
    this.line.splice(this.line.indexOf(c), 1);
    if (c.sandwich) c.sandwich.owner = null;
    if (c.bus && this.bus) this.bus.gone = (this.bus.gone || 0) + 1; // un passager reparti sans manger : pas de prime de groupe
    if (c.sandwich2) { c.sandwich2.owner = null; c.sandwich2 = null; }
    this.leaving.push(c);
    this.results.push({ score: 0, left: true });
    this.game.sound?.play('decu');
    this.game.msg('Un client est parti sans être servi.');
  }

  // ----- remettre le sous-marin emballé au client -----
  canServe(c) {
    return c.slot != null && c.state === 'commande';
  }
  serve(c, sandwich) {
    // le sous-marin remis devient celui de ce client, même si c'était celui d'un autre billet
    for (const o of this.line) {
      if (o.sandwich === sandwich && o !== c) o.sandwich = null;
      if (o.sandwich2 === sandwich && o !== c) o.sandwich2 = null;
    }
    // commande double : on peut remettre les deux sous-marins dans l'ordre qu'on veut. Celui-ci est comparé aux
    // deux commandes, et compté pour celle qu'il remplit le mieux.
    if (c.queue.length) {
      const sum0 = sandwich.summary(), note = (o) => evaluate(o, sum0, this.names).score;
      let best = -1, top = note(c.order);
      c.queue.forEach((q, i) => { const n = note(q); if (n > top) { top = n; best = i; } });
      if (best >= 0) this.swapOrder(c, best);
    }
    // l'autre sous-marin du client, s'il est déjà en route, reste le sien pour la commande suivante
    const keep = [c.sandwich, c.sandwich2].find((x) => x && x !== sandwich && !x.ent.dead) || null;
    c.sandwich = sandwich;
    c.sandwich2 = null;
    const res = evaluate(c.order, sandwich.summary(), this.names);
    const speed = Math.max(0, c.patience / c.patienceMax);
    res.tip = res.score >= 60 ? +(c.order.price * 0.25 * ((res.score - 60) / 40) * (0.5 + 0.5 * speed)).toFixed(2) : 0;
    res.stars = Math.max(1, Math.round(res.score / 20));
    // rupture de stock : le client le dit et le pourboire saute
    const out = this.shortages(c);
    if (out.length) {
      res.notes.unshift(`Rupture de stock : ${out.map((id) => this.names[id].toLowerCase()).join(', ')}`);
      res.tip = 0;
      res.score = Math.max(0, res.score - 25); // un client qui n'a pas ce qu'il a commandé repart déçu
      res.stars = Math.max(1, Math.round(res.score / 20));
      res.rupture = true;
    }
    c.parts.push({ order: c.order, used: sandwich.summary(), res }); // ce qui est remis, tant que ce n'est pas encaissé
    c.sandwich = null;
    this.game.sound?.play(res.score >= 60 ? 'servi' : 'decu');
    const g = this.game;
    g.sandwiches.splice(g.sandwiches.indexOf(sandwich), 1);
    g.physics.remove(sandwich.ent);
    if (c.queue.length) {
      // commande double : il reste un sous-marin à faire, le billet passe au suivant
      const next = c.queue.shift();
      Object.assign(next, { sides: c.order.sides, trio: c.order.trio, here: c.order.here });
      c.order = next;
      c.sandwich = keep;
      c.orderedAt = this.clock;
      g.msg(`Premier remis : ${res.score} %. Il lui en faut un deuxième : ${say(next)}.`);
      return res;
    }
    if (keep) keep.owner = null;
    let all = res;
    if (c.parts.length > 1) {
      // la note de la commande : la moyenne des sous-marins, les pourboires additionnés
      const rs = c.parts.map((p) => p.res), score = Math.round(rs.reduce((n, r) => n + r.score, 0) / rs.length);
      all = { score, notes: rs.flatMap((r, i) => r.notes.map((n) => `N° ${i + 1} : ${n}`)), tip: +rs.reduce((n, r) => n + r.tip, 0).toFixed(2), stars: Math.max(1, Math.round(score / 20)), rupture: rs.some((r) => r.rupture) };
    }
    c.result = all;
    c.state = 'paie';
    g.msg(`Note : ${all.score} % ${'★'.repeat(all.stars)}${'☆'.repeat(5 - all.stars)} — encaisse à la caisse`);
    return res;
  }

  // ----- accompagnements : remis au client une fois qu'il est à la caisse -----
  canGive(c) {
    return c.slot != null && (c.state === 'paie' || (c.state === 'commande' && !!c.sandwich?.wrapped));
  }
  wantsSide(c, def) {
    return c.order.sides.some((sd) => sd.key === def.key && (!sd.flavor || !def.flavor || sd.flavor === def.flavor)) && !c.given[def.key];
  }
  // Le client attend ce genre d'article, mais une autre sorte : laquelle ?
  otherFlavor(c, def) {
    const sd = c.order.sides.find((x) => x.key === def.key && !c.given[x.key]);
    return sd && sd.flavor && def.flavor && sd.flavor !== def.flavor ? sd : null;
  }
  // Rabais du trio : accordé quand les croustilles et la boisson sont toutes deux remises.
  trioOff(c) {
    return c.order.trio && c.order.sides.every((sd) => c.given[sd.key]) ? TRIO_DISCOUNT : 0;
  }
  giveSide(c, def) {
    c.given[def.key] = (c.given[def.key] || 0) + 1;
    this.game.sound?.play('servi');
    this.game.msg(`${def.name} remis au client ${c.slot + 1}.`);
  }
  // L'addition : le sous-marin plus les accompagnements réellement remis.
  billOf(c) {
    const subs = c.parts.reduce((n, p) => n + p.order.price, 0);
    return Math.round((subs + c.order.sides.reduce((n, sd) => n + (c.given[sd.key] ? sd.price : 0), 0) - this.trioOff(c)) * 100) / 100;
  }

  // ----- caisse -----
  checkout() {
    const c = this.line.filter((o) => o.state === 'paie').sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0))[0];
    if (!c) {
      this.game.msg('Rien à encaisser pour le moment.');
      return false;
    }
    const r = c.result;
    const missing = c.order.sides.filter((sd) => !c.given[sd.key]);
    if (c.order.only && missing.length) {
      // venu pour un seul article : on le lui remet d'abord ; s'il n'y en a plus, il repart les mains vides
      if (this.game.inv.get(missing[0].id) > 0 || this.game.hands?.item?.id === missing[0].id) {
        this.game.msg(`Remets d’abord : ${missing[0].name.toLowerCase()}.`);
        return false;
      }
      Object.assign(r, { score: 0, stars: 1, rupture: true, notes: [`Rupture de stock : ${missing[0].name.toLowerCase()}`] });
    } else if (missing.length) {
      r.score = Math.max(0, r.score - 8 * missing.length);
      r.tip = +(r.tip * Math.max(0, 1 - 0.3 * missing.length)).toFixed(2);
      r.notes.push(`Oublié : ${missing.map((sd) => sd.name.toLowerCase()).join(', ')}`);
    }
    for (const p of c.parts) this.book('vente', p.order.salad ? p.order.label : `${p.order.item.name} ${p.order.size} po`, p.order.price); // refait gratuitement : 0 $, rien au journal
    for (const sd of c.order.sides) if (c.given[sd.key]) this.book('vente', sd.name, sd.price);
    if (this.trioOff(c)) this.book('vente', 'Rabais trio', -this.trioOff(c));
    if (r.tip) this.book('pourboire', `Pourboire (${c.order.item.name})`, r.tip);
    this.dayCash += this.billOf(c);
    this.dayTips += r.tip;
    if (!c.redo) {
      c.resRef = { score: r.score };
      this.results.push(c.resRef);
      for (const p of c.parts) this.count(p.order.item.id, 'v');
      for (const p of c.parts) if (p.order.special) { const sp = this.specials.find((s) => s.id === p.order.item.id); if (sp) sp.sold++; this.spDay++; }
      c.paid = this.billOf(c);
      // mal servi : une fois sur deux, il reviendra se plaindre
      if (!c.order.only && c.parts.length && r.score < 60 && Math.random() < COMPLAIN_CHANCE) Object.assign(c, { willComplain: true, complainIn: 2.5 });
    }
    this.game.sound?.play('caisse');
    this.line.splice(this.line.indexOf(c), 1);
    this.seatOrLeave(c);
    // un sous-marin refait pour une plainte : s'il est bon, la plainte est réglée
    if (c.redo) { this.settle(c, r.score >= 60, r.score >= 60 ? `Sous-marin refait (${r.score} %) : le client repart satisfait.` : `Sous-marin refait, encore raté (${r.score} %) : le client repart fâché.`); this.save(); return true; }
    this.game.msg(`Encaissé : ${prix(this.billOf(c))}${r.tip ? ` + ${prix(r.tip)} de pourboire` : ''}${missing.length ? ` — oublié : ${missing.map((sd) => sd.name.toLowerCase()).join(', ')}` : ''}`);
    this.save();
    return true;
  }

  // ----- plaintes : le client mal servi revient, et le patron choisit comment le satisfaire -----
  startComplaint(c) {
    c.willComplain = false;
    const notes = (c.result?.notes || []).slice(0, 2).join(' · ');
    const score = c.result?.score ?? 0;
    c.complaint = { text: notes || 'Ce n’était pas bon', score, wait: 0, told: false, level: score >= SORRY_MIN ? 'petite faute' : score >= GIFT_MIN ? 'faute moyenne' : 'faute grave' };
    this.complaints.push(c);
  }
  // Fin d'une plainte. Réglée : la note du client remonte. Perdue : zéro, et un client de moins demain.
  settle(c, ok, text) {
    const i = this.complaints.indexOf(c);
    if (i >= 0) { this.complaints.splice(i, 1); this.leaving.push(c); }
    c.complaint = null;
    c.willComplain = false;
    if (c.resRef) c.resRef.score = ok ? Math.max(c.resRef.score, c.redo ? c.result.score : 75) : 0;
    this.plaintes[ok ? 'ok' : 'ko']++;
    if (!ok) { const d = this.day + 1; this.lost = { day: d, n: (this.lost?.day === d ? this.lost.n : 0) + 1 }; }
    c.result = { ...(c.result || {}), score: ok ? 85 : 0, rupture: false };
    c.fig?.setMood(ok ? 1 : -1);
    c.redo = false;
    if (text) this.game.msg(text);
    this.save();
  }
  // Les choix offerts au patron. Excuses et cadeau ne s'essaient qu'une fois ; refaire et rembourser règlent toujours.
  complaintOptions(c) {
    const k = c.complaint, inv = this.game.inv, out = [];
    if (!k) return out;
    if (!k.sorry) out.push({ kind: 'sorry', label: 'S’excuser', run: () => {
      k.sorry = true;
      if (k.score >= SORRY_MIN) this.settle(c, true, '« Bon, ça arrive. Merci. » Plainte réglée.');
      else this.game.msg('« Des excuses, ça ne suffit pas. » Le client attend autre chose.');
    } });
    if (!k.gift) for (const sd of [SIDES[0], SIDES[2]]) {
      if (inv.get(sd.id) <= 0) continue;
      out.push({ kind: 'gift', label: `Offrir ${sd.key === 'biscuits' ? 'un biscuit' : 'une boisson'}`, run: () => {
        k.gift = true;
        inv.add(sd.id, -1);
        if (k.score >= GIFT_MIN) this.settle(c, true, '« C’est gentil, merci. » Plainte réglée.');
        else this.game.msg('« Merci, mais ça ne règle pas mon problème. » Le client attend autre chose.');
      } });
    }
    out.push({ kind: 'redo', label: 'Refaire son sous-marin, gratuit', run: () => this.startRedo(c) });
    out.push({ kind: 'refund', label: `Rembourser ${prix(c.paid || 0)}`, run: () => {
      if (this.cash < (c.paid || 0)) { this.game.msg('Pas assez d’argent en caisse pour rembourser.'); return; }
      this.book('remboursement', 'Remboursement (plainte)', -(c.paid || 0));
      this.dayCash -= c.paid || 0;
      this.settle(c, true, `Remboursé : ${prix(c.paid || 0)}. Le client repart satisfait.`);
    } });
    return out;
  }
  // Le client reprend place dans la file avec le même sous-marin à refaire, sans rien payer.
  startRedo(c) {
    const i = this.complaints.indexOf(c);
    if (i < 0) return;
    this.complaints.splice(i, 1);
    const worst = [...c.parts].sort((a, b) => a.res.score - b.res.score)[0];
    c.complaint = null;
    Object.assign(c, { order: { ...worst.order, sides: [], trio: false, price: 0, here: false }, queue: [], parts: [], given: {}, result: null, state: 'entre', slot: null, sandwich: null, readyAt: null, worker: null, cashWait: 0, redo: true });
    c.patienceMax = c.patience = 420;
    this.line.push(c);
    this.game.msg('Le client attend au comptoir : refais son sous-marin, c’est gratuit.');
  }
  // L'employé à la caisse règle ce qu'il peut : des excuses pour une petite faute, un biscuit pour une faute moyenne.
  staffComplaint(c, name) {
    const k = c.complaint;
    if (!k) return;
    k.staff = true;
    const opts = this.complaintOptions(c);
    const pick = k.score >= SORRY_MIN ? opts.find((o) => o.kind === 'sorry') : k.score >= GIFT_MIN ? opts.find((o) => o.kind === 'gift') : null;
    if (pick) pick.run();
    if (c.complaint) this.game.msg(`${name} ne peut pas régler cette plainte (${k.level}) : à toi de refaire ou de rembourser.`);
  }

  // Après la caisse : « sur place » va s'asseoir à une chaise libre ; « pour emporter » (ou salle pleine) sort.
  seatOrLeave(c) {
    const seat = c.order.here && c.fig?.sit ? SEATS.find((s) => !this.eating.some((e) => e.seat === s) && !this.trays.some((t) => t.seat === s)) : null;
    if (!seat) { this.leaving.push(c); return; }
    Object.assign(c, { seat, eat: 0, seated: false });
    this.eating.push(c);
  }
  // Le client a fini : il laisse son plateau (papier froissé, bol vide). La place reste prise tant qu'il est là.
  leaveTray(c) {
    const m = c.meal;
    if (!m) return;
    c.meal = null;
    for (const f of m.userData.food) f.removeFromParent();
    m.userData.rest.visible = true;
    const tray = { seat: c.seat, mesh: m, taken: false };
    m.userData.owner = { tray };
    this.trays.push(tray);
  }
  tableOf(seat) {
    return Math.floor(SEATS.indexOf(seat) / 2) + 1;
  }
  clearTray(tray, quiet) {
    const i = this.trays.indexOf(tray);
    if (i < 0) return false;
    this.trays.splice(i, 1);
    tray.mesh.removeFromParent();
    this.game.sound?.play('depose');
    if (!quiet) this.game.msg(`Plateau ramassé : la table ${this.tableOf(tray.seat)} a une place libre.`);
    return true;
  }
  clearTrays() {
    for (const t of this.trays) t.mesh.removeFromParent();
    this.trays = [];
  }
  // Le plateau posé devant le client assis : son sous-marin emballé, ou son bol de salade.
  mealMesh(c) {
    const s = c.seat, g = new THREE.Group();
    g.position.set(s.mx, 0.772, s.mz);
    g.rotation.y = s.ry + Math.PI / 2 + (Math.random() - 0.5) * 0.3;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.28), new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.6 }));
    tray.position.y = 0.006;
    const food = c.order.salad
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.112, 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.35 }))
      : new THREE.Mesh(new THREE.CapsuleGeometry(0.04, c.order.size === 12 ? 0.2 : 0.08, 6, 14).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.game.T.paper, roughness: 0.9 }));
    food.position.y = c.order.salad ? 0.037 : 0.052;
    g.userData.food = c.order.salad ? [] : [food];
    if (c.order.salad) {
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.122, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9ccc5a, roughness: 0.7 }));
      top.position.y = 0.058;
      g.add(top);
      g.userData.food.push(top);
    }
    // ce qui restera après le repas : le papier froissé
    const rest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.034, 0), new THREE.MeshStandardMaterial({ map: this.game.T.paper, roughness: 0.95, flatShading: true }));
    rest.position.set(c.order.salad ? 0.13 : 0.03, 0.04, c.order.salad ? 0.1 : 0.02);
    rest.visible = false;
    g.userData.rest = rest;
    for (const m of [tray, food, rest]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    this.game.scene.add(g);
    return g;
  }

  endDay() {
    this.running = false;
    this.setOpen(false);
    this.clearTrays(); // ménage du soir
    // l'autobus : tout le groupe a été servi, l'organisme laisse une prime
    let busInfo = null;
    if (this.bus && this.bus.day === this.day && this.bus.came) {
      const prime = this.bus.gone ? 0 : BUS_BONUS * this.bus.n;
      if (prime) { this.book('vente', 'Prime de groupe (autobus)', prime); this.dayCash += prime; }
      busInfo = { n: this.bus.n, gone: this.bus.gone || 0, prime };
    }
    if (this.bus && this.bus.day <= this.day) this.bus = null;
    const salaires = this.game.staff?.payDay() || 0; // les salaires sortent de la caisse, ligne par ligne au journal
    const served = this.results.filter((r) => !r.left);
    const avg = served.length ? Math.round(served.reduce((a, r) => a + r.score, 0) / served.length) : 0;
    const summary = {
      jour: this.day, clients: this.total, servis: served.length, partis: this.results.length - served.length,
      tropCher: this.results.filter((r) => r.price).length, plaintesOk: this.plaintes.ok, plaintesKo: this.plaintes.ko, vol: this.robStat, speciaux: this.spDay || 0, bus: busInfo,
      ventes: this.dayCash, pourboires: this.dayTips, achats: this.spent || 0, salaires, noteMoyenne: avg, caisse: this.cash,
    };
    this.best = Math.max(this.best, avg);
    this.day++;
    this.save();
    this.ticketEl.classList.remove('on');
    this.game.onDayEnd?.(summary);
  }

  // ----- billet de commande, mis à jour en direct -----
  drawTicket() {
    const c = this.active;
    // commande de deux sous-marins encore à faire : billet large, une colonne par sous-marin
    this.ticketEl.classList.toggle('duo', !!c && c.state === 'commande' && c.queue.length > 0);
    if (this.running) this.statsEl.textContent = `${this.weekday(this.day).name} · Jour ${this.day} · Client ${Math.min(this.results.length + 1, this.total)}/${this.total} · ${prix(this.cash)}`;
    if (!c || (c.state === 'entre' && this.atCounter().length < 2)) {
      // resto fermé, personne en salle : on rappelle quoi faire
      if (!this.open && this.running && !this.line.length && !this.spawned) {
        const pans = this.game.prep?.list().pans.length || 0, onBoard = this.game.prep?.busy ? 1 : 0;
        const waiting = (this.game.delivery?.alive().length || 0) + pans + onBoard;
        const low = waiting ? 0 : Object.values(this.game.FOOD).filter((f) => this.game.inv.get(f.id) <= 8).length;
        const html = '<h2>Resto fermé</h2><p class="rest" style="display:block">' + (waiting ? `Livraison à préparer (${waiting}) : planche du comptoir arrière, couteau de chef, puis bacs.` : low ? `${low} bac${low > 1 ? 's' : ''} presque vide${low > 1 ? 's' : ''} : commande sur la tablette du comptoir arrière.` : 'Les bacs sont garnis.') + '</p><p class="tip">➜ ' + (waiting ? 'Range la livraison, puis ouvre' : low ? 'Fais ton inventaire, puis retourne la pancarte' : 'Retourne la pancarte de la porte pour ouvrir') + '</p>';
        if (html !== this.ticketHtml) { this.ticketHtml = html; this.ticketEl.innerHTML = html; }
        this.ticketEl.classList.add('on');
      } else this.ticketEl.classList.remove('on');
      return;
    }
    const o = c.order, s = c.sandwich;
    const sum = s ? s.summary() : null;
    // `rest` : ce qui manque encore, affiché en clair sur téléphone même billet replié
    const rest = [];
    const row = (ok, text) => {
      if (!ok) rest.push(text.split('<b>').join(' ').split('</b>').join(''));
      return `<li class="${ok ? 'ok' : ''}">${text}</li>`;
    };
    const others = this.atCounter();
    const mark = (x) => (x.state === 'paie' ? ' $' : x.state === 'entre' ? ' …' : '');
    let html = others.length > 1
      ? '<div class="chips">' + others.map((x) => `<button type="button" data-slot="${x.slot}" class="${x === c ? 'on' : ''}" style="--c:${SLOT_COLORS[x.slot]}">${x.slot + 1}${mark(x)}</button>`).join('') + '</div>'
      : '';
    const nSubs = c.parts.length + c.queue.length + (c.state === 'paie' ? 0 : 1);
    const rang = nSubs > 1 ? (c.state === 'paie' ? ` · ${nSubs} sous-marins` : ` · ${c.parts.length + 1} de ${nSubs}`) : '';
    html += `<h2><i class="num" style="--c:${SLOT_COLORS[c.slot]}">${c.slot + 1}</i>${o.salad || o.only ? o.label : o.item.name} <span>${o.only ? 'un seul article' : (o.salad ? 'bol' : o.size + ' po') + rang + (o.trio ? ' · TRIO' : '') + (o.special ? ' · SPÉCIAL' : '')} · ${c.redo ? 'À REFAIRE, gratuit' : o.here ? 'sur place' : 'pour emporter'}</span></h2>`;
    if (c.state === 'paie' && o.only) {
      const due = o.sides.filter((sd) => !c.given[sd.key]);
      html += '<ul>' + (due.length ? due.map((sd) => `<li>${sd.name} à remettre</li>`).join('') : '<li class="ok">Remis au client</li>') + `</ul><p class="pay">À encaisser : ${prix(due.length ? o.sides[0].price : this.billOf(c))}</p>`;
      html += `<p class="tip">➜ ${due.length ? `Prends ${due[0].name.toLowerCase()} à côté de la caisse et remets-le au client` : 'Encaisse à la caisse'}</p>`;
    } else if (c.state === 'paie') {
      const r = c.result;
      html += `<p class="score">${r.score} % ${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</p><ul>`;
      html += r.notes.length ? r.notes.slice(0, 6).map((n) => `<li class="bad">${n}</li>`).join('') : '<li class="ok">Commande parfaite</li>';
      const due = o.sides.filter((sd) => !c.given[sd.key]);
      html += due.map((sd) => `<li>${sd.name} à remettre</li>`).join('');
      html += `</ul><p class="pay">À encaisser : ${prix(this.billOf(c))}${r.tip ? ` + ${prix(r.tip)}` : ''}</p>`;
      if (due.length) html += `<p class="tip">➜ Remets ${due.map((sd) => sd.name.toLowerCase()).join(', ')} avant d’encaisser</p>`;
    } else {
      const titre = (x) => (x.salad ? x.label : `${x.item.name} ${x.size} po`);
      if (nSubs > 1) {
        c.parts.forEach((p, i) => { html += `<p class="part done">✓ Sous-marin ${i + 1} de ${nSubs} : ${titre(p.order)} — remis (${p.res.score} %)</p>`; });
        html += (c.queue.length ? '<div class="duo"><div class="col">' : '') + `<p class="part now">Sous-marin ${c.parts.length + 1} de ${nSubs} : <b>${titre(o)}</b></p>`;
      }
      const out = this.shortages(c);
      // La liste d'un sous-marin, avec ses propres compteurs. `miss` reçoit ce qui lui manque encore.
      const list = (o, s, miss, cur) => {
        const sum = s ? s.summary() : null;
        const row = (ok, text) => {
          if (!ok) miss.push(text.split('<b>').join(' ').split('</b>').join(''));
          return `<li class="${ok ? 'ok' : ''}">${text}</li>`;
        };
        const rup = (id) => (cur && out.includes(id) ? ' — RUPTURE' : '');
        let h = o.salad
          ? row(sum && sum.pain === 'bol', `Bol à salade${rup('x_bols')}`)
          : row(sum && sum.pain === o.bread.id && sum.taille === o.size, `Pain ${o.bread.name.toLowerCase()}, ${o.size} po${rup('pain_' + o.bread.id)}`);
        for (const [id, need] of Object.entries(o.needs)) {
          const have = sum?.morceaux[id] || 0;
          h += row(have >= need && have <= need * (o.salad ? 3 : 1.6), `${this.names[id]}${rup(id)} <b>${have}/${need}</b>`);
        }
        const t = sum?.grillage || 0;
        if (!o.salad) h += row(o.toasted ? t >= 0.75 && t <= 1.2 : t < 0.15, o.toasted ? (t > 1.5 ? 'Grillé — BRÛLÉ, à refaire' : t > 1.2 ? 'Grillé — trop grillé' : t >= 0.3 && t < 0.75 ? 'Grillé — pas encore assez' : 'Grillé') : t >= 0.15 ? 'Non grillé — il a été grillé' : 'Non grillé');
        for (const sc of o.sauces) h += row((sum?.sauces[sc.id] || 0) >= o.sauceMin, sc.shaker ? sc.name : `Sauce ${sc.name.toLowerCase()}`);
        if (!o.sauces.length) h += row(sum && !Object.keys(sum.sauces).length, 'Sans sauce');
        return h + row(!!s?.wrapped, o.salad ? 'Couvercle mis, remis au client' : 'Emballé, remis au client');
      };
      html += '<ul>' + list(o, s, rest, true);
      const t = sum?.grillage || 0;
      let avec = '';
      for (const sd of o.sides) avec += row((c.given[sd.key] || 0) >= 1, `${sd.name} (${o.trio ? 'trio, ' : ''}à la caisse)`);
      // prochaine étape, pour guider
      const done = (id) => (sum?.morceaux[id] || 0) >= o.needs[id];
      const meatCheese = Object.keys(o.needs).filter((id) => !(id in VEG_PORTION));
      const veg = Object.keys(o.needs).filter((id) => id in VEG_PORTION);
      let tip;
      if (c.worker) tip = `${c.worker.def.name} s’en occupe`;
      else if (c.queue.length && !s) tip = 'Deux sous-marins : fais-les dans l’ordre que tu veux, ou les deux en même temps. Prends un pain et ouvre-le';
      else if (!s && o.salad) tip = 'Touche la pile de bols à salade, au bout droit du comptoir';
      else if (!s) tip = `Prends un pain ${o.bread.short.toLowerCase()} dans l’armoire à pain, puis ouvre-le au couteau` + (o.size === 6 ? ' (coupe-le d’abord en deux)' : '');
      else if (s.wrapped) tip = c.queue.length ? 'Remets-le au client, à la caisse. Il y attend aussi le deuxième' : 'Remets-le au client, à la caisse';
      else if (!s.open) tip = 'Emballe-le sur la pile de papier';
      else if (!meatCheese.every(done)) tip = 'Ajoute la viande et le fromage';
      else if (o.toasted && t < 0.75) tip = 'Passe-le au four (12 secondes)';
      else if (!veg.every(done)) tip = 'Ajoute les légumes';
      else if (o.sauces.some((sc) => (sum.sauces[sc.id] || 0) < o.sauceMin)) tip = o.sauces.some((sc) => sc.shaker && (sum.sauces[sc.id] || 0) < o.sauceMin) ? 'Presse la sauce, secoue l’assaisonnement' : 'Presse la sauce en filet';
      else tip = o.salad ? 'Prends le bol, puis touche la pile de bols pour mettre le couvercle' : 'Ferme le dessus du pain';
      // le sous-marin suivant de la commande : sa propre liste, à part, pour ne pas mêler les ingrédients
      let suite = '', rests = '';
      c.queue.forEach((q, i) => {
        const n = c.parts.length + 2 + i, s2 = i === 0 ? c.sandwich2 : null, miss = [];
        suite += `<div class="col"><p class="part now">Sous-marin ${n} de ${nSubs} : <b>${titre(q)}</b></p><ul>${list(q, s2, miss, false)}</ul></div>`;
        rests += `<p class="rest">N° ${n} de ${nSubs}, ${titre(q)} — ${miss.join(' · ') || 'Tout y est'}</p>`;
      });
      const quel = nSubs > 1 ? `N° ${c.parts.length + 1} de ${nSubs}, ${titre(o)} — ` : '';
      html += `</ul>${c.queue.length ? '</div>' : ''}${suite}${c.queue.length ? '</div>' : ''}${avec ? `<ul class="avec">${avec}</ul>` : ''}<p class="rest">${quel}${rest.length ? rest.join(' · ') : 'Tout y est'}</p>${rests}<p class="tip">➜ ${tip}</p><div class="bar"><i style="width:${Math.max(0, (c.patience / c.patienceMax) * 100).toFixed(0)}%"></i></div>`;
    }
    html += `<p class="more">${this.ticketEl.classList.contains('open') ? '▴ toucher pour replier · le titre : tout fermer' : '▾ toucher pour voir la commande · le titre : tout fermer'}</p>`;
    if (html !== this.ticketHtml) {
      this.ticketHtml = html;
      this.ticketEl.innerHTML = html;
    }
    this.ticketEl.classList.add('on');
  }

  drawPos() {
    const c = this.active;
    const key = !c ? 'idle' : c.state === 'paie' ? 'pay' + this.billOf(c) + c.result.tip : 'cmd' + c.order.item.id + c.order.size;
    if (key === this.posShown) return;
    this.posShown = key;
    const g = this.posCanvas.getContext('2d'), W = 512, H = 340;
    g.fillStyle = '#12161c';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#d2412f';
    g.fillRect(0, 0, W, 46);
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = '700 24px "Segoe UI", Arial, sans-serif';
    g.fillText('CAISSE 1', 16, 24);
    g.font = '400 24px "Segoe UI", Arial, sans-serif';
    g.fillStyle = '#8fa3b8';
    if (!c) g.fillText('En attente du prochain client…', 16, 90);
    else {
      g.fillStyle = '#fff';
      g.fillText(c.order.only ? c.order.label : `${c.order.item.name} — ${c.order.size} po`, 16, 90, W - 32);
      if (c.state === 'paie') {
        g.font = '800 64px "Segoe UI", Arial, sans-serif';
        g.fillText(prix(this.billOf(c)), 16, 170);
        g.fillStyle = '#2f8a4a';
        g.fillRect(16, 232, W - 32, 84);
        g.fillStyle = '#fff';
        g.font = '800 40px "Segoe UI", Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText('ENCAISSER', W / 2, 276);
      } else {
        g.fillStyle = '#8fa3b8';
        g.fillText('Préparation en cours…', 16, 140);
      }
    }
    this.posTex.needsUpdate = true;
  }
}
