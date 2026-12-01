// Clients réalistes : modèles humains Microsoft Rocketbox (licence MIT), squelette animé (marche, attente).
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BASE = 'assets/people/';
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const CM = 0.01; // les modèles sont en centimètres

// Déplacement des os du visage, en centimètres : [vers le haut, vers l'extérieur].
// HAPPY est appliqué quand l'humeur est positive, SAD quand elle est négative.
const HAPPY = { MouthCorner: [0.6, 0.38], Cheek: [0.32, 0.05], Upperlip: [0.14, 0.05], MouthBottom: [0.2, 0.12], OuterEyebrow: [0.16, 0], EyeBlinkBottom: [0.1, 0] };
const SAD = { MouthCorner: [-0.5, -0.12], InnerEyebrow: [-0.4, -0.2], MMiddleEyebrow: [-0.28, 0], MBottomLip: [0.14, 0], MouthBottom: [-0.12, 0], EyeBlinkTop: [-0.12, 0] };
// ----- pose assise -----
// Les modèles n'ont que « marcher » et « attendre ». Pour asseoir quelqu'un, on cherche, os par os, la rotation
// qui amène l'os vers la direction voulue (cuisse vers l'avant, mollet vers le bas, bras vers la table).
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
function boneDir(bone, child) {
  bone.updateWorldMatrix(false, true);
  return child.getWorldPosition(_a).sub(bone.getWorldPosition(_b)).normalize();
}
// Retourne la rotation locale à ajouter à l'os pour que (os → enfant) pointe vers dir (repère du monde).
function aimDelta(bone, child, dir) {
  const q0 = bone.quaternion.clone(), delta = new THREE.Quaternion();
  for (let pass = 0; pass < 3; pass++) {
    let best = boneDir(bone, child).dot(dir), bestQ = null;
    for (const ax of AXES) for (let deg = -170; deg <= 170; deg += 10) {
      if (!deg) continue;
      _q.setFromAxisAngle(ax, (deg * Math.PI) / 180);
      bone.quaternion.copy(q0).multiply(delta).multiply(_q);
      const d = boneDir(bone, child).dot(dir);
      if (d > best + 1e-4) { best = d; bestQ = _q.clone(); }
    }
    if (!bestQ) break;
    delta.multiply(bestQ);
  }
  bone.quaternion.copy(q0).multiply(delta); // l'os reste posé : les os suivants se règlent par rapport à lui
  return { delta, q0 };
}

const faceKey = (name) => name.replace(/^Bip01_[LRM]?/, '').replace(/^M(?=[A-Z])/, '');

// Retire le déplacement vers l'avant enregistré dans la marche (le jeu déplace lui-même le client),
// en gardant le balancement du bassin. Retourne la vitesse de marche d'origine en m/s.
function inPlace(clip) {
  const tr = clip.tracks.find((t) => t.name === 'Bip01.position');
  if (!tr) return 0;
  const v = tr.values, t = tr.times, n = t.length, T = t[n - 1] - t[0] || 1;
  const d = [v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 1] - v[1], v[(n - 1) * 3 + 2] - v[2]];
  for (let i = 0; i < n; i++) {
    const k = (t[i] - t[0]) / T;
    for (let c = 0; c < 3; c++) v[i * 3 + c] -= d[c] * k;
  }
  return (Math.hypot(d[0], d[1], d[2]) * CM) / T;
}

export async function loadPeople(onProgress) {
  const list = await (await fetch(BASE + 'people.json')).json();
  const manager = new THREE.LoadingManager();
  // les FBX citent leurs textures TGA d'origine : on les ignore, les nôtres (WebP) sont posées plus bas
  manager.addHandler(/\.tga$/i, { setPath() { return this; }, load: () => new THREE.Texture() });
  manager.setURLModifier((url) => (/\.(tga|png|jpe?g|bmp)$/i.test(url) ? BLANK : url));
  const fbxLoader = new FBXLoader(manager), texLoader = new THREE.TextureLoader();
  const tex = async (url) => {
    const t = await texLoader.loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  let done = 0;
  const total = list.length + 4;
  const tick = () => onProgress?.(++done, total);

  const clips = {};
  await Promise.all(
    ['f_walk', 'm_walk', 'f_idle', 'm_idle'].map(async (name) => {
      const clip = (await fbxLoader.loadAsync(`${BASE}${name}.fbx`)).animations[0];
      clip.name = name;
      clip.tracks = clip.tracks.filter((t) => !t.name.startsWith('MotionExtractionHelper')); // os absent du modèle
      clips[name] = { clip, speed: inPlace(clip) };
      tick();
    }),
  );

  const models = await Promise.all(
    list.map(async (p) => {
      const dir = BASE + p.id + '/';
      const [fbx, body, head, opacity] = await Promise.all([
        fbxLoader.loadAsync(dir + 'model.fbx'), tex(dir + 'body.webp'), tex(dir + 'head.webp'), tex(dir + 'opacity.webp'),
      ]);
      const mats = {
        body: new THREE.MeshStandardMaterial({ map: body, roughness: 0.78 }),
        head: new THREE.MeshStandardMaterial({ map: head, roughness: 0.62 }),
        opacity: new THREE.MeshStandardMaterial({ map: opacity, roughness: 0.7, alphaTest: 0.45, side: THREE.DoubleSide }),
      };
      const pickMat = (m) => (/opacity/i.test(m.name) ? mats.opacity : /head/i.test(m.name) ? mats.head : mats.body);
      fbx.animations = [];
      fbx.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map(pickMat) : pickMat(o.material);
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
      });
      const height = new THREE.Box3().setFromObject(fbx).getSize(new THREE.Vector3()).y;
      tick();
      return { ...p, fbx, height };
    }),
  );

  const hitGeo = new THREE.BoxGeometry(0.52, 1.75, 0.36).translate(0, 0.875, 0);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  let next = Math.floor(Math.random() * models.length);
  const reserved = new Set(); // personnages des employés
  // les personnages des employés sont réservés dès le départ, qu'ils soient embauchés ou non
  for (const [sexe, rank] of [['f', 0], ['m', 0], ['m', 1]]) { const same = models.filter((x) => x.sexe === sexe); if (same.length > rank + 1) reserved.add(same[rank]); }

  return {
    count: models.length,
    // Un client : groupe à placer dans la scène, boîte de clic, et bascule marche / attente.
    // `fixed` (un employé) : { rank, tall }. Il garde toujours le même personnage (le rank-ième de son sexe) et la même
    // taille. Ces personnages lui sont réservés : aucun client ne les porte.
    make(sexe, fixed) {
      let m;
      if (fixed) {
        const same = models.filter((x) => x.sexe === sexe);
        m = same[fixed.rank % Math.max(1, same.length)] || models[0];
        reserved.add(m);
      } else {
        m = models[next++ % models.length];
        for (let k = 0; k < models.length && ((sexe && m.sexe !== sexe) || (reserved.has(m) && reserved.size < models.length)); k++) m = models[next++ % models.length];
      }
      const group = new THREE.Group();
      const body = SkeletonUtils.clone(m.fbx);
      const tall = fixed?.tall ?? 1.6 + Math.random() * 0.2; // taille en mètres
      body.scale.setScalar(tall / m.height);
      group.add(body);
      const hit = new THREE.Mesh(hitGeo, hitMat);
      group.add(hit);
      const mixer = new THREE.AnimationMixer(body);
      const w = clips[m.sexe + '_walk'], idle = mixer.clipAction(clips[m.sexe + '_idle'].clip), walk = mixer.clipAction(w.clip);
      idle.time = Math.random() * 2;
      idle.play();
      walk.play();
      walk.setEffectiveWeight(0);
      let amount = 0; // 0 = attend, 1 = marche
      // os du visage : position de repos mémorisée, l'expression s'y ajoute à chaque image
      const head = body.getObjectByName('Bip01_Head');
      const face = [];
      body.traverse((o) => {
        let under = false;
        for (let p = o.parent; p; p = p.parent) if (p === head) under = true;
        if (!o.isBone || !under) return;
        const key = Object.keys({ ...HAPPY, ...SAD }).find((k) => o.name.endsWith(k) || faceKey(o.name) === k);
        const lid = /EyeBlinkTop$/.test(o.name);
        if (key || lid) face.push({ bone: o, rest: o.position.clone(), happy: HAPPY[key], sad: SAD[key], lid, side: /Bip01_L/.test(o.name) ? 1 : /Bip01_R/.test(o.name) ? -1 : 0 });
      });
      const unit = (tall / (m.height * CM)) * CM; // un centimètre du modèle, en mètres dans la scène
      let mood = 0, goal = 0, blinkIn = 1 + Math.random() * 4, blink = 0;
      const q = new THREE.Quaternion(), up = new THREE.Vector3(), right = new THREE.Vector3(), d = new THREE.Vector3(), sc = new THREE.Vector3();
      // ----- assis à table -----
      let seat = null, eatT = Math.random() * 4;
      const bone = (n) => body.getObjectByName(n);
      const buildSeat = () => {
        group.updateMatrixWorld(true);
        const F = group.getWorldDirection(new THREE.Vector3()), U = new THREE.Vector3(0, 1, 0), R = new THREE.Vector3().crossVectors(U, F); // R = sa gauche
        const dir = (f, u, r) => new THREE.Vector3().addScaledVector(F, f).addScaledVector(U, u).addScaledVector(R, r).normalize();
        const parts = [], undo = [];
        const set = (name, child, d) => {
          const b = bone(name), c = bone(child);
          if (!b || !c) return null;
          const r = aimDelta(b, c, d);
          parts.push({ bone: b, delta: r.delta });
          undo.push([b, r.q0]);
          return b;
        };
        for (const [s, k] of [['L', 1], ['R', -1]]) {
          set(`Bip01_${s}_Thigh`, `Bip01_${s}_Calf`, dir(1, -0.06, k * 0.1));
          set(`Bip01_${s}_Calf`, `Bip01_${s}_Foot`, dir(0.12, -1, 0));
          set(`Bip01_${s}_UpperArm`, `Bip01_${s}_Forearm`, dir(0.55, -0.8, k * 0.12));
        }
        set('Bip01_L_Forearm', 'Bip01_L_Hand', dir(0.9, 0.12, -0.35));
        // bras droit : deux positions de l'avant-bras, posé sur la table et main à la bouche
        const fore = bone('Bip01_R_Forearm'), hand = bone('Bip01_R_Hand'), head = bone('Bip01_Head');
        let eat = null;
        if (fore && hand && head) {
          const rest = aimDelta(fore, hand, dir(0.9, 0.12, 0.35));
          fore.quaternion.copy(rest.q0);
          fore.updateWorldMatrix(false, true);
          const mouth = head.getWorldPosition(new THREE.Vector3()).addScaledVector(F, 0.1).addScaledVector(U, -0.03);
          const up = aimDelta(fore, hand, mouth.sub(fore.getWorldPosition(new THREE.Vector3())).normalize());
          undo.push([fore, rest.q0]);
          eat = { bone: fore, rest: rest.delta, up: up.delta };
        }
        // hauteur : le bassin vient se poser sur le siège
        const pelvis = bone('Bip01_Pelvis');
        pelvis.updateWorldMatrix(true, false);
        const hip = pelvis.getWorldPosition(new THREE.Vector3()).y - group.position.y - body.position.y;
        for (const [b, q] of undo) b.quaternion.copy(q);
        return { parts, eat, drop: 0.575 - hip };
      };

      return {
        id: m.id, group, hit, mixer,
        // Asseoir ou relever le personnage. Le groupe doit déjà être placé et tourné vers la table.
        sit(on) {
          if (on && !seat) seat = buildSeat();
          this.seated = !!on;
          body.position.y = on ? seat.drop : 0;
        },
        update(dt, moving, speed) {
          amount += ((moving ? 1 : 0) - amount) * (1 - Math.exp(-9 * dt));
          walk.setEffectiveWeight(amount);
          idle.setEffectiveWeight(1 - amount);
          // cadence des pas accordée à la vitesse réelle : les pieds ne glissent pas
          walk.timeScale = w.speed > 0.1 ? speed / (w.speed * (tall / (m.height * CM))) : 1;
          mixer.update(dt);
          if (this.seated && seat) {
            for (const p of seat.parts) p.bone.quaternion.multiply(p.delta);
            if (seat.eat) {
              // une bouchée toutes les 4,5 secondes : la main monte, reste un instant, redescend
              eatT = (eatT + dt) % 4.5;
              const k = eatT < 0.6 ? eatT / 0.6 : eatT < 1.5 ? 1 : eatT < 2.1 ? 1 - (eatT - 1.5) / 0.6 : 0;
              const s = k * k * (3 - 2 * k);
              seat.eat.bone.quaternion.multiply(_q.copy(seat.eat.rest).slerp(seat.eat.up, s));
            }
          }
          // ----- visage : humeur lissée + clignement des yeux -----
          mood += (goal - mood) * (1 - Math.exp(-2.5 * dt));
          blinkIn -= dt;
          if (blinkIn <= 0) { blink = 0.16; blinkIn = 2 + Math.random() * 4; }
          blink = Math.max(0, blink - dt);
          const closed = blink > 0 ? Math.sin((blink / 0.16) * Math.PI) : 0;
          if (!head) return;
          group.getWorldDirection(d); // l'avant du client
          right.set(d.z, 0, -d.x); // sa gauche à lui (côté des os « L »)
          for (const f of face) {
            const src = mood >= 0 ? f.happy : f.sad, k = Math.abs(mood);
            let u = src ? src[0] * k : 0;
            const o = src ? src[1] * k * f.side : 0;
            if (f.lid) u -= 0.55 * closed;
            // le déplacement voulu (dans la scène) est ramené dans le repère de l'os parent
            f.bone.parent.getWorldQuaternion(q).invert();
            f.bone.parent.getWorldScale(sc);
            up.set(0, u * unit, 0).addScaledVector(right, o * unit).applyQuaternion(q).divide(sc);
            f.bone.position.copy(f.rest).add(up);
          }
        },
        setMood(v) { goal = Math.max(-1, Math.min(1, v)); },
        get mood() { return mood; },
        faceBones: face.map((f) => f.bone.name),
        dispose() {
          mixer.stopAllAction();
          mixer.uncacheRoot(body);
        },
      };
    },
  };
}
