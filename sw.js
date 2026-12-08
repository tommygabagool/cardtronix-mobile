// CardTronix phone app service worker: caches the app shell only, so the app opens fast
// and installs to the home screen.
//
// It NEVER caches API responses: the cloud functions live on another origin (Supabase) and
// return buyer addresses, so those requests aren't touched here at all.
const CACHE = "cardtronix-shell-v1";
const SCOPE = new URL(self.registration.scope).pathname; // /cardtronix-mobile/
const SHELL = ["", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"].map((p) => SCOPE + p);

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Only GETs for this app's own files. Everything else (the API, eBay photos) goes straight to the network.
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;

  if (req.mode === "navigate") {
    // Pages: network first, so updates show up; the cached shell when offline.
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(SCOPE + "index.html", copy));
          return res;
        })
        .catch(() => caches.match(SCOPE + "index.html")),
    );
    return;
  }

  // Built files have content hashes in their names, so cache-first is safe.
  if (url.pathname.startsWith(SCOPE + "assets/") || SHELL.includes(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
      ),
    );
  }
});
