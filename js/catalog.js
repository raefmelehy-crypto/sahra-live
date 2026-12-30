/**
 * Sahra (سهرة) — Catalog Loader & Filter Engine
 */

import { loadState } from "./storage.js";

let cachedCatalog = null;
const detailCache = new Map();

export async function loadCatalog() {
  if (!cachedCatalog) {
    const res = await fetch("./titles/index.json");
    if (!res.ok) throw new Error("تعذّر تحميل مكتبة سهرة");
    const data = await res.json();
    cachedCatalog = Array.isArray(data.titles) ? data.titles : [];
  }
  const state = loadState();
  const custom = Array.isArray(state.customTitles) ? state.customTitles : [];
  // Merge custom titles first without duplicating slugs
  const seen = new Set();
  const combined = [];
  for (const item of [...custom, ...cachedCatalog]) {
    if (!seen.has(item.slug)) {
      seen.add(item.slug);
      combined.push(item);
    }
  }
  return combined;
}

export async function loadTitleBySlug(slug) {
  if (detailCache.has(slug)) return detailCache.get(slug);

  // Check user custom titles first
  const state = loadState();
  const customHit = (state.customTitles || []).find((t) => t.slug === slug);
  if (customHit) {
    detailCache.set(slug, customHit);
    return customHit;
  }

  // Fetch individual titles/<slug>.json (offline-cached by SW)
  try {
    const res = await fetch(`./titles/${encodeURIComponent(slug)}.json`);
    if (res.ok) {
      const item = await res.json();
      detailCache.set(slug, item);
      return item;
    }
  } catch {
    // Fallback to index cache
  }

  const all = await loadCatalog();
  const hit = all.find((t) => t.slug === slug) || null;
  if (hit) detailCache.set(slug, hit);
  return hit;
}

export function filterCatalog(titles, filters, entries = {}) {
  const q = String(filters.query || "").trim().toLowerCase();
  return titles.filter((t) => {
    if (filters.type && filters.type !== "all" && t.type !== filters.type) return false;
    if (filters.mood && filters.mood !== "all" && t.mood !== filters.mood) return false;
    if (filters.school && filters.school !== "all" && t.school !== filters.school) return false;

    if (filters.duration && filters.duration !== "all") {
      const hrs = Number(t.total_hours || 0);
      if (filters.duration === "short" && hrs > 2.2) return false;
      if (filters.duration === "medium" && (hrs <= 2.2 || hrs > 6.2)) return false;
      if (filters.duration === "weekend" && hrs <= 6.2) return false;
    }

    if (filters.status && filters.status !== "all") {
      const st = entries[t.slug]?.status || "unseen";
      if (filters.status !== st) return false;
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
  return matches.length ? matches : titles.filter((t) => (format === "all" ? true : t.type === format));
}
