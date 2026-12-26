// 離線快取。更新網站內容後，請把 VERSION 改成新的字串，使用者才會拿到新版。
const VERSION = 'elevator-v2';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css',
  ...['main', 'config', 'content', 'batch', 'lift', 'elevator', 'building', 'people', 'physics', 'displays', 'audio', 'tour', 'ui', 'plaza', 'dispatch'].map(f => `js/${f}.js`),
  ...['three', 'gsap', 'tone', 'rapier'].map(f => `vendor/${f}.min.js`),
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('elevator-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).catch(() => caches.match('index.html'))); return; }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(r, copy)); } return res; })));
});
