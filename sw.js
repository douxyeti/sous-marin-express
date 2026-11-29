// Service worker : réseau d'abord (toujours la dernière version en ligne),
// cache en repli (le jeu démarre hors ligne).
const CACHE = 'sous-marin-v6';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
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
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
  );
});
