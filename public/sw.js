// ずんだもん AI Companion — Service Worker (CacheFirst)
// vite-plugin-pwa は Vite 8 と非互換のため手動実装

const CACHE_NAME = 'zundamon-v1';

const PRECACHE_URLS = ['/', '/index.html'];

// --- Install: precache + skipWaiting ---
self.addEventListener('install', (event) => {
  const populateCache = async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS);
  };

  event.waitUntil(populateCache());
  self.skipWaiting();
});

// --- Activate: 旧キャッシュ削除 ---
self.addEventListener('activate', (event) => {
  const pruneOldCaches = async () => {
    const keys = await caches.keys();
    const deletions = keys
      .filter((key) => key !== CACHE_NAME)
      .map((key) => caches.delete(key));
    await Promise.all(deletions);
  };

  event.waitUntil(pruneOldCaches());
  self.clients.claim();
});

// --- Fetch: 戦略ルーティング ---
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // API系はキャッシュしない（セキュリティ要件）
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});

// --- 戦略: CacheFirst（静的アセット） ---
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

// --- 戦略: NetworkFirst（HTML等） ---
async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    return new Response('Offline', { status: 503 });
  }
}

// --- ヘルパー: 静的アセット判定 ---
function isStaticAsset(pathname) {
  return /\.(js|css|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot)(\?.*)?$/i.test(pathname);
}
