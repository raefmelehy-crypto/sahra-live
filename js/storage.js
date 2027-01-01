/**
 * Sahra (سهرة) — Local Persistence Layer v2
 * SECURITY: Gemini API key is kept in an isolated device-only key and NEVER exported in JSON backups.
 */

import { clampRating } from "./utils.js";

const STATE_KEY = "sahra_state_v1";
const THEME_KEY = "sahra_theme_v1";
const GEMINI_DEVICE_KEY = "sahra_gemini_key_device_only";
const META_KEY = "sahra_client_meta_v2";

function defaultState() {
  return {
    version: 3,
    entries: {}, // slug -> { status: 'seen'|'interested'|'skip', rating: 1.0..10.0|null, note: '' }
    replacements: {}, // watchedSlug -> unlockedReserveSlug (strict 1-for-1 replacement)
    lastReplacement: null, // { replacedSlug, replacementSlug, at }
    nominations: [], // { id, imdb_id, imdb_rating, year, title, type, rating, note, createdAt }
    watchlist: [], // { id, title, type, note, createdAt }
    customTitles: [], // AI-generated titles matching Sahra schema (badged unverified)
    leagueFriends: [], // Local Friday League friend payloads
  };
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STATE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultState(),
      ...parsed,
      entries: parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {},
      replacements:
        parsed.replacements && typeof parsed.replacements === "object" ? parsed.replacements : {},
      lastReplacement:
        parsed.lastReplacement && typeof parsed.lastReplacement === "object"
          ? parsed.lastReplacement
          : null,
      nominations: Array.isArray(parsed.nominations) ? parsed.nominations : [],
      watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
      customTitles: Array.isArray(parsed.customTitles) ? parsed.customTitles : [],
      leagueFriends: Array.isArray(parsed.leagueFriends) ? parsed.leagueFriends : [],
    };
  } catch {
    return defaultState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function loadClientMeta(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveClientMeta(patch, storage = globalThis.localStorage) {
  try {
    const prev = loadClientMeta(storage);
    storage?.setItem(META_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch {
    // Ignore
  }
}

export function hasUnseenCatalogUpdate(catalogVersion, storage = globalThis.localStorage) {
  if (!catalogVersion) return false;
  const meta = loadClientMeta(storage);
  return meta.lastSeenCatalogVersion !== catalogVersion;
}

export function markCatalogVersionSeen(catalogVersion, storage = globalThis.localStorage) {
  if (!catalogVersion) return;
  saveClientMeta({ lastSeenCatalogVersion: catalogVersion }, storage);
}

export function needsMonthlyBackupNudge(storage = globalThis.localStorage) {
  const state = loadState(storage);
  const ratedCount = Object.values(state.entries).filter((e) => e.status === "seen").length;
  if (ratedCount < 3) return false;
  const meta = loadClientMeta(storage);
  if (!meta.lastBackupAt) return true;
  const elapsed = Date.now() - Date.parse(meta.lastBackupAt);
  return !Number.isFinite(elapsed) || elapsed > 30 * 86400000;
}

/**
 * Update a title's local entry.
 * NOTE (v2.2): Rating is strictly OPTIONAL even when status === "seen".
 * Marking a work as "seen" without supplying a rating keeps rating === null.
 */
export function updateTitleEntry(slug, patch, storage = globalThis.localStorage) {
  const state = loadState(storage);
  const prev = state.entries[slug] || {};
  const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };

  if (Object.prototype.hasOwnProperty.call(patch || {}, "rating")) {
    next.rating = patch.rating === null || patch.rating === "" ? null : clampRating(patch.rating);
  } else if (prev.rating !== undefined && prev.rating !== null) {
    next.rating = clampRating(prev.rating);
  } else {
    next.rating = null;
  }

  state.entries[slug] = next;
  saveState(state, storage);
  return state;
}

export function clearTitleRating(slug, storage = globalThis.localStorage) {
  const state = loadState(storage);
  if (state.entries[slug]) {
    state.entries[slug] = {
      ...state.entries[slug],
      rating: null,
      updatedAt: new Date().toISOString(),
    };
    saveState(state, storage);
  }
  return state;
}

export function clearTitleStatus(slug, storage = globalThis.localStorage) {
  const state = loadState(storage);
  if (state.entries[slug]) {
    delete state.entries[slug].status;
    saveState(state, storage);
  }
  return state;
}

/**
 * Strict 1-for-1 Replacement Rule (v2.2):
 * - Marks `slug` as watched (`status: "seen"`) with OPTIONAL rating (null if omitted).
 * - If `slug` has NOT yet unlocked a replacement, immediately unlocks 1 unseen replacement
 *   of the SAME type (`movie -> movie`, `limited_series -> limited_series`) from `reservePool`.
 * - Never double-unlocks if the user edits rating/notes or re-clicks "seen" on the same title.
 * - Never unlocks anything for "interested" or "skip" — active stock stays constant!
 */
export function markTitleWatchedWithReplacement(
  slug,
  itemType,
  reservePool = [],
  patch = {},
  storage = globalThis.localStorage
) {
  const state = updateTitleEntry(slug, { ...patch, status: "seen" }, storage);
  if (!state.replacements || typeof state.replacements !== "object") {
    state.replacements = {};
  }

  // Already replaced earlier -> do NOT unlock another title
  if (state.replacements[slug]) {
    return {
      state,
      unlocked: null,
      alreadyReplaced: true,
      reserveExhausted: false,
      existingReplacementSlug: state.replacements[slug],
    };
  }

  const alreadyUnlocked = new Set(Object.values(state.replacements));
  const candidate = (reservePool || []).find(
    (r) =>
      r &&
      r.slug &&
      r.slug !== slug &&
      r.type === itemType &&
      !alreadyUnlocked.has(r.slug) &&
      state.entries[r.slug]?.status !== "seen"
  );

  if (!candidate) {
    return {
      state,
      unlocked: null,
      alreadyReplaced: false,
      reserveExhausted: true,
    };
  }

  state.replacements[slug] = candidate.slug;
  state.lastReplacement = {
    replacedSlug: slug,
    replacementSlug: candidate.slug,
    at: new Date().toISOString(),
  };
  saveState(state, storage);

  return {
    state,
    unlocked: candidate,
    alreadyReplaced: false,
    reserveExhausted: false,
  };
}

/**
 * Add Challenge nomination — enforces IMDb >= 7.0 hard gate when imdb_rating is supplied.
 */
export function addNomination(
  { imdb_id = "", imdb_rating = null, year = null, title, type = "movie", rating = 8.0, note = "" },
  storage = globalThis.localStorage
) {
  const trimmed = String(title || "").trim();
  if (!trimmed) return loadState(storage);
  if (imdb_rating !== null && Number(imdb_rating) < 7.0) {
    throw new Error("العمل ده تقييمه أقل من ٧.٠ على IMDb فمش هيدخل التحدّي.");
  }
  const state = loadState(storage);
  state.nominations.unshift({
    id: `nom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    imdb_id: String(imdb_id || ""),
    imdb_rating: imdb_rating !== null ? Number(imdb_rating) : null,
    year: year ? Number(year) : null,
    title: trimmed,
    type: type === "limited_series" ? "limited_series" : "movie",
    rating: clampRating(rating),
    note: String(note || "").trim(),
    createdAt: new Date().toISOString(),
  });
  saveState(state, storage);
  return state;
}

export function removeNomination(id, storage = globalThis.localStorage) {
  const state = loadState(storage);
  state.nominations = state.nominations.filter((n) => n.id !== id);
  saveState(state, storage);
  return state;
}

export function addWatchlistItem({ title, type = "movie", note = "" }, storage = globalThis.localStorage) {
  const trimmed = String(title || "").trim();
  if (!trimmed) return loadState(storage);
  const state = loadState(storage);
  state.watchlist.unshift({
    id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: trimmed,
    type: type === "limited_series" ? "limited_series" : "movie",
    note: String(note || "").trim(),
    createdAt: new Date().toISOString(),
  });
  saveState(state, storage);
  return state;
}

export function removeWatchlistItem(id, storage = globalThis.localStorage) {
  const state = loadState(storage);
  state.watchlist = state.watchlist.filter((w) => w.id !== id);
  saveState(state, storage);
  return state;
}

export function addCustomTitle(titleObj, storage = globalThis.localStorage) {
  const state = loadState(storage);
  state.customTitles = state.customTitles.filter((t) => t.slug !== titleObj.slug);
  state.customTitles.unshift(titleObj);
  saveState(state, storage);
  return state;
}

export function addLeagueFriend(friendObj, storage = globalThis.localStorage) {
  const state = loadState(storage);
  const nameKey = String(friendObj?.name || "").trim().toLowerCase();
  state.leagueFriends = state.leagueFriends.filter(
    (f) => String(f.name || "").trim().toLowerCase() !== nameKey
  );
  state.leagueFriends.unshift({
    id: `lg_${Date.now()}`,
    name: friendObj.name || "صاحبك",
    ratings: friendObj.ratings || {},
    addedAt: new Date().toISOString(),
  });
  saveState(state, storage);
  return state;
}

export function getTheme(storage = globalThis.localStorage) {
  return storage?.getItem(THEME_KEY) === "light" ? "light" : "dark";
}

export function setTheme(theme, storage = globalThis.localStorage) {
  const clean = theme === "light" ? "light" : "dark";
  storage?.setItem(THEME_KEY, clean);
  return clean;
}

/* Device-only Gemini API key — NEVER exported in backup JSON */
export function getGeminiApiKey(storage = globalThis.localStorage) {
  return storage?.getItem(GEMINI_DEVICE_KEY) || "";
}

export function setGeminiApiKey(key, storage = globalThis.localStorage) {
  const trimmed = String(key || "").trim();
  if (!trimmed) {
    storage?.removeItem(GEMINI_DEVICE_KEY);
  } else {
    storage?.setItem(GEMINI_DEVICE_KEY, trimmed);
  }
}

export function clearGeminiApiKey(storage = globalThis.localStorage) {
  storage?.removeItem(GEMINI_DEVICE_KEY);
}

/**
 * Export user data backup JSON (strictly strips any API key or credentials).
 */
export function exportBackupJson(storage = globalThis.localStorage) {
  const state = loadState(storage);
  saveClientMeta({ lastBackupAt: new Date().toISOString() }, storage);
  const safePayload = {
    app: "Sahra",
    version: 3,
    exportedAt: new Date().toISOString(),
    entries: state.entries,
    replacements: state.replacements || {},
    lastReplacement: state.lastReplacement || null,
    nominations: state.nominations,
    watchlist: state.watchlist,
    customTitles: state.customTitles,
    leagueFriends: state.leagueFriends,
  };
  return JSON.stringify(safePayload, null, 2);
}

/**
 * Import & restore user data backup JSON.
 */
export function importBackupJson(jsonText, storage = globalThis.localStorage) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("ملف النسخة الاحتياطية غير صالح");
  }
  const clean = {
    version: 3,
    entries: parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {},
    replacements:
      parsed.replacements && typeof parsed.replacements === "object" ? parsed.replacements : {},
    lastReplacement:
      parsed.lastReplacement && typeof parsed.lastReplacement === "object"
        ? parsed.lastReplacement
        : null,
    nominations: Array.isArray(parsed.nominations) ? parsed.nominations : [],
    watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
    customTitles: Array.isArray(parsed.customTitles) ? parsed.customTitles : [],
    leagueFriends: Array.isArray(parsed.leagueFriends) ? parsed.leagueFriends : [],
  };
  saveState(clean, storage);
  return clean;
}
