/* Cache exactly this release, limited to the current Pages subdirectory.
 * Keep active clients on one coherent release until they close their tabs. */
const root = self.registration.scope;
const prefix = 'flip-lab-' + new URL(root).pathname + '-';
const version = prefix + '2.0.2';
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
  'art/bot.svg',
  'art/flip192.png',
  'art/flip512.png',
];
const absolute = (path) => new URL(path, root).href;
const core = paths.map(absolute);
const media = ['dusk.webp', 'rain.webp', 'sky.webp', 'orbit.mp3'].map((f) => absolute('art/' + f));
const urls = new Set([...core, ...media]);

// Only the small, versioned application is required for activation. Reuse
// the first page load where possible. On update, refresh the entire core.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      const update = !!self.registration.active;
      const requests = core.map(
        (url) =>
          new Request(url, {
            cache: update || url === root || url.endsWith('/index.html') ? 'reload' : 'default',
          }),
      );
      try {
        await cache.addAll(requests);
      } catch {
        // addAll is atomic. One broken response must not install a partial app.
        await cache.addAll(core.map((url) => new Request(url, { cache: 'reload' })));
      }
      // These four files are byte-identical in the two adjacent releases.
      // Avoid a second download and keep them available after an offline restart.
      if (update && version === prefix + '2.0.2') {
        const previous = prefix + '2.0.1';
        if (await caches.has(previous)) {
          const old = await caches.open(previous);
          for (const url of media) {
            try {
              const item = await old.match(url);
              if (item?.status === 200) await cache.put(url, item);
            } catch {
              // Low storage must not block activation. prepareMedia can retry later.
            }
          }
        }
      }
    })(),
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

// Download missing media after activation. Tabs share a single queue.
let preparing;
async function prepareMedia() {
  const cache = await caches.open(version);
  const queue = media.slice();
  async function next() {
    while (queue.length) {
      const url = queue.shift();
      if (await cache.match(url)) continue;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 65000);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (res.status === 200) await cache.put(url, res);
      } catch {
        // A subsequent visit, reconnect or manual retry picks up missing files.
      } finally {
        clearTimeout(timer);
      }
    }
  }
  await Promise.all([next(), next()]);
  const stored = new Set((await cache.keys()).map((r) => r.url));
  return media.every((url) => stored.has(url));
}
self.addEventListener('message', (event) => {
  if (event.data !== 'flip:prepare-media') return;
  if (!preparing) {
    preparing = prepareMedia()
      .catch(() => false)
      .finally(() => {
        preparing = null;
      });
  }
  event.waitUntil(
    preparing.then((complete) => {
      event.source?.postMessage({ type: 'flip:offline', complete });
    }),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.search = '';
  url.hash = '';
  if (!urls.has(url.href)) return;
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
