// Le restaurant : pièce, comptoir de service, comptoir arrière, salle à manger, éclairage.
// Repère : X le long du comptoir, Y vers le haut, Z vers les clients. L'employé regarde vers +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loafGeometry } from './props.js';
import { BREADS } from './data.js';

export const COUNTER_TOP = 0.92;
// Zone où l'employé peut marcher (allée entre les deux comptoirs).
// Où l'on peut marcher : des rectangles qui se touchent, moins les obstacles (tables et chaises).
export const WALK = {
  zones: [
    { x0: -3.25, x1: 4.25, z0: -2.72, z1: -1.97 }, // allée de la cuisine
    { x0: 3.88, x1: 4.25, z0: -2.72, z1: 0.72 }, // passage au bout du comptoir, côté caisse
    { x0: -4.2, x1: 4.25, z0: -0.08, z1: 0.72 }, // devant le comptoir, côté clients
    { x0: -4.2, x1: 3.55, z0: 0.72, z1: 4.05 }, // salle à manger
    { x0: 3.55, x1: 4.25, z0: 2.32, z1: 4.05 }, // entre le frigo et la porte
  ],
  blocks: [
    { x: -3.1, z: 2.3, rx: 1.12, rz: 0.62 },
    { x: -0.9, z: 3.15, rx: 1.12, rz: 0.62 },
    { x: 1.2, z: 2.3, rx: 1.12, rz: 0.62 },
  ],
};
export const BIN_TILT = 0.3; // inclinaison des bacs vers l'employé (radians)

// Boîte dont les UV suivent les dimensions réelles : 1 unité de texture = `tex` mètres.
function boxGeo(w, h, d, tex) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tex) {
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let i = 0; i < 4; i++) {
        const k = f * 4 + i;
        uv.setXY(k, (uv.getX(k) * dims[f][0]) / tex, (uv.getY(k) * dims[f][1]) / tex);
      }
  }
  return g;
}

function makeMaterials(T) {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  return {
    floor: S({ map: T.floor.map, roughnessMap: T.floor.rough, bumpMap: T.floor.bump, bumpScale: 1.2, roughness: 1 }),
    tile: S({ map: T.tile.map, bumpMap: T.tile.bump, bumpScale: 1.6, roughnessMap: T.tile.rough, roughness: 1 }),
    paint: S({ color: 0xe6dfd0, roughness: 0.92 }),
    charcoal: S({ color: 0x24221f, roughness: 0.85 }),
    ceiling: S({ color: 0x1b1a19, roughness: 0.95 }),
    steel: new THREE.MeshPhysicalMaterial({
      color: 0xc6c9cc, metalness: 1, roughnessMap: T.steel.rough, roughness: 1, anisotropy: 0.6, envMapIntensity: 2.6,
    }),
    steelDark: new THREE.MeshPhysicalMaterial({
      color: 0x7d8185, metalness: 1, roughnessMap: T.steel.rough, roughness: 1.15, anisotropy: 0.5, envMapIntensity: 2.2,
    }),
    chrome: S({ color: 0xe8eaec, metalness: 1, roughness: 0.12, envMapIntensity: 3 }),
    wood: S({ map: T.wood.map, bumpMap: T.wood.bump, bumpScale: 1.5, roughness: 0.62 }),
    board: S({ color: 0xdcdcdc, map: T.board.map, roughnessMap: T.board.rough, roughness: 1 }),
    quartz: S({ map: T.quartz.map, roughness: 0.28 }),
    black: S({ color: 0x141414, roughness: 0.5 }),
    blackMetal: S({ color: 0x1a1a1c, roughness: 0.42, metalness: 0.85 }),
    gunmetal: S({ color: 0x3a3d41, roughness: 0.4, metalness: 0.9 }),
    rubber: S({ color: 0x151515, roughness: 0.96 }),
    red: S({ color: 0xc23a2b, roughness: 0.55 }),
    doorGrey: S({ color: 0x8d9093, roughness: 0.6, metalness: 0.3 }),
    paper: S({ map: T.paper, roughness: 0.9 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdff2ee, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16,
      envMapIntensity: 2.2, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide,
    }),
    darkGlass: new THREE.MeshPhysicalMaterial({ color: 0x0b0c0d, roughness: 0.06, metalness: 0.2, clearcoat: 1 }),
    lightPanel: S({ color: 0xffffff, emissive: 0xfff3e0, emissiveIntensity: 2.6, roughness: 0.6 }),
    bulb: S({ color: 0xffffff, emissive: 0xffc98a, emissiveIntensity: 6 }),
    warmGlow: S({ color: 0xffffff, emissive: 0xffb866, emissiveIntensity: 1.4, side: THREE.BackSide }),
    crust: S({ map: T.crust.map, bumpMap: T.crust.bump, bumpScale: 1.4, roughness: 0.86 }),
  };
}

export function buildWorld({ scene, physics, T, quality }) {
  const M = makeMaterials(T);
  const out = { M, bins: [], oven: null, pos: null, lights: {} };

  const add = (geo, mat, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.cast ?? true;
    m.receiveShadow = o.recv ?? true;
    (o.parent || scene).add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, o = {}) => {
    const m = add(boxGeo(w, h, d, o.tex), mat, x, y, z, o);
    if (o.solid) physics.staticBox(x, y, z, w / 2, h / 2, d / 2, o.rx || 0);
    return m;
  };
  const cyl = (rt, rb, h, mat, x, y, z, o = {}) => add(new THREE.CylinderGeometry(rt, rb, h, o.seg || 24), mat, x, y, z, o);

  // =====================================================================
  // PIÈCE
  // =====================================================================
  const RZ0 = -3.6, RZ1 = 4.4, H = 3.0;

  const fg = new THREE.PlaneGeometry(9.2, 8.2);
  {
    const uv = fg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 9.2) / 1.2, (uv.getY(i) * 8.2) / 1.2);
  }
  add(fg, M.floor, 0, 0, 0.4, { rx: -Math.PI / 2, cast: false });
  physics.staticBox(0, -0.5, 0.4, 7, 0.5, 7);

  // Le plafond ne projette pas d'ombre (sinon il masquerait les plafonniers) ;
  // un écran au-dessus de la façade bloque le soleil qui passerait par-dessus.
  box(9.4, 0.1, 8.4, M.ceiling, 0, H + 0.05, 0.4, { cast: false });
  box(9.6, 7, 0.1, M.ceiling, 0, H + 3.5, RZ1 + 0.1);

  // mur arrière : tuiles, bandeau sombre pour les menus
  box(9.2, H, 0.1, M.tile, 0, H / 2, RZ0 - 0.05, { tex: 0.8, solid: true });
  box(9.2, 1.06, 0.02, M.charcoal, 0, 2.47, RZ0 + 0.01, { cast: false });

  // murs latéraux : tuiles côté cuisine, peinture + lambris côté salle
  for (const sx of [-1, 1]) {
    const x = sx * 4.55;
    box(0.1, H, 3.15, M.tile, x, H / 2, -2.025, { tex: 0.8, solid: true });
    box(0.1, H, 4.85, M.paint, x, H / 2, 1.975, { solid: true });
    box(0.03, 1.0, 4.85, M.wood, sx * 4.485, 0.5, 1.975, { tex: 1, cast: false });
    box(0.05, 0.04, 4.85, M.charcoal, sx * 4.475, 1.02, 1.975, { cast: false });
  }

  // façade vitrée
  box(7.02, 0.5, 0.12, M.charcoal, -1.09, 0.25, RZ1 + 0.06);
  box(1.05, 0.5, 0.12, M.charcoal, 4.075, 0.25, RZ1 + 0.06);
  box(9.2, 0.4, 0.12, M.charcoal, 0, 2.8, RZ1 + 0.06);
  for (const x of [-4.45, 2.34, 3.6, 4.45]) box(0.14, 2.1, 0.12, M.charcoal, x, 1.55, RZ1 + 0.06);
  for (const x of [-2.75, -1.05, 0.65]) box(0.05, 2.1, 0.07, M.blackMetal, x, 1.55, RZ1 + 0.06);
  box(6.8, 0.05, 0.07, M.blackMetal, -1.05, 2.08, RZ1 + 0.06);
  physics.staticBox(0, 1.5, RZ1 + 0.06, 4.6, 1.5, 0.06);
  // vitres
  box(6.7, 2.1, 0.012, M.glass, -1.05, 1.55, RZ1 + 0.06, { cast: false, recv: false });
  // porte d'entrée vitrée
  box(1.12, 2.55, 0.012, M.glass, 2.97, 1.3, RZ1 + 0.06, { cast: false, recv: false });
  box(0.05, 2.55, 0.05, M.blackMetal, 2.43, 1.3, RZ1 + 0.06);
  box(0.05, 2.55, 0.05, M.blackMetal, 3.51, 1.3, RZ1 + 0.06);
  box(1.12, 0.06, 0.05, M.blackMetal, 2.97, 0.03, RZ1 + 0.06);
  box(0.03, 0.5, 0.03, M.chrome, 3.38, 1.1, RZ1 - 0.02);
  // pancarte OUVERT / FERMÉ accrochée à la porte d'entrée, côté salle
  {
    const draw = (open) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 320;
      const g = c.getContext('2d');
      g.fillStyle = open ? '#2f7a3f' : '#b3321f';
      g.fillRect(0, 0, 512, 320);
      g.strokeStyle = '#fbf6ea';
      g.lineWidth = 14;
      g.strokeRect(18, 18, 476, 284);
      g.fillStyle = '#fbf6ea';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '900 96px "Arial Black", Impact, sans-serif';
      g.fillText(open ? 'OUVERT' : 'FERMÉ', 256, 150, 440); // largeur bornée : le mot reste dans le cadre
      g.font = '700 38px "Segoe UI", Arial, sans-serif';
      g.fillText(open ? 'Entrez !' : 'De retour bientôt', 256, 250);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    // le dos de la pancarte, vu de la salle : un rappel de ce que la rue lit
    const drawBack = (open) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 320;
      const g = c.getContext('2d');
      g.fillStyle = '#e9dfc8';
      g.fillRect(0, 0, 512, 320);
      g.strokeStyle = '#b9ab8c';
      g.lineWidth = 10;
      g.strokeRect(16, 16, 480, 288);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#5a5140';
      g.font = '700 44px "Segoe UI", Arial, sans-serif';
      g.fillText('Côté rue :', 256, 104);
      g.fillStyle = open ? '#2f7a3f' : '#b3321f';
      g.font = '900 84px "Arial Black", Impact, sans-serif';
      g.fillText(open ? 'OUVERT' : 'FERMÉ', 256, 200, 420);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const tex = { true: draw(true), false: draw(false) }, back = { true: drawBack(true), false: drawBack(false) };
    // la face imprimée regarde la rue (+Z) : c'est aux passants qu'elle dit si c'est ouvert
    const mat = new THREE.MeshStandardMaterial({ map: tex.false, roughness: 0.6 });
    const matBack = new THREE.MeshStandardMaterial({ map: back.false, roughness: 0.8 });
    const signPos = new THREE.Vector3(2.97, 1.52, RZ1 - 0.03);
    add(new THREE.PlaneGeometry(0.4, 0.25), mat, signPos.x, signPos.y, signPos.z, { cast: false });
    add(new THREE.PlaneGeometry(0.4, 0.25), matBack, signPos.x, signPos.y, signPos.z - 0.001, { ry: Math.PI, cast: false });
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.002, 0.002, 0.2, 5), M.black, signPos.x + sx * 0.09, signPos.y + 0.2, signPos.z, { rz: sx * 0.42, cast: false });
    physics.tag(physics.staticBox(signPos.x, signPos.y, signPos.z - 0.03, 0.22, 0.15, 0.02), { type: 'pancarte' });
    out.sign = { pos: signPos, set(open) { mat.map = tex[!!open]; matBack.map = back[!!open]; mat.needsUpdate = matBack.needsUpdate = true; } };
  }
  {
    // bouton panique : un boîtier jaune vissé sur le devant du comptoir, côté employé, à droite de la caisse
    const px = 2.75, py = 0.83, pz = -1.755;
    box(0.15, 0.11, 0.05, new THREE.MeshStandardMaterial({ color: 0xe8c21a, roughness: 0.55 }), px, py, pz);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0xd11f1f, roughness: 0.35, emissive: 0x550000 }));
    knob.rotation.x = Math.PI / 2;
    knob.position.set(px, py, pz - 0.038);
    scene.add(knob);
    physics.tag(physics.staticBox(px, py, pz - 0.02, 0.1, 0.08, 0.06), { type: 'panique' });
    out.panic = new THREE.Vector3(px, py, pz - 0.05);
    // auto-patrouille : garée devant la vitrine quand la police arrive, gyrophares rouge et bleu
    const car = new THREE.Group();
    const part = (w, h, d, color, x, y, z, basic) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      m.position.set(x, y, z);
      car.add(m);
      return m;
    };
    part(2.6, 0.5, 1.0, 0xf2f2f2, 0, 0.55, 0);
    part(2.6, 0.18, 1.02, 0x1b2f6b, 0, 0.5, 0);
    part(1.4, 0.42, 0.92, 0x20242a, -0.1, 1.0, 0);
    for (const x of [-0.85, 0.85]) part(0.5, 0.5, 1.04, 0x111111, x, 0.25, 0);
    const red = part(0.34, 0.12, 0.3, 0xff2020, -0.3, 1.27, 0, true), blue = part(0.34, 0.12, 0.3, 0x2050ff, 0.12, 1.27, 0, true);
    car.position.set(0.6, 0, RZ1 + 1.0);
    car.visible = false;
    scene.add(car);
    out.police = {
      set(on) { car.visible = !!on; },
      // les gyrophares alternent, trois fois par seconde
      tick(t) { const a = Math.floor(t * 6) % 2 === 0; red.material.color.setHex(a ? 0xff2020 : 0x400808); blue.material.color.setHex(a ? 0x081040 : 0x3060ff); },
    };
  }
  {
    // affiche des spéciaux, collée dans la vitrine : imprimée des deux côtés, pour la rue et pour la salle
    const cnv = document.createElement('canvas');
    cnv.width = 768; cnv.height = 512;
    const tex = new THREE.CanvasTexture(cnv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    const faces = [0, Math.PI].map((ry, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), mat);
      m.position.set(1.5, 1.5, RZ1 + 0.06 + (i ? -0.012 : 0.012)); // une face de chaque côté de la vitre : rien ne la délave
      m.rotation.y = ry;
      m.visible = false;
      scene.add(m);
      return m;
    });
    out.poster = {
      set(list) {
        for (const m of faces) m.visible = list.length > 0;
        if (!list.length) return;
        const g = cnv.getContext('2d');
        g.fillStyle = '#fff6e6';
        g.fillRect(0, 0, 768, 512);
        g.fillStyle = '#d2412f';
        g.fillRect(0, 0, 768, 120);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#fff6e6';
        g.font = '900 84px "Arial Black", Impact, sans-serif';
        g.fillText(list.length > 1 ? 'SPÉCIAUX' : 'SPÉCIAL', 384, 64);
        const h = 392 / list.length;
        list.slice(0, 2).forEach((sp, i) => {
          const y = 120 + h * i + h / 2;
          g.fillStyle = '#241a08';
          g.font = `800 ${list.length > 1 ? 50 : 64}px "Segoe UI", Arial, sans-serif`;
          g.fillText(sp.name, 384, y - h * 0.26, 720);
          g.fillStyle = '#d2412f';
          g.font = `900 ${list.length > 1 ? 76 : 120}px "Arial Black", Impact, sans-serif`;
          g.fillText(sp.price, 384, y + h * 0.04, 720);
          g.fillStyle = '#5a5140';
          g.font = `600 ${list.length > 1 ? 32 : 40}px "Segoe UI", Arial, sans-serif`;
          g.fillText(`6 pouces · −${sp.pct} % · ${sp.until}`, 384, y + h * 0.34, 720);
        });
        tex.needsUpdate = true;
      },
    };
  }

  // l'extérieur, très lumineux
  const outMat = new THREE.MeshBasicMaterial({ map: T.outside });
  outMat.color.setRGB(2.4, 2.4, 2.4);
  add(new THREE.PlaneGeometry(13, 4.4), outMat, 0, 1.75, RZ1 + 1.6, { ry: Math.PI, cast: false, recv: false });

  // =====================================================================
  // COMPTOIR DE SERVICE (avant)
  // =====================================================================
  const CT = COUNTER_TOP;
  box(7.2, 0.1, 1.12, M.black, 0, 0.05, -1.09, { cast: false });
  // comptoir profond : la planche de travail fait 74 cm, deux fois plus qu'avant
  box(7.2, 0.78, 1.22, M.steel, 0, 0.49, -1.11, { tex: 0.7 });
  physics.staticBox(0, 0.44, -1.115, 3.6, 0.44, 0.615);
  box(7.24, 0.8, 0.025, M.wood, 0, 0.49, -0.507, { tex: 1 });
  box(7.3, 0.035, 0.15, M.quartz, 0, CT - 0.0175, -0.46, { solid: true });
  // joints des portes sous le comptoir, côté employé
  for (let i = 0; i <= 8; i++) box(0.006, 0.7, 0.004, M.black, -3.6 + i * 0.9, 0.5, -1.721, { cast: false });
  for (let i = 0; i < 8; i++) box(0.16, 0.014, 0.02, M.chrome, -3.15 + i * 0.9, 0.78, -1.732, { cast: false });

  // planche de travail continue (là où glisse le sous-marin)
  box(7.2, 0.04, 0.74, M.board, 0, CT - 0.02, -1.35, { tex: 1, solid: true });

  // dessus inox hors des puits réfrigérés
  const plate = (x0, x1) => box(x1 - x0, 0.04, 0.5, M.steel, (x0 + x1) / 2, CT - 0.02, -0.74, { tex: 0.7, solid: true });
  plate(-3.6, -2.285);
  plate(-0.915, -0.735);
  plate(0.825, 3.6);

  // puits réfrigérés : bacs inclinés vers l'employé (l'arrière est relevé)
  const BW = 0.176, BD = 0.2, BH = 0.09, t = 0.003;
  const binGeo = mergeGeometries([
    new THREE.BoxGeometry(BW, t, BD).translate(0, -BH, 0),
    new THREE.BoxGeometry(t, BH, BD).translate(-BW / 2, -BH / 2, 0),
    new THREE.BoxGeometry(t, BH, BD).translate(BW / 2, -BH / 2, 0),
    new THREE.BoxGeometry(BW, BH, t).translate(0, -BH / 2, -BD / 2),
    new THREE.BoxGeometry(BW, BH, t).translate(0, -BH / 2, BD / 2),
    new THREE.BoxGeometry(BW + 0.012, t, 0.008).translate(0, 0, -BD / 2 - 0.002),
    new THREE.BoxGeometry(BW + 0.012, t, 0.008).translate(0, 0, BD / 2 + 0.002),
    new THREE.BoxGeometry(0.008, t, BD + 0.012).translate(-BW / 2 - 0.002, 0, 0),
    new THREE.BoxGeometry(0.008, t, BD + 0.012).translate(BW / 2 + 0.002, 0, 0),
  ]);
  const wells = [
    { id: 'froid1', x0: -2.285, x1: -0.915, cols: 7, first: -2.17 },
    { id: 'froid2', x0: -0.735, x1: 0.825, cols: 8, first: -0.62 },
  ];
  // Tout le contenu des puits vit dans ce groupe incliné ; les bacs sont repérés en coordonnées locales.
  const tilt = new THREE.Group();
  tilt.position.set(0, CT + 0.002, -0.985);
  tilt.rotation.x = -BIN_TILT;
  scene.add(tilt);
  tilt.updateMatrixWorld(true);
  out.binGroup = tilt;
  const binCount = wells.reduce((n, w) => n + w.cols * 2, 0);
  const binMesh = new THREE.InstancedMesh(binGeo, M.steel, binCount);
  binMesh.castShadow = binMesh.receiveShadow = true;
  tilt.add(binMesh);
  const tmp = new THREE.Object3D();
  let bi = 0;
  for (const w of wells) {
    const cx = (w.x0 + w.x1) / 2, wd = w.x1 - w.x0;
    // caisson sous les bacs : cache le vide créé par l'inclinaison
    box(wd, 0.2, 0.47, M.steelDark, cx, -BH - 0.1, 0.235, { parent: tilt, cast: false });
    box(wd, 0.02, 0.016, M.steel, cx, 0, 0.004, { parent: tilt });
    box(wd, 0.02, 0.016, M.steel, cx, 0, 0.466, { parent: tilt });
    // collision : un plan incliné au niveau du dessus des bacs
    const c = new THREE.Vector3(cx, -0.03, 0.235).applyMatrix4(tilt.matrixWorld);
    physics.staticBox(c.x, c.y, c.z, wd / 2, 0.03, 0.24, -BIN_TILT);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < w.cols; col++) {
        const x = w.first + col * 0.19, lz = 0.13 + row * 0.215;
        tmp.position.set(x, 0.002, lz);
        tmp.updateMatrix();
        binMesh.setMatrixAt(bi, tmp.matrix);
        out.bins.push({ index: bi, well: w.id, row, col, x, lz, topY: 0.002, floorY: 0.002 - BH, w: BW, d: BD, depth: BH, item: null });
        bi++;
      }
    }
  }
  binMesh.instanceMatrix.needsUpdate = true;

  // pare-haleine en verre
  const gx0 = -2.33, gx1 = 0.87, gcx = (gx0 + gx1) / 2, gw = gx1 - gx0;
  for (const x of [gx0, -0.825, gx1]) {
    box(0.03, 0.5, 0.03, M.steel, x, CT + 0.25, -0.46);
    box(0.03, 0.03, 0.4, M.steel, x, 1.395, -0.64, { rx: 0.23 });
  }
  box(gw, 0.4, 0.008, M.glass, gcx, CT + 0.2, -0.46, { cast: false, solid: true });
  box(gw, 0.008, 0.36, M.glass, gcx, 1.372, -0.635, { rx: 0.23, cast: false, solid: true });

  // rail des sauces
  box(0.92, 0.07, 0.012, M.steel, 1.435, CT + 0.035, -0.725, { solid: true });
  box(0.92, 0.022, 0.012, M.steel, 1.435, CT + 0.011, -0.835, { solid: true });
  for (const x of [0.975, 1.895]) box(0.012, 0.07, 0.122, M.steel, x, CT + 0.035, -0.78, { solid: true });
  // deuxième support, pour les sauces maison : en gradin derrière le premier, 6 cm plus haut pour bien voir les bouteilles
  box(0.92, 0.06, 0.12, M.steel, 1.435, CT + 0.03, -0.62, { solid: true });
  box(0.92, 0.05, 0.01, M.steel, 1.435, CT + 0.085, -0.565, { solid: true });
  box(0.92, 0.02, 0.01, M.steel, 1.435, CT + 0.07, -0.675, { solid: true });
  for (const x of [0.975, 1.895]) box(0.012, 0.05, 0.12, M.steel, x, CT + 0.085, -0.62, { solid: true });

  // poste d'emballage : pile de papier
  box(0.42, 0.026, 0.3, M.paper, 2.42, CT + 0.013, -0.76);
  physics.tag(physics.staticBox(2.42, CT + 0.013, -0.76, 0.21, 0.013, 0.15), { type: 'papier' });

  // caisse
  {
    const g = new THREE.Group();
    g.position.set(3.18, CT, -0.8);
    g.rotation.y = Math.PI; // la face locale +Z regarde l'employé
    scene.add(g);
    box(0.42, 0.09, 0.4, M.black, 0, 0.045, 0, { parent: g });
    box(0.05, 0.2, 0.05, M.blackMetal, 0, 0.19, -0.05, { parent: g });
    const scr = new THREE.Group();
    scr.position.set(0, 0.36, -0.03);
    scr.rotation.x = -0.28;
    g.add(scr);
    box(0.38, 0.26, 0.022, M.black, 0, 0, 0, { parent: scr });
    const screen = add(
      new THREE.PlaneGeometry(0.35, 0.232),
      new THREE.MeshStandardMaterial({ map: T.pos, emissive: 0xffffff, emissiveMap: T.pos, emissiveIntensity: 0.9, roughness: 0.2 }),
      0, 0, 0.0115, { parent: scr, cast: false, recv: false },
    );
    // terminal de paiement côté client
    box(0.09, 0.03, 0.16, M.black, -0.3, 0.03, -0.22, { parent: g, rx: 0.25 });
    physics.tag(physics.staticBox(3.18, CT + 0.22, -0.8, 0.21, 0.24, 0.2), { type: 'caisse' });
    out.pos = { group: g, screen };
  }

  // plaque de cuisson des pains
  box(0.66, 0.012, 0.42, M.gunmetal, -3.05, CT + 0.006, -0.74);
  physics.staticBox(-3.05, CT - 0.044, -0.74, 0.33, 0.056, 0.21); // collision épaisse : plus stable qu'une plaque mince

  // =====================================================================
  // COMPTOIR ARRIÈRE
  // =====================================================================
  box(4.8, 0.1, 0.5, M.black, -0.1, 0.05, -3.32, { cast: false });
  box(4.8, 0.78, 0.6, M.steel, -0.1, 0.49, -3.3, { tex: 0.7 });
  box(4.84, 0.04, 0.64, M.steel, -0.1, CT - 0.02, -3.29, { tex: 0.7 });
  physics.staticBox(-0.1, 0.46, -3.3, 2.42, 0.46, 0.32);
  for (let i = 0; i <= 6; i++) box(0.006, 0.7, 0.004, M.black, -2.5 + i * 0.8, 0.5, -2.999, { cast: false });
  for (let i = 0; i < 6; i++) box(0.16, 0.014, 0.02, M.chrome, -2.1 + i * 0.8, 0.78, -2.99, { cast: false });
  // dosseret inox
  box(4.84, 0.12, 0.012, M.steel, -0.1, CT + 0.06, -3.594, { tex: 0.7, cast: false });

  // four rapide (grille-sandwich)
  {
    const g = new THREE.Group();
    g.position.set(-0.3, CT, -3.3);
    scene.add(g);
    // caisson creux : la cavité de cuisson est visible porte ouverte
    box(0.64, 0.05, 0.56, M.gunmetal, 0, 0.045, 0, { parent: g });
    box(0.64, 0.04, 0.56, M.gunmetal, 0, 0.42, 0, { parent: g });
    box(0.64, 0.33, 0.03, M.gunmetal, 0, 0.235, -0.265, { parent: g });
    box(0.03, 0.33, 0.56, M.gunmetal, -0.305, 0.235, 0, { parent: g });
    box(0.17, 0.33, 0.56, M.gunmetal, 0.235, 0.235, 0, { parent: g });
    for (let i = 0; i < 10; i++) box(0.43, 0.004, 0.004, M.chrome, -0.075, 0.125, -0.22 + i * 0.048, { parent: g, cast: false });
    const elementMat = new THREE.MeshStandardMaterial({ color: 0x2a2220, emissive: 0xff5a14, emissiveIntensity: 0.05, roughness: 0.6 });
    for (const z of [-0.13, 0.02, 0.17])
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 8), elementMat, -0.075, 0.385, z, { parent: g, rz: Math.PI / 2, cast: false });
    const ovenLight = new THREE.PointLight(0xff7a2a, 0, 1.2, 2);
    ovenLight.position.set(-0.075, 0.3, 0.05);
    g.add(ovenLight);
    for (const [x, z] of [[-0.27, -0.23], [0.27, -0.23], [-0.27, 0.23], [0.27, 0.23]])
      cyl(0.02, 0.02, 0.02, M.black, x, 0.01, z, { parent: g, seg: 12 });
    const door = new THREE.Group();
    door.position.set(-0.08, 0.06, 0.281); // charnière en bas
    g.add(door);
    box(0.44, 0.34, 0.018, M.black, 0, 0.17, 0, { parent: door });
    const win = add(new THREE.PlaneGeometry(0.34, 0.2), M.darkGlass.clone(), 0, 0.165, 0.0095, { parent: door, cast: false });
    add(new THREE.CylinderGeometry(0.009, 0.009, 0.36, 12), M.chrome, 0, 0.315, 0.035, { parent: door, rz: Math.PI / 2 });
    for (const x of [-0.16, 0.16]) box(0.012, 0.012, 0.03, M.chrome, x, 0.315, 0.02, { parent: door });
    box(0.15, 0.36, 0.012, M.black, 0.235, 0.23, 0.281, { parent: g });
    const display = add(
      new THREE.PlaneGeometry(0.11, 0.045),
      new THREE.MeshStandardMaterial({ color: 0x06120a, emissive: 0x3dff8a, emissiveIntensity: 0.25, roughness: 0.3 }),
      0.235, 0.36, 0.288, { parent: g, cast: false },
    );
    for (let i = 0; i < 6; i++)
      cyl(0.013, 0.013, 0.008, M.gunmetal, 0.205 + (i % 2) * 0.06, 0.28 - Math.floor(i / 2) * 0.06, 0.29, { parent: g, rx: Math.PI / 2, seg: 16 });
    for (let i = 0; i < 9; i++) box(0.4, 0.004, 0.012, M.black, -0.06, 0.441, -0.2 + i * 0.03, { parent: g, cast: false });
    physics.tag(physics.staticBox(-0.3, CT + 0.22, -3.3, 0.32, 0.22, 0.29), { type: 'four' });
    out.oven = {
      group: g, door, window: win, displayMat: display.material, elementMat, light: ovenLight,
      slot: new THREE.Vector3(-0.375, CT + 0.127 + 0.028, -3.3),
    };
  }

  // tablette d'inventaire et de commande, sur son pied
  {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 340;
    const g2 = c.getContext('2d');
    g2.fillStyle = '#10161d';
    g2.fillRect(0, 0, 512, 340);
    g2.fillStyle = '#e8b04a';
    g2.fillRect(0, 0, 512, 70);
    g2.fillStyle = '#10161d';
    g2.font = '800 40px "Segoe UI", Arial, sans-serif';
    g2.textBaseline = 'middle';
    g2.fillText('INVENTAIRE', 22, 38);
    g2.fillStyle = '#fbf6ea';
    g2.font = '600 34px "Segoe UI", Arial, sans-serif';
    g2.fillText('Stock des bacs', 22, 130);
    g2.fillText('Commande au fournisseur', 22, 190);
    g2.fillStyle = '#2f7a3f';
    g2.fillRect(22, 240, 468, 70);
    g2.fillStyle = '#fff';
    g2.textAlign = 'center';
    g2.fillText('TOUCHER POUR OUVRIR', 256, 277);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const tg = new THREE.Group();
    tg.position.set(0.72, CT, -3.34);
    scene.add(tg);
    box(0.12, 0.012, 0.12, M.blackMetal, 0, 0.006, 0, { parent: tg });
    box(0.02, 0.12, 0.02, M.blackMetal, 0, 0.06, -0.03, { parent: tg });
    const scr = new THREE.Group();
    scr.position.set(0, 0.17, 0);
    scr.rotation.x = -0.42;
    tg.add(scr);
    box(0.3, 0.21, 0.012, M.black, 0, 0, 0, { parent: scr });
    add(new THREE.PlaneGeometry(0.28, 0.186), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.85, roughness: 0.25 }), 0, 0, 0.0065, { parent: scr, cast: false, recv: false });
    physics.tag(physics.staticBox(0.72, CT + 0.15, -3.34, 0.16, 0.15, 0.08), { type: 'tablette' });
    out.tablet = new THREE.Vector3(0.72, CT + 0.32, -3.34);
  }

  // évier lave-mains
  box(0.46, 0.006, 0.34, M.steelDark, 1.6, CT + 0.001, -3.26, { cast: false });
  box(0.5, 0.012, 0.02, M.chrome, 1.6, CT + 0.006, -3.08, { cast: false });
  cyl(0.014, 0.016, 0.26, M.chrome, 1.6, CT + 0.13, -3.47, { seg: 16 });
  {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.07, 0.03), new THREE.Vector3(0, 0.02, 0.16),
    );
    add(new THREE.TubeGeometry(curve, 16, 0.011, 10), M.chrome, 1.6, CT + 0.25, -3.47);
  }
  for (const sx of [-1, 1]) cyl(0.012, 0.012, 0.05, M.chrome, 1.6 + sx * 0.08, CT + 0.025, -3.47, { seg: 12 });
  // distributeur de savon et de papier au mur
  box(0.1, 0.18, 0.08, M.paint, 1.98, 1.4, -3.55);
  box(0.3, 0.36, 0.2, M.blackMetal, 1.2, 1.55, -3.5);

  // armoire à pain (étuve et four), porte vitrée, plaques de pains à l'intérieur
  {
    const cx = -3.1, cz = -3.25, w = 0.9, d = 0.68, h = 1.96;
    box(w, 0.1, d, M.blackMetal, cx, 0.05, cz);
    box(w, 0.26, d, M.blackMetal, cx, h - 0.13, cz);
    box(0.04, h - 0.36, d, M.blackMetal, cx - w / 2 + 0.02, 0.1 + (h - 0.36) / 2, cz);
    box(0.04, h - 0.36, d, M.blackMetal, cx + w / 2 - 0.02, 0.1 + (h - 0.36) / 2, cz);
    box(w - 0.08, h - 0.36, 0.03, M.steelDark, cx, 0.1 + (h - 0.36) / 2, cz - d / 2 + 0.015);
    // intérieur éclairé
    add(new THREE.BoxGeometry(w - 0.09, h - 0.38, d - 0.06), M.warmGlow, cx, 0.1 + (h - 0.36) / 2, cz, { cast: false, recv: false });
    for (let s = 0; s < 7; s++) box(w - 0.1, 0.008, d - 0.1, M.steel, cx, 0.25 + s * 0.215, cz, { cast: false });
    // une tablette par sorte de pain (jusqu'à 8 pains visibles), remplie par ce que le joueur cuit
    const shelves = BREADS.map((bread, i) => {
      const y = 0.25 + (i + 2) * 0.215;
      const mat = new THREE.MeshStandardMaterial({ map: T.crusts[bread.id].map, bumpMap: T.crusts[bread.id].bump, bumpScale: 1.4, roughness: 0.86 });
      const mesh = new THREE.InstancedMesh(loafGeometry(), mat, 8);
      for (let k = 0; k < 8; k++) {
        tmp.position.set(cx - 0.17 + (k % 2) * 0.34, y + 0.04, cz - 0.19 + Math.floor(k / 2) * 0.115);
        tmp.rotation.set(0, 0, 0);
        tmp.updateMatrix();
        mesh.setMatrixAt(k, tmp.matrix);
      }
      mesh.count = 0;
      mesh.frustumCulled = false; // sinon, compté vide au départ, il ne serait jamais redessiné
      mesh.castShadow = false;
      scene.add(mesh);
      return { bread, y: y + 0.06, mesh };
    });
    out.cabinet = {
      shelves,
      pos: new THREE.Vector3(cx, 1.0, cz + d / 2),
      front: new THREE.Vector3(cx + 0.02, 1.02, cz + d / 2 + 0.3),
      setCount(id, n) { const s = shelves.find((x) => x.bread.id === id); if (s) s.mesh.count = Math.max(0, Math.min(8, n)); },
      // la tablette visée, d'après la hauteur du point touché
      shelfAt(y) { return shelves.reduce((best, s) => (Math.abs(s.y - y) < Math.abs(best.y - y) ? s : best)); },
    };
    // porte vitrée
    box(w - 0.1, h - 0.4, 0.01, M.glass, cx, 0.1 + (h - 0.36) / 2, cz + d / 2 - 0.005, { cast: false });
    box(0.03, h - 0.4, 0.03, M.blackMetal, cx - w / 2 + 0.055, 0.1 + (h - 0.36) / 2, cz + d / 2);
    box(0.03, h - 0.4, 0.03, M.blackMetal, cx + w / 2 - 0.055, 0.1 + (h - 0.36) / 2, cz + d / 2);
    box(0.022, 0.5, 0.022, M.chrome, cx + w / 2 - 0.1, 1.05, cz + d / 2 + 0.035);
    add(
      new THREE.PlaneGeometry(0.3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1a0a06, emissive: 0xff7a2a, emissiveIntensity: 0.6 }),
      cx - 0.15, h - 0.13, cz + d / 2 + 0.001, { cast: false },
    );
    const glow = new THREE.PointLight(0xffb060, 1.6, 2.2, 2);
    glow.position.set(cx, 1.0, cz + 0.1);
    scene.add(glow);
    physics.tag(physics.staticBox(cx, h / 2, cz, w / 2, h / 2, d / 2), { type: 'armoire' });
  }

  // poubelle, au bout du comptoir arrière
  cyl(0.2, 0.17, 0.72, M.steel, 2.56, 0.36, -3.3, { seg: 28 });
  cyl(0.205, 0.205, 0.03, M.blackMetal, 2.56, 0.735, -3.3, { seg: 28 });
  cyl(0.15, 0.15, 0.006, M.black, 2.56, 0.752, -3.3, { seg: 28, cast: false });
  physics.tag(physics.staticCylinder(2.56, 0.375, -3.3, 0.375, 0.21), { type: 'poubelle' });
  out.trash = new THREE.Vector3(2.56, 0.78, -3.3);

  // porte de l'arrière-boutique
  box(0.92, 2.06, 0.05, M.doorGrey, 3.25, 1.03, -3.57);
  box(1.02, 0.06, 0.07, M.charcoal, 3.25, 2.09, -3.565, { cast: false });
  for (const x of [2.76, 3.74]) box(0.05, 2.06, 0.07, M.charcoal, x, 1.03, -3.565, { cast: false });
  cyl(0.11, 0.11, 0.012, M.darkGlass, 3.25, 1.6, -3.542, { rx: Math.PI / 2, seg: 32, cast: false });
  box(0.03, 0.14, 0.05, M.chrome, 2.9, 1.02, -3.53);

  // menus rétroéclairés et enseigne
  const lit = (map) => new THREE.MeshStandardMaterial({ color: 0x2a2a2a, map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1.05, roughness: 0.35 });
  [-3.55, -2.25, 2.25, 3.55].forEach((x, i) => {
    box(1.26, 0.78, 0.04, M.black, x, 2.47, RZ0 + 0.035, { cast: false });
    add(new THREE.PlaneGeometry(1.2, 0.72), lit(T.menus[i]), x, 2.47, RZ0 + 0.057, { cast: false, recv: false });
  });
  box(2.86, 0.98, 0.05, M.black, 0, 2.47, RZ0 + 0.04, { cast: false });
  add(new THREE.PlaneGeometry(2.8, 0.933), lit(T.sign), 0, 2.47, RZ0 + 0.067, { cast: false, recv: false });

  // tapis antifatigue dans l'allée
  box(6.4, 0.012, 0.74, M.rubber, -0.1, 0.006, -2.37, { cast: false });

  // =====================================================================
  // SALLE À MANGER
  // =====================================================================
  const table = (x, z) => {
    cyl(0.4, 0.4, 0.035, M.wood, x, 0.752, z, { seg: 40 });
    cyl(0.035, 0.035, 0.72, M.blackMetal, x, 0.375, z, { seg: 16 });
    cyl(0.24, 0.27, 0.03, M.blackMetal, x, 0.015, z, { seg: 32 });
    physics.staticCylinder(x, 0.385, z, 0.385, 0.4);
  };
  const chair = (x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    scene.add(g);
    box(0.4, 0.035, 0.4, M.red, 0, 0.46, 0, { parent: g });
    box(0.4, 0.34, 0.03, M.red, 0, 0.75, -0.185, { parent: g, rx: -0.1 });
    for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]])
      cyl(0.013, 0.013, lz < 0 ? 0.9 : 0.45, M.blackMetal, lx, lz < 0 ? 0.45 : 0.225, lz, { parent: g, seg: 10 });
  };
  for (const [x, z] of [[-3.1, 2.3], [-0.9, 3.15], [1.2, 2.3]]) {
    table(x, z);
    chair(x - 0.66, z, Math.PI / 2);
    chair(x + 0.66, z, -Math.PI / 2);
  }

  // frigo à boissons contre le mur de droite
  {
    const cx = 4.15, cz = 1.5, w = 0.68, d = 1.1, h = 2.0;
    // caisson creux : fond, dessus, dessous, côtés
    box(0.04, h, d, M.blackMetal, cx + w / 2 - 0.02, h / 2, cz);
    box(w, 0.24, d, M.blackMetal, cx, h - 0.12, cz);
    box(w, 0.2, d, M.blackMetal, cx, 0.1, cz);
    for (const sz of [-1, 1]) box(w, h, 0.04, M.blackMetal, cx, h / 2, cz + sz * (d / 2 - 0.02));
    physics.staticBox(cx, h / 2, cz, w / 2, h / 2, d / 2);
    add(new THREE.PlaneGeometry(d - 0.08, h - 0.44), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f4ff, emissiveIntensity: 1.1 }),
      cx + w / 2 - 0.045, 0.98, cz, { ry: -Math.PI / 2, cast: false, recv: false });
    const bottle = new THREE.CylinderGeometry(0.03, 0.032, 0.2, 12);
    const bm = new THREE.InstancedMesh(bottle, new THREE.MeshStandardMaterial({ roughness: 0.25 }), 50);
    const cols = [0xc8372d, 0x2f6fb5, 0xe8a21c, 0x2e8b57, 0x4a2a1a, 0xf2f2f2, 0xe86f1c];
    const col = new THREE.Color();
    let n = 0;
    for (let s = 0; s < 5; s++) {
      box(w - 0.1, 0.012, d - 0.08, M.steel, cx, 0.3 + s * 0.34, cz, { cast: false });
      for (let k = 0; k < 10; k++) {
        tmp.position.set(cx - w / 2 + 0.12, 0.41 + s * 0.34, cz - 0.43 + k * 0.095);
        tmp.rotation.set(0, 0, 0);
        tmp.updateMatrix();
        bm.setMatrixAt(n, tmp.matrix);
        bm.setColorAt(n, col.setHex(cols[(s * 3 + k) % cols.length]));
        n++;
      }
    }
    scene.add(bm);
    box(0.012, h - 0.44, d - 0.08, M.glass, cx - w / 2 + 0.006, 0.98, cz, { cast: false });
    box(0.03, 0.6, 0.03, M.chrome, cx - w / 2 - 0.03, 1.05, cz + d / 2 - 0.1);
  }

  // =====================================================================
  // ÉCLAIRAGE
  // =====================================================================
  scene.add(new THREE.HemisphereLight(0xfff4e4, 0x4a4038, 0.16));

  // soleil par la vitrine
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.6);
  sun.position.set(2.6, 5.2, 11.5);
  sun.target.position.set(-0.4, 0, 0.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6, bottom: -6, near: 1, far: 26 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // plafonniers de la cuisine : lumière verticale, ombres nettes sous les objets
  const key = new THREE.DirectionalLight(0xfff6ea, 1.15);
  key.position.set(0.9, 2.96, -2.75);
  key.target.position.set(0, 0, -1.55);
  key.castShadow = !quality.lite; // mode léger : une seule ombre portée, celle du soleil
  key.shadow.mapSize.set(quality.shadow, quality.shadow);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 2.6, bottom: -2.6, near: 0.02, far: 4 });
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.012;
  scene.add(key, key.target);

  for (const x of [-2.6, 0, 2.6]) {
    box(1.2, 0.02, 0.3, M.lightPanel, x, H - 0.011, -2.15, { cast: false, recv: false });
    const p = new THREE.PointLight(0xfff2e2, 2.4, 7, 2);
    p.position.set(x, 2.6, -2.15);
    scene.add(p);
  }
  for (const [x, z] of [[-2.2, 2.4], [1.4, 2.4]]) box(1.2, 0.02, 0.3, M.lightPanel, x, H - 0.011, z, { cast: false, recv: false });

  // suspensions au-dessus du comptoir, côté client
  const shade = new THREE.CylinderGeometry(0.055, 0.17, 0.2, 28, 1, true);
  for (const x of [-2.7, -0.9, 0.9, 2.7]) {
    cyl(0.004, 0.004, 0.72, M.black, x, 2.64, -0.05, { seg: 6, cast: false });
    add(shade, new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide }), x, 2.2, -0.05);
    add(new THREE.SphereGeometry(0.04, 16, 12), M.bulb, x, 2.15, -0.05, { cast: false, recv: false });
    const p = new THREE.PointLight(0xffcf9a, 3.2, 6, 2);
    p.position.set(x, 2.08, -0.05);
    scene.add(p);
  }

  out.lights = { sun, key };
  return out;
}
