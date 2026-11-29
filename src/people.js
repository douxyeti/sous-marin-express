// Clients réalistes : modèles humains Microsoft Rocketbox (licence MIT), squelette animé (marche, attente).
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BASE = 'assets/people/';
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const CM = 0.01; // les modèles sont en centimètres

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

  return {
    count: models.length,
    // Un client : groupe à placer dans la scène, boîte de clic, et bascule marche / attente.
    make() {
      const m = models[next++ % models.length];
      const group = new THREE.Group();
      const body = SkeletonUtils.clone(m.fbx);
      const tall = 1.6 + Math.random() * 0.2; // taille en mètres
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
      return {
        id: m.id, group, hit, mixer,
        update(dt, moving, speed) {
          amount += ((moving ? 1 : 0) - amount) * (1 - Math.exp(-9 * dt));
          walk.setEffectiveWeight(amount);
          idle.setEffectiveWeight(1 - amount);
          // cadence des pas accordée à la vitesse réelle : les pieds ne glissent pas
          walk.timeScale = w.speed > 0.1 ? speed / (w.speed * (tall / (m.height * CM))) : 1;
          mixer.update(dt);
        },
        dispose() {
          mixer.stopAllAction();
          mixer.uncacheRoot(body);
        },
      };
    },
  };
}
