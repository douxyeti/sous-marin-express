// La tablette du comptoir arrière : inventaire des bacs et commande au fournisseur.
import { prix, MENU, RECIPES, CHEESE_PORTION, VEG_PORTION, MAX_CREATIONS, SAUCES, SAUCE_BASES, SAUCE_INGREDIENTS, MAX_SAUCES } from './data.js';
import { BASE_MENU, mixColor } from './service.js';
import { CANDIDATES, POSTS, TASKS } from './staff.js';

export const CASE_SIZE = 20; // morceaux par caisse
const CASE_PRICE = { viande: 6, fromage: 4, legume: 2.5, pain: 3 };
const GROUPS = [['extra', 'Accompagnements (biscuits, croustilles, verres)'], ['pain', 'Pains (pâtons à cuire au four à pain)'], ['viande', 'Viandes'], ['fromage', 'Fromages'], ['legume', 'Légumes']];
const TARGET = 30; // stock visé par le bouton « quantités conseillées »
const MAX_CASES = 20; // plafond de caisses par article et par commande
const LOW = 12; // en dessous, le bac est jugé bas
const DELIVERY_SECONDS = 25;

export class Tablet {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('tablet');
    this.list = document.getElementById('tab-list');
    this.cashEl = document.getElementById('tab-cash');
    this.totalEl = document.getElementById('tab-total');
    this.orderBtn = document.getElementById('tab-order');
    this.noteEl = document.getElementById('tab-note');
    this.qty = {}; // caisses demandées par ingrédient
    this.pending = null; // commande en route : { items: {id: morceaux}, eta }
    this.isOpen = false;
    this.tab = 'inv';
    this.accEl = document.getElementById('tab-accounts');
    this.draft = null; // sous-marin en cours de création ou de modification (onglet Menu)
    this.sDraft = null; // sauce en cours de création ou de modification
    this.accEl.addEventListener('input', (e) => {
      if (e.target.id === 'm-name' && this.draft) { this.draft.name = e.target.value; this.draft.named = true; }
      if (e.target.id === 'm-sname' && this.sDraft) { this.sDraft.name = e.target.value; this.sDraft.named = true; }
    });
    // on écrit un nom : les touches ne doivent pas faire marcher le joueur ni fermer la tablette
    this.accEl.addEventListener('keydown', (e) => { if (e.target.id === 'm-name' || e.target.id === 'm-sname') { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); } });
    this.accEl.addEventListener('click', (e) => {
      const mb = e.target.closest('button[data-m]');
      if (mb) { this.menuClick(mb.dataset); return; }
      const sb = e.target.closest('button[data-sp]');
      if (sb) { this.spClick(sb.dataset); return; }
      const st = e.target.closest('button[data-hire],button[data-fire],button[data-post],button[data-task],button[data-mode],button[data-wd],button[data-call]');
      if (st) {
        const staff = this.game.staff;
        if (st.dataset.mode) staff.setMode(st.dataset.who, st.dataset.mode);
        else if (st.dataset.wd) staff.toggleDay(st.dataset.who, Number(st.dataset.wd));
        else if (st.dataset.call) staff.call(st.dataset.who, Number(st.dataset.call));
        else if (st.dataset.task) staff.toggleTask(st.dataset.who, st.dataset.task);
        else if (st.dataset.hire) staff.hire(st.dataset.hire);
        else if (st.dataset.fire) staff.fire(st.dataset.fire);
        else staff.setPost(st.dataset.who, st.dataset.post);
        this.render();
        return;
      }
      const b = e.target.closest('button[data-price]');
      if (!b) return;
      const it = MENU.find((m) => m.id === b.dataset.price);
      this.game.service.setPrice(it.id, this.game.service.basePrice(it, 6) + Number(b.dataset.d));
      this.render();
    });
    for (const b of document.querySelectorAll('#tablet .tabs button'))
      b.addEventListener('click', () => { this.tab = b.dataset.tab; this.render(); });
    document.getElementById('tab-close').addEventListener('click', () => this.close());
    document.getElementById('tab-forecast').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-bus]');
      if (b) { this.game.service.answerBus(b.dataset.bus === '1'); this.render(); }
    });
    document.getElementById('tab-auto').addEventListener('click', () => { this.suggest(); this.render(); });
    this.orderBtn.addEventListener('click', () => this.order());
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.isOpen) this.close(); });
    this.list.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]');
      if (!b) return;
      const id = b.dataset.id, max = this.maxCases(id);
      this.qty[id] = Math.max(0, Math.min(max, (this.qty[id] || 0) + Number(b.dataset.d)));
      this.render();
    });
  }

  // Tu commandes autant de caisses que tu veux (jusqu'à 20 par article) : seule ta caisse te limite.
  // Ce qui ne rentre pas tout de suite reste en caisses, à préparer plus tard.
  maxCases() {
    return MAX_CASES;
  }
  price(def) {
    return def.casePrice ?? CASE_PRICE[def.cat];
  }
  total() {
    return Object.entries(this.qty).reduce((n, [id, q]) => n + q * this.price(this.game.CATALOG[id]), 0);
  }

  // Pré-remplit la commande : seulement les bacs bas (12 morceaux ou moins), les plus vides d'abord,
  // sans jamais dépasser l'argent en caisse.
  suggest() {
    this.qty = {};
    let budget = this.game.service.cash;
    const low = Object.values(this.game.CATALOG)
      .filter((d) => this.game.inv.get(d.id) <= (d.isExtra ? 4 : d.isBread ? 3 : LOW))
      .sort((x, y) => this.game.inv.get(x.id) - this.game.inv.get(y.id));
    for (const def of low) {
      let q = Math.min(this.maxCases(def.id), Math.ceil(((def.isExtra ? def.caseSize : def.isBread ? 8 : TARGET) - this.game.inv.get(def.id)) / def.caseSize));
      while (q > 0 && q * this.price(def) > budget + 1e-9) q--;
      if (q > 0) {
        this.qty[def.id] = q;
        budget -= q * this.price(def);
      }
    }
  }

  open() {
    const g = this.game;
    this.isOpen = true;
    g.player.enabled = false;
    g.player.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    if (!this.pending && !Object.values(this.qty).some(Boolean)) this.suggest();
    this.render();
    this.el.classList.add('on');
  }

  close() {
    const g = this.game;
    this.isOpen = false;
    this.el.classList.remove('on');
    g.player.enabled = true;
    if (!g.coarse) g.player.requestLock();
    document.body.classList.toggle('pointer-free', !g.player.aimCenter);
  }

  // Ce que coûte un sous-marin de 6 pouces en ingrédients (viandes, 2 fromages, 3 légumes de 3 morceaux).
  costOf(item) {
    const per = (cat) => CASE_PRICE[cat] / CASE_SIZE;
    const meat = Object.values(item.meats || RECIPES[item.id] || {}).reduce((n, q) => n + q, 0) * per('viande');
    const veg = item.id === 'jardinier' ? 15 : Math.max(9, (item.veg?.length || 0) * 3 + 3);
    return CASE_PRICE.pain / 12 + meat + CHEESE_PORTION * per('fromage') + veg * per('legume');
  }

  renderAccounts() {
    const svc = this.game.service, acc = svc.accounts();
    const today = acc.days.find((d) => d.jour === svc.day) || { recettes: 0, depenses: 0 };
    const money = (n) => `<b class="${n < 0 ? 'neg' : n > 0 ? 'pos' : ''}">${n < 0 ? '− ' : ''}${prix(Math.abs(n))}</b>`;
    let html = `<div class="cartes">
      <div><span>Recettes du jour</span>${money(today.recettes)}</div>
      <div><span>Dépenses du jour</span>${money(-today.depenses)}</div>
      <div><span>Profit du jour</span>${money(today.recettes - today.depenses)}</div>
      <div><span>En caisse</span><b>${prix(svc.cash)}</b></div></div>`;
    html += `<p class="balance ${acc.balanced ? 'ok' : 'ko'}">${acc.balanced
      ? `✓ Les comptes balancent : le journal donne ${prix(acc.sum)}, la caisse contient ${prix(acc.cash)}.`
      : `✕ Écart : le journal donne ${prix(acc.sum)}, la caisse contient ${prix(acc.cash)}.`}</p>`;
    html += '<h3>Par jour</h3><table><tr><th>Jour</th><th>Recettes</th><th>Dépenses</th><th>Profit</th></tr>';
    for (const d of [...acc.days].reverse().slice(0, 7))
      html += `<tr><td>Jour ${d.jour}</td><td>${money(d.recettes)}</td><td>${money(-d.depenses)}</td><td>${money(d.recettes - d.depenses)}</td></tr>`;
    if (!acc.days.length) html += '<tr><td colspan="4">Aucun mouvement pour le moment.</td></tr>';
    html += '</table><h3>Prix de revient <small>sous-marin de 6 pouces</small></h3><table><tr><th>Sous-marin</th><th>Ingrédients</th><th>Prix de vente</th><th>Marge</th></tr>';
    for (const it of MENU) {
      const c = this.costOf(it);
      const p = svc.priceOf(it, 6);
      html += `<tr><td>${it.name}</td><td>${prix(c)}</td><td>${prix(p)}</td><td>${money(p - c)}</td></tr>`;
    }
    html += '</table><h3>Journal</h3><table><tr><th>Jour</th><th>Mouvement</th><th></th><th>Montant</th></tr>';
    const TYPE = { vente: 'Vente', pourboire: 'Pourboire', achat: 'Achat', report: 'Report', salaire: 'Salaire', remboursement: 'Remboursement', vol: 'Vol', assurance: 'Assurance' };
    for (const e of [...svc.ledger].reverse().slice(0, 60))
      html += `<tr><td>${e.d}</td><td>${e.label}</td><td>${TYPE[e.type] || e.type}</td><td>${money(e.a)}</td></tr>`;
    html += '</table>';
    this.accEl.innerHTML = html;
  }

  // ----- onglet Menu : les sous-marins offerts, et les créations du patron -----
  fairPrice(d) {
    return Math.round(this.costOf({ id: '', meats: d.meats, veg: d.veg }) * 2.4 * 4) / 4;
  }
  byCat(cat) {
    return Object.values(this.game.CATALOG).filter((f) => f.cat === cat);
  }
  // Une fiche déjà remplie : une viande qu'aucun sous-marin du menu n'utilise encore, et un nom tout trouvé.
  newDraft() {
    const used = new Set(MENU.flatMap((m) => Object.keys(m.meats || RECIPES[m.id] || {})));
    const meats = this.byCat('viande');
    const first = meats.find((f) => !used.has(f.id)) || meats[0];
    return { id: null, name: '', named: false, meats: { [first.id]: 4 }, cheese: null, sauce: null, veg: [], grille: false, price: null };
  }
  draftName(d) {
    if (d.named) return d.name;
    const top = Object.entries(d.meats).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1])[0];
    const base = top ? this.game.CATALOG[top[0]].name.split(' ')[0] : d.veg.length ? 'Végé' : 'Sous-marin';
    return `${base} du patron`;
  }
  menuClick(ds) {
    const svc = this.game.service, d = this.draft;
    this.menuNote = '';
    // ----- sauces maison -----
    const sd = this.sDraft;
    if (ds.m === 'snew') { this.sDraft = { id: null, name: '', named: false, base: 'b_mayo', ing: ['i_ail'] }; this.render(); return; }
    if (ds.m === 'sedit') { const s = svc.menu.sauces.find((x) => x.id === ds.id); if (s) this.sDraft = { id: s.id, name: s.name, named: true, base: s.base || 'b_mayo', ing: [...(s.ing || [])] }; this.render(); return; }
    if (ds.m === 'sbase' && sd) { sd.base = ds.id; this.render(); return; }
    if (ds.m === 'sdel') { svc.removeSauce(ds.id); this.render(); return; }
    if (ds.m === 'scancel') { this.sDraft = null; this.render(); return; }
    if (ds.m === 'smix' && sd) {
      const i = sd.ing.indexOf(ds.id);
      if (i >= 0) sd.ing.splice(i, 1);
      else if (sd.ing.length < 3) sd.ing.push(ds.id);
      else this.menuNote = 'Trois ingrédients au plus.';
      this.render();
      return;
    }
    if (ds.m === 'ssave' && sd) {
      this.menuNote = svc.saveSauce({ ...sd, name: this.sauceName(sd) });
      if (!this.menuNote) { this.game.msg(`« ${this.sauceName(sd)} » : la bouteille est au comptoir, avec les autres sauces.`); this.sDraft = null; }
      this.render();
      return;
    }
    if (ds.m === 'new') this.draft = this.newDraft();
    else if (ds.m === 'edit') {
      const it = svc.menu.custom.find((c) => c.id === ds.id);
      if (it) this.draft = { id: it.id, name: it.name, named: true, meats: { ...it.meats }, cheese: it.cheese, sauce: it.sauce || null, veg: [...it.veg], grille: it.grille, price: svc.priceOf(it, 6) };
    } else if (ds.m === 'del') this.menuNote = svc.removeSub(ds.id);
    else if (ds.m === 'base') this.menuNote = svc.toggleBase(ds.id);
    else if (ds.m === 'cancel') this.draft = null;
    else if (!d) return;
    else if (ds.m === 'meat') {
      const total = Object.values(d.meats).reduce((n, q) => n + q, 0), n = (d.meats[ds.id] || 0) + Number(ds.d);
      if (n <= 0) delete d.meats[ds.id];
      else if (n <= 8 && (Number(ds.d) < 0 || total < 12)) d.meats[ds.id] = n;
    } else if (ds.m === 'cheese') d.cheese = ds.id || null;
    else if (ds.m === 'sauce') d.sauce = ds.id || null;
    else if (ds.m === 'veg') {
      const i = d.veg.indexOf(ds.id);
      if (i >= 0) d.veg.splice(i, 1);
      else if (d.veg.length < 6) d.veg.push(ds.id);
      else this.menuNote = 'Six légumes au plus dans la recette.';
    } else if (ds.m === 'grille') d.grille = ds.id === '1';
    else if (ds.m === 'price') d.price = Math.max(1, Math.min(30, (d.price ?? this.fairPrice(d)) + Number(ds.d)));
    else if (ds.m === 'save') {
      this.menuNote = svc.saveSub({ ...d, name: this.draftName(d), fair: this.fairPrice(d), price: d.price ?? this.fairPrice(d) });
      if (!this.menuNote) { this.game.msg(`« ${this.draftName(d)} » est au menu.`); this.draft = null; }
    }
    this.render();
  }
  // Nom tout trouvé d'une sauce : sa base et ses ingrédients.
  sauceName(sd) {
    if (sd.named) return sd.name;
    const base = SAUCE_BASES.find((b) => b.id === sd.base);
    const ing = sd.ing.map((id) => SAUCE_INGREDIENTS.find((x) => x.id === id)).filter(Boolean).map((x) => (x.court || x.name).toLowerCase());
    return ((base ? base.court : 'Sauce') + (ing.length ? ' ' + ing.slice(0, 2).join('-') : ' maison')).slice(0, 26); // deux ingrédients suffisent au nom
  }
  css(color) {
    return '#' + color.toString(16).padStart(6, '0');
  }
  // De quoi une sauce maison est faite, en mots.
  sauceRecipe(s) {
    const base = SAUCE_BASES.find((b) => b.id === s.base);
    const ing = (s.ing || []).map((id) => SAUCE_INGREDIENTS.find((x) => x.id === id)?.name.toLowerCase()).filter(Boolean);
    return base ? [base.name.toLowerCase(), ...ing].join(' + ') : 'ancienne recette : modifie-la pour choisir ses ingrédients';
  }
  renderMenu() {
    const svc = this.game.service, d = this.draft, cat = this.game.CATALOG;
    const note = this.menuNote ? `<p class="balance ko">${this.menuNote}</p>` : '';
    const sd = this.sDraft;
    if (sd) {
      let h = `<h3>${sd.id ? 'Modifier ta sauce' : 'Nouvelle sauce'}</h3><label class="mnom">Nom <input id="m-sname" type="text" maxlength="26" autocomplete="off" value="${this.sauceName(sd).replace(/"/g, '')}"></label>`;
      const base = SAUCE_BASES.find((b) => b.id === sd.base) || SAUCE_BASES[0], ing = sd.ing.map((id) => SAUCE_INGREDIENTS.find((x) => x.id === id)).filter(Boolean);
      h += '<h3>La base <small>une seule</small></h3><div class="mchips">';
      for (const b of SAUCE_BASES) h += `<button type="button" data-m="sbase" data-id="${b.id}" class="${sd.base === b.id ? 'on' : ''}"><i class="pastille" style="background:${this.css(b.color)}"></i>${b.name}</button>`;
      h += '</div><h3>Les ingrédients <small>un, deux ou trois</small></h3><div class="mchips">';
      for (const x of SAUCE_INGREDIENTS) h += `<button type="button" data-m="smix" data-id="${x.id}" class="${sd.ing.includes(x.id) ? 'on' : ''}"><i class="pastille" style="background:${this.css(x.color)}"></i>${x.name}</button>`;
      h += `</div><p class="msauce"><i class="pastille gros" style="background:${this.css(mixColor(base, ing))}"></i>La couleur de ta sauce : ${[base.name.toLowerCase(), ...ing.map((x) => x.name.toLowerCase())].join(' + ')}. Elle aura sa propre bouteille au comptoir, et les clients pourront la demander.</p>`;
      h += `${note}<div class="mfin"><button type="button" class="mgros" data-m="ssave">${sd.id ? 'Enregistrer' : 'Créer la sauce'}</button><button type="button" data-m="scancel">Annuler</button></div>`;
      this.accEl.innerHTML = h;
      return;
    }
    if (!d) {
      const off = new Set(svc.menu.off), full = svc.menu.custom.length >= MAX_CREATIONS;
      let html = '<p class="aide">Les sous-marins que tes clients peuvent commander. Crée les tiens avec les ingrédients du comptoir.</p>';
      html += `<button type="button" class="mgros" data-m="new"${full ? ' disabled' : ''}>+ Créer un sous-marin</button>${full ? `<p class="aide">Tu as tes ${MAX_CREATIONS} créations. Supprimes-en une pour en créer une autre.</p>` : ''}${note}`;
      html += '<h3>Tes créations</h3><table>';
      for (const it of svc.menu.custom)
        html += `<tr><td><b>${it.name}</b><br><small>${it.desc}${it.grille ? ' · grillé' : ''}</small></td><td>${prix(svc.priceOf(it, 6))}</td><td class="mact"><button type="button" data-m="edit" data-id="${it.id}">Modifier</button><button type="button" data-m="del" data-id="${it.id}">Supprimer</button></td></tr>`;
      if (!svc.menu.custom.length) html += '<tr><td colspan="3">Aucune pour le moment.</td></tr>';
      html += '</table><h3>Sous-marins de départ</h3><table>';
      for (const it of BASE_MENU) {
        const gone = off.has(it.id);
        html += `<tr class="${gone ? 'retire' : ''}"><td><b>${it.name}</b><br><small>${it.desc}${gone ? ' · retiré du menu' : ''}</small></td><td>${prix(svc.priceOf(it, 6))}</td><td class="mact"><button type="button" data-m="base" data-id="${it.id}">${gone ? 'Remettre' : 'Retirer'}</button></td></tr>`;
      }
      html += '</table><h3>Tes sauces maison <small>une base et tes ingrédients</small></h3>';
      const sfull = svc.menu.sauces.length >= MAX_SAUCES;
      html += `<button type="button" class="mgros" data-m="snew"${sfull ? ' disabled' : ''}>+ Créer une sauce</button><table>`;
      for (const s of svc.menu.sauces)
        html += `<tr><td><i class="pastille" style="background:${this.css(s.color)}"></i><b>${s.name}</b><br><small>${this.sauceRecipe(s)}</small></td><td></td><td class="mact"><button type="button" data-m="sedit" data-id="${s.id}">Modifier</button><button type="button" data-m="sdel" data-id="${s.id}">Supprimer</button></td></tr>`;
      if (!svc.menu.sauces.length) html += '<tr><td colspan="3">Aucune pour le moment. Sept au plus : un support complet.</td></tr>';
      this.accEl.innerHTML = html + '</table>';
      return;
    }
    const fair = this.fairPrice(d), price = d.price ?? fair, cost = this.costOf({ id: '', meats: d.meats, veg: d.veg });
    const chip = (m, id, label, on) => `<button type="button" data-m="${m}" data-id="${id}" class="${on ? 'on' : ''}">${label}</button>`;
    let html = `<h3>${d.id ? 'Modifier ton sous-marin' : 'Nouveau sous-marin'}</h3>`;
    html += `<label class="mnom">Nom <input id="m-name" type="text" maxlength="24" autocomplete="off" value="${this.draftName(d).replace(/"/g, '')}"></label>`;
    html += '<h3>Viandes <small>morceaux pour un 6 pouces ; le 12 pouces en a le double</small></h3><div class="mgrid">';
    for (const f of this.byCat('viande')) {
      const n = d.meats[f.id] || 0;
      html += `<div class="${n ? 'on' : ''}"><span>${f.name}</span><span class="qte"><button type="button" data-m="meat" data-id="${f.id}" data-d="-1" aria-label="Moins">−</button><b>${n}</b><button type="button" data-m="meat" data-id="${f.id}" data-d="1" aria-label="Plus">+</button></span></div>`;
    }
    html += '</div><h3>Fromage</h3><div class="mchips">' + chip('cheese', '', 'Au choix du client', !d.cheese);
    for (const f of this.byCat('fromage')) html += chip('cheese', f.id, f.name, d.cheese === f.id);
    html += '</div><h3>Sauce</h3><div class="mchips">' + chip('sauce', '', 'Au choix du client', !d.sauce);
    for (const s of SAUCES) html += chip('sauce', s.id, s.name, d.sauce === s.id);
    html += '</div><h3>Légumes de la recette <small>le client ajoute ensuite les siens</small></h3><div class="mchips">';
    for (const id of Object.keys(VEG_PORTION)) html += chip('veg', id, cat[id].name, d.veg.includes(id));
    html += '</div><h3>Cuisson</h3><div class="mchips">' + chip('grille', '0', 'Froid d’habitude', !d.grille) + chip('grille', '1', 'Grillé d’habitude', d.grille) + '</div>';
    html += `<h3>Prix du 6 pouces</h3><div class="mprix"><span class="qte"><button type="button" data-m="price" data-d="-0.25" aria-label="Moins cher">−</button><b>${prix(price)}</b><button type="button" data-m="price" data-d="0.25" aria-label="Plus cher">+</button></span>` +
      `<span>Ingrédients : ${prix(cost)} · prix conseillé : ${prix(fair)} · marge : <b class="${price - cost < 0 ? 'neg' : 'pos'}">${prix(price - cost)}</b></span></div>`;
    html += `${note}<div class="mfin"><button type="button" class="mgros" data-m="save">${d.id ? 'Enregistrer' : 'Mettre au menu'}</button><button type="button" data-m="cancel">Annuler</button></div>`;
    this.accEl.innerHTML = html;
  }

  // ----- spéciaux -----
  spClick(ds) {
    const svc = this.game.service, d = this.spDraft;
    this.spNote = '';
    if (ds.sp === 'open') this.spDraft = { id: ds.id, pct: 20, days: 3 };
    else if (ds.sp === 'stop') svc.stopSpecial(ds.id);
    else if (ds.sp === 'cancel') this.spDraft = null;
    else if (!d) return;
    else if (ds.sp === 'pct') d.pct = Number(ds.v);
    else if (ds.sp === 'days') d.days = Number(ds.v);
    else if (ds.sp === 'go') {
      this.spNote = svc.startSpecial(d.id, d.pct, d.days);
      if (!this.spNote) {
        const it = MENU.find((m) => m.id === d.id);
        this.game.msg(`Spécial lancé : ${it.name} à ${prix(svc.priceOf(it, 6))}. C’est affiché au mur et dans la vitrine.`);
        this.spDraft = null;
      }
    }
    this.render();
  }
  renderPrices() {
    const svc = this.game.service, d = this.spDraft;
    let html = '<p class="aide">Tu fixes le prix du 6 pouces ; le 12 pouces suit. Un client repart si c’est trop cher pour lui. Un <b>spécial</b> baisse le prix pour un temps limité : il est annoncé au mur et dans la vitrine, il attire plus de clients, et ils le commandent plus souvent.</p>';
    if (this.spNote) html += `<p class="balance ko">${this.spNote}</p>`;
    html += '<table><tr><th>Sous-marin</th><th>Coût</th><th>Ton prix (6 po)</th><th>12 po</th><th>Marge</th><th>Ventes</th><th>Refus</th><th>Spécial</th></tr>';
    const chip = (k, v, label, on) => `<button type="button" data-sp="${k}" data-v="${v}" class="${on ? 'on' : ''}">${label}</button>`;
    for (const it of MENU) {
      const base = svc.basePrice(it, 6), p = svc.priceOf(it, 6), c = this.costOf(it), s = svc.sales[it.id] || { v: 0, r: 0 }, sp = svc.specialOf(it);
      const avis = s.r > s.v && s.r >= 2 ? '<i class="neg">trop cher : baisse</i>' : s.r === 0 && s.v >= 3 ? '<i class="pos">se vend bien</i>' : '';
      html += `<tr><td>${it.name}${avis ? '<br>' + avis : ''}</td><td>${prix(c)}</td>` +
        `<td class="qte"><button type="button" data-price="${it.id}" data-d="-0.25" aria-label="Moins cher">−</button><b>${prix(base)}</b>` +
        `<button type="button" data-price="${it.id}" data-d="0.25" aria-label="Plus cher">+</button></td>` +
        `<td>${prix(svc.basePrice(it, 12))}</td><td><b class="${p - c < 0 ? 'neg' : 'pos'}">${prix(p - c)}</b></td><td>${s.v}</td><td>${s.r}</td>` +
        `<td class="mact">${sp ? `<i class="pos">−${sp.pct} % : ${prix(p)}<br>${svc.untilText(sp)} · ${sp.sold} vendu${sp.sold > 1 ? 's' : ''}</i><br><button type="button" data-sp="stop" data-id="${it.id}">Arrêter</button>` : `<button type="button" data-sp="open" data-id="${it.id}">Spécial</button>`}</td></tr>`;
      if (d && d.id === it.id) {
        const sp6 = Math.round(base * (100 - d.pct)) / 100;
        html += `<tr class="spform"><td colspan="8"><b>Spécial sur ${it.name}</b><div class="mchips"><span>Rabais :</span>${[10, 20, 30].map((v) => chip('pct', v, `−${v} %`, d.pct === v)).join('')}</div>` +
          `<div class="mchips"><span>Durée :</span>${[[1, 'Aujourd’hui seulement'], [3, '3 jours'], [7, '7 jours']].map(([v, t]) => chip('days', v, t, d.days === v)).join('')}</div>` +
          `<p>Prix en spécial : <b>${prix(sp6)}</b> au lieu de ${prix(base)} · marge par sous-marin : <b class="${sp6 - c < 0 ? 'neg' : 'pos'}">${prix(sp6 - c)}</b> · environ ${d.pct / 10} client${d.pct > 10 ? 's' : ''} de plus par jour.</p>` +
          '<div class="mfin"><button type="button" class="mgros" data-sp="go">Lancer le spécial</button><button type="button" data-sp="cancel">Annuler</button></div></td></tr>';
      }
    }
    html += '</table><p class="aide">Ventes et refus sont comptés depuis ton dernier changement de prix. Deux spéciaux au plus en même temps.</p>';
    this.accEl.innerHTML = html;
  }

  // Onglet « Employés » : embaucher, donner un poste, renvoyer.
  renderStaff() {
    const staff = this.game.staff;
    const dots = (v) => '●'.repeat(v >= 1.2 ? 3 : v >= 0.9 ? 2 : 1) + '○'.repeat(v >= 1.2 ? 0 : v >= 0.9 ? 1 : 2);
    const svc = this.game.service;
    let html = `<p class="aide">Un employé est payé seulement les jours où il travaille. Les salaires sortent de la caisse à la fin de la journée. Salaires d’aujourd’hui : <b>${prix(staff.wages())}</b>.</p>`;
    html += '<h3>Ton équipe</h3><table><tr><th>Employé</th><th>Salaire</th><th>Poste</th><th>En ce moment</th><th></th></tr>';
    for (const e of staff.team) {
      html += `<tr><td><b>${e.def.name}</b><br><small>Rapidité ${dots(e.def.speed)}</small></td><td>${prix(staff.wageOf(e))} / jour<br><small>${e.mode === 'plein' ? 'temps plein' : e.mode === 'partiel' ? 'temps partiel' : 'sur appel'}</small></td><td><div class="postes">` +
        POSTS.map(([id, name]) => `<button type="button" data-post="${id}" data-who="${e.def.id}" class="${e.post === id ? 'on' : ''}">${name}</button>`).join('') +
        `</div></td><td><small>${staff.present(e) ? staff.status(e) : 'Absent aujourd’hui'}</small></td><td><button type="button" class="act no" data-fire="${e.def.id}">Renvoyer</button></td></tr>`;
    }
    if (!staff.team.length) html += '<tr><td colspan="5">Personne pour le moment. Embauche un candidat ci-dessous.</td></tr>';
    html += '</table><h3>Candidats</h3><table><tr><th>Candidat</th><th>Profil</th><th>Rapidité</th><th>Salaire</th><th></th></tr>';
    for (const c of CANDIDATES.filter((c) => !staff.has(c.id)))
      html += `<tr><td><b>${c.name}</b></td><td>${c.about}</td><td>${dots(c.speed)}</td><td>${prix(c.wage)} / jour</td><td><button type="button" class="act go" data-hire="${c.id}">Embaucher</button></td></tr>`;
    if (staff.team.length === CANDIDATES.length) html += '<tr><td colspan="5">Tous les candidats travaillent déjà pour toi.</td></tr>';
    html += '</table>';
    // les horaires : temps plein, temps partiel (jours choisis) ou sur appel (appelé pour un jour)
    if (staff.team.length) {
      const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], d = svc.day;
      const quoi = (k) => { const w = svc.weekday(d + k); return `${w.name.toLowerCase()}, environ ${svc.forecast(d + k)} clients${w.event ? ', ' + w.event : ''}`; };
      html += '<h3>Horaires <small>temps partiel et sur appel : pour les jours achalandés</small></h3><div class="taches horaires">';
      for (const e of staff.team) {
        html += `<div><b>${e.def.name}</b><small>${staff.present(e) ? 'Travaille aujourd’hui' : 'Absent aujourd’hui'} · ${prix(staff.wageOf(e))} par jour travaillé</small><div class="mchips">` +
          [['plein', 'Temps plein'], ['partiel', 'Temps partiel'], ['appel', 'Sur appel']].map(([m, t]) => `<button type="button" data-mode="${m}" data-who="${e.def.id}" class="${e.mode === m ? 'on' : ''}">${t}</button>`).join('') + '</div>';
        if (e.mode === 'partiel') html += '<p>Ses jours de travail :</p><div class="mchips">' + JOURS.map((j, i) => `<button type="button" data-wd="${i}" data-who="${e.def.id}" class="${e.days.includes(i) ? 'on' : ''}">${j}</button>`).join('') + '</div>';
        if (e.mode === 'appel') html += '<p>Payé 25 % de plus, seulement les jours où tu l’appelles. Appelé le jour même, il peut ne pas être libre.</p><div class="mchips">' +
          [0, 1].map((k) => `<button type="button" data-call="${d + k}" data-who="${e.def.id}" class="${e.calls.includes(d + k) ? 'on' : ''}"${k === 0 && e.noAnswer === d && !e.calls.includes(d) ? ' disabled' : ''}>${e.calls.includes(d + k) ? '✓ Vient ' : k === 0 && e.noAnswer === d ? 'Ne répond pas : ' : 'Appeler pour '}${k ? 'demain' : 'aujourd’hui'} (${quoi(k)})</button>`).join('') + '</div>';
        html += '</div>';
      }
      html += '</div>';
    }
    // les tâches : le patron les assigne une par une, à chaque employé
    if (staff.team.length) html += '<h3>Tâches assignées <small>touche une tâche pour l’assigner ou la retirer</small></h3><div class="taches">';
    for (const e of staff.team) {
      const list = TASKS[e.post];
      html += `<div><b>${e.def.name}</b><small>Poste : ${staff.postName(e.post)}</small>` +
        (list.length ? list.map(([key, text]) => {
          const on = staff.can(e, key);
          return `<button type="button" class="tache ${on ? 'on' : ''}" data-task="${key}" data-who="${e.def.id}"><i>${on ? '✓' : '○'}</i><span>${text}</span></button>`;
        }).join('') : '<p>En pause : aucune tâche.</p>') + '</div>';
    }
    if (staff.team.length) html += '</div><p class="aide">Un employé ne fait que les tâches cochées. Ce qui n’est assigné à personne, c’est toi qui le fais.</p>';
    this.accEl.innerHTML = html;
  }

  // Bandeau de prévision : combien de clients aujourd'hui et demain.
  forecastText() {
    const svc = this.game.service, d = svc.day, a = svc.weekday(d), b = svc.weekday(d + 1), bus = svc.bus;
    const ev = (w) => (w.event ? ` (${w.event})` : '');
    const week = [0, 1, 2, 3, 4, 5, 6].map((k) => { const w = svc.weekday(d + k); return `${w.event ? '★ ' : ''}${w.name.slice(0, 3)} ${svc.forecast(d + k)}`; }).join(' · ');
    let html = `<b>${a.name}${ev(a)}</b> : environ ${svc.forecast(d)} clients · <b>Demain ${b.name.toLowerCase()}${ev(b)}</b> : environ ${svc.forecast(d + 1)}<br><small>7 jours : ${week}</small>`;
    // un jour achalandé s'en vient : on le dit d'avance, pour prévoir stock et renfort
    const next = [1, 2, 3, 4, 5, 6].map((k) => ({ k, w: svc.weekday(d + k) })).find((x) => x.w.event);
    if (next) html += `<br><small>★ ${next.w.event} ${next.k === 1 ? 'demain' : next.w.name.toLowerCase()} : environ ${svc.forecast(d + next.k)} clients. Prévois du stock et du renfort (onglet Employés).</small>`;
    if (bus && bus.ok == null) html += `<br><span class="bus">☎ Un organisme veut venir demain en autobus : <b>${bus.n} clients</b> d’un coup, et une prime de ${prix(2 * bus.n)} si tous sont servis. <button type="button" data-bus="1">Accepter</button><button type="button" data-bus="0">Refuser</button></span>`;
    else if (bus && bus.ok) html += `<br><span class="bus">🚌 Autobus de <b>${bus.n} clients</b> ${bus.day === d ? 'aujourd’hui' : 'demain'}.</span>`;
    return html;
  }

  render() {
    const g = this.game, svc = g.service;
    this.cashEl.textContent = `Caisse : ${prix(svc.cash)}`;
    this.el.dataset.tab = this.tab;
    for (const b of document.querySelectorAll('#tablet .tabs button')) b.classList.toggle('on', b.dataset.tab === this.tab);
    document.getElementById('tab-forecast').innerHTML = this.forecastText();
    if (this.tab === 'acc') { this.renderAccounts(); return; }
    if (this.tab === 'prix') { this.renderPrices(); return; }
    if (this.tab === 'menu') { this.renderMenu(); return; }
    if (this.tab === 'equipe') { this.renderStaff(); return; }
    let html = '';
    for (const [cat, title] of GROUPS) {
      html += cat === 'extra' ? `<h3>${title}</h3>` : `<h3>${title} <small>${prix(CASE_PRICE[cat])} la caisse de ${cat === 'pain' ? 6 : CASE_SIZE}</small></h3>`;
      for (const def of Object.values(g.CATALOG).filter((d) => d.cat === cat)) {
        const n = g.inv.get(def.id), q = this.qty[def.id] || 0;
        const cls = n <= 0 ? 'vide' : n <= 8 ? 'bas' : '';
        const arrive = this.pending?.items[def.id] ? ` <i>+${this.pending.items[def.id]} en route</i>` : '';
        html +=
          `<div class="row"><span class="nom">${def.name}${def.isExtra ? ` <small>${prix(def.casePrice)} les ${def.caseSize}</small>` : ''}</span><span class="stock ${cls}">${n}${arrive}</span>` +
          `<span class="qte"><button type="button" data-id="${def.id}" data-d="-1" aria-label="Moins">−</button><b>${q}</b>` +
          `<button type="button" data-id="${def.id}" data-d="1" aria-label="Plus">+</button></span>` +
          `<span class="cout">${q ? prix(q * this.price(def)) : ''}</span></div>`;
      }
    }
    this.list.innerHTML = html;
    const total = this.total();
    this.totalEl.textContent = `Total : ${prix(total)}`;
    const tooPoor = total > svc.cash + 1e-9;
    this.orderBtn.disabled = !!this.pending || total <= 0 || tooPoor;
    this.orderBtn.textContent = this.pending ? 'Livraison en route…' : 'Commander';
    this.noteEl.textContent = this.pending
      ? `Livraison dans ${Math.max(1, Math.ceil(this.pending.eta))} s.`
      : tooPoor ? 'Pas assez d’argent en caisse : réduis la commande.' : total <= 0 ? 'Choisis des quantités avec + et −.' : '';
  }

  order() {
    const g = this.game, svc = g.service, total = this.total();
    if (this.pending || total <= 0 || total > svc.cash + 1e-9) return;
    const items = {};
    for (const [id, q] of Object.entries(this.qty)) if (q > 0) items[id] = q * this.game.CATALOG[id].caseSize;
    const cases = Object.values(this.qty).reduce((n, q) => n + q, 0);
    svc.book('achat', `Commande au fournisseur (${cases} caisse${cases > 1 ? 's' : ''})`, -total);
    svc.spent = (svc.spent || 0) + total;
    this.pending = { items, eta: DELIVERY_SECONDS };
    this.qty = {};
    g.sound.play('caisse');
    g.msg(`Commande passée : ${prix(total)}. Livraison dans ${DELIVERY_SECONDS} secondes.`);
    svc.save();
    this.render();
  }

  // Le livreur dépose les caisses à la porte d'entrée : à toi d'aller les chercher.
  deliver() {
    const g = this.game, p = this.pending;
    if (!p) return;
    this.pending = null;
    const n = g.delivery.arrive(p.items);
    g.sound.play('clochette');
    g.msg(`Livraison : ${n} caisse${n > 1 ? 's' : ''} à la porte d’entrée. Va les chercher.`);
    g.service.save();
    if (this.isOpen) this.render();
  }

  update(dt) {
    if (!this.pending) return;
    const before = Math.ceil(this.pending.eta);
    this.pending.eta -= dt;
    if (this.pending.eta <= 0) this.deliver();
    else if (this.isOpen && Math.ceil(this.pending.eta) !== before) this.render();
  }
}
