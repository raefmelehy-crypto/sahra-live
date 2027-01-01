/**
 * Sahra (سهرة) — Serverless Social Codec (URL Hash base64url)
 * - Encodes/decodes ratings in URL # hash (never sent to any server)
 * - Enforces hard IMDb >= 7.0 gate on incoming links (rejects unverified or < 7.0 entries)
 * - Computes Taste Twin compatibility % (100 - avgDiff*10 with small-overlap penalty)
 * - Computes 6-axis Taste Radar (مخابرات، غموض، كوميديا، دراما، عربي، آسيوي)
 * - Deterministic Seeded Shuffle for Group Swipe (#/swipe?seed=...)
 */

import { clampRating } from "./utils.js";

export function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function fromBase64Url(b64) {
  const padded = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const bin = atob(padded + "=".repeat(padLen));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Encode user's rated catalog titles (and verified >= 7.0 nominations) into compact base64url string.
 * Format: { n: name, r: { slug: 8.5, ... }, m: [[imdbId, rating], ...] }
 */
export function encodeShareRatings({ name = "", entries = {}, nominations = [], catalog = [] }) {
  const validSlugs = new Set(
    catalog.filter((t) => Number(t.imdb_rating || 0) >= 7.0).map((t) => t.slug)
  );
  const r = {};
  for (const [slug, e] of Object.entries(entries || {})) {
    if (e?.status === "seen" && e.rating != null && validSlugs.has(slug)) {
      r[slug] = clampRating(e.rating);
    }
  }
  const m = [];
  for (const nom of nominations || []) {
    if (nom?.imdb_id && Number(nom.imdb_rating || 0) >= 7.0) {
      m.push([nom.imdb_id, clampRating(nom.rating ?? 8.0)]);
    }
  }
  const payload = { v: 2, r };
  if (String(name || "").trim()) payload.n = String(name).trim().slice(0, 28);
  if (m.length) payload.m = m.slice(0, 15);
  return toBase64Url(JSON.stringify(payload));
}

/**
 * Decode incoming friend ratings from URL hash and strictly enforce IMDb >= 7.0 gate.
 * Any catalog item below 7.0 or unknown slug/imdbId is dropped and counted in `rejectedCount`.
 */
export function decodeAndVerifyRatings(token, catalog = [], ratingsIndexMap = null) {
  if (!token) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(token));
    if (!parsed || typeof parsed !== "object") return null;

    const catalogBySlug = new Map(catalog.map((t) => [t.slug, t]));
    const verifiedRatings = {};
    let rejectedCount = 0;

    for (const [slug, rawScore] of Object.entries(parsed.r || {})) {
      const item = catalogBySlug.get(slug);
      if (!item || Number(item.imdb_rating || 0) < 7.0) {
        rejectedCount += 1;
        continue;
      }
      verifiedRatings[slug] = clampRating(rawScore);
    }

    const verifiedNoms = [];
    for (const pair of parsed.m || []) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const [imdbId, rawScore] = pair;
      if (ratingsIndexMap) {
        const hit = ratingsIndexMap.get(imdbId);
        if (!hit || Number(hit.rating || 0) < 7.0) {
          rejectedCount += 1;
          continue;
        }
        verifiedNoms.push({
          imdb_id: imdbId,
          title: hit.title,
          year: hit.year,
          imdb_rating: hit.rating,
          user_rating: clampRating(rawScore),
        });
      }
    }

    return {
      name: String(parsed.n || "").trim().slice(0, 28) || "صاحبك",
      ratings: verifiedRatings,
      nominations: verifiedNoms,
      rejectedCount,
    };
  } catch {
    return null;
  }
}

/**
 * Compute Taste Twin compatibility % per spec:
 * 100 - avgDiff * 10, with small-overlap penalty if common titles < 5.
 */
export function computeTasteCompatibility(myEntries = {}, friendRatings = {}, catalog = []) {
  const bySlug = new Map(catalog.map((t) => [t.slug, t]));
  const common = [];

  for (const [slug, fScore] of Object.entries(friendRatings || {})) {
    const myE = myEntries[slug];
    const item = bySlug.get(slug);
    if (!item || Number(item.imdb_rating || 0) < 7.0) continue;
    if (myE?.status === "seen" && myE.rating != null) {
      const myScore = clampRating(myE.rating);
      const diff = Math.abs(myScore - fScore);
      common.push({ item, myScore, friendScore: fScore, diff });
    }
  }

  if (common.length === 0) {
    return {
      compatibility: null,
      commonCount: 0,
      avgDiff: null,
      bestMatch: null,
      biggestClash: null,
      common: [],
    };
  }

  const avgDiff = common.reduce((s, c) => s + c.diff, 0) / common.length;
  let rawPct = 100 - avgDiff * 10;
  // Penalty when fewer than 5 shared works (3% per missing work up to 12%)
  if (common.length < 5) {
    rawPct -= (5 - common.length) * 3;
  }
  const compatibility = Math.max(5, Math.min(100, Math.round(rawPct)));

  const sortedByAgree = [...common].sort((a, b) => a.diff - b.diff || b.myScore - a.myScore);
  const sortedByClash = [...common].sort((a, b) => b.diff - a.diff);

  return {
    compatibility,
    commonCount: common.length,
    avgDiff: Math.round(avgDiff * 10) / 10,
    bestMatch: sortedByAgree[0] || null,
    biggestClash: sortedByClash[0] || null,
    common: sortedByAgree,
  };
}

export const RADAR_AXES = [
  { key: "espionage", label: "مخابرات" },
  { key: "mystery", label: "غموض" },
  { key: "comedy", label: "كوميديا" },
  { key: "drama", label: "دراما" },
  { key: "arab", label: "عربي" },
  { key: "asian", label: "آسيوي" },
];

/**
 * Derive 6-axis Taste Radar values (0..100) from ratings map (slug -> score) or entries object.
 */
export function computeTasteRadar(ratingsOrEntries = {}, catalog = []) {
  const scores = {};
  for (const [slug, val] of Object.entries(ratingsOrEntries || {})) {
    if (typeof val === "number") {
      scores[slug] = clampRating(val);
    } else if (val && typeof val === "object") {
      if (val.status === "seen") {
        scores[slug] = val.rating != null ? clampRating(val.rating) : 7.2;
      } else if (val.status === "interested") {
        scores[slug] = 7.4; // soft positive weight
      }
    }
  }

  const buckets = {
    espionage: [],
    mystery: [],
    comedy: [],
    drama: [],
    arab: [],
    asian: [],
  };

  for (const item of catalog) {
    const sc = scores[item.slug];
    if (sc == null) continue;
    if (buckets[item.mood]) buckets[item.mood].push(sc);
    if (item.school === "عربي/مصري" || item.school === "إيراني") {
      buckets.arab.push(sc);
    }
    if (item.school === "كوري" || item.school === "ياباني") {
      buckets.asian.push(sc);
    }
  }

  const result = {};
  for (const axis of RADAR_AXES) {
    const arr = buckets[axis.key];
    if (!arr.length) {
      result[axis.key] = 28; // baseline visual floor
    } else {
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
      const volumeBoost = Math.min(12, arr.length * 3);
      result[axis.key] = Math.max(20, Math.min(100, Math.round(avg * 9 + volumeBoost)));
    }
  }
  return result;
}

/**
 * Render crisp 6-axis SVG Taste Radar (supports single user or dual overlay with friend!).
 */
export function renderTasteRadarSvg(myRadar, friendRadar = null, size = 280) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const n = RADAR_AXES.length;

  const pt = (idx, pct) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const r = (Math.max(10, Math.min(100, pct)) / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const polyPoints = (radarObj) =>
    RADAR_AXES.map((a, i) => pt(i, radarObj[a.key] ?? 28).map((v) => v.toFixed(1)).join(",")).join(" ");

  const rings = [25, 50, 75, 100]
    .map((pct) => {
      const pts = RADAR_AXES.map((_, i) => pt(i, pct).map((v) => v.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${pts}" fill="none" stroke="rgba(216,174,94,0.18)" stroke-width="1"/>`;
    })
    .join("");

  const spokes = RADAR_AXES.map((_, i) => {
    const [x, y] = pt(i, 100);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(244,237,225,0.14)" stroke-width="1"/>`;
  }).join("");

  const labels = RADAR_AXES.map((a, i) => {
    const [x, y] = pt(i, 124);
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-size="12" font-weight="700" font-family="Cairo, sans-serif">${a.label}</text>`;
  }).join("");

  const myDots = RADAR_AXES.map((a, i) => {
    const [x, y] = pt(i, myRadar[a.key] ?? 28);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#ecc97f"/>`;
  }).join("");

  const friendLayer = friendRadar
    ? `
      <polygon points="${polyPoints(friendRadar)}" fill="rgba(60, 155, 114, 0.24)" stroke="#4cc38a" stroke-width="2.2" stroke-linejoin="round"/>
      ${RADAR_AXES.map((a, i) => {
        const [x, y] = pt(i, friendRadar[a.key] ?? 28);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#4cc38a"/>`;
      }).join("")}
    `
    : "";

  return `
    <svg class="radar-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="رادار الذوق السينمائي">
      ${rings}
      ${spokes}
      ${friendLayer}
      <polygon points="${polyPoints(myRadar)}" fill="rgba(216, 174, 94, 0.24)" stroke="#d8ae5e" stroke-width="2.4" stroke-linejoin="round"/>
      ${myDots}
      ${labels}
    </svg>
  `;
}

/**
 * Deterministic PRNG + shuffle for Group Swipe Seed (#/swipe?seed=...)
 */
export function seededPickDeck(catalog, seedStr, count = 10) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || "sahra");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...catalog];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export function encodeSwipeResult({ seed, name = "", likes = [], skips = [], seen = [] }) {
  return toBase64Url(JSON.stringify({ s: seed, n: String(name || "").slice(0, 24), l: likes, k: skips, w: seen }));
}

export function decodeSwipeResult(token) {
  try {
    const obj = JSON.parse(fromBase64Url(token));
    if (!obj || typeof obj !== "object") return null;
    return {
      seed: String(obj.s || ""),
      name: String(obj.n || "صاحبك"),
      likes: Array.isArray(obj.l) ? obj.l : [],
      skips: Array.isArray(obj.k) ? obj.k : [],
      seen: Array.isArray(obj.w) ? obj.w : [],
    };
  } catch {
    return null;
  }
}
