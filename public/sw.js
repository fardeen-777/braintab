// Minimal service worker: makes the app installable and caches the app shell for fast/offline starts.
const CACHE = 'braintab-shell-v3';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// "Share to BrainTab": park the shared text/files in a cache, then open the app, which picks them up.
async function handleShare(request) {
  const form = await request.formData();
  const cache = await caches.open('braintab-share');
  for (const k of await cache.keys()) await cache.delete(k);
  const files = form.getAll('files').filter((f) => typeof f !== 'string');
  let n = 0;
  for (const f of files) {
    await cache.put(self.registration.scope + 'shared/file-' + n++, new Response(f, {
      headers: { 'content-type': f.type || 'application/octet-stream', 'x-filename': encodeURIComponent(f.name) },
    }));
  }
  const meta = { title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '', count: n };
  await cache.put(self.registration.scope + 'shared/meta', new Response(JSON.stringify(meta)));
  return Response.redirect(self.registration.scope + '?shared=1', 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) {
    e.respondWith(handleShare(req));
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // never touch Supabase calls
  if (req.mode === 'navigate') {
    // network first, fall back to cached shell when offline
    e.respondWith(fetch(req).catch(() => caches.match('./')));
    return;
  }
  // static assets: cache first, fill cache as we go
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    })),
  );
});

// Reminder notifications sent by the server.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'BrainTab', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'BrainTab', {
    body: d.body || '', tag: d.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || '' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data && e.notification.data.url ? e.notification.data.url : '', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ('focus' in c) { c.focus(); if ('navigate' in c) c.navigate(target).catch(() => {}); return undefined; }
    }
    return self.clients.openWindow(target);
  }));
});
