// Cache para o app abrir rápido e sem internet. Mude VERSION a cada atualização.
// Estratégia: responde na hora com o que está guardado e atualiza em segundo plano
// (assim a biblioteca do Supabase nunca deixa de carregar por internet fraca).
const VERSION = 'v15';
const FILES = ['./', 'index.html', 'styles.css', 'temas.js', 'fonts/nunito.woff2', 'peso.js', 'historico.js', 'livro.js', 'fotos.js', 'app.js', 'sync.js', 'config.js', 'vendor/supabase-2.120.0.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Supabase e afins vão direto
  const net = fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(req, c)); }
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || net));
});
