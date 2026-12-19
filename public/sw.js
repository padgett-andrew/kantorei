// public/sw.js — Kantorei Singer Portal Offline Service Worker
const CACHE_NAME = 'kantorei-sw-v3';
const OFFLINE_FALLBACK_URL = '/offline.html';

const CORE_PRECACHE_URLS = [
  OFFLINE_FALLBACK_URL,
  '/favicon.svg',
  '/manifest.webmanifest',
  '/images/kantorei-logo-transparent.webp',
  '/images/kantorei-logo-transparent.png',
];

// Install: pre-cache offline fallback and static assets only (never precache dynamic SSR HTML '/')
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_PRECACHE_URLS))
      .catch((err) => {
        console.warn('[SW] Core precache failed:', err);
      })
  );
  self.skipWaiting();
});

// Activate: clean up outdated caches (including obsolete external font cache)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter(
            (k) =>
              (k.startsWith('kantorei-sw-') && k !== CACHE_NAME) || k === 'kantorei-fonts-v1'
          )
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Helper: fetch with an explicit timeout to prevent hanging on zombie/dead Wi-Fi connections
async function fetchWithTimeout(request, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isCacheableHtmlResponse(response) {
  if (!response || !response.ok || response.redirected) return false;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  return !cacheControl.includes('no-store');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only intercept same-origin HTTP/HTTPS GET requests
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Skip dynamic API endpoints
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // 1. Static Assets (/_astro/*, self-hosted fonts, images, CSS, JS): Cache-First
  const isStaticAsset =
    url.pathname.startsWith('/_astro/') ||
    /\.(woff2?|png|svg|webp|ico|css|js)$/i.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request)
          .then((networkRes) => {
            if (networkRes && networkRes.ok) {
              const resClone = networkRes.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, resClone));
            }
            return networkRes;
          })
          .catch(() => cached || new Response('', { status: 408 }));
      })
    );
    return;
  }

  // 2. HTML Navigations:
  //    - Authenticated /portal/* HTML uses Network-First with 2.5s timeout fallback
  //      and evicts cached copies on auth redirects or 401/403 responses.
  //    - Public HTML uses Stale-While-Revalidate with 2.5s timeout circuit breaker.
  const isHtmlNavigation =
    request.mode === 'navigate' ||
    (request.headers.get('accept') && request.headers.get('accept').includes('text/html'));

  if (isHtmlNavigation) {
    const isPortalRoute = url.pathname === '/portal' || url.pathname.startsWith('/portal/');

    if (isPortalRoute) {
      event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
          try {
            const networkRes = await fetchWithTimeout(request, 2500);
            if (networkRes.redirected || networkRes.status === 401 || networkRes.status === 403) {
              await cache.delete(request);
              return networkRes;
            }
            if (isCacheableHtmlResponse(networkRes)) {
              cache.put(request, networkRes.clone());
            }
            return networkRes;
          } catch {
            const cachedResponse = await cache.match(request);
            if (cachedResponse) {
              return cachedResponse;
            }
            const fallback = await cache.match(OFFLINE_FALLBACK_URL);
            return (
              fallback ||
              new Response('Offline in rehearsal space. Please reconnect to Wi-Fi.', {
                status: 503,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
              })
            );
          }
        })
      );
      return;
    }

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);

        const networkFetchPromise = fetchWithTimeout(request, 2500)
          .then((networkRes) => {
            if (isCacheableHtmlResponse(networkRes)) {
              cache.put(request, networkRes.clone());
            }
            return networkRes;
          })
          .catch(async () => {
            if (cachedResponse) {
              return cachedResponse;
            }
            const fallback = await cache.match(OFFLINE_FALLBACK_URL);
            return (
              fallback ||
              new Response('Offline in rehearsal space. Please reconnect to Wi-Fi.', {
                status: 503,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
              })
            );
          });

        if (cachedResponse) {
          event.waitUntil(networkFetchPromise);
          return cachedResponse;
        }

        return networkFetchPromise;
      })
    );
  }
});
