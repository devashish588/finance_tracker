// scripts/precache.mjs fills in both values after each build.
const CACHE = `galla-${"dev"}`
const FILES = []

self.addEventListener("install", (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)))
})
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("galla-") && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())),
)
// Files with a hash in their name never change: cache first. Everything else: network first, so updates arrive.
self.addEventListener("fetch", (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return
  if (url.pathname.startsWith("/_next/static/")) e.respondWith(caches.match(request).then((hit) => hit || fetch(request)))
  else e.respondWith(fetch(request).catch(async () => (await caches.match(request.mode === "navigate" ? "/" : request)) || Response.error()))
})
