// Keeps the site working without a connection. The engines in vendor/ are big and rarely change, so they are
// kept after the first use. Change the number when vendor/ is rebuilt.
const ENGINES = 'engines-1', PAGES = 'pages-1'
addEventListener('install', () => skipWaiting())
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== ENGINES && k !== PAGES) await caches.delete(k); await clients.claim() })()))
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), home = new URL('./', location)
  if (q.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(home.pathname) || q.headers.has('range')) return
  const keep = async (name, r) => { if (r.status === 200) try { await (await caches.open(name)).put(q, r.clone()) } catch { } } // no room is fine
  if (u.pathname.startsWith(home.pathname + 'vendor/')) e.respondWith((async () => {
    const old = await (await caches.open(ENGINES)).match(q); if (old) return old
    const r = await fetch(q); if (r.status === 200) { const c = r.clone(); e.waitUntil(caches.open(ENGINES).then(x => x.put(q, c)).catch(() => { })) } return r
  })())
  else e.respondWith((async () => { try { const r = await fetch(q, { cache: 'no-cache' }); await keep(PAGES, r); return r } catch (x) { const old = await caches.match(q, { ignoreSearch: true }); if (old) return old; throw x } })())
})
