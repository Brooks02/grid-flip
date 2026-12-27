/* Cache exactly this release, limited to the current Pages subdirectory.
 * Keep active clients on one coherent release until they close their tabs. */
const root = self.registration.scope;
const prefix = 'flip-lab-' + new URL(root).pathname + '-';
const version = prefix + '2.0.1';
const paths = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'css/lab.css',
  ...[
    'engine',
    'dimensions',
    'solver',
    'audio',
    'ui',
    'world',
    'graph',
    'vendor/qrcode',
    'cards',
    'learn',
    'studio',
    'space',
    'atlas',
    'train',
    'lab',
    'surface',
    'cube',
    'aim',
    'app',
    'main',
    'install',
  ].map((id) => 'js/' + id + '.js'),
  ...['dusk.webp', 'sky.webp', 'rain.webp', 'bot.svg', 'flip192.png', 'flip512.png', 'orbit.mp3'].map(
    (f) => 'art/' + f,
  ),
];
const urls = paths.map((path) => new URL(path, root).href);
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })))),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== version) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.search = '';
  url.hash = '';
  if (!urls.includes(url.href)) return;
  event.respondWith(
    caches.open(version).then(async (cache) => {
      const cached = await cache.match(url.href);
      if (!cached) return fetch(req);
      const range = req.headers.get('range');
      if (!range || !url.pathname.endsWith('.mp3')) return cached;
      // Some mobile browsers request a probe and then byte ranges for audio.
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) return cached;
      const bytes = await cached.arrayBuffer(),
        size = bytes.byteLength;
      const first = Number(match[1]),
        last = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      if (first > last)
        return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
      return new Response(bytes.slice(first, last + 1), {
        status: 206,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Accept-Ranges': 'bytes',
          'Content-Length': String(last - first + 1),
          'Content-Range': 'bytes ' + first + '-' + last + '/' + size,
        },
      });
    }),
  );
});
