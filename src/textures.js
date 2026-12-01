// Textures procédurales : tout est dessiné au démarrage, aucun fichier image à charger.
import * as THREE from 'three';
import { BRAND, MENU, PAINS, FROMAGES, EXTRAS, A_COTES, prix } from './data.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cv(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

// Bruit fin pixel par pixel (grain de matière).
function grain(g, w, h, amount, seed) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const r = rng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

// Taches douces, claires ou sombres.
function blotches(g, w, h, count, seed, { min = 20, max = 90, alpha = 0.06, light = '255,250,240', dark = '50,45,40' } = {}) {
  const r = rng(seed);
  for (let k = 0; k < count; k++) {
    const x = r() * w, y = r() * h, rad = min + r() * (max - min);
    const col = r() < 0.5 ? light : dark;
    const a = alpha * (0.5 + r());
    const gd = g.createRadialGradient(x, y, 0, x, y, rad);
    gd.addColorStop(0, `rgba(${col},${a})`);
    gd.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

const gray = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;

// ---------- plancher : grandes tuiles de porcelaine ----------
function floorTex() {
  const S = 1024, n = 2, ts = S / n;
  const [c, g] = cv(S), [cr, gr] = cv(S), [cb, gb] = cv(S);
  const r = rng(11);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = (r() - 0.5) * 12;
      g.fillStyle = `rgb(${154 + v},${147 + v},${137 + v})`;
      g.fillRect(i * ts, j * ts, ts, ts);
      gr.fillStyle = gray(82 + r() * 26);
      gr.fillRect(i * ts, j * ts, ts, ts);
    }
  }
  blotches(g, S, S, 260, 12, { min: 16, max: 110, alpha: 0.05 });
  blotches(gr, S, S, 180, 13, { min: 20, max: 120, alpha: 0.1, light: '255,255,255', dark: '0,0,0' });
  grain(g, S, S, 16, 14);
  grain(gr, S, S, 22, 15);
  gb.fillStyle = gray(205);
  gb.fillRect(0, 0, S, S);
  const J = 7;
  for (const [ctx, col] of [[g, '#6a655e'], [gr, gray(232)], [gb, gray(70)]]) {
    ctx.fillStyle = col;
    for (let i = 0; i <= n; i++) {
      ctx.fillRect(i * ts - J / 2, 0, J, S);
      ctx.fillRect(0, i * ts - J / 2, S, J);
    }
  }
  return { c, cr, cb };
}

// ---------- mur : tuiles métro blanches, pose décalée ----------
function wallTileTex() {
  const S = 1024, tw = 256, th = 128, J = 6;
  const [c, g] = cv(S), [cb, gb] = cv(S), [cr, gr] = cv(S);
  const r = rng(21);
  g.fillStyle = '#b3aea4';
  g.fillRect(0, 0, S, S);
  gb.fillStyle = gray(40);
  gb.fillRect(0, 0, S, S);
  gr.fillStyle = gray(225);
  gr.fillRect(0, 0, S, S);
  for (let row = 0; row < S / th; row++) {
    const off = row % 2 ? tw / 2 : 0;
    for (let col = -1; col < S / tw + 1; col++) {
      const x = col * tw + off + J / 2, y = row * th + J / 2, w = tw - J, h = th - J;
      const v = (r() - 0.5) * 9;
      g.fillStyle = `rgb(${241 + v},${238 + v},${231 + v})`;
      g.fillRect(x, y, w, h);
      // léger biseau lumineux en haut, ombre en bas
      const gd = g.createLinearGradient(0, y, 0, y + h);
      gd.addColorStop(0, 'rgba(255,255,255,.55)');
      gd.addColorStop(0.12, 'rgba(255,255,255,0)');
      gd.addColorStop(0.88, 'rgba(0,0,0,0)');
      gd.addColorStop(1, 'rgba(0,0,0,.10)');
      g.fillStyle = gd;
      g.fillRect(x, y, w, h);
      gb.fillStyle = gray(225);
      gb.fillRect(x + 2, y + 2, w - 4, h - 4);
      gb.fillStyle = gray(150);
      gb.fillRect(x, y, w, 2);
      gb.fillRect(x, y + h - 2, w, 2);
      gr.fillStyle = gray(36 + r() * 14);
      gr.fillRect(x, y, w, h);
    }
  }
  grain(g, S, S, 6, 22);
  return { c, cb, cr };
}

// ---------- inox brossé ----------
function steelTex() {
  const S = 512;
  const [cr, gr] = cv(S), [c, g] = cv(S);
  const r = rng(31);
  gr.fillStyle = gray(92);
  gr.fillRect(0, 0, S, S);
  g.fillStyle = '#d2d5d7';
  g.fillRect(0, 0, S, S);
  for (let k = 0; k < 5200; k++) {
    const y = r() * S, x = r() * S, len = 30 + r() * 300, a = 0.03 + r() * 0.1;
    const light = r() < 0.5;
    gr.fillStyle = light ? `rgba(160,160,160,${a})` : `rgba(40,40,40,${a})`;
    gr.fillRect(x, y, len, 1);
    if (x + len > S) gr.fillRect(x - S, y, len, 1);
    g.fillStyle = light ? `rgba(255,255,255,${a * 0.7})` : `rgba(90,95,100,${a * 0.7})`;
    g.fillRect(x, y, len, 1);
    if (x + len > S) g.fillRect(x - S, y, len, 1);
  }
  return { c, cr };
}

// ---------- bois : lattes de noyer ----------
function woodTex() {
  const S = 1024, planks = 8, pw = S / planks;
  const [c, g] = cv(S), [cb, gb] = cv(S);
  const r = rng(41);
  gb.fillStyle = gray(210);
  gb.fillRect(0, 0, S, S);
  for (let p = 0; p < planks; p++) {
    const v = (r() - 0.5) * 26;
    g.fillStyle = `rgb(${132 + v},${88 + v * 0.8},${52 + v * 0.6})`;
    g.fillRect(p * pw, 0, pw, S);
    for (let k = 0; k < 46; k++) {
      const x0 = p * pw + r() * pw, amp = 2 + r() * 7, f = 0.004 + r() * 0.01, ph = r() * 6.28;
      g.strokeStyle = r() < 0.75 ? `rgba(60,34,16,${0.05 + r() * 0.16})` : `rgba(210,160,110,${0.05 + r() * 0.1})`;
      g.lineWidth = 0.6 + r() * 1.8;
      g.beginPath();
      for (let y = 0; y <= S; y += 16) {
        const x = Math.min(p * pw + pw - 2, Math.max(p * pw + 2, x0 + Math.sin(y * f + ph) * amp));
        y ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#22150c';
    g.fillRect(p * pw - 2, 0, 4, S);
    gb.fillStyle = gray(40);
    gb.fillRect(p * pw - 3, 0, 6, S);
  }
  g.fillStyle = '#22150c';
  g.fillRect(S - 2, 0, 2, S);
  grain(g, S, S, 10, 42);
  return { c, cb };
}

// ---------- planche de travail blanche, rayée par les couteaux ----------
function boardTex() {
  const S = 1024;
  const [c, g] = cv(S), [cr, gr] = cv(S);
  const r = rng(51);
  g.fillStyle = '#ece9e1';
  g.fillRect(0, 0, S, S);
  gr.fillStyle = gray(150);
  gr.fillRect(0, 0, S, S);
  blotches(g, S, S, 60, 52, { min: 30, max: 140, alpha: 0.035, light: '255,255,255', dark: '120,105,80' });
  for (let k = 0; k < 900; k++) {
    const x = r() * S, y = r() * S, len = 20 + r() * 160, ang = (r() - 0.5) * 1.1 + (r() < 0.5 ? 0 : Math.PI / 2);
    const a = 0.04 + r() * 0.12;
    for (const [ctx, col] of [[g, `rgba(150,140,120,${a})`], [gr, `rgba(235,235,235,${a * 1.6})`]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  }
  grain(g, S, S, 7, 53);
  grain(gr, S, S, 26, 54);
  return { c, cr };
}

// ---------- quartz moucheté (tablette côté client, dessus de tables) ----------
function quartzTex() {
  const S = 512;
  const [c, g] = cv(S);
  const r = rng(61);
  g.fillStyle = '#d8d3ca';
  g.fillRect(0, 0, S, S);
  for (let k = 0; k < 5000; k++) {
    const v = r();
    g.fillStyle = v < 0.5 ? `rgba(90,84,78,${0.15 + r() * 0.35})` : `rgba(255,255,255,${0.2 + r() * 0.5})`;
    const s = 0.6 + r() * 2.2;
    g.fillRect(r() * S, r() * S, s, s);
  }
  return { c };
}

// ---------- croûte de pain ----------
const CRUSTS = {
  // blanc : doré pâle, fariné · blé : brun foncé à flocons d'avoine · herbes : doré, herbes vertes et fromage gratiné · multigrain : très foncé, couvert de graines
  blanc: { base: '#dca860', light: '246,214,150', dark: '170,112,52', bits: [['255,246,222', 2600, 1.8]] },
  ble: { base: '#6e4420', light: '140,96,52', dark: '50,28,10', bits: [['238,222,176', 520, 6]] },
  herbes: { base: '#cf9440', light: '244,196,90', dark: '140,86,30', bits: [['44,104,32', 2600, 3.4], ['250,176,40', 520, 11], ['255,222,120', 300, 7]] },
  multigrain: { base: '#4c2e14', light: '110,72,38', dark: '30,16,6', bits: [['244,232,190', 900, 5.5], ['18,12,8', 800, 4.5], ['214,164,70', 700, 5]] },
};

function crustTex(spec = CRUSTS.blanc) {
  const W = 512, H = 256;
  const [c, g] = cv(W, H), [cb, gb] = cv(W, H);
  const r = rng(71);
  g.fillStyle = spec.base;
  g.fillRect(0, 0, W, H);
  blotches(g, W, H, 220, 72, { min: 8, max: 46, alpha: 0.14, light: spec.light, dark: spec.dark });
  for (const [col, count, size] of spec.bits) {
    for (let k = 0; k < count; k++) {
      g.fillStyle = `rgba(${col},${0.35 + r() * 0.5})`;
      g.fillRect(r() * W, r() * H, 1 + r() * size, 1 + r() * size * 0.6);
    }
  }
  grain(g, W, H, 18, 73);
  gb.fillStyle = gray(128);
  gb.fillRect(0, 0, W, H);
  blotches(gb, W, H, 500, 74, { min: 3, max: 16, alpha: 0.3, light: '255,255,255', dark: '0,0,0' });
  grain(gb, W, H, 40, 75);
  return { c, cb };
}

// ---------- mie de pain (face coupée) ----------
function crumbTex() {
  const S = 256;
  const [c, g] = cv(S);
  const r = rng(91);
  g.fillStyle = '#f1e2c2';
  g.fillRect(0, 0, S, S);
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(${r() < 0.6 ? '196,168,120' : '255,248,230'},${0.2 + r() * 0.4})`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 1 + r() * 3.5, 0.8 + r() * 2.2, r() * 3, 0, 6.3);
    g.fill();
  }
  grain(g, S, S, 14, 92);
  return { c };
}

// ---------- vue extérieure floue derrière la vitrine ----------
function outsideTex() {
  const W = 1024, H = 512;
  const [c, g] = cv(W, H);
  const r = rng(81);
  const sky = g.createLinearGradient(0, 0, 0, H * 0.6);
  sky.addColorStop(0, '#8fbcec');
  sky.addColorStop(1, '#e6eef4');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.filter = 'blur(7px)';
  for (let k = 0; k < 9; k++) {
    const w = 70 + r() * 150, h = 60 + r() * 130, x = r() * W;
    const v = 150 + r() * 60;
    g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
    g.fillRect(x, H * 0.62 - h, w, h);
  }
  for (let k = 0; k < 14; k++) {
    g.fillStyle = `rgb(${70 + r() * 40},${120 + r() * 50},${60 + r() * 30})`;
    g.beginPath();
    g.arc(r() * W, H * 0.6 - r() * 24, 26 + r() * 34, 0, 6.3);
    g.fill();
  }
  g.fillStyle = '#9a9c9b';
  g.fillRect(0, H * 0.62, W, H * 0.4);
  g.fillStyle = '#b9b6ae';
  g.fillRect(0, H * 0.62, W, 26);
  for (let k = 0; k < 6; k++) {
    g.fillStyle = ['#b33a2e', '#2f4d7a', '#e8e8e8', '#2b2b2e', '#8c8f93', '#3d6b4a'][k];
    g.fillRect(40 + k * 165 + r() * 30, H * 0.69, 110, 34);
  }
  g.filter = 'none';
  return { c };
}

// ---------- enseigne ----------
function signTex() {
  const W = 1536, H = 512;
  const [c, g] = cv(W, H);
  g.fillStyle = '#1c1a19';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 190px "Arial Black", Impact, "Segoe UI", sans-serif';
  g.fillStyle = '#f3ead8';
  g.fillText(BRAND.line1, W / 2, 180);
  g.font = 'italic 900 150px "Arial Black", Impact, "Segoe UI", sans-serif';
  g.fillStyle = '#d2412f';
  g.fillText(BRAND.line2, W / 2 + 30, 350);
  g.fillStyle = '#e8b04a';
  g.fillRect(W / 2 - 520, 430, 1040, 10);
  return { c };
}

// ---------- panneaux de menu rétroéclairés ----------
function menuFrame(title) {
  const W = 1024, H = 614;
  const [c, g] = cv(W, H);
  g.fillStyle = '#211f1d';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#d2412f';
  g.fillRect(0, 0, W, 96);
  g.fillStyle = '#fff6e6';
  g.font = '900 56px "Arial Black", Impact, "Segoe UI", sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText(title.toUpperCase(), 36, 52);
  return [c, g, W, H];
}

function menuSubs(title, items) {
  const [c, g, W] = menuFrame(title);
  g.font = '700 26px "Segoe UI", Arial, sans-serif';
  g.fillStyle = '#e8b04a';
  g.textAlign = 'right';
  g.fillText('6 po', W - 190, 132);
  g.fillText('12 po', W - 36, 132);
  // plus de quatre sous-marins sur le panneau : les lignes se resserrent et l'écriture rapetisse d'autant
  const s = Math.min(1, 4 / Math.max(1, items.length)), px = (n) => Math.round(n * Math.max(s, 0.52));
  items.forEach((it, i) => {
    const y = 160 + 36 * s + i * 106 * s;
    g.textAlign = 'left';
    g.fillStyle = '#fff6e6';
    g.font = `800 ${px(40)}px "Segoe UI", Arial, sans-serif`;
    g.fillText(it.name, 36, y, W - 400);
    const sp = it.special;
    g.fillStyle = sp ? '#ff9a5c' : '#b9b0a2';
    g.font = `${sp ? 800 : 400} ${px(25)}px "Segoe UI", Arial, sans-serif`;
    g.fillText(sp ? `★ SPÉCIAL −${sp.pct} % · au lieu de ${prix(sp.was6)} · ${sp.until}` : it.desc, 36, y + 40 * s, W - 72);
    g.textAlign = 'right';
    g.fillStyle = sp ? '#ffd35a' : '#fff6e6';
    g.font = `700 ${px(34)}px "Segoe UI", Arial, sans-serif`;
    g.fillText(prix(it.p6), W - 190, y);
    g.fillText(prix(it.p12), W - 36, y);
    g.fillStyle = 'rgba(255,246,230,.12)';
    g.fillRect(36, y + 70 * s, W - 72, 2);
  });
  return { c };
}

function menuLists(title, blocks) {
  const [c, g, W] = menuFrame(title);
  let y = 150;
  for (const [head, rows] of blocks) {
    g.textAlign = 'left';
    g.fillStyle = '#e8b04a';
    g.font = '800 30px "Segoe UI", Arial, sans-serif';
    g.fillText(head.toUpperCase(), 36, y);
    y += 46;
    for (const row of rows) {
      const [name, price] = Array.isArray(row) ? row : [row, null];
      g.textAlign = 'left';
      g.fillStyle = '#fff6e6';
      g.font = '600 32px "Segoe UI", Arial, sans-serif';
      g.fillText(name, 36, y);
      if (price != null) {
        g.textAlign = 'right';
        g.fillText('+ ' + prix(price), W - 36, y);
      }
      y += 44;
    }
    y += 22;
  }
  return { c };
}

// ---------- écran de caisse ----------
function posTex() {
  const W = 512, H = 340;
  const [c, g] = cv(W, H);
  g.fillStyle = '#12161c';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#d2412f';
  g.fillRect(0, 0, W, 46);
  g.fillStyle = '#fff';
  g.font = '700 24px "Segoe UI", Arial, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('CAISSE 1', 16, 24);
  g.fillStyle = '#8fa3b8';
  g.font = '400 20px "Segoe UI", Arial, sans-serif';
  g.fillText('En attente du prochain client…', 16, 84);
  const cols = ['#27405e', '#2f5d3f', '#6a4a22', '#5a2a2a'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = cols[i % 4];
    g.fillRect(16 + (i % 4) * 122, 130 + Math.floor(i / 4) * 96, 112, 84);
  }
  return { c };
}

// ---------- papier d'emballage imprimé ----------
function paperTex() {
  const S = 256;
  const [c, g] = cv(S);
  g.fillStyle = '#f4efe4';
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(210,65,47,.5)';
  g.font = 'italic 900 22px "Arial Black", Impact, sans-serif';
  g.save();
  g.rotate(-0.35);
  for (let y = -40; y < S * 1.6; y += 46) for (let x = -120; x < S; x += 150) g.fillText('EXPRESS', x + ((y / 46) % 2) * 60, y);
  g.restore();
  return { c };
}

// Réimprime les deux panneaux de sous-marins avec les prix du moment.
export function refreshMenuPrices(T, items) {
  // d'habitude : les froids d'un côté, les grillés de l'autre. Si un panneau déborde ou reste vide, on partage en deux.
  let a = items.filter((m) => !m.grille), b = items.filter((m) => m.grille), ta = 'Les classiques', tb = 'Les grillés';
  if (a.length > 8 || b.length > 8 || !a.length || !b.length) {
    const h = Math.ceil(items.length / 2);
    a = items.slice(0, h); b = items.slice(h); ta = 'Notre menu'; tb = b.length ? 'Notre menu, suite' : 'Notre menu';
  }
  [[ta, a], [tb, b]].forEach(([title, list], i) => {
    T.menus[i].image = menuSubs(title, list).c;
    T.menus[i].needsUpdate = true;
  });
}

export function makeTextures(maxAniso) {
  const aniso = Math.min(8, maxAniso || 1);
  const mk = (canvas, data = false) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const f = floorTex(), w = wallTileTex(), s = steelTex(), wd = woodTex(), b = boardTex(), cr = crustTex();
  return {
    floor: { map: mk(f.c), rough: mk(f.cr, true), bump: mk(f.cb, true) },
    tile: { map: mk(w.c), bump: mk(w.cb, true), rough: mk(w.cr, true) },
    steel: { map: mk(s.c), rough: mk(s.cr, true) },
    wood: { map: mk(wd.c), bump: mk(wd.cb, true) },
    board: { map: mk(b.c), rough: mk(b.cr, true) },
    quartz: { map: mk(quartzTex().c) },
    crust: { map: mk(cr.c), bump: mk(cr.cb, true) },
    crusts: Object.fromEntries(
      Object.entries(CRUSTS).map(([id, spec]) => {
        const t = crustTex(spec);
        return [id, { map: mk(t.c), bump: mk(t.cb, true) }];
      }),
    ),
    crumb: mk(crumbTex().c),
    outside: mk(outsideTex().c),
    sign: mk(signTex().c),
    pos: mk(posTex().c),
    paper: mk(paperTex().c),
    menus: [
      mk(menuSubs('Les classiques', MENU.slice(0, 4)).c),
      mk(menuSubs('Les grillés', MENU.slice(4, 8)).c),
      mk(menuLists('À votre goût', [['Pains', PAINS.slice(0, 4)], ['Fromages', FROMAGES]]).c),
      mk(menuLists('Pour accompagner', [['Extras', EXTRAS], ['À côté', A_COTES]]).c),
    ],
  };
}
