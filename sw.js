// Increment for every published change to the cached website.
const VERSION = '1';
const scope = self.registration.scope;
const cachePrefix = 'flight-note-app:' + scope + ':';
const cacheName = cachePrefix + VERSION;
const indexURL = new URL('index.html', scope).href;
const appFiles = [
  'index.html', 'manifest.webmanifest',
  'css/style.css', 'css/training-areas.css', 'css/training-intentions.css',
  'css/flight-debrief.css', 'css/flight-progress.css',
  'js/app.js', 'js/training-areas.js', 'js/flight-totals.js', 'js/training-intentions.js',
  'js/flight-debrief.js', 'js/flight-progress.js', 'js/pwa.js',
  'assets/aviation/basic.jpg', 'assets/aviation/calendar-wing.jpg',
  'assets/aviation/flight-progress.jpg', 'assets/aviation/hero.jpg',
  'assets/aviation/power-off.jpg', 'assets/aviation/power-on.jpg',
  'assets/aviation/slow-flight.jpg', 'assets/aviation/steep-turn.jpg',
  'assets/aviation/takeoff-landing.jpg',
  'assets/debrief/basic.jpg', 'assets/debrief/credits.html', 'assets/debrief/power-off.jpg',
  'assets/debrief/power-on.jpg', 'assets/debrief/slow-flight.jpg',
  'assets/debrief/steep-turn.jpg', 'assets/debrief/takeoff-landing.jpg',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png'
].map(path => new URL(path, scope).href);
const cachedURLs = new Set(appFiles);

self.addEventListener('install', event => {
  // Activate normally after all old clients have closed. Never force a reload.
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(appFiles.map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(old.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  const key = event.request.mode === 'navigate' && url.href === scope ? indexURL : url.href;
  if (!cachedURLs.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(key)) || fetch(event.request);
  })());
});
