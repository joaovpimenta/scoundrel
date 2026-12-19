// Cada montagem do site mantém o próprio cache, mesmo em uma origem compartilhada.
const root = self.registration.scope
const prefix = 'scoundrel:' + root + ':'
const version = prefix + 'v3'
const files = ['index.html', 'manifest.webmanifest',
  'jogo/cartas.mjs', 'jogo/motor.mjs', 'jogo/ajuda.mjs', 'jogo/partida.mjs',
  'icons/192.png',
  'icons/512.png', 'icons/maskable.png', 'icons/apple-touch-icon.png']
const assets = new Set(files.map(file => new URL(file, root).href))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, {cache:'reload'})))
  ).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== version)
      .map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

// A mesa contém os desenhos, a lógica e o áudio. Uma nova versão entra na
// próxima abertura online, sem interromper a jogada em andamento.
async function load(request, key) {
  let response
  try {
    response = await fetch(request)
  } catch {
    return await caches.match(key, {cacheName:version}) || Response.error()
  }
  if (!response.ok) return await caches.match(key, {cacheName:version}) || response
  if (response.status === 200 && !response.redirected) {
    try {
      const cache = await caches.open(version)
      await cache.put(key, response.clone())
    } catch {
      // Falta de espaço não deve impedir o uso da resposta online.
    }
  }
  return response
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = url.hash = ''
  const key = url.href === root ? root + 'index.html' : url.href
  if (assets.has(key)) event.respondWith(load(request, key))
})
