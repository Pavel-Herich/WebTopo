// WebTopo – offline cache. Pri novej verzii zmeň VERSION.
const VERSION = 'webtopo-20261202-1643';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => {
  // cache: 'reload' – nová verzia si súbory stiahne zo siete, nie zo starej HTTP cache prehliadača
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const net = (key, fallback) => Promise.race([
    fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(key, c)); } return r; }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))
  ]).catch(fallback);
  if (req.mode === 'navigate') {
    // stránka: najprv sieť (kvôli aktualizáciám), bez signálu z cache
    e.respondWith(net('./index.html', () => caches.match('./index.html').then(r => r || caches.match('./'))));
    return;
  }
  if (new URL(req.url).pathname.endsWith('/manifest.webmanifest')) {
    // manifest tiež najprv zo siete: z neho si Android pri inštalácii berie názov a úvodnú obrazovku
    e.respondWith(net('./manifest.webmanifest', () => caches.match('./manifest.webmanifest')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
