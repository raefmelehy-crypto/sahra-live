/* Sahra (سهرة) — Offline-First PWA Service Worker */

const CACHE_NAME = "sahra-pwa-v1";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./styles/app.css",
  "./js/app.js",
  "./js/catalog.js",
  "./js/gemini.js",
  "./js/storage.js",
  "./js/utils.js",
  "./js/views/tonight.js",
  "./js/views/library.js",
  "./js/views/detail.js",
  "./js/views/challenge.js",
  "./js/views/myspace.js",
  "./assets/icons/favicon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/art/logo.webp",
  "./assets/art/hero-cinema.webp",
  "./assets/art/challenge.webp",
  "./assets/art/espionage.webp",
  "./assets/art/mystery.webp",
  "./assets/art/comedy.webp",
  "./assets/art/drama.webp",
  "./titles/index.json",
  "./titles/the-night-of.json",
  "./titles/sharp-objects.json",
  "./titles/black-bird.json",
  "./titles/dopesick.json",
  "./titles/the-honourable-woman.json",
  "./titles/state-of-play.json",
  "./titles/years-and-years.json",
  "./titles/mr-bates-vs-the-post-office.json",
  "./titles/say-nothing.json",
  "./titles/the-innocent.json",
  "./titles/giri-haji.json",
  "./titles/the-heavy-water-war.json",
  "./titles/the-trauma-code.json",
  "./titles/move-to-heaven.json",
  "./titles/every-week-has-a-friday.json",
  "./titles/the-lives-of-others.json",
  "./titles/incendies.json",
  "./titles/anatomy-of-a-fall.json",
  "./titles/memories-of-murder.json",
  "./titles/the-secret-in-their-eyes.json",
  "./titles/the-handmaiden.json",
  "./titles/sicario.json",
  "./titles/wild-tales.json",
  "./titles/another-round.json",
  "./titles/in-bruges.json",
  "./titles/the-holdovers.json",
  "./titles/monster-2023.json",
  "./titles/a-separation.json",
  "./titles/diamond-dust.json",
  "./titles/the-insult.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept Gemini API calls
  if (url.hostname.includes("generativelanguage.googleapis.com")) return;

  // Same-origin: cache-first with background refresh
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
