// Les mains : viser, puis faire le bon geste selon ce qu'on tient et ce qu'on vise
// (prendre, poser une garniture, couper le pain, presser une sauce, enfourner, emballer…).
import * as THREE from 'three';
import { makePiece } from './food.js';
import { LOAF_LEN } from './props.js';

const REACH = 2.3;
const DOWN = { x: 0, y: -1, z: 0 };
const g2 = (h) => h.game.prep?.busy; // quelque chose attend d'être coupé sur la planche
const HANDFUL = 10; // morceaux pris d'un coup dans un bac

export class Hands {
  constructor(game) {
    this.game = game;
    this.cam = game.camera;
    this.physics = game.physics;
    this.player = game.player;
    this.held = null; // objet physique tenu
    this.item = null; // garniture entre les doigts
    this.itemMesh = null;
    this.count = 0; // morceaux restants dans la poignée
    this.dist = 0.6;
    this.act = null; // geste possible sur ce qu'on vise
    this.pouring = false;
    this.pourPoint = new THREE.Vector3();
    this.frame = 0;
    this.ray = new THREE.Raycaster();
    this.ray.far = REACH;
    this.labelEl = document.getElementById('label');
    this.crossEl = document.getElementById('crosshair');
    this.hintEl = document.getElementById('hint');
    this.handEl = document.getElementById('hand');
    this.reopenEl = document.getElementById('reopen');
    this.choiceEl = document.getElementById('choice');
    this.choice = null;
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._qt = new THREE.Quaternion();
    this._qx = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);
    this._right = new THREE.Vector3(1, 0, 0);
    this._lr = new THREE.Ray();
    this._st = new THREE.Vector3();
    this._sp = new THREE.Vector3();
    this._sq = new THREE.Quaternion();
    this._sqt = new THREE.Quaternion();
    this._shown = null;
    this._inv = new THREE.Matrix4();
    this.physics.beforeStep = () => this.drive();
    addEventListener('wheel', (e) => {
      if (this.held) this.dist = Math.max(0.4, Math.min(1.15, this.dist - Math.sign(e.deltaY) * 0.06));
    }, { passive: true });
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyQ') this.release();
      if (e.code === 'KeyR') this.reopen();
      // souris verrouillée : le choix de retrait se fait au clavier
      if (this.choice) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') this.choice.one();
        else if (e.code === 'Digit2' || e.code === 'Numpad2') this.choice.all();
        else if (e.code === 'Digit3' || e.code === 'Numpad3') this.choice.cancel();
      }
    });
    game.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) this.release();
    });
    this.handEl.addEventListener('click', () => this.release());
    this.physics.onReturn = (e) => game.msg(`${e.label} remis à sa place.`);
    this.reopenEl.addEventListener('click', () => this.reopen());
  }

  aim(ndcX, ndcY) {
    this.ray.setFromCamera({ x: ndcX, y: ndcY }, this.cam);
    return this.ray.ray;
  }

  // ----- qu'est-ce qu'on vise ? -----
  pick(ndcX, ndcY) {
    const r = this.aim(ndcX, ndcY);
    const hit = this.physics.raycast(r.origin, r.direction, REACH, this.held);
    let best = hit ? { toi: hit.toi, ent: hit.ent, tag: hit.tag, point: hit.point } : null;

    // un bac : le rayon, ramené dans le repère incliné des bacs, traverse le plan de leur dessus
    const lr = this._lr.copy(r).applyMatrix4(this._inv.copy(this.game.world.binGroup.matrixWorld).invert());
    if (lr.direction.y < -0.05) {
      const t = (0.002 - lr.origin.y) / lr.direction.y;
      if (t > 0 && t < REACH && (!best || t <= best.toi + 0.02)) {
        const x = lr.origin.x + lr.direction.x * t, z = lr.origin.z + lr.direction.z * t;
        const bin = this.game.world.bins.find((b) => b.item && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.lz) < b.d / 2);
        if (bin) best = { toi: t, bin };
      }
    }

    // maillages précis : sous-marins (garnitures comprises) et porte du four
    const list = this.game.clickables(this.held);
    const hits = list.length ? this.ray.intersectObjects(list, true) : [];
    // un bol : sa forme physique est un cylindre plein, touché bien avant le fond ; on se fie à son maillage précis
    const slack = best?.ent?.sandwich?.bowl ? 0.3 : 0.04;
    if (hits.length && (!best || hits[0].distance <= best.toi + slack)) {
      let o = hits[0].object, lid = false, owner = null;
      while (o && !owner) {
        if (o.userData.part === 'lid') lid = true;
        owner = o.userData.owner || null;
        o = o.parent;
      }
      if (owner?.sandwich) {
        const s = owner.sandwich;
        best = { toi: hits[0].distance, sandwich: s, ent: s.ent, lid, piece: s.pieceOf(hits[0].object), world: hits[0].point.clone(), local: s.group.worldToLocal(hits[0].point.clone()) };
      } else if (owner?.door) best = { toi: hits[0].distance, door: owner.door };
      else if (owner?.customer) best = { toi: hits[0].distance, customer: owner.customer };
      else if (owner?.tray) best = { toi: hits[0].distance, tray: owner.tray };
      else if (owner?.prep) best = { toi: hits[0].distance, onBoard: true, point: hits[0].point };
    }
    return best;
  }

  // ----- quel geste, selon la main et la cible ? -----
  resolve(t) {
    const g = this.game, h = this.held, it = this.item, oven = g.oven;
    if (t?.tag?.type === 'tablette' && !this.item) return { text: 'Ouvrir la tablette : inventaire et commande', run: () => g.tablet.open() };
    if (t?.tag?.type === 'pancarte') return { text: g.service.open ? 'Retourner la pancarte : fermer' : 'Retourner la pancarte : ouvrir', run: () => g.service.toggleOpen() };
    if (t?.tag?.type === 'panique') return { text: g.service.robbery ? 'APPUYER : bouton panique' : 'Bouton panique (en cas de vol)', run: () => g.service.panic() };
    // un client mécontent revenu au comptoir : on choisit comment le satisfaire
    if (t?.customer?.complaint) return { text: 'Régler la plainte du client', run: () => this.askComplaint(t.customer) };
    if (it?.isExtra) {
      // un accompagnement en main : pour le client à la caisse, ou retour à son poste
      if (t?.customer) {
        const c = t.customer, svc = g.service;
        if (!svc.canGive(c)) return { text: 'Pas encore', run: () => g.msg('Remets les accompagnements quand le client est à la caisse.') };
        const sorte = svc.otherFlavor(c, it);
        if (sorte) return { text: 'Pas la bonne sorte', run: () => g.msg(`Ce client veut : ${sorte.name.toLowerCase()}.`) };
        if (!svc.wantsSide(c, it)) return { text: 'Pas commandé', run: () => g.msg(`Ce client n’a pas commandé : ${it.name.toLowerCase()}.`) };
        return { text: `Remettre : ${it.name}`, run: () => { svc.giveSide(c, it); this.setItem(null); } };
      }
      if (t?.tag?.type === 'extra' && t.tag.side.id === it.id) return { text: `Remettre : ${it.name}`, run: () => { g.inv.add(it.id, 1); this.setItem(null); } };
      if (t?.tag?.type === 'poubelle') return { text: `Jeter : ${it.name}`, run: () => this.setItem(null) };
      return null;
    }
    if (it) {
      if (t?.sandwich && t.sandwich.open && !t.lid && !t.sandwich.wrapped && !oven.holds(t.sandwich))
        return { text: `Poser : ${it.name}`, run: () => { if (t.sandwich.place(it, t.local) && --this.count <= 0) this.setItem(null); } };
      if (t?.tag?.type === 'poubelle') return { text: `Jeter : ${it.name}`, run: () => { this.setItem(null); g.sound.play('depose'); } };
      // le reste de la poignée retourne dans SON bac, pas ailleurs
      if (t?.bin) return t.bin.item === it
        ? { text: `Remettre : ${it.name}`, run: () => { g.inv.add(it.id, this.count); this.setItem(null); } }
        : { text: `Remets d’abord : ${it.name}`, run: () => g.msg(`Remets d’abord ${it.name.toLowerCase()} dans son bac.`) };
      return null;
    }
    if (h) {
      if (h.kind === 'couteau' && t?.ent?.kind === 'pain') {
        // pain de 12 pouces : on demande quoi faire (viser le milieu au doigt était trop difficile)
        return t.ent.len > 0.2
          ? { text: 'Couper en deux ou ouvrir le pain', run: () => this.askCut(t.ent) }
          : { text: 'Ouvrir le pain', run: () => g.openLoaf(t.ent) };
      }
      if (h.kind === 'sauce' && t?.sandwich && t.sandwich.open && !t.lid && !t.sandwich.wrapped && !oven.holds(t.sandwich))
        return { text: `${h.sauce.shaker ? 'Saupoudrer' : 'Presser'} : ${h.sauce.name}`, pour: true, run: () => this.pourAt(t) };
      if (h.kind === 'sandwich') {
        const s = h.sandwich, svc = g.service;
        if (t?.customer) {
          if (!svc.canServe(t.customer)) return { text: 'Ce client attend son tour', run: () => g.msg('Ce client attend son tour.') };
          if (!s.wrapped) return { text: 'Servir', run: () => g.msg(s.bowl ? 'Mets le couvercle avant de servir : touche la pile de bols.' : 'Emballe le sous-marin avant de le servir.') };
          return { text: 'Servir le client', run: () => { this.letGo(); svc.serve(t.customer, s); } };
        }
        if (s.bowl && t?.tag?.type === 'extra' && t.tag.side.id === 'x_bols') return s.wrapped ? null : { text: 'Mettre le couvercle', run: () => s.wrap() };
        if (s.bowl && (t?.tag?.type === 'four' || t?.door)) return { text: 'Pas au four', run: () => g.msg('Une salade ne va pas au four.') };
        if (s.bowl && t?.tag?.type === 'papier') return { text: 'Pas de papier', run: () => g.msg('Une salade se ferme avec un couvercle : touche la pile de bols.') };
        if (t?.tag?.type === 'four' || t?.door) {
          if (s.wrapped) return { text: 'Déjà emballé', run: () => g.msg('Un sous-marin emballé ne va pas au four.') };
          if (!oven.open) return { text: 'Ouvrir le four', run: () => oven.toggle() };
          if (oven.sandwich) return { text: 'Four occupé', run: () => g.msg('Le four est déjà occupé.') };
          return { text: 'Mettre au four', run: () => { this.letGo(); oven.insert(s); } };
        }
        if (t?.tag?.type === 'papier') {
          if (s.wrapped) return null;
          return s.open
            ? { text: 'Emballer', run: () => g.msg('Ferme le sous-marin avant de l’emballer.') }
            : { text: 'Emballer', run: () => s.wrap() };
        }
      }
      const board = t?.tag?.type === 'planche' || t?.onBoard;
      // caisse d'accompagnements : elle se vide à son poste (biscuits, croustilles ou verres)
      if (h.kind === 'caisse' && h.food.isExtra) {
        if (t?.tag?.type === 'extra') return t.tag.side.id === h.food.id
          ? { text: `Ranger : ${h.food.name}`, run: () => { this.letGo(); g.delivery.empty(h); } }
          : { text: 'Mauvais poste', run: () => g.msg(`Cette caisse va au poste « ${h.food.name} ».`) };
        if (board || t?.bin) return { text: 'Pas ici', run: () => g.msg(`Cette caisse va au poste « ${h.food.name} », sur le comptoir avant.`) };
      }
      // pâtons : ils vont au four à pain, pas sur la planche
      if (h.kind === 'caisse' && h.food.isBread) {
        if (t?.tag?.type === 'fourpain') return g.bakery.state !== 'vide'
          ? { text: 'Four à pain occupé', run: () => g.msg('Le four à pain est occupé : sors d’abord la plaque.') }
          : { text: `Enfourner : ${h.food.name}`, run: () => { this.letGo(); g.bakery.load(h); } };
        if (board || t?.bin || t?.tag?.type === 'armoire') return { text: 'À cuire d’abord', run: () => g.msg('Ces pâtons sont crus : enfourne-les dans le four à pain.') };
      }
      // plaque sortie du four : les pains cuits se rangent dans l'armoire
      if (h.kind === 'plaque' && t?.tag?.type === 'armoire') {
        return h.burnt
          ? { text: 'Pains brûlés', run: () => g.msg('Ces pains sont brûlés : jette la plaque à la poubelle.') }
          : { text: `Ranger les pains : ${h.bread.short}`, run: () => { this.letGo(); g.inv.add('pain_' + h.bread.id, h.qty); this.physics.remove(h); g.sound.play('depose'); g.service.save(); } };
      }
      // un pain entier en main : on peut le remettre dans l'armoire
      if (h.kind === 'pain' && h.len > 0.2 && t?.tag?.type === 'armoire')
        return { text: `Remettre le pain : ${h.bread.short}`, run: () => { this.letGo(); g.inv.add('pain_' + h.bread.id, 1); this.physics.remove(h); g.sound.play('depose'); } };
      if (h.kind === 'caisse') {
        if (board) return g.prep.busy
          ? { text: 'Planche occupée', run: () => g.msg('Finis d’abord de couper ce qui est sur la planche.') }
          : { text: `Ouvrir la caisse sur la planche : ${h.food.name}`, run: () => { this.letGo(); g.prep.load(h); } };
        if (t?.bin) return { text: 'À couper d’abord', run: () => g.msg('Cet ingrédient est entier : coupe-le d’abord sur la planche du comptoir arrière.') };
      }
      // bac préparé : il se vide dans le bon bac du comptoir avant
      if (h.kind === 'prepare' && t?.bin) {
        return t.bin.item === h.food
          ? { text: `Vider le bac préparé : ${h.food.name}`, run: () => { this.letGo(); g.delivery.empty(h); } }
          : { text: 'Mauvais bac', run: () => g.msg(`Ce bac préparé va dans le bac « ${h.food.name} ».`) };
      }
      // couteau sur la planche : trancher
      if (h.kind === 'couteau' && board && g.prep.busy)
        return { text: `Couper : ${g.prep.item.def.name} (${g.prep.item.left} coup${g.prep.item.left > 1 ? 's' : ''})`, run: () => g.prep.cut() };
      if (t?.tag?.type === 'poubelle') {
        if (h.kind === 'caisse' || h.kind === 'prepare' || h.kind === 'plaque') return { text: h.kind === 'caisse' ? 'Jeter la caisse' : h.kind === 'plaque' ? 'Jeter la plaque' : 'Jeter le bac préparé', run: () => { this.letGo(); this.physics.remove(h); g.sound.play('depose'); g.service.save(); } };
        if (h.kind === 'sandwich') return { text: h.sandwich.bowl ? 'Jeter la salade' : 'Jeter le sous-marin', run: () => { this.letGo(); g.removeSandwich(h.sandwich); g.sound.play('depose'); } };
        if (h.kind === 'pain') return { text: 'Jeter le pain', run: () => { this.letGo(); this.physics.remove(h); g.sound.play('depose'); } };
        return { text: 'Pas à la poubelle', run: () => g.msg('Cet objet ne va pas à la poubelle.') };
      }
      // sauce ou couteau : viser près de sa place le range tout seul, bien droit
      if (h.kind === 'sauce' || h.kind === 'couteau') {
        const p = t?.point || t?.world;
        if (p && Math.hypot(p.x - h.home.p.x, p.z - h.home.p.z) < 0.55 && Math.abs(p.y - h.home.p.y) < 0.4)
          return { text: `Ranger : ${h.label}`, run: () => { this.letGo(); this.physics.reset(h); g.sound.play('depose'); } };
      }
      return { text: '', run: () => this.drop() };
    }
    if (!t) return null;
    if (t.tag?.type === 'poubelle') return null;
    if (t.tray) return { text: 'Ramasser le plateau', run: () => g.service.clearTray(t.tray) };
    if (t.tag?.type === 'portecouteau') {
      const k = t.tag.ent;
      return { text: `Prendre : ${k.label}`, run: () => { this.physics.reset(k); this.grab(k, 0.6); } };
    }
    if ((t.tag?.type === 'planche' || t.onBoard) && g.prep.busy) return { text: 'Prends le couteau de chef pour couper', run: () => g.msg('Prends le couteau de chef, puis touche la planche.') };
    if (t.tag?.type === 'extra' && t.tag.side.id === 'x_bols') {
      const n = g.inv.get('x_bols');
      if (n <= 0) return { text: 'Plus de bols à salade', run: () => g.msg('Rupture : plus de bols à salade. Commande-en sur la tablette.') };
      return { text: `Prendre un bol à salade (reste ${n})`, run: () => { g.inv.add('x_bols', -1); g.makeBowl(); g.msg('Bol posé sur la planche. Mets la laitue, puis le reste.'); } };
    }
    if (t.tag?.type === 'extra') {
      const base = g.extras.defOf(t.tag.side.id), fl = t.tag.flavor, n = g.inv.get(base.id);
      const def = fl ? { ...base, flavor: fl.id, name: fl.name, geo: fl.geo } : base; // biscuits : la sorte du coin touché
      if (n <= 0) return { text: `Plus de ${def.plural.toLowerCase()}`, run: () => g.msg(`Rupture : plus de ${def.plural.toLowerCase()}. Commande-en sur la tablette.`) };
      // biscuits : on touche le plateau, puis on choisit la sorte dans une liste (viser le bon coin était trop difficile)
      if (fl) return { text: `Choisir un biscuit (reste ${n})`, run: () => this.askCookie(base) };
      return { text: `Prendre : ${def.name} (reste ${n})`, run: () => { g.inv.add(def.id, -1); this.setItem(def, 1); } };
    }
    if (t.tag?.type === 'fourpain') {
      const b = g.bakery;
      if (b.state === 'pret' || b.state === 'brule') return { text: b.state === 'pret' ? 'Sortir la plaque de pains cuits' : 'Sortir la plaque brûlée', run: () => this.grab(b.take(), 0.7) };
      return b.state === 'cuisson'
        ? { text: b.status(), run: () => g.msg('La cuisson n’est pas finie.') }
        : { text: 'Four à pain vide', run: () => g.msg('Apporte une caisse de pâtons et touche le four à pain.') };
    }
    if (t.tag?.type === 'armoire') {
      const shelf = g.world.cabinet.shelfAt(t.point.y), id = 'pain_' + shelf.bread.id, n = g.inv.get(id);
      if (n <= 0) return { text: `Plus de pain ${shelf.bread.short.toLowerCase()}`, run: () => g.msg(`Plus de pain ${shelf.bread.short.toLowerCase()} : commande des pâtons et cuis-les.`) };
      return { text: `Prendre un pain : ${shelf.bread.short} (reste ${n})`, run: () => { g.inv.add(id, -1); this.grab(g.props.makeLoaf(shelf.bread, LOAF_LEN, g.world.cabinet.front.clone().setY(shelf.y)), 0.6); } };
    }
    if (t.tag?.type === 'caisse') return { text: 'Encaisser', run: () => g.service.checkout() };
    if (t.customer) return null;
    if (t.bin) {
      const def = t.bin.item, left = g.inv.get(def.id);
      if (left <= 0) return { text: `Bac vide : ${def.name}`, run: () => g.msg(`Rupture de stock : plus de ${def.name.toLowerCase()}.`) };
      return { text: `Prendre : ${def.name} (reste ${left})`, run: () => { const n = Math.min(HANDFUL, left); g.inv.add(def.id, -n); this.setItem(def, n); } };
    }
    if (t.door) return { text: oven.open ? 'Fermer le four' : 'Ouvrir le four', run: () => oven.toggle() };
    if (t.tag?.type === 'four') {
      if (oven.open && oven.sandwich) return { text: 'Sortir du four', run: () => this.grab(oven.eject().ent, 0.85) };
      return { text: oven.open ? 'Fermer le four' : 'Ouvrir le four', run: () => oven.toggle() };
    }
    if (t.sandwich) {
      const s = t.sandwich;
      if (oven.holds(s)) return oven.open ? { text: 'Sortir du four', run: () => this.grab(oven.eject().ent, 0.85) } : null;
      if (s.open && t.lid) return { text: 'Fermer le sous-marin', run: () => s.toggleLid() };
      if (s.open && t.piece) return { text: `Retirer : ${t.piece.def.name}`, run: () => this.askRemove(s, t.piece) };
      return { text: `Prendre : ${s.ent.label}`, run: () => this.grab(s.ent, t.toi) };
    }
    if (t.ent) return { text: `Prendre : ${t.ent.label}`, run: () => this.grab(t.ent, t.toi) };
    return null;
  }

  // Clic ou toucher bref.
  tap(ndcX, ndcY) {
    if (this.choice) { this.choice.cancel(); return; }
    this.resolve(this.pick(ndcX, ndcY))?.run();
    this.refresh();
  }

  // Appui maintenu : presser une bouteille au-dessus d'un sous-marin. Retourne vrai si le geste est capté.
  press(ndcX, ndcY) {
    if (this.held?.kind !== 'sauce') return false;
    const t = this.pick(ndcX, ndcY);
    if (!this.resolve(t)?.pour) return false;
    this.pouring = true;
    this.pourAt(t);
    return true;
  }
  dragTo(ndcX, ndcY) {
    if (!this.pouring) return;
    const t = this.pick(ndcX, ndcY);
    if (this.resolve(t)?.pour) this.pourAt(t);
  }
  releasePress() {
    this.pouring = false;
  }
  pourAt(t) {
    this.pourPoint.copy(t.world);
    t.sandwich.squirt(this.held.sauce, t.local);
  }

  // ----- garniture entre les doigts -----
  setItem(def, count = 0) {
    if (this.itemMesh) this.itemMesh.removeFromParent();
    this.item = def;
    this.count = def ? count : 0;
    this.itemMesh = null;
    if (def) {
      this.game.sound?.play('prend');
      const m = (this.itemMesh = makePiece(def));
      m.castShadow = false;
      m.position.set(0.17, -0.13, -0.36);
      m.rotation.set(0.5, 0.3, 0.1);
      this.cam.add(m);
    }
  }

  // Choix affiché quand on touche un morceau posé : en retirer un, tous, ou rien.
  askRemove(s, piece) {
    const n = s.countOf(piece.id), name = piece.def.name, box = this.choiceEl;
    const close = () => { box.classList.remove('on'); this.choice = null; };
    const act = (all) => {
      const k = s.removePiece(piece, all);
      close();
      if (k) this.game.msg(k > 1 ? `Retiré : ${k} × ${name.toLowerCase()}` : `Retiré : ${name.toLowerCase()}`);
    };
    this.choice = { one: () => act(false), all: () => act(true), cancel: close };
    box.innerHTML = '';
    const add = (label, fn, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.className = cls;
      b.addEventListener('click', fn);
      box.appendChild(b);
    };
    const title = document.createElement('p');
    title.textContent = `${name} : ${n} sur le pain`;
    box.appendChild(title);
    add(`Retirer 1 morceau${this.player.locked ? '  [1]' : ''}`, this.choice.one);
    if (n > 1) add(`Retirer les ${n}${this.player.locked ? '  [2]' : ''}`, this.choice.all);
    add(`Annuler${this.player.locked ? '  [3]' : ''}`, close, 'ghost');
    box.classList.add('on');
  }

  // Couteau sur un pain de 12 pouces : le couper en deux pains de 6 pouces, ou l'ouvrir tel quel.
  askCut(ent) {
    const g = this.game, box = this.choiceEl, keys = this.player.locked;
    const close = () => { box.classList.remove('on'); this.choice = null; };
    const act = (fn) => () => { close(); if (!ent.dead) fn(ent); this.refresh(); };
    this.choice = { one: act((e) => g.halveLoaf(e)), all: act((e) => g.openLoaf(e)), cancel: close };
    box.innerHTML = '';
    const title = document.createElement('p');
    title.textContent = 'Pain de 12 pouces : que fais-tu ?';
    box.appendChild(title);
    const add = (label, fn, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.className = cls;
      b.addEventListener('click', fn);
      box.appendChild(b);
    };
    add(`Couper en deux (2 × 6 pouces)${keys ? '  [1]' : ''}`, this.choice.one);
    add(`Ouvrir le pain (12 pouces)${keys ? '  [2]' : ''}`, this.choice.all);
    add(`Annuler${keys ? '  [3]' : ''}`, close, 'ghost');
    box.classList.add('on');
  }

  // Plainte d'un client : ce qu'il reproche, et les façons de le satisfaire.
  askComplaint(c) {
    const svc = this.game.service, box = this.choiceEl;
    const close = () => { box.classList.remove('on'); this.choice = null; };
    const opts = svc.complaintOptions(c);
    if (!opts.length) return;
    const act = (o) => () => { close(); if (c.complaint) o.run(); this.refresh(); };
    this.choice = { one: act(opts[0]), all: act(opts[1]), cancel: close };
    box.innerHTML = '';
    const title = document.createElement('p');
    title.textContent = `« ${c.complaint.text} » — ${c.complaint.level}`;
    box.appendChild(title);
    for (const o of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.label;
      b.addEventListener('click', act(o));
      box.appendChild(b);
    }
    const no = document.createElement('button');
    no.type = 'button';
    no.textContent = 'Plus tard';
    no.className = 'ghost';
    no.addEventListener('click', close);
    box.appendChild(no);
    box.classList.add('on');
  }

  // Plateau de biscuits : la liste des sortes. Celle qu'un client attend à la caisse est en tête, avec son numéro.
  askCookie(base) {
    const g = this.game, svc = g.service, box = this.choiceEl;
    const close = () => { box.classList.remove('on'); this.choice = null; };
    const want = svc.line.filter((c) => svc.canGive(c)).flatMap((c) => c.order.sides.filter((sd) => sd.flavor && !c.given[sd.key]).map((sd) => ({ id: sd.flavor, slot: c.slot })));
    const wanted = (k) => want.find((w) => w.id === k.id);
    const kinds = [...g.extras.cookies].sort((a, b) => !!wanted(b) - !!wanted(a));
    const take = (k) => () => {
      close();
      if (g.inv.get(base.id) <= 0) return;
      g.inv.add(base.id, -1);
      this.setItem({ ...base, flavor: k.id, name: k.name, geo: k.geo }, 1);
      this.refresh();
    };
    this.choice = { one: take(kinds[0]), all: take(kinds[1]), cancel: close };
    box.innerHTML = '';
    const title = document.createElement('p');
    title.textContent = 'Quelle sorte de biscuit ?';
    box.appendChild(title);
    for (const k of kinds) {
      const b = document.createElement('button'), w = wanted(k), label = k.name.replace('Biscuit ', '');
      b.type = 'button';
      b.textContent = label[0].toUpperCase() + label.slice(1) + (w ? `  ← client ${w.slot + 1}` : '');
      b.addEventListener('click', take(k));
      box.appendChild(b);
    }
    const no = document.createElement('button');
    no.type = 'button';
    no.textContent = 'Annuler';
    no.className = 'ghost';
    no.addEventListener('click', close);
    box.appendChild(no);
    box.classList.add('on');
  }

  // Rouvrir le sous-marin fermé qu'on tient en main.
  reopen() {
    const s = this.held?.sandwich;
    if (s?.wrapped) s.unwrap(); // un oubli : on déballe, puis on peut rouvrir le pain
    else if (s && !s.open) s.toggleLid();
    this.refresh();
  }

  // Q, clic droit ou pastille « en main » : vider la main.
  release() {
    if (this.item) this.game.msg(this.item.isExtra ? `Remets ${this.item.name.toLowerCase()} à son poste, ou donne-le au client.` : `Remets ${this.item.name.toLowerCase()} dans son bac.`);
    else if (this.held) this.drop();
    this.refresh();
  }

  grab(ent, toi = 0.6) {
    this.held = ent;
    this.dist = Math.max(0.5, Math.min(0.95, toi));
    ent.body.setGravityScale(0, true);
    this.physics.setHeld(ent, true);
    ent.body.wakeUp();
    this.game.sound?.play('prend');
  }

  letGo() {
    const e = this.held;
    this.held = null;
    this.pouring = false;
    if (e && !e.dead) {
      e.body.setGravityScale(1, true);
      this.physics.setHeld(e, false);
    }
    return e;
  }

  drop() {
    const e = this.letGo();
    if (!e || e.dead) return;
    this.game.sound?.play('depose');
    const v = e.body.linvel();
    const sp = Math.hypot(v.x, v.y, v.z), max = 3.5;
    if (sp > max) e.body.setLinvel({ x: (v.x * max) / sp, y: (v.y * max) / sp, z: (v.z * max) / sp }, true);
  }

  // Où doit se trouver l'objet tenu : devant les yeux, sans traverser le décor.
  holdTarget(e, out) {
    if (this.pouring) {
      // bouteille renversée juste au-dessus du point visé
      out.copy(this.pourPoint).y += 0.15;
      return out;
    }
    const r = this.aim(0, -0.12);
    const rad = e.rad ?? 0.05, hh = e.hh ?? 0.05;
    let d = this.dist;
    const front = this.physics.raycast(r.origin, r.direction, d + rad + 0.02, e);
    if (front) d = Math.max(0.3, front.toi - rad - 0.02);
    out.copy(r.origin).addScaledVector(r.direction, d);
    const below = this.physics.raycast({ x: out.x, y: out.y + 0.3, z: out.z }, DOWN, 0.3 + hh + 0.012, e);
    if (below) out.y = out.y + 0.3 - below.toi + hh + 0.012;
    return out;
  }

  // Orientation de l'objet tenu : celle de repos, tournée avec le regard (goulot vers le bas quand on presse).
  holdQuat(e, out) {
    out.setFromAxisAngle(this._up, this.player.yaw - Math.PI);
    if (this.pouring) out.multiply(this._qx.setFromAxisAngle(this._right, Math.PI * 0.88));
    return out.multiply(e.home.q);
  }

  // Appelé à chaque IMAGE, après la physique : l'objet tenu est dessiné dans la main, bien fluide,
  // quelle que soit la cadence de l'écran. Bloqué par un obstacle, on montre sa vraie position.
  show(dt) {
    const e = this.held;
    if (!e || e.dead) { this._shown = null; return; }
    const target = this.holdTarget(e, this._st);
    if (target.distanceToSquared(e.p1) > 0.18 * 0.18) { this._shown = null; return; }
    if (this._shown !== e) {
      this._shown = e;
      this._sp.copy(e.mesh.position);
      this._sq.copy(e.mesh.quaternion);
    }
    const k = 1 - Math.exp(-24 * dt);
    this._sp.lerp(target, k);
    this._sq.slerp(this.holdQuat(e, this._sqt), k);
    e.mesh.position.copy(this._sp);
    e.mesh.quaternion.copy(this._sq);
  }

  // Appelé à chaque pas physique : ramène l'objet tenu devant les yeux, sans traverser le décor.
  drive() {
    const e = this.held;
    if (!e) return;
    if (e.dead) { this.held = null; return; }
    const target = this.holdTarget(e, this._v);
    const p = e.body.translation();
    let vx = (target.x - p.x) * 20, vy = (target.y - p.y) * 20, vz = (target.z - p.z) * 20;
    const sp = Math.hypot(vx, vy, vz), max = 9;
    if (sp > max) { vx *= max / sp; vy *= max / sp; vz *= max / sp; }
    e.body.setLinvel({ x: vx, y: vy, z: vz }, true);

    this.holdQuat(e, this._qt);
    const c = e.body.rotation();
    this._q.set(-c.x, -c.y, -c.z, c.w).premultiply(this._qt); // erreur = cible × inverse(actuelle)
    if (this._q.w < 0) this._q.set(-this._q.x, -this._q.y, -this._q.z, -this._q.w);
    const sinHalf = Math.hypot(this._q.x, this._q.y, this._q.z);
    if (sinHalf > 1e-5) {
      const k = (2 * Math.atan2(sinHalf, this._q.w) * 14) / sinHalf;
      e.body.setAngvel({ x: this._q.x * k, y: this._q.y * k, z: this._q.z * k }, true);
    } else e.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  update() {
    if (this.pouring && this.player.aimCenter) this.dragTo(0, 0);
    // survol : seulement quand le viseur est au centre (souris verrouillée)
    if (this.player.aimCenter) {
      if (++this.frame % 3 === 0) {
        const a = this.resolve(this.pick(0, 0));
        if ((a?.text || '') !== (this.act?.text || '')) {
          this.act = a;
          this.refresh();
        }
      }
    } else if (this.act) {
      this.act = null;
      this.refresh();
    }
  }

  refresh() {
    const free = !this.player.aimCenter;
    const pad = this.game.pad, key = (action, kb) => (pad ? pad.key(action, kb) : kb);
    const inHand = this.item ? this.item.name : this.held ? this.held.label : '';
    this.handEl.textContent = this.item ? `En main : ${inHand} × ${this.count}` : inHand ? `En main : ${inHand}  ✕` : '';
    // un pain fermé par erreur peut être rouvert tant qu'il n'est pas emballé
    const sw = this.held?.sandwich;
    this.reopenEl.classList.toggle('on', !!sw && !sw.open);
    if (sw) this.reopenEl.textContent = sw.bowl ? 'Enlever le couvercle' : sw.wrapped ? 'Déballer' : 'Rouvrir le pain';
    this.handEl.classList.toggle('on', !!inHand);
    const text = this.act?.text || '';
    this.labelEl.textContent = text;
    this.labelEl.classList.toggle('on', !!text);
    this.crossEl.classList.toggle('hot', !!text);
    let hint = '';
    if (this.held?.kind === 'sauce') hint = this.held.sauce.shaker ? 'Maintenir sur le sous-marin : saupoudrer · Toucher sa place : ranger' : 'Maintenir sur le sous-marin : presser · Toucher le rail : ranger la bouteille';
    else if (this.held?.kind === 'caisse' && this.held.food.isExtra) hint = `Porte cette caisse au poste « ${this.held.food.name} »`;
    else if (this.held?.kind === 'caisse') hint = this.held.food.isBread ? 'Porte ces pâtons au four à pain et touche le four' : 'Porte la caisse à la planche du comptoir arrière et touche la planche';
    else if (this.held?.kind === 'plaque') hint = this.held.burnt ? 'Pains brûlés : à la poubelle' : 'Touche l’armoire à pain pour ranger les pains';
    else if (this.held?.kind === 'prepare') hint = `Porte ce bac au bac « ${this.held.food.name} » du comptoir avant et touche-le`;
    else if (this.held?.kind === 'couteau') hint = g2(this) ? 'Touche la planche pour trancher' : 'Touche un pain : 6 pouces, il s’ouvre · 12 pouces, tu choisis de le couper en deux ou de l’ouvrir';
    else if (this.item?.isExtra) hint = 'Remets-le au client quand il est à la caisse';
    else if (this.item) hint = 'Pose jusqu’à 10 morceaux, puis remets le reste dans son bac';
    else if (this.held) hint = free ? 'Toucher : déposer' : pad?.active ? `${key('use')} : déposer · ${key('near')} ${key('far')} : approcher / éloigner` : 'Clic : déposer · Molette : approcher / éloigner';
    if (this.held && !free) hint += ` · ${key('drop', 'Q')} : lâcher`;
    if (this.reopenEl.classList.contains('on') && !free) hint += this.held?.sandwich?.wrapped ? ` · ${key('reopen', 'R')} : déballer` : ` · ${key('reopen', 'R')} : rouvrir le pain`;
    this.hintEl.textContent = hint;
  }
}
