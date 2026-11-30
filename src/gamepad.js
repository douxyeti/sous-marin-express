// Manette (DualShock 2 de PS2 par adaptateur USB, ou toute manette reconnue par le navigateur).
//  - en jeu : sticks pour marcher et regarder, boutons associés aux gestes du jeu ;
//  - dans les menus : flèches pour passer d'un bouton à l'autre, × pour valider, ○ pour revenir ;
//  - menu « Manette » : choisir la manette, la régler (quel bouton est lequel), changer les associations.

const SAVE_KEY = 'sous-marin-express.manette';

// Les 16 boutons d'une DualShock, dans l'ordre que le navigateur donne aux manettes qu'il reconnaît.
export const BUTTONS = [
  ['cross', '×', 'Croix'], ['circle', '○', 'Rond'], ['square', '□', 'Carré'], ['triangle', '△', 'Triangle'],
  ['l1', 'L1', 'L1'], ['r1', 'R1', 'R1'], ['l2', 'L2', 'L2'], ['r2', 'R2', 'R2'],
  ['select', 'SELECT', 'Select'], ['start', 'START', 'Start'], ['l3', 'L3', 'L3 (clic du stick gauche)'], ['r3', 'R3', 'R3 (clic du stick droit)'],
  ['up', '↑', 'Flèche du haut'], ['down', '↓', 'Flèche du bas'], ['left', '←', 'Flèche de gauche'], ['right', '→', 'Flèche de droite'],
];
const SYMBOL = Object.fromEntries(BUTTONS.map(([id, s]) => [id, s]));
const STICKS = [
  ['lx', 'Stick GAUCHE : pousse-le à DROITE et tiens-le'], ['ly', 'Stick GAUCHE : tire-le vers le BAS et tiens-le'],
  ['rx', 'Stick DROIT : pousse-le à DROITE et tiens-le'], ['ry', 'Stick DROIT : tire-le vers le BAS et tiens-le'],
];

// Les gestes du jeu et le bouton associé par défaut.
export const ACTIONS = [
  ['use', 'Prendre · poser · utiliser (maintenir : presser la sauce)', 'cross'],
  ['drop', 'Lâcher ce que tu tiens', 'circle'],
  ['reopen', 'Rouvrir le pain · déballer', 'triangle'],
  ['ticket', 'Voir ou replier la commande', 'square'],
  ['prev', 'Billet du client précédent', 'l1'],
  ['next', 'Billet du client suivant', 'r1'],
  ['run', 'Courir (maintenir)', 'r2'],
  ['near', 'Rapprocher l’objet tenu', 'up'],
  ['far', 'Éloigner l’objet tenu', 'down'],
  ['center', 'Remettre le regard droit', 'r3'],
  ['pause', 'Pause', 'start'],
  ['menu', 'Menu manette', 'select'],
];

const defaults = (standard) => ({
  calibrated: !!standard,
  phys: Object.fromEntries(BUTTONS.map(([id], i) => [id, { b: i }])),
  sticks: { lx: { a: 0, s: 1 }, ly: { a: 1, s: 1 }, rx: { a: 2, s: 1 }, ry: { a: 3, s: 1 } },
  actions: Object.fromEntries(ACTIONS.map(([id, , btn]) => [id, btn])),
  invertY: false,
  sens: 1,
});

const dead = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));

export class Pad {
  constructor(game, { enter, pause }) {
    this.game = game;
    this.enterGame = enter;
    this.pauseGame = pause;
    this.active = false; // vrai quand la dernière commande vient de la manette
    this.prev = {};
    this.capture = null; // réglage en cours
    this.repeat = { dir: '', t: 0 };
    try { this.store = JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { this.store = {}; }
    this.store.byId ||= {};
    this.el = document.getElementById('padmenu');
    this.body = this.el.querySelector('.corps');
    this.el.querySelector('.fermer').addEventListener('click', () => this.close());
    this.body.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    document.getElementById('padbtn').addEventListener('click', () => this.open());
    addEventListener('gamepadconnected', (e) => {
      game.msg(`Manette branchée : ${this.shortName(e.gamepad)}`);
      if (this.isOpen) this.render();
    });
    addEventListener('gamepaddisconnected', () => { if (this.isOpen) this.render(); });
    // Télécommande (Fire TV, etc.) ou clavier dans les menus : flèches pour changer de bouton, centre ou Entrée pour valider.
    addEventListener('keydown', (e) => {
      this.lastKey = `${e.key || '?'} (${e.keyCode})`;
      if (['Escape', 'GoBack', 'BrowserBack', 'Backspace'].includes(e.key) || e.keyCode === 4) {
        const scr = this.screen();
        if (scr && scr.id !== 'start') { e.preventDefault(); this.back(scr); }
        return;
      }
      const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
      const ok = e.key === 'Enter' || e.key === ' ' || e.keyCode === 23;
      if (!dir && !ok) return;
      const screen = this.screen();
      if (!screen) return;
      e.preventDefault();
      e.stopPropagation();
      this.game.player.keys.clear();
      const list = this.prepFocus(screen);
      if (dir) this.moveFocus(list, dir);
      else this.focusEl?.click();
    }, true);
    this.statusEl = document.getElementById('padstatus');
    this.signalEl = this.el.querySelector('.signal');
    // souris ou doigt : on quitte le mode manette
    addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.setActive(false); });
    addEventListener('pointerdown', (e) => { if (e.isTrusted) this.setActive(false); });
  }

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.store)); } catch { /* stockage indisponible */ }
  }
  pads() {
    return [...(navigator.getGamepads?.() || [])].filter(Boolean);
  }
  get pad() {
    const list = this.pads();
    return list.find((g) => g.id === this.store.chosen) || list.find((g) => this.keyOf(g) === this.activeKey) || list[0] || null;
  }
  keyOf(gp) {
    return gp.index + '|' + gp.id;
  }
  // État de repos d'une manette, noté la première fois qu'on la voit : certains appareils (télécommande,
  // adaptateur) annoncent un bouton enfoncé ou un axe décalé en permanence. On les ignore tant qu'ils ne changent pas.
  base(gp) {
    this.bases ||= new Map();
    const k = this.keyOf(gp);
    let b = this.bases.get(k);
    if (!b) {
      b = { stuck: new Set(), rest: [...gp.axes] };
      gp.buttons.forEach((x, i) => { if (x.pressed || x.value > 0.5) b.stuck.add(i); });
      this.bases.set(k, b);
    }
    for (const i of b.stuck) { const x = gp.buttons[i]; if (!x || !(x.pressed || x.value > 0.5)) b.stuck.delete(i); }
    return b;
  }
  pressed(gp, i) {
    const x = gp.buttons[i];
    return !!x && (x.pressed || x.value > 0.5) && !this.base(gp).stuck.has(i);
  }
  axis(gp, a) {
    const v = gp.axes[a] || 0, r = this.base(gp).rest[a] || 0;
    return Math.abs(r) > 0.5 ? v - r : v;
  }
  // Laquelle bouge ? Celle-là devient la manette écoutée (sauf si tu en as choisi une dans le menu).
  findActive() {
    for (const gp of this.pads())
      if (gp.buttons.some((x, i) => this.pressed(gp, i)) || gp.axes.some((v, a) => Math.abs(this.axis(gp, a)) > 0.6)) { this.activeKey = this.keyOf(gp); return; }
  }
  cfg(gp) {
    return (this.store.byId[gp.id] ||= defaults(gp.mapping === 'standard'));
  }
  shortName(gp) {
    return gp.id.replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*$/i, '').trim() || 'Manette';
  }

  setActive(v) {
    if (this.active === v) return;
    this.active = v;
    this.game.player.padMode = v;
    document.body.classList.toggle('pad', v);
    document.body.classList.toggle('pointer-free', !this.game.player.aimCenter);
    if (!v) this.focus(null);
    this.game.hands?.refresh();
  }

  // Le symbole du bouton associé à un geste, pour les aides à l'écran (sinon la touche du clavier).
  key(action, keyboard) {
    const gp = this.active && this.pad;
    return gp ? SYMBOL[this.cfg(gp).actions[action]] : keyboard;
  }

  // ----- lecture de la manette -----
  held(gp, bind) {
    if (!bind) return false;
    if (bind.b != null) return this.pressed(gp, bind.b);
    return Math.abs((gp.axes[bind.a] ?? 9) - bind.v) < 0.25;
  }
  read(gp, cfg) {
    const b = {};
    for (const [id] of BUTTONS) b[id] = this.held(gp, cfg.phys[id]);
    const ax = (k) => this.axis(gp, cfg.sticks[k].a) * cfg.sticks[k].s;
    return { b, lx: dead(ax('lx')), ly: dead(ax('ly')), rx: dead(ax('rx')), ry: dead(ax('ry')) };
  }

  // L'écran ouvert par-dessus le jeu, s'il y en a un (celui du dessus d'abord).
  screen() {
    const on = (id) => document.getElementById(id).classList.contains('on');
    if (this.isOpen) return this.el;
    if (on('whatsnew')) return document.getElementById('whatsnew');
    if (on('choice')) return document.getElementById('choice');
    if (on('tablet')) return document.getElementById('tablet');
    const start = document.getElementById('start');
    return start.classList.contains('gone') ? null : start;
  }

  // Ligne de l'écran d'accueil : le navigateur voit-il une manette ?
  showStatus() {
    const list = this.pads();
    const text = list.length
      ? `Manette vue : ${list.map((p) => `${p === this.pad ? '▶ ' : ''}${this.shortName(p)} (${p.buttons.length} boutons)`).join(' · ')}`
      : navigator.getGamepads ? 'Manette : aucune vue. Appuie sur un bouton de la manette.' : 'Manette : ce navigateur ne sait pas lire les manettes.';
    // signal brut : ce que le navigateur donne vraiment, avant tout réglage (sert au dépannage)
    const raw = list.map((p) => {
      const b = p.buttons.map((x, i) => (x.pressed || x.value > 0.5 ? i : -1)).filter((i) => i >= 0);
      const a = p.axes.map((v, i) => (Math.abs(v) > 0.3 ? `${i}:${v.toFixed(1)}` : '')).filter(Boolean);
      return `boutons [${b.join(',')}] axes [${a.join(' ')}] ${p.mapping || 'non standard'}`;
    }).join(' | ');
    const full = `${text}
Signal : ${raw || 'rien'} · touche : ${this.lastKey || 'aucune'}${this.error ? `
Erreur : ${this.error}` : ''}`;
    if (full !== this.statusText) {
      this.statusText = full;
      for (const el of [this.statusEl, this.signalEl]) { el.textContent = full; el.classList.toggle('ok', !!list.length); }
    }
  }

  update(dt) {
    try { this.step(dt); } catch (err) { this.error = String(err?.message || err); }
    this.showStatus();
  }
  step(dt) {
    this.findActive();
    const gp = this.pad, player = this.game.player;
    if (!gp) { player.pad.x = player.pad.y = 0; player.pad.run = false; return; }
    if (this.capture) { this.captureStep(gp, dt); return; }
    const cfg = this.cfg(gp), s = this.read(gp, cfg);
    if (Object.values(s.b).some(Boolean) || s.lx || s.ly || s.rx || s.ry) this.setActive(true);
    const down = (n) => s.b[n] && !this.prev[n];
    if (this.isOpen) this.paintTester(s);
    const screen = this.screen();
    if (screen || !player.enabled) {
      player.pad.x = player.pad.y = 0;
      player.pad.run = false;
      if (this.pouring) { this.pouring = false; this.game.hands.releasePress(); }
      if (screen) this.nav(screen, s, down, dt);
      else this.lastRoot = null;
    } else { this.lastRoot = null; this.play(s, down, dt, cfg); }
    this.prev = s.b;
  }

  // ----- en jeu -----
  play(s, down, dt, cfg) {
    const g = this.game, player = g.player, hands = g.hands, A = cfg.actions;
    player.pad.x = s.lx;
    player.pad.y = s.ly;
    player.pad.run = s.b[A.run];
    // regard : réponse douce près du centre, rapide en bout de course
    const curve = (v) => v * Math.abs(v);
    player.turn(curve(s.rx) * 2.8 * dt * cfg.sens, curve(s.ry) * 2.1 * dt * cfg.sens * (cfg.invertY ? -1 : 1));
    if (down(A.use)) {
      if (hands.press(0, 0)) this.pouring = true;
      else hands.tap(0, 0);
    }
    if (this.pouring && !s.b[A.use]) { this.pouring = false; hands.releasePress(); }
    if (down(A.drop)) hands.release();
    if (down(A.reopen)) hands.reopen();
    if (down(A.ticket)) g.service.ticketEl.classList.toggle('open');
    if (down(A.prev) || down(A.next)) {
      const list = g.service.atCounter();
      if (list.length) g.service.select(list[(list.indexOf(g.service.active) + (down(A.next) ? 1 : list.length - 1)) % list.length]);
    }
    if (hands.held && (s.b[A.near] || s.b[A.far])) hands.dist = Math.max(0.4, Math.min(1.15, hands.dist + (s.b[A.far] ? 0.6 : -0.6) * dt));
    if (down(A.center)) player.pitch = -0.2;
    if (down(A.pause)) this.pauseGame();
    if (down(A.menu) && cfg.calibrated) { this.pauseGame(); this.open(); }
  }

  // ----- dans les menus : flèches ou stick gauche pour changer de bouton, × valide, ○ revient -----
  buttonsIn(root) {
    return [...root.querySelectorAll('button')].filter((b) => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
  }
  focus(el) {
    if (this.focusEl === el) return;
    this.focusEl?.classList.remove('padfocus');
    this.focusEl = el;
    if (el) {
      el.classList.add('padfocus');
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.focusSig = this.sig(el);
    }
  }
  sig(el) {
    return el.id || JSON.stringify(el.dataset) + '|' + (Object.keys(el.dataset).length ? '' : el.textContent);
  }
  // Liste des boutons de l'écran, avec un bouton choisi (retrouvé s'il a été redessiné).
  prepFocus(root) {
    const list = this.buttonsIn(root);
    // nouvel écran : on repart de son bouton principal
    if (root !== this.lastRoot) { this.lastRoot = root; this.focus(null); this.focusSig = null; }
    // le bouton choisi a pu être redessiné (la tablette se réaffiche après chaque appui) : on le retrouve
    if (this.capture && this.focusEl && !this.focusEl.dataset.cancel && !this.focusEl.dataset.skip) this.focus(null);
    if (!this.focusEl || !list.includes(this.focusEl)) {
      const again = this.focusSig && list.find((b) => this.sig(b) === this.focusSig);
      this.focusEl?.classList.remove('padfocus');
      this.focusEl = null;
      this.focus(list.find((b) => b.dataset.cancel) || again || (root === this.el && list.find((b) => b.classList.contains('fermer'))) || list.find((b) => b.id === 'play') || list.find((b) => !b.classList.contains('fermer') && b.id !== 'tab-close') || list[0] || null);
    }
    return list;
  }
  moveFocus(list, dir) {
    if (!this.focusEl) return;
    const r0 = this.focusEl.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    const [ux, uy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    let best = null, bestScore = Infinity;
    for (const b of list) {
      if (b === this.focusEl) continue;
      const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const along = dx * ux + dy * uy, side = Math.abs(dx * uy) + Math.abs(dy * ux);
      if (along < 6) continue;
      const score = along + side * 2.5;
      if (score < bestScore) { bestScore = score; best = b; }
    }
    if (best) this.focus(best);
  }
  nav(root, s, down, dt) {
    const list = this.prepFocus(root);
    // direction, avec répétition quand on la tient
    const dir = s.b.up || s.ly < -0.6 ? 'up' : s.b.down || s.ly > 0.6 ? 'down' : s.b.left || s.lx < -0.6 ? 'left' : s.b.right || s.lx > 0.6 ? 'right' : '';
    let move = false;
    if (dir !== this.repeat.dir) { this.repeat = { dir, t: 0.38 }; move = !!dir; }
    else if (dir && (this.repeat.t -= dt) <= 0) { this.repeat.t = 0.13; move = true; }
    if (move) this.moveFocus(list, dir);
    // stick droit : faire défiler la liste
    if (s.ry) {
      const box = [...root.querySelectorAll('.liste, #tab-list, #tab-accounts, .corps')].find((e) => e.getClientRects().length && e.scrollHeight > e.clientHeight + 2);
      if (box) box.scrollTop += s.ry * 900 * dt;
    }
    if (down('cross') && this.focusEl) this.focusEl.click();
    if (down('circle')) this.back(root);
    if (down('start')) {
      if (root.id === 'start') document.getElementById('play').click();
      else this.back(root);
    }
    if (down('select') && this.isOpen) this.close();
    if (root.id === 'tablet' && (down('l1') || down('r1'))) {
      const tabs = [...root.querySelectorAll('.tabs button')], i = tabs.findIndex((b) => b.classList.contains('on'));
      tabs[(i + (down('r1') ? 1 : tabs.length - 1)) % tabs.length].click();
    }
  }
  back(root) {
    if (root === this.el) this.close();
    else if (root.id === 'tablet') this.game.tablet.close();
    else if (root.id === 'choice') this.game.hands.choice?.cancel();
    else if (root.id === 'whatsnew') root.querySelector('button').click();
  }

  // ----- menu « Manette » -----
  open() {
    this.isOpen = true;
    this.el.classList.add('on');
    this.render();
  }
  close() {
    this.capture = null;
    this.isOpen = false;
    this.el.classList.remove('on');
  }

  render() {
    const list = this.pads(), gp = this.pad;
    let html = '<h3>1. Ta manette</h3>';
    if (!list.length) {
      html += '<p class="vide">Aucune manette vue pour le moment.<br>Branche ta manette (DualShock 2 : avec son adaptateur USB), puis <b>appuie sur un de ses boutons</b>.</p>';
      this.body.innerHTML = html;
      return;
    }
    html += '<div class="choix">' + list.map((p) =>
      `<button type="button" data-choose="${encodeURIComponent(p.id)}" class="${p === gp ? 'on' : ''}">${p === gp ? '● ' : '○ '}${this.shortName(p)}<small>${p.buttons.length} boutons · ${p.axes.length} axes</small></button>`).join('') + '</div>';
    const cfg = this.cfg(gp);
    html += `<p class="etat ${cfg.calibrated ? 'ok' : 'ko'}">${cfg.calibrated
      ? (gp.mapping === 'standard' && !cfg.manual ? '✓ Manette reconnue : les boutons sont déjà placés.' : '✓ Manette réglée.')
      : 'Cette manette n’annonce pas la place de ses boutons (fréquent avec un adaptateur PS2). Fais le réglage : tu appuies sur chaque bouton une fois, environ 1 minute.'}</p>`;
    if (this.capture) {
      html += `<div class="reglage"><p class="pas">${this.capture.text}</p><p class="num">${this.capture.label}</p>` +
        '<div class="rang"><button type="button" data-skip="1">Passer ce bouton</button><button type="button" data-cancel="1">Annuler</button></div></div>';
      this.body.innerHTML = html;
      return;
    }
    html += `<div class="rang"><button type="button" class="${cfg.calibrated ? '' : 'fort'}" data-calibrate="1">Régler ma manette (1 minute)</button></div>`;
    html += '<h3>2. Essai <small>appuie sur les boutons : ils s’allument</small></h3><div class="essai">' +
      BUTTONS.map(([id, sym]) => `<i data-t="${id}">${sym}</i>`).join('') +
      '<span class="stick"><b data-s="l"></b></span><span class="stick"><b data-s="r"></b></span></div>';
    html += '<h3>3. Boutons du jeu <small>touche un bouton pour le changer</small></h3><table>';
    for (const [id, label] of ACTIONS)
      html += `<tr><td>${label}</td><td><button type="button" class="touche" data-remap="${id}">${SYMBOL[cfg.actions[id]]}</button></td></tr>`;
    html += '<tr><td>Marcher</td><td><span class="touche fixe">Stick gauche</span></td></tr><tr><td>Regarder</td><td><span class="touche fixe">Stick droit</span></td></tr></table>';
    html += '<h3>4. Regard</h3><div class="rang">' +
      `<button type="button" data-invert="1">Haut/bas inversé : ${cfg.invertY ? 'OUI' : 'non'}</button>` +
      `<button type="button" data-sens="-0.1">Moins vite</button><span class="touche fixe">${Math.round(cfg.sens * 100)} %</span><button type="button" data-sens="0.1">Plus vite</button></div>`;
    html += '<div class="rang"><button type="button" data-reset="1">Remettre les boutons du jeu par défaut</button></div>';
    html += '<p class="aide">Dans les menus et la tablette : flèches ou stick gauche pour changer de bouton, <b>×</b> pour valider, <b>○</b> pour revenir, <b>L1 / R1</b> pour changer d’onglet, stick droit pour faire défiler.</p>';
    this.body.innerHTML = html;
  }

  paintTester(s) {
    for (const el of this.body.querySelectorAll('.essai i')) el.classList.toggle('on', !!s.b[el.dataset.t]);
    const dot = (k, x, y) => { const el = this.body.querySelector(`.essai b[data-s="${k}"]`); if (el) el.style.transform = `translate(${x * 13}px, ${y * 13}px)`; };
    dot('l', s.lx, s.ly);
    dot('r', s.rx, s.ry);
  }

  onClick(e) {
    const b = e.target.closest('button');
    const gp = this.pad;
    if (!b || !gp) return;
    const cfg = this.cfg(gp), d = b.dataset;
    if (d.choose) this.store.chosen = decodeURIComponent(d.choose);
    else if (d.calibrate) this.startCalibration(gp);
    else if (d.remap) this.startRemap(gp, d.remap);
    else if (d.skip) this.nextStep(gp, null);
    else if (d.cancel) this.capture = null;
    else if (d.invert) cfg.invertY = !cfg.invertY;
    else if (d.sens) cfg.sens = Math.max(0.4, Math.min(2, Math.round((cfg.sens + Number(d.sens)) * 10) / 10));
    else if (d.reset) cfg.actions = defaults().actions;
    this.save();
    this.render();
  }

  // ----- réglage : on demande chaque bouton, la manette répond -----
  startCalibration(gp) {
    const steps = [...BUTTONS.map(([id, sym, name]) => ({ kind: 'phys', id, text: `Appuie sur ${sym === name ? name : `${sym}  (${name})`} et tiens-le`, })), ...STICKS.map(([id, text]) => ({ kind: 'stick', id, text }))];
    this.capture = { mode: 'calibrate', steps, i: 0, draft: { phys: {}, sticks: {} } };
    this.armStep(gp);
  }
  startRemap(gp, action) {
    const label = ACTIONS.find((a) => a[0] === action)[1];
    this.capture = { mode: 'remap', action, steps: [{ kind: 'remap', text: `Appuie sur le bouton voulu pour : ${label}` }], i: 0 };
    this.armStep(gp);
  }
  armStep(gp) {
    const c = this.capture, st = c.steps[c.i];
    c.text = st.text;
    c.label = c.steps.length > 1 ? `${c.i + 1} / ${c.steps.length}` : '';
    c.idle = 0;
    c.wait = true; // on attend d'abord que tout soit relâché, revenu à la position de repos
    c.hold = 0;
    c.found = null;
  }
  // Ce qui est actionné en ce moment : un bouton, ou un axe sorti de sa position de repos.
  detect(gp, c, sticks) {
    if (!sticks) {
      const i = gp.buttons.findIndex((b, k) => this.pressed(gp, k));
      if (i >= 0) return { b: i };
    }
    let best = -1, amount = 0.55;
    gp.axes.forEach((v, a) => { const d = Math.abs(v - c.rest[a]); if (d > amount) { amount = d; best = a; } });
    if (best < 0) return null;
    return sticks ? { a: best, s: Math.sign(gp.axes[best] - c.rest[best]) } : { a: best, v: Math.round(gp.axes[best] * 100) / 100 };
  }
  captureStep(gp, dt) {
    const c = this.capture, st = c.steps[c.i];
    c.idle = (c.idle || 0) + dt;
    if (c.idle > 25) {
      this.capture = null;
      this.game.msg('Réglage annulé : aucun bouton reçu.');
      this.render();
      return;
    }
    // en mode « changer un bouton », on lit la manette déjà réglée ; en réglage, on lit les signaux bruts
    if (st.kind === 'remap') {
      const s = this.read(gp, this.cfg(gp)), hit = BUTTONS.map(([id]) => id).find((id) => s.b[id]);
      if (c.wait) { if (!hit) c.wait = false; return; }
      if (hit) this.nextStep(gp, hit);
      return;
    }
    // position de repos des axes : mesurée une fois, manette immobile depuis un tiers de seconde
    if (!c.rest) {
      const still = !gp.buttons.some((b, k) => this.pressed(gp, k)) && !!c.last && gp.axes.every((v, a) => Math.abs(v - c.last[a]) < 0.15);
      c.last = [...gp.axes];
      c.calm = still ? (c.calm || 0) + dt : 0;
      c.settle = (c.settle || 0) + dt;
      if (c.calm >= 0.33 || c.settle > 1.5) c.rest = [...gp.axes];
      return;
    }
    const got = this.detect(gp, c, st.kind === 'stick');
    if (c.wait) { if (!got && !this.detect(gp, c, st.kind !== 'stick')) c.wait = false; return; }
    if (!got) { c.hold = 0; c.found = null; return; }
    // le même signal tenu un quart de seconde : c'est bien ce bouton
    if (JSON.stringify(got) === JSON.stringify(c.found)) c.hold += dt; else { c.found = got; c.hold = 0; }
    if (c.hold >= 0.25) this.nextStep(gp, got);
  }
  nextStep(gp, value) {
    const c = this.capture;
    if (!c) return;
    const st = c.steps[c.i], cfg = this.cfg(gp);
    if (st.kind === 'remap') {
      if (value) {
        // deux gestes ne partagent pas un bouton : l'ancien geste de ce bouton prend le bouton libéré
        const old = cfg.actions[c.action], other = Object.keys(cfg.actions).find((a) => cfg.actions[a] === value);
        if (other) cfg.actions[other] = old;
        cfg.actions[c.action] = value;
      }
      this.capture = null;
    } else {
      if (value) c.draft[st.kind === 'stick' ? 'sticks' : 'phys'][st.id] = value;
      if (++c.i < c.steps.length) this.armStep(gp);
      else {
        Object.assign(cfg.phys, c.draft.phys);
        Object.assign(cfg.sticks, c.draft.sticks);
        cfg.calibrated = cfg.manual = true;
        this.capture = null;
        this.game.msg('Manette réglée.');
      }
    }
    this.save();
    this.render();
  }
}
