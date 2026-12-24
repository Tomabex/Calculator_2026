// Réseau d'abord (mises à jour immédiates), cache si le réseau manque ou traîne.
const CACHE = 'newthom-v1';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/calc.js', 'js/chart.js', 'js/csv.js', 'js/i18n.js', 'js/matrix.js', 'js/store.js',
  'img/splash.jpg', 'img/icon-192.png', 'img/icon-512.png', 'img/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('newthom-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const network = fetch(request).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (!cached) return network;
    const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 2500));
    return Promise.race([network.then((r) => (r.ok ? r : cached), () => cached), timeout]);
  })());
});
