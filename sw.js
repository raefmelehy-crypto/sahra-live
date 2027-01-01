/* Sahra (سهرة) v2.0 — Offline-First PWA Service Worker
 * - Stale-while-revalidate for data/catalog.json & data/ratings-index.json
 * - Precaches core app shell, all 34 real posters, and cinema icons for instant offline cold boot
 */

const CACHE_NAME = "sahra-pwa-v4";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./styles/app.css",
  "./js/app.js",
  "./js/catalog.js",
  "./js/compare-codec.js",
  "./js/effects.js",
  "./js/gemini.js",
  "./js/icons.js",
  "./js/storage.js",
  "./js/story-card.js",
  "./js/utils.js",
  "./js/views/tonight.js",
  "./js/views/library.js",
  "./js/views/detail.js",
  "./js/views/challenge.js",
  "./js/views/compare.js",
  "./js/views/swipe.js",
  "./js/views/myspace.js",
  "./data/catalog.json",
  "./data/reserve.json",
  "./data/ratings-index.json",
  "./titles/index.json",
  "./assets/icons/favicon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/art/logo.webp",
  "./assets/art/hero-cinema.webp",
  "./assets/art/challenge.webp",
  "./assets/art/popcorn-banner.webp",
  "./assets/art/vip-card-bg.webp",
  "./assets/art/og-popcorn-challenge.jpg",
  "./assets/art/espionage.webp",
  "./assets/art/mystery.webp",
  "./assets/art/comedy.webp",
  "./assets/art/drama.webp",
  "./assets/posters/the-night-of.webp",
  "./assets/posters/sharp-objects.webp",
  "./assets/posters/black-bird.webp",
  "./assets/posters/dopesick.webp",
  "./assets/posters/the-honourable-woman.webp",
  "./assets/posters/state-of-play.webp",
  "./assets/posters/years-and-years.webp",
  "./assets/posters/mr-bates-vs-the-post-office.webp",
  "./assets/posters/say-nothing.webp",
  "./assets/posters/the-innocent.webp",
  "./assets/posters/giri-haji.webp",
  "./assets/posters/the-heavy-water-war.webp",
  "./assets/posters/the-trauma-code.webp",
  "./assets/posters/move-to-heaven.webp",
  "./assets/posters/every-week-has-a-friday.webp",
  "./assets/posters/american-primeval.webp",
  "./assets/posters/death-by-lightning.webp",
  "./assets/posters/the-lives-of-others.webp",
  "./assets/posters/incendies.webp",
  "./assets/posters/anatomy-of-a-fall.webp",
  "./assets/posters/memories-of-murder.webp",
  "./assets/posters/the-secret-in-their-eyes.webp",
  "./assets/posters/the-handmaiden.webp",
  "./assets/posters/sicario.webp",
  "./assets/posters/wild-tales.webp",
  "./assets/posters/another-round.webp",
  "./assets/posters/in-bruges.webp",
  "./assets/posters/the-holdovers.webp",
  "./assets/posters/monster-2023.webp",
  "./assets/posters/a-separation.webp",
  "./assets/posters/diamond-dust.webp",
  "./assets/posters/the-insult.webp",
  "./assets/posters/sentimental-value.webp",
  "./assets/posters/wild-horse-nine.webp",
  "./assets/posters/band-of-brothers.webp",
  "./assets/posters/1883-series.webp",
  "./assets/posters/godless.webp",
  "./assets/posters/half-man.webp",
  "./assets/posters/the-pacific.webp",
  "./assets/posters/we-own-this-city.webp",
  "./assets/posters/the-serpent.webp",
  "./assets/posters/midnight-mass.webp",
  "./assets/posters/the-hunt-2012.webp",
  "./assets/posters/capernaum.webp",
  "./assets/posters/the-prestige.webp",
  "./assets/posters/prisoners.webp",
  "./assets/posters/three-billboards.webp",
  "./assets/posters/the-intouchables.webp",
  "./assets/posters/hamnet.webp",
  "./assets/posters/the-voice-of-hind-rajab.webp",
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

  // Never intercept Gemini API or YouTube embeds
  if (
    url.hostname.includes("generativelanguage.googleapis.com") ||
    url.hostname.includes("youtube")
  ) {
    return;
  }

  // Same-origin: stale-while-revalidate (instant offline + seamless catalog.json updates)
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
