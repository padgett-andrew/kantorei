// public/sw.js — Kantorei Singer Portal Offline Service Worker
const CACHE_NAME = 'kantorei-sw-v4';
const OFFLINE_FALLBACK_URL = '/offline.html';

const CORE_PRECACHE_URLS = [
  OFFLINE_FALLBACK_URL,
  '/favicon.svg',
  '/manifest.webmanifest',
  '/images/kantorei-logo-transparent.webp',
  '/images/kantorei-logo-transparent.png',
];

function isSensitiveAuthPath(pathname) {
  return pathname === '/portal' || pathname.startsWith('/portal/') || pathname === '/login';
}

async function purgeSensitiveCacheEntries() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const requests = await cache.keys();
    await Promise.all(
      requests
        .filter((req) => {
          try {
            return isSensitiveAuthPath(new URL(req.url).pathname);
          } catch {
            return false;
          }
        })
        .map((req) => cache.delete(req))
    );
  } catch {
    // Ignore storage cleanup errors
  }
}

// Install: pre-cache offline fallback and static assets only (never precache dynamic SSR HTML)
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

// Activate: remove legacy caches (including v1-v3 that may hold /portal/* HTML), purge any sensitive keys, then claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith('kantorei-sw-') && k !== CACHE_NAME) || k === 'kantorei-fonts-v1'
            )
            .map((k) => caches.delete(k))
        )
      )
      .then(() => purgeSensitiveCacheEntries())
      .then(() => self.clients.claim())
  );
});

// Allow client pages (e.g. logout) to proactively purge any sensitive entries
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_AUTH_CACHE') {
    event.waitUntil(purgeSensitiveCacheEntries());
  }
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
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) return false;
  return true;
}

async function offlineFallbackResponse() {
  const cache = await caches.open(CACHE_NAME);
  const fallback = await cache.match(OFFLINE_FALLBACK_URL);
  return (
    fallback ||
    new Response('Offline in rehearsal space. Please reconnect to Wi-Fi.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  // On logout POST, proactively purge any sensitive cached entries without intercepting the POST
  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    event.waitUntil(purgeSensitiveCacheEntries());
    return;
  }

  // Only intercept same-origin HTTP/HTTPS GET requests
  if (request.method !== 'GET') {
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
              event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, resClone)));
            }
            return networkRes;
          })
          .catch(() => cached || new Response('', { status: 408 }));
      })
    );
    return;
  }

  // 2. HTML Navigations:
  //    - Authenticated /portal/* and /login HTML are NEVER stored in or served from Cache Storage
  //      (prevents post-logout singer PII leaks and stale login redirects).
  //    - Public cacheable HTML uses Stale-While-Revalidate with a 2.5s timeout circuit breaker.
  const isHtmlNavigation =
    request.mode === 'navigate' ||
    (request.headers.get('accept') && request.headers.get('accept').includes('text/html'));

  if (isHtmlNavigation) {
    if (isSensitiveAuthPath(url.pathname)) {
      event.respondWith(
        fetchWithTimeout(request, 5000).catch(() => offlineFallbackResponse())
      );
      return;
    }

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);

        const networkFetchPromise = fetchWithTimeout(request, 2500)
          .then((networkRes) => {
            if (isCacheableHtmlResponse(networkRes)) {
              const resClone = networkRes.clone();
              event.waitUntil(cache.put(request, resClone));
            } else {
              event.waitUntil(cache.delete(request));
            }
            return networkRes;
          })
          .catch(() => {
            if (cachedResponse) {
              return cachedResponse;
            }
            return offlineFallbackResponse();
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
