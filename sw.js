/**
 * Service Worker Offline-First para Pizarra Táctica Fútbol Sala 40×20m.
 * Diseñado para funcionar en pabellones sin cobertura ni Wi-Fi y bajo
 * cualquier subruta (incluido GitHub Pages /<repo>/).
 */
const CACHE_NAME = 'pizarra-futsal-v1.9.1';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/tokens.css',
  './styles/main.css',
  './src/main.js',
  './src/pwa/registerSW.js',
  './src/config/courtSpec.js',
  './src/config/formations.js',
  './src/config/formationDemos.js',
  './src/core/coordinateSystem.js',
  './src/core/store.js',
  './src/core/animator.js',
  './src/canvas/courtRenderer.js',
  './src/canvas/drawingRenderer.js',
  './src/canvas/tokenRenderer.js',
  './src/canvas/boardController.js',
  './src/utils/io.js',
  './src/utils/shareLink.js',
  './icons/club-crest.png',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          PRECACHE_ASSETS.map((url) =>
            fetch(new Request(url, { cache: 'no-cache' })).then((res) => {
              if (!res.ok) throw new Error(`Precache failed for ${url}`);
              return cache.put(url, res);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegación HTML: Network-first con respaldo inmediato de caché offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Recursos estáticos (JS, CSS, iconos): Stale-While-Revalidate para carga instantánea
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
