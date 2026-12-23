// SkiPark Pro – sikker service worker (kun offentlige statiske ressurser + norsk offline-side)
// Cacher ALDRI auth, API, private sider, brukerdata eller eksterne tjenester.

const CACHE_VERSION = 'skipark-static-v1';
const OFFLINE_URL = '/offline.html';

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

const PUBLIC_STATIC_ALLOWLIST = new Set(PRECACHE_URLS);

function isForbiddenPath(pathname) {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/ski/') ||
    pathname === '/sw.js'
  );
}

function isCacheableStaticAsset(url) {
  if (PUBLIC_STATIC_ALLOWLIST.has(url.pathname)) return true;
  if (url.pathname.startsWith('/_next/static/')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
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
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Aldri rør eksterne domener (Supabase, Google OAuth, Yr, Strava osv.)
  if (url.origin !== self.location.origin) return;
  // Aldri rør autoriserte kall, API, auth eller delte/private skikortsider
  if (request.headers.has('authorization')) return;
  if (isForbiddenPath(url.pathname)) return;

  // Navigasjon (HTML): alltid nettverk først, aldri cache privat HTML — returner trygg offline-side ved feil
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_VERSION);
        const fallback = await cache.match(OFFLINE_URL);
        return (
          fallback ||
          new Response('Ingen nettforbindelse.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })
    );
    return;
  }

  // Kun eksplisitt tillatte offentlige statiske filer og immutable Next.js-bundles
  if (!isCacheableStaticAsset(url)) return;

  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          const cc = response.headers.get('cache-control') || '';
          if (!/no-store|private/i.test(cc)) {
            cache.put(request, response.clone());
          }
        }
        return response;
      } catch (err) {
        if (url.pathname === OFFLINE_URL) {
          const fb = await cache.match(OFFLINE_URL);
          if (fb) return fb;
        }
        throw err;
      }
    })
  );
});
