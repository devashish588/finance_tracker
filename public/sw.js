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

// Reminders. The server sends { title, body, url, tag }, already in the right language.
self.addEventListener("push", (e) => {
  let w = {}
  try {
    w = e.data.json()
  } catch {}
  // An open Galla fetches the news at once.
  self.clients.matchAll({ type: "window" }).then((all) => all.forEach((c) => c.postMessage("galla-sync")))
  e.waitUntil(self.registration.showNotification(w.title || "Galla", { body: w.body || "", tag: w.tag || "galla", icon: "/icon-192.png", data: w.url || "/" }))
})
self.addEventListener("notificationclick", (e) => {
  e.notification.close()
  const url = new URL(e.notification.data || "/", location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (all) => {
      if (!all.length) return self.clients.openWindow(url)
      const page = await all[0].focus()
      return page.navigate(url).catch(() => self.clients.openWindow(url))
    }),
  )
})
