// Service worker : réseau d'abord (toujours la dernière version en ligne),
// cache en repli (le jeu démarre hors ligne).
const CACHE = 'sous-marin-v36';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './version.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './vendor/three.module.js',
  './vendor/rapier.es.js',
  './vendor/addons/environments/RoomEnvironment.js',
  './vendor/addons/utils/BufferGeometryUtils.js',
  './vendor/addons/math/SimplexNoise.js',
  './vendor/addons/postprocessing/EffectComposer.js',
  './vendor/addons/postprocessing/RenderPass.js',
  './vendor/addons/postprocessing/ShaderPass.js',
  './vendor/addons/postprocessing/Pass.js',
  './vendor/addons/postprocessing/MaskPass.js',
  './vendor/addons/postprocessing/GTAOPass.js',
  './vendor/addons/postprocessing/OutputPass.js',
  './vendor/addons/shaders/CopyShader.js',
  './vendor/addons/shaders/GTAOShader.js',
  './vendor/addons/shaders/PoissonDenoiseShader.js',
  './vendor/addons/shaders/OutputShader.js',
  './src/main.js',
  './src/textures.js',
  './src/world.js',
  './src/props.js',
  './src/physics.js',
  './src/player.js',
  './src/hands.js',
  './src/food.js',
  './src/sandwich.js',
  './src/oven.js',
  './src/service.js',
  './src/audio.js',
  './src/labels.js',
  './src/update.js',
  './src/tablet.js',
  './src/delivery.js',
  './src/prep.js',
  './src/bakery.js',
  './src/extras.js',
  './src/staff.js',
  './src/gamepad.js',
  './src/touchmark.js',
  './src/people.js',
  './vendor/addons/loaders/FBXLoader.js',
  './vendor/addons/libs/fflate.module.js',
  './vendor/addons/curves/NURBSCurve.js',
  './vendor/addons/curves/NURBSUtils.js',
  './vendor/addons/utils/SkeletonUtils.js',
  './assets/people/people.json',
  './assets/people/f_walk.fbx',
  './assets/people/m_walk.fbx',
  './assets/people/f_idle.fbx',
  './assets/people/m_idle.fbx',
  './assets/people/Female_Adult_01/model.fbx',
  './assets/people/Female_Adult_01/body.webp',
  './assets/people/Female_Adult_01/head.webp',
  './assets/people/Female_Adult_01/opacity.webp',
  './assets/people/Female_Adult_05/model.fbx',
  './assets/people/Female_Adult_05/body.webp',
  './assets/people/Female_Adult_05/head.webp',
  './assets/people/Female_Adult_05/opacity.webp',
  './assets/people/Female_Adult_11/model.fbx',
  './assets/people/Female_Adult_11/body.webp',
  './assets/people/Female_Adult_11/head.webp',
  './assets/people/Female_Adult_11/opacity.webp',
  './assets/people/Male_Adult_01/model.fbx',
  './assets/people/Male_Adult_01/body.webp',
  './assets/people/Male_Adult_01/head.webp',
  './assets/people/Male_Adult_01/opacity.webp',
  './assets/people/Male_Adult_04/model.fbx',
  './assets/people/Male_Adult_04/body.webp',
  './assets/people/Male_Adult_04/head.webp',
  './assets/people/Male_Adult_04/opacity.webp',
  './assets/people/Male_Adult_09/model.fbx',
  './assets/people/Male_Adult_09/body.webp',
  './assets/people/Male_Adult_09/head.webp',
  './assets/people/Male_Adult_09/opacity.webp',
  './src/data.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    // « no-cache » : on redemande toujours le fichier au site (réponse légère s'il n'a pas changé),
    // sinon le navigateur ressert l'ancienne version pendant 10 minutes après une publication
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => {
        // les vérifications de version (adresse avec « ? ») ne vont pas dans le cache
        if (res.ok && !new URL(req.url).search) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
  );
});
