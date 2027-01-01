/**
 * Sahra (سهرة) — Catalog Loader, Ratings Index (IMDb >= 7.0 Gate), & Filter Engine
 */

import { loadState } from "./storage.js";

let cachedCatalog = null;
let cachedReserve = null;
let cachedMeta = { version: "2027-01-01", friday_league: null };
let cachedRatingsIndex = null;
let cachedRatingsMap = null;
const detailCache = new Map();

export async function loadReservePool() {
  if (cachedReserve) return cachedReserve;
  try {
    const res = await fetch("./data/reserve.json");
    if (res.ok) {
      const data = await res.json();
      cachedReserve = Array.isArray(data.items) ? data.items : [];
      return cachedReserve;
    }
  } catch {
    // Graceful offline fallback if reserve.json unavailable
  }
  cachedReserve = [];
  return cachedReserve;
}

/**
 * Pure helper: combine base catalog + ONLY unlocked 1-for-1 reserve replacements + custom titles.
 * Locked reserve titles stay hidden until the user actually marks an active title as "seen".
 */
export function composeActiveCatalog(baseItems = [], reserveItems = [], state = {}) {
  const custom = Array.isArray(state.customTitles) ? state.customTitles : [];
  const replacements = state.replacements && typeof state.replacements === "object" ? state.replacements : {};

  // Build reverse map reserveSlug -> watchedSlug (preserving insertion order, newest first)
  const reserveBySlug = new Map((reserveItems || []).map((r) => [r.slug, r]));
  const unlockedEntries = Object.entries(replacements).reverse();
  const unlockedReserve = [];
  for (const [watchedSlug, reserveSlug] of unlockedEntries) {
    const item = reserveBySlug.get(reserveSlug);
    if (item) {
      unlockedReserve.push({
        ...item,
        is_replacement: true,
        replaced_for: watchedSlug,
      });
    }
  }

  const seen = new Set();
  const combined = [];
  for (const item of [...custom, ...unlockedReserve, ...(baseItems || [])]) {
    if (item && item.slug && !seen.has(item.slug)) {
      seen.add(item.slug);
      combined.push(item);
    }
  }
  return combined;
}

export function getReserveStats(reservePool = [], state = {}) {
  const replacements = state.replacements && typeof state.replacements === "object" ? state.replacements : {};
  const entries = state.entries && typeof state.entries === "object" ? state.entries : {};
  const unlockedSet = new Set(Object.values(replacements));
  const available = (reservePool || []).filter(
    (r) => r && !unlockedSet.has(r.slug) && entries[r.slug]?.status !== "seen"
  );
  return {
    total: (reservePool || []).length,
    unlockedCount: unlockedSet.size,
    remaining: available.length,
    remainingMovies: available.filter((r) => r.type === "movie").length,
    remainingSeries: available.filter((r) => r.type === "limited_series").length,
  };
}

export async function loadCatalog(storage = globalThis.localStorage) {
  if (!cachedCatalog) {
    let data = null;
    try {
      const res = await fetch("./data/catalog.json");
      if (res.ok) data = await res.json();
    } catch {
      // Fallback below
    }
    if (!data) {
      const res = await fetch("./titles/index.json");
      if (!res.ok) throw new Error("تعذّر تحميل مكتبة سهرة");
      data = await res.json();
    }
    cachedCatalog = Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.titles)
        ? data.titles
        : [];
    cachedMeta = {
      version: data.version || "2027-01-01",
      friday_league: data.friday_league || null,
    };
  }

  const reserve = await loadReservePool();
  const state = loadState(storage);
  return composeActiveCatalog(cachedCatalog, reserve, state);
}

export async function loadAllKnownTitles(storage = globalThis.localStorage) {
  const active = await loadCatalog(storage);
  const reserve = await loadReservePool();
  const seen = new Set(active.map((x) => x.slug));
  const out = [...active];
  for (const r of reserve) {
    if (r && r.slug && !seen.has(r.slug)) {
      seen.add(r.slug);
      out.push(r);
    }
  }
  return out;
}

export function getCatalogMeta() {
  return cachedMeta;
}

/**
 * Lazy-load offline IMDb >= 7.0 ratings index (data/ratings-index.json) for Challenge autocomplete & link verification.
 */
export async function loadRatingsIndex() {
  if (cachedRatingsIndex) return cachedRatingsIndex;
  try {
    const res = await fetch("./data/ratings-index.json");
    if (!res.ok) return [];
    const data = await res.json();
    cachedRatingsIndex = Array.isArray(data.rows) ? data.rows : [];
    cachedRatingsMap = new Map();
    for (const row of cachedRatingsIndex) {
      // [tconst, title, year, kind('m'|'s'), rating]
      cachedRatingsMap.set(row[0], {
        imdb_id: row[0],
        title: row[1],
        year: row[2],
        type: row[3] === "s" ? "limited_series" : "movie",
        rating: row[4],
      });
    }
    return cachedRatingsIndex;
  } catch {
    return [];
  }
}

export async function getRatingsIndexMap() {
  if (!cachedRatingsMap) await loadRatingsIndex();
  return cachedRatingsMap || new Map();
}

/**
 * Fast autocomplete search over IMDb >= 7.0 index (movies & limited series only).
 */
export function searchRatingsIndex(rows, query, limit = 8) {
  const q = String(query || "").trim().toLowerCase();
  if (!q || q.length < 2 || !Array.isArray(rows)) return [];
  const starts = [];
  const contains = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const titleLower = String(row[1] || "").toLowerCase();
    const idLower = String(row[0] || "").toLowerCase();
    if (titleLower.startsWith(q) || idLower === q) {
      starts.push(row);
      if (starts.length >= limit) break;
    } else if (titleLower.includes(q)) {
      if (contains.length < limit) contains.push(row);
    }
  }
  return [...starts, ...contains].slice(0, limit).map((row) => ({
    imdb_id: row[0],
    title: row[1],
    year: row[2],
    type: row[3] === "s" ? "limited_series" : "movie",
    rating: row[4],
  }));
}

export async function loadTitleBySlug(slug) {
  if (detailCache.has(slug)) return detailCache.get(slug);

  const state = loadState();
  const customHit = (state.customTitles || []).find((t) => t.slug === slug);
  if (customHit) {
    detailCache.set(slug, customHit);
    return customHit;
  }

  const all = await loadAllKnownTitles();
  const hit = all.find((t) => t.slug === slug);
  if (hit) {
    detailCache.set(slug, hit);
    return hit;
  }

  try {
    const res = await fetch(`./titles/${encodeURIComponent(slug)}.json`);
    if (res.ok) {
      const item = await res.json();
      detailCache.set(slug, item);
      return item;
    }
  } catch {
    // Fallback
  }
  return null;
}

export function isAvailableInEgypt(item) {
  return Boolean(item?.providers_eg?.verified_eg && (item?.providers_eg?.flatrate || []).length > 0);
}

export function isRecentlyAdded(item, days = 30) {
  if (item?.is_new) return true;
  if (!item?.added) return false;
  const addedMs = Date.parse(item.added);
  const metaMs = Date.parse(cachedMeta.version || "2027-01-01");
  if (!Number.isFinite(addedMs) || !Number.isFinite(metaMs)) return false;
  return metaMs - addedMs <= days * 86400000;
}

export function filterCatalog(titles, filters, entries = {}) {
  const q = String(filters.query || "").trim().toLowerCase();
  return titles.filter((t) => {
    if (filters.type && filters.type !== "all" && t.type !== filters.type) return false;
    if (filters.mood && filters.mood !== "all" && t.mood !== filters.mood) return false;
    if (filters.school && filters.school !== "all" && t.school !== filters.school) return false;

    if (filters.availableEg && !isAvailableInEgypt(t)) return false;

    if (filters.duration && filters.duration !== "all") {
      const hrs = Number(t.total_hours || 0);
      if (filters.duration === "short" && hrs > 2.2) return false;
      if (filters.duration === "medium" && (hrs <= 2.2 || hrs > 6.2)) return false;
      if (filters.duration === "weekend" && hrs <= 6.2) return false;
    }

    if (filters.status && filters.status !== "all") {
      const st = entries[t.slug]?.status || "unseen";
      if (filters.status === "active") {
        // Active unwatched recommendations: exclude anything marked as watched ("seen")!
        if (st === "seen") return false;
      } else if (filters.status !== st) {
        return false;
      }
    }

    if (q) {
      const haystack = [
        t.title_ar,
        t.title_en,
        t.original_title,
        t.country_ar,
        t.school,
        t.director_or_creator,
        ...(t.genres_ar || []),
        ...(t.providers_eg?.flatrate || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function pickTonightCandidates(titles, { format = "movie", mood = "all" }, entries = {}) {
  const matches = titles.filter((t) => {
    if (format === "movie" && t.type !== "movie") return false;
    if (format === "limited_series" && t.type !== "limited_series") return false;
    if (mood !== "all" && t.mood !== mood) return false;
    const st = entries[t.slug]?.status;
    return st !== "seen" && st !== "skip";
  });
  if (matches.length) return matches;
  const unwatchedOfFormat = titles.filter(
    (t) => (format === "all" ? true : t.type === format) && entries[t.slug]?.status !== "seen"
  );
  return unwatchedOfFormat.length
    ? unwatchedOfFormat
    : titles.filter((t) => (format === "all" ? true : t.type === format));
}
