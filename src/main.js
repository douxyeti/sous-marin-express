// Démarrage : moteur de rendu, restaurant, physique, joueur, boucle de jeu.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeTextures } from './textures.js';
import { Physics } from './physics.js';
import { buildWorld, WALK } from './world.js';
import { spawnProps, LOAF_LEN } from './props.js';
import { stockBins, showBinLevel } from './food.js';
import { Sandwich, BOWL_R } from './sandwich.js';
import { Oven } from './oven.js';
import { Service } from './service.js';
import { prix, BREADS, SIDES, BOL, BOWLS } from './data.js';
import { Extras } from './extras.js';
import { Sound } from './audio.js';
import { loadPeople } from './people.js';
import { BinLabels } from './labels.js';
import { Tablet } from './tablet.js';
import { Delivery } from './delivery.js';
import { Staff } from './staff.js';
import { initTouchMarks } from './touchmark.js';
import { Prep } from './prep.js';
import { Bakery } from './bakery.js';
import { initUpdates } from './update.js';
import { Player } from './player.js';
import { Hands } from './hands.js';

const $ = (id) => document.getElementById(id);
const COUNTER_Y = 0.92; // dessus du comptoir (voir world.js)
const coarse = matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);
// Mode léger : boîtier télé (Android sans écran tactile, comme le Fire TV) ou adresse terminée par ?leger.
// Ces appareils ont une petite puce graphique : image en 720 lignes au plus, une seule ombre, pas d'effets lourds.
const lite = params.has('leger') ? params.get('leger') !== '0' : /Android/i.test(navigator.userAgent) && !navigator.maxTouchPoints;
const quality = {
  lite,
  shadow: lite || coarse ? 1024 : 2048,
  pixelRatio: lite ? Math.min(1, 720 / (window.innerHeight || 720)) : Math.min(window.devicePixelRatio || 1, 2),
  // occlusion ambiante : ombres de contact réalistes, réservée aux écrans d'ordinateur
  ao: params.has('ao') ? params.get('ao') !== '0' : !coarse && !lite,
};

// Le verre ne doit pas projeter d'occlusion sur ce qu'il y a derrière lui.
class SolidGTAOPass extends GTAOPass {
  overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      cache.set(o, o.visible);
      if (o.isPoints || o.isLine || o.material?.transparent) o.visible = false;
    });
  }
}

// Plein écran sur iPad : Safari pose son bouton « X » en haut à gauche. On le signale à la page
// pour que le billet de commande se range à côté, pas dessous.
const markFullscreen = () => document.body.classList.toggle('plein-ecran', !!(document.fullscreenElement || document.webkitFullscreenElement));
addEventListener('fullscreenchange', markFullscreen);
addEventListener('webkitfullscreenchange', markFullscreen);

// ----- installation de la PWA -----
// Chrome, Edge, Android : le navigateur annonce que le jeu est installable, on offre un bouton.
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  $('install').hidden = false;
});
addEventListener('appinstalled', () => {
  installEvent = null;
  $('install').hidden = true;
});
$('install').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null;
  $('install').hidden = true;
});
// iPhone / iPad : pas d'annonce, l'installation passe par le menu Partager de Safari.
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
// Les iPad récents se présentent comme des Mac : on les reconnaît à leur écran tactile.
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (isIOS && !standalone) $('ios-tip').hidden = false;

initTouchMarks();

// bandeau de mise à jour (indépendant du chargement 3D)
const updates = initUpdates().then((u) => {
  if (u.version) $('version').textContent = `Version ${u.version}`;
  return u;
});

async function boot() {
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !quality.lite, powerPreference: 'high-performance' });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = quality.lite ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0d0c);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(68, 1, 0.04, 60);

  let composer = null, aoPass = null;
  if (quality.ao) {
    const w = window.innerWidth || 1280, h = window.innerHeight || 720;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
    composer.setPixelRatio(quality.pixelRatio);
    composer.addPass(new RenderPass(scene, camera));
    const ao = new SolidGTAOPass(scene, camera, w, h);
    ao.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1.3, thickness: 1.2, scale: 1.55, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    composer.addPass(ao);
    composer.addPass(new OutputPass());
    aoPass = ao;
  }

  // La taille qui compte est celle de l'image réellement affichée (le canevas remplit l'écran), pas celle annoncée
  // par l'appareil : après un rechargement, un iPhone annonce parfois une mauvaise taille sans jamais la corriger.
  const shown = { w: 0, h: 0 };
  const measure = () => {
    const r = renderer.domElement.getBoundingClientRect();
    return { w: Math.round(r.width) || window.innerWidth, h: Math.round(r.height) || window.innerHeight };
  };
  const resize = () => {
    const { w, h } = measure();
    if (!w || !h) return; // fenêtre masquée : on garde la dernière taille valide
    shown.w = w; shown.h = h;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    // écran très large (téléphone couché) : on limite le champ horizontal pour ne pas déformer les bords
    // Petit écran (téléphone) : champ plus serré, donc tout paraît environ 1,6 fois plus gros.
    const small = coarse || Math.min(w, h) < 520;
    quality.small = small;
    document.body.classList.toggle('small-screen', small);
    const maxH = (2 * Math.atan(Math.tan(((small ? 82 : 96) * Math.PI) / 360) / (w / h)) * 180) / Math.PI;
    camera.fov = w < h ? (small ? 73 : 84) : Math.min(68, maxH);
    camera.updateProjectionMatrix();
  };
  // iPhone : le pincement à deux doigts hors de l'image (billet, listes) grossissait la page et la laissait déformée
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => { for (const ms of [0, 250, 700]) setTimeout(resize, ms); });
  addEventListener('pageshow', resize);
  window.visualViewport?.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(renderer.domElement);
  // filet de sécurité : deux fois par seconde, on compare avec la taille réelle et on recale l'image au besoin
  setInterval(() => { const m = measure(); if (m.w && m.h && (m.w !== shown.w || m.h !== shown.h)) resize(); }, 500);
  resize();

  const physics = await Physics.create();
  const T = makeTextures(renderer.capabilities.getMaxAnisotropy());
  const world = buildWorld({ scene, physics, T, quality });
  const props = spawnProps({ scene, physics, T });
  const player = new Player(camera, canvas, WALK);
  scene.add(camera); // la garniture tenue entre les doigts est attachée à la caméra

  // ----- état du jeu partagé entre les mains, le four et les sous-marins -----
  const msgEl = $('msg');
  let msgTimer = 0;
  const game = {
    scene, camera, canvas, physics, T, world, props, player,
    sandwiches: [],
    sound: new Sound(),
    msg(text) {
      msgEl.textContent = text;
      msgEl.classList.add('on');
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => msgEl.classList.remove('on'), 2400);
    },
    clickables(held) {
      const list = [game.oven.door, game.prep.group];
      for (const c of game.service.line) list.push(c.hit);
      for (const c of game.service.complaints) list.push(c.hit); // clients mécontents revenus au comptoir
      for (const t of game.service.trays) list.push(t.mesh);
      for (const s of game.sandwiches) if (s.ent !== held && !s.ent.dead) list.push(s.group);
      return list;
    },
    removeSandwich(s) {
      const i = game.sandwiches.indexOf(s);
      if (i >= 0) game.sandwiches.splice(i, 1);
      physics.remove(s.ent);
      game.service?.save();
    },
    // couteau sur un pain : l'ouvrir en deux moitiés prêtes à garnir
    openLoaf(ent) {
      const yaw = new THREE.Euler().setFromQuaternion(ent.mesh.quaternion, 'YXZ').y;
      const pos = ent.mesh.position.clone();
      pos.y -= 0.004;
      game.sound.play('coupe');
      physics.remove(ent);
      const s = new Sandwich(game, { bread: ent.bread, len: ent.len, pos, yaw });
      s.ent.home.q.identity();
      game.sandwiches.push(s);
      game.service?.assign(s); // ce sous-marin est celui du billet choisi
      return s;
    },
    // pile de bols : un bol à salade se pose sur la planche, devant le client qui a commandé une salade
    makeBowl() {
      const c = game.service?.freeFor(true);
      const p = player.pos, x = c ? [-2.2, -0.7, 0.8][c.slot] : Math.max(-3.2, Math.min(3.2, p.x));
      const s = new Sandwich(game, { bread: BOL, len: BOWL_R * 2, pos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.04, COUNTER_Y + 0.02, -1.32), bowl: true });
      s.ent.home.q.identity();
      game.sandwiches.push(s);
      game.service?.assign(s);
      game.sound.play('depose');
      return s;
    },
    // couteau au milieu d'un pain de 12 pouces : deux pains de 6 pouces
    halveLoaf(ent) {
      const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(ent.mesh.quaternion);
      const pos = ent.mesh.position.clone(), q = ent.mesh.quaternion.clone();
      game.sound.play('coupe');
      physics.remove(ent);
      return [-1, 1].map((k) => props.makeLoaf(ent.bread, LOAF_LEN / 2, pos.clone().addScaledVector(dir, k * 0.08), q));
    },
  };
  game.FOOD = stockBins(world.binGroup, world.bins);
  // Inventaire : morceaux restants par ingrédient. Chaque changement met à jour le bac à l'écran.
  game.inv = {
    stock: {},
    get(id) { return this.stock[id] || 0; },
    set(id, n) {
      this.stock[id] = Math.max(0, Math.round(n));
      for (const b of world.bins) if (b.item?.id === id) showBinLevel(b, this.stock[id]);
      if (id.startsWith('pain_')) world.cabinet.setCount(id.slice(5), this.stock[id]);
      game.service?.save();
    },
    add(id, d) { this.set(id, this.get(id) + d); },
  };
  // Catalogue de tout ce qui se commande : les ingrédients (caisses de 20) et les pâtons (caisses de 6).
  for (const def of Object.values(game.FOOD)) def.caseSize = 20;
  game.CATALOG = { ...game.FOOD };
  for (const bread of BREADS)
    game.CATALOG['pain_' + bread.id] = { id: 'pain_' + bread.id, name: `Pain ${bread.name.toLowerCase()}`, cat: 'pain', caseSize: 6, isBread: true, bread };
  for (const sd of [...SIDES, BOWLS]) game.CATALOG[sd.id] = { ...sd, name: sd.plural, cat: 'extra', isExtra: true };
  game.extras = new Extras(game);
  game.oven = new Oven(game, world.oven);
  $('loading').textContent = 'Arrivée des clients…';
  game.people = await loadPeople().catch((err) => {
    console.warn('Modèles de clients indisponibles :', err);
    return null;
  });
  game.service = new Service(game);
  game.coarse = coarse;
  game.tablet = new Tablet(game);
  game.delivery = new Delivery(game);
  game.prep = new Prep(game);
  game.bakery = new Bakery(game);
  game.bakery.restore(game.service.savedBakery, BREADS);
  for (const bread of BREADS) world.cabinet.setCount(bread.id, game.inv.get('pain_' + bread.id));
  game.delivery.restore([...game.service.savedCrates, ...(game.service.savedPrep?.board ? [game.service.savedPrep.board] : [])]);
  game.prep.restore(game.service.savedPrep);
  const hands = (game.hands = new Hands(game));
  game.quality = quality;
  game.staff = new Staff(game);
  const binLabels = new BinLabels(game);
  game.labels = binLabels;
  player.onTap = (x, y) => hands.tap(x, y);
  player.onPress = (x, y) => hands.press(x, y);
  player.onDrag = (x, y) => hands.dragTo(x, y);
  player.onRelease = () => hands.releasePress();
  player.onStep = () => game.sound.play('pas');

  // ----- bulle au survol : le nom de ce qui est sous le doigt ou la souris -----
  const bubble = $('bulle');
  let bubbleAt = 0, bubbleOff = 0;
  const showBubble = (e) => {
    if (!player.enabled || player.locked) return;
    if (player.stick.id === e.pointerId && Math.hypot(player.stick.x, player.stick.y) > 0.25) { bubble.classList.remove('on'); return; } // le pouce marche : pas de bulle
    const now = performance.now();
    if (e.type === 'pointermove' && now - bubbleAt < 90) return;
    bubbleAt = now;
    const a = hands.resolve(hands.pick((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
    const text = a?.text || '';
    clearTimeout(bubbleOff);
    bubble.classList.toggle('on', !!text);
    if (!text) return;
    if (bubble.textContent !== text) bubble.textContent = text;
    const x = Math.max(90, Math.min(innerWidth - 90, e.clientX)), up = e.clientY > 110;
    bubble.style.transform = `translate(${x}px, ${e.clientY + (up ? -62 : 62)}px) translate(-50%, ${up ? '-100%' : '0'})`;
  };
  const hideBubble = (ms) => { clearTimeout(bubbleOff); bubbleOff = setTimeout(() => bubble.classList.remove('on'), ms); };
  // Souris : la bulle suit le curseur, sans cliquer. Doigt : on le laisse posé un tiers de seconde ; la bulle apparaît
  // et ce toucher ne sélectionne rien. Un toucher bref, lui, sélectionne sans afficher de bulle.
  const hover = { id: null, timer: 0, on: false, last: null };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { hideBubble(0); return; }
    clearTimeout(hover.timer);
    Object.assign(hover, { id: e.pointerId, on: false, last: e });
    hover.timer = setTimeout(() => {
      if (hover.id !== e.pointerId || hands.pouring) return;
      hover.on = true;
      if (player.look.id === e.pointerId) player.look.t = -1e9; // ce toucher n'est plus un « toucher bref » : il ne sélectionne pas
      showBubble(hover.last);
    }, 260);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { if (!e.buttons) showBubble(e); return; }
    if (e.pointerId !== hover.id) return;
    hover.last = e;
    if (hover.on) showBubble(e);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId === hover.id) { clearTimeout(hover.timer); hover.id = null; }
    hideBubble(e.pointerType === 'mouse' ? 0 : hover.on ? 700 : 0);
  });
  canvas.addEventListener('pointercancel', () => hideBubble(0));
  canvas.addEventListener('pointerleave', () => hideBubble(0));
  // Souris verrouillée (viseur au centre) : la même bulle, au-dessus du viseur, pour ce qu'on vise.
  let centerText = '';
  const centerBubble = () => {
    const text = player.enabled && player.locked ? hands.act?.text || '' : null;
    if (text === null) { if (centerText) { centerText = ''; bubble.classList.remove('on'); } return; }
    if (text === centerText) return;
    centerText = text;
    bubble.classList.toggle('on', !!text);
    if (!text) return;
    bubble.textContent = text;
    bubble.style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2 - 46}px) translate(-50%, -100%)`;
  };

  // ----- accueil / pause -----
  const start = $('start'), play = $('play'), hud = $('hud');
  // ----- plein écran : cache les barres du navigateur -----
  const root = document.documentElement;
  const fsRequest = root.requestFullscreen || root.webkitRequestFullscreen;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const wantFull = () => { try { return localStorage.getItem('sous-marin-express.plein') === '1'; } catch { return false; } };
  const goFull = () => { try { const p = fsRequest?.call(root); p?.catch?.(() => {}); } catch { /* refusé par le navigateur */ } };
  // Recommencer la journée : tout revient comme au matin (stock, caisse, comptes, livraisons). Deux touchers pour confirmer.
  const redoBtn = $('redobtn');
  let redoArmed = 0;
  const showRedo = () => {
    redoBtn.hidden = !game.service?.canRestartDay();
    redoBtn.textContent = redoArmed ? 'Confirmer : tout remettre comme ce matin' : `Recommencer la journée (jour ${game.service?.day ?? ''})`;
    redoBtn.classList.toggle('arme', !!redoArmed);
  };
  redoBtn.addEventListener('click', () => {
    if (!redoArmed) { redoArmed = setTimeout(() => { redoArmed = 0; showRedo(); }, 5000); showRedo(); return; }
    clearTimeout(redoArmed);
    if (game.service.restartDay()) location.reload();
  });
  const fullBtn = $('fullbtn');
  const showFull = () => {
    fullBtn.hidden = !fsRequest || standalone;
    fullBtn.textContent = isFull() ? 'Quitter le plein écran' : 'Plein écran (cacher les barres)';
  };
  fullBtn.addEventListener('click', () => {
    const on = !isFull();
    try { localStorage.setItem('sous-marin-express.plein', on ? '1' : '0'); } catch { /* stockage indisponible */ }
    if (on) goFull();
    else (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  });
  addEventListener('fullscreenchange', showFull);
  addEventListener('webkitfullscreenchange', showFull);
  showFull();
  $('keys-desktop').hidden = coarse;
  $('keys-touch').hidden = !coarse;
  const summaryEl = $('summary');
  const enter = () => {
    start.classList.add('gone');
    hud.hidden = false;
    player.enabled = true;
    summaryEl.hidden = true;
    game.sound.unlock();
    // Plein écran par programme : seulement hors iPhone/iPad. Sur ces appareils, Safari y ajoute son bouton « X »
    // et ses avertissements ; le vrai plein écran sans rien autour s'obtient en installant le jeu sur l'écran d'accueil.
    // iPhone/iPad : seulement si tu as choisi le bouton « Plein écran » (Safari y ajoute son petit X).
    if (coarse && (!isIOS || wantFull()) && !isFull()) goFull();
    if (!game.service.running) game.service.startDay();
    if (!coarse) player.requestLock();
    document.body.classList.toggle('pointer-free', !player.aimCenter);
  };
  const pause = () => {
    player.enabled = false;
    player.keys.clear();
    play.textContent = 'Reprendre';
    showRedo();
    start.classList.remove('gone');
  };
  play.addEventListener('click', enter);
  $('pause').addEventListener('click', () => { if (player.enabled) pause(); });
  play.textContent = game.service.day > 1 ? `Commencer le jour ${game.service.day}` : 'Entrer dans le resto';
  showRedo();
  // fin de journée : bilan sur l'écran de pause
  game.onDayEnd = (s) => {
    summaryEl.innerHTML =
      `<h2>Bilan du jour ${s.jour}</h2><p class="demain">Demain : ${game.service.weekday(s.jour + 1).name}, environ ${game.service.forecast(s.jour + 1)} clients.</p><dl>` +
      `<dt>Clients servis</dt><dd>${s.servis} / ${s.clients}</dd>` +
      `<dt>Partis sans être servis</dt><dd>${s.partis}${s.tropCher ? ` (dont ${s.tropCher} pour le prix)` : ''}</dd>` +
      (s.plaintesOk || s.plaintesKo ? `<dt>Plaintes</dt><dd>${s.plaintesOk} réglée${s.plaintesOk > 1 ? 's' : ''}, ${s.plaintesKo} perdue${s.plaintesKo > 1 ? 's' : ''}</dd>` : '') +
      (s.vol ? `<dt>Vol à la caisse</dt><dd>${s.vol.stopped ? 'empêché : voleur arrêté' : `${prix(s.vol.lost)} perdus`}</dd>` : '') +
      (s.speciaux ? `<dt>Vendus en spécial</dt><dd>${s.speciaux}</dd>` : '') +
      (s.bus ? `<dt>Autobus de ${s.bus.n} clients</dt><dd>${s.bus.gone ? `${s.bus.gone} reparti${s.bus.gone > 1 ? 's' : ''} sans manger, pas de prime` : `tous servis, prime de ${prix(s.bus.prime)}`}</dd>` : '') +
      `<dt>Note moyenne</dt><dd>${s.noteMoyenne} %</dd>` +
      `<dt>Ventes</dt><dd>${prix(s.ventes)}</dd>` +
      `<dt>Pourboires</dt><dd>${prix(s.pourboires)}</dd>` +
      `<dt>Achats d’ingrédients</dt><dd>− ${prix(s.achats)}</dd>` +
      (s.salaires ? `<dt>Salaires</dt><dd>− ${prix(s.salaires)}</dd>` : '') +
      `<dt>Caisse totale</dt><dd>${prix(s.caisse)}</dd></dl>`;
    summaryEl.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
    pause();
    play.textContent = `Commencer le jour ${s.jour + 1}`;
  };
  player.onLockChange = (locked) => {
    document.body.classList.toggle('pointer-free', !player.aimCenter);
    hands.refresh();
    if (!locked && player.enabled && !coarse && !player.padMode) pause();
  };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && player.enabled && !player.locked) pause();
  });
  $('loading').hidden = true;
  play.hidden = false;

  // ----- boucle -----
  const clock = new THREE.Clock();
  let frames = 0;
  // Garde-fou de fluidité : si l'image rame, on allège tout seul, cran par cran, jusqu'à ce que ça roule.
  const perf = { t: 0, n: 0, scale: 1, level: 0, low: 0, high: 0, warm: 0 };
  const floor = quality.lite ? 0.5 : 0.85; // téléphone, tablette, ordinateur : l'image ne descend jamais sous 85 %
  const sharpen = () => {
    if (perf.scale >= 1) return;
    perf.scale = Math.min(1, perf.scale / 0.85);
    renderer.setPixelRatio(quality.pixelRatio * perf.scale);
    composer?.setPixelRatio(quality.pixelRatio * perf.scale);
    resize();
  };
  const lighten = (fps) => {
    if (perf.scale > floor) {
      perf.scale = Math.max(floor, perf.scale * 0.85);
      renderer.setPixelRatio(quality.pixelRatio * perf.scale);
      composer?.setPixelRatio(quality.pixelRatio * perf.scale);
    } else if (!quality.lite) return; // hors boîtier télé : on garde ombres et effets
    else if (perf.level === 0) {
      perf.level = 1; // plus d'effet d'occlusion
      composer = null;
    } else if (perf.level === 1) {
      perf.level = 2; // plus d'ombres portées
      scene.traverse((o) => { if (o.isLight && o.castShadow) o.castShadow = false; });
      renderer.shadowMap.enabled = false;
      scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    } else return;
    quality.fps = Math.round(fps);
    resize();
  };
  renderer.setAnimationLoop(() => {
    const raw = clock.getDelta();
    // jusqu'à 10 images par seconde, le jeu garde sa vraie vitesse (avant : il ralentissait sous 20)
    const dt = Math.min(raw, 0.1);
    // on ne mesure qu'en plein jeu, après 6 secondes (le chargement et les menus faussent la mesure)
    if (!player.enabled || document.hidden) perf.t = perf.n = perf.warm = perf.low = perf.high = 0;
    else if (raw < 0.5 && (perf.warm += raw) > 6) {
      perf.t += raw;
      perf.n++;
      if (perf.t >= 2.5) {
        const fps = perf.n / perf.t;
        perf.t = perf.n = 0;
        perf.low = fps < 20 ? perf.low + 1 : 0;
        perf.high = fps > 48 ? perf.high + 1 : 0;
        if (perf.low >= 2) { perf.low = 0; lighten(fps); }
        else if (perf.high >= 4) { perf.high = 0; sharpen(); }
      }
    }
    player.update(dt);
    hands.update();
    props.update(dt);
    game.oven.update(dt);
    for (const s of game.sandwiches) s.update(dt);
    if (player.enabled || game.tablet.isOpen) {
      game.service.update(dt);
      game.tablet.update(dt);
      game.bakery.update(dt);
      game.staff.update(dt);
    }
    physics.step(dt);
    hands.show(dt);
    centerBubble();
    binLabels.update();
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
    frames++;
  });

  // accès pour le débogage et les tests automatisés
  window.__game = { perf, lighten, centerBubble, THREE, renderer, scene, camera, physics, world, props, player, hands, game, binLabels, updates, enter, pause, quality, composer, aoPass, frames: () => frames };

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot().catch((err) => {
  console.error(err);
  $('loading').hidden = false;
  $('loading').textContent = 'Erreur de démarrage : ' + err.message;
});
