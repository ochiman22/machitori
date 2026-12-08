// Offline cache for マチトリ. The list and version are written by tools/build-sw.mjs.
const VERSION = '255a5e130040'
const CACHE = 'machitori-' + VERSION
const PRECACHE = [
  './',
  'assets/manifest.json',
  'assets/themes/storybook/board/corner.svg',
  'assets/themes/storybook/board/event.svg',
  'assets/themes/storybook/board/harbor.webp',
  'assets/themes/storybook/board/property.svg',
  'assets/themes/storybook/board/quay.svg',
  'assets/themes/storybook/board/sight.svg',
  'assets/themes/storybook/board/start.svg',
  'assets/themes/storybook/board/stop.svg',
  'assets/themes/storybook/board/tile.svg',
  'assets/themes/storybook/buildings/inn.webp',
  'assets/themes/storybook/buildings/lighthouse.webp',
  'assets/themes/storybook/buildings/market.webp',
  'assets/themes/storybook/buildings/warehouse.webp',
  'assets/themes/storybook/characters/blue-courier-face.webp',
  'assets/themes/storybook/characters/blue-courier-standing.webp',
  'assets/themes/storybook/characters/harbor-boy-face.webp',
  'assets/themes/storybook/characters/harbor-boy-standing.webp',
  'assets/themes/storybook/dice.css',
  'assets/themes/storybook/dice/ivory-1.svg',
  'assets/themes/storybook/dice/ivory-2.svg',
  'assets/themes/storybook/dice/ivory-3.svg',
  'assets/themes/storybook/dice/ivory-4.svg',
  'assets/themes/storybook/dice/ivory-5.svg',
  'assets/themes/storybook/dice/ivory-6.svg',
  'assets/themes/storybook/dice/sea-1.svg',
  'assets/themes/storybook/dice/sea-2.svg',
  'assets/themes/storybook/dice/sea-3.svg',
  'assets/themes/storybook/dice/sea-4.svg',
  'assets/themes/storybook/dice/sea-5.svg',
  'assets/themes/storybook/dice/sea-6.svg',
  'assets/themes/storybook/screens/button.html',
  'assets/themes/storybook/screens/dialog.html',
  'assets/themes/storybook/screens/dice.html',
  'assets/themes/storybook/screens/home.html',
  'assets/themes/storybook/screens/match.html',
  'assets/themes/storybook/screens/player.html',
  'assets/themes/storybook/screens/property.html',
  'assets/themes/storybook/screens/result.html',
  'assets/themes/storybook/theme.css',
  'assets/themes/storybook/theme.json',
  'icon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-192.png',
  'icons/maskable-512.png',
  'manifest.webmanifest',
  'src/data/harbor.mjs',
  'src/game/engine.mjs',
  'src/game/storage.mjs',
  'src/motion/board.mjs',
  'src/motion/dice.mjs',
  'src/view/app.mjs',
  'src/view/art.mjs',
  'src/view/assets.mjs',
  'src/view/dice-3d.mjs',
  'src/view/sound.mjs',
]

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('machitori-') && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

// Network first so a new deploy shows up online; the cache answers when offline.
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    try {
      const response = await fetch(request)
      if (response.ok) cache.put(request, response.clone())
      return response
    } catch {
      return (await cache.match(request, { ignoreSearch: true }))
        ?? (request.mode === 'navigate' ? cache.match('./') : Response.error())
    }
  })())
})
