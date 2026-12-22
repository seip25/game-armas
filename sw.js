const CACHE_NAME = 'game-armas-v14';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/main.js',
  './js/gfx.js',
  './js/bloom.js',
  './js/perf.js',
  './js/models.js',
  './js/enemyModels.js',
  './js/particles.js',
  './js/fx.js',
  './js/audio.js',
  './js/weapons.js',
  './js/enemies.js',
  './js/egg.js',
  './js/perks.js',
  './js/missions.js',
  './js/pickups.js',
  './js/grenades.js',
  './js/look.js',
  './js/pose.js',
  './js/target.js',
  './js/online.js',
  './js/spectate.js',
  './vendor/three.module.js',
  './vendor/three.core.js',
  './vendor/GLTFLoader.js',
  './vendor/BufferGeometryUtils.js',
  './vendor/SkeletonUtils.js',
  './models/weapons/pistola.glb',
  './models/weapons/revolver.glb',
  './models/weapons/subfusil.glb',
  './models/weapons/rifle.glb',
  './models/weapons/escopeta.glb',
  './models/weapons/francotirador.glb',
  './models/enemies/robot.glb',
  './models/enemies/zombie.glb',
  './models/enemies/vampire.glb',
  './models/enemies/spider.glb',
  './models/enemies/bat.glb',
  './models/props/hand_right.glb',
  './models/props/hand_support.glb',
  './models/props/grenade_frag.glb',
  './models/props/grenade_flash.glb',
  './models/props/grenade_ice.glb',
  './models/props/grenade_fire.glb',
  './models/props/medkit.glb',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
