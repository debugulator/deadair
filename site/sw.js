// Lets the page open offline and be installed. Always tries the network first, so an old copy never hides a new one.
const CACHE = "deadair-3"; // change the number to clear out files that no longer exist
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", e => {
  const { request: r } = e;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return; // feeds are never stored
  e.respondWith(
    fetch(r.mode === "navigate" ? r : new Request(r, { cache: "no-cache" }))
      .then(res => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          const plain = r.url.replace(/[?#].*/, ""); // one copy per file, whatever comes after the ?
          caches.open(CACHE).then(c => c.put(plain, copy));
        }
        // A page opened just before an update can ask for a file that the update removed. Its last copy still fits that page.
        return res.status === 404 ? caches.match(r, { ignoreSearch: true }).then(old => old || res) : res;
      })
      .catch(
        async err =>
          (await caches.match(r, { ignoreSearch: true })) ||
          (r.mode === "navigate" && (await caches.match("./"))) ||
          Promise.reject(err),
      ),
  );
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const go = new URL(e.notification.data?.hash || "", self.registration.scope).href;
  e.waitUntil(
    self.clients
      .matchAll({ type: "window" })
      .then(ws =>
        ws[0]
          ? ws[0].focus().then(w => w.postMessage({ hash: e.notification.data?.hash || "" }))
          : self.clients.openWindow(go),
      ),
  );
});
