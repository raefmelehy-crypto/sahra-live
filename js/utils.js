/**
 * Sahra (سهرة) — Shared utilities (Arabic-Indic numerals, RTL BDI isolation, routing, WhatsApp formatting)
 */

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

export function toArabicDigits(value) {
  return String(value ?? "").replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)]);
}

export function formatScoreAr(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return "";
  return toArabicDigits(n.toFixed(1));
}

export function formatVotesAr(votes) {
  const v = Number(votes);
  if (!Number.isFinite(v) || v <= 0) return "";
  if (v >= 1000) return `${toArabicDigits(Math.round(v / 1000))} ألف صوت`;
  return `${toArabicDigits(v)} صوت`;
}

export function clampRating(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 7.5;
  return Math.round(Math.min(10, Math.max(1, n)) * 10) / 10;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function bdi(text) {
  return `<bdi dir="ltr">${escapeHtml(text)}</bdi>`;
}

export function formatDurationAr(item) {
  if (item.type === "limited_series") {
    return `${toArabicDigits(item.episodes)} حلقات · ${toArabicDigits(item.runtime_mins)} د`;
  }
  const h = Math.floor(item.runtime_mins / 60);
  const m = item.runtime_mins % 60;
  if (h > 0 && m > 0) {
    return `${toArabicDigits(h)} س ${toArabicDigits(m)} د`;
  }
  return `${toArabicDigits(item.runtime_mins)} دقيقة`;
}

export function formatTypeBadgeAr(item) {
  return item.type === "limited_series" ? "ميني سيريز" : "فيلم";
}

export function moodLabelAr(mood) {
  const map = {
    espionage: "مخابرات وجاسوسية",
    mystery: "غموض وتشويق",
    comedy: "كوميديا ذكية",
    drama: "دراما إنسانية",
  };
  return map[mood] || mood;
}

export function parseHashRoute(hashStr = "") {
  const cleaned = (hashStr || "#/tonight").replace(/^#/, "");
  const [rawPath, rawQuery] = cleaned.split("?");
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const segments = path.split("/").filter(Boolean);
  const params = new URLSearchParams(rawQuery || "");
  return {
    route: segments[0] || "tonight",
    param: segments[1] ? decodeURIComponent(segments[1]) : null,
    params,
  };
}

export const POPCORN_FIVE_SLUGS = [
  "the-night-of",
  "every-week-has-a-friday",
  "the-lives-of-others",
  "incendies",
  "wild-tales",
];

export function buildChallengeUrl(baseHref, recipientName = "", focus = "five") {
  const base = baseHref.split("#")[0];
  const params = new URLSearchParams();
  const trimmed = String(recipientName || "").trim();
  if (trimmed) params.set("to", trimmed);
  if (focus && focus !== "five") params.set("focus", focus);
  const qs = params.toString();
  return `${base}#/challenge${qs ? `?${qs}` : ""}`;
}

export function buildCompareUrl(baseHref, encodedToken) {
  const base = baseHref.split("#")[0];
  return `${base}#/compare?d=${encodeURIComponent(encodedToken)}`;
}

/**
 * Build structured Arabic WhatsApp summary of Popcorn Night Challenge results & decimal ratings.
 * Enforces IMDb >= 7.0 gate on nominations & includes optional Taste Twin comparison link!
 */
export function buildChallengeWhatsAppText({
  recipientName = "",
  focus = "five",
  titles = [],
  userEntries = {},
  nominations = [],
  compareUrl = "",
}) {
  const fiveSet = new Set(POPCORN_FIVE_SLUGS);
  const scopeTitles = titles.filter((t) => {
    if (Number(t.imdb_rating || 0) < 7.0) return false;
    if (focus === "five") return fiveSet.has(t.slug);
    if (focus === "series") return t.type === "limited_series";
    if (focus === "movies") return t.type === "movie";
    return true;
  });

  const seen = [];
  const interested = [];
  for (const t of scopeTitles) {
    const entry = userEntries[t.slug];
    if (!entry) continue;
    if (entry.status === "seen") {
      seen.push({
        title_ar: t.title_ar,
        title_en: t.title_en,
        type: t.type,
        rating: entry.rating != null ? clampRating(entry.rating) : null,
      });
    } else if (entry.status === "interested") {
      interested.push(t);
    }
  }

  seen.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  const strongPicks = seen.filter((s) => s.rating != null && s.rating >= 7.0);
  const otherSeen = seen.filter((s) => s.rating != null && s.rating < 7.0);
  const unratedSeen = seen.filter((s) => s.rating == null);

  // Filter out any nomination below IMDb 7.0
  const validNominations = (nominations || []).filter(
    (n) => n && (n.imdb_rating == null || Number(n.imdb_rating) >= 7.0)
  );

  const scopeLabel =
    focus === "five"
      ? "قعدة الفشار (٥ أعمال مختارة)"
      : focus === "series"
        ? "مسلسلات قصيرة فقط"
        : focus === "movies"
          ? "أفلام فقط"
          : "المكتبة كلها";

  const pct = scopeTitles.length ? Math.round((seen.length / scopeTitles.length) * 100) : 0;
  const lines = [];
  lines.push(
    recipientName
      ? `🍿 كارت «تحدّي قعدة الفشار» — ${recipientName}`
      : `🍿 كارت «تحدّي قعدة الفشار» (تطبيق سهرة)`
  );
  lines.push(
    `🎬 ${scopeLabel} | شفت ${toArabicDigits(seen.length)} من ${toArabicDigits(scopeTitles.length)} (${toArabicDigits(pct)}٪)`
  );

  if (strongPicks.length > 0) {
    lines.push("");
    lines.push(`⭐ ترشيحات قوية للسهرة (٧.٠ فأكثر):`);
    for (const item of strongPicks) {
      lines.push(`• ${item.title_ar} (${item.title_en}) — ${formatScoreAr(item.rating)} / ١٠`);
    }
  }

  if (otherSeen.length > 0) {
    lines.push("");
    lines.push(`✓ أعمال تانية شفتها (أقل من ٧.٠):`);
    for (const item of otherSeen) {
      lines.push(`• ${item.title_ar} (${item.title_en}) — ${formatScoreAr(item.rating)} / ١٠`);
    }
  }

  if (unratedSeen.length > 0) {
    lines.push("");
    lines.push(`✓ أعمال شفتها (بدون تقييم):`);
    for (const item of unratedSeen) {
      lines.push(`• ${item.title_ar} (${item.title_en})`);
    }
  }

  if (validNominations.length > 0) {
    lines.push("");
    lines.push(`➕ ترشيحات جديدة مش في القائمة (IMDb ٧.٠+):`);
    for (const nom of validNominations) {
      const kind = nom.type === "limited_series" ? "ميني سيريز" : "فيلم";
      const r = formatScoreAr(clampRating(nom.rating));
      const imdbTag = nom.imdb_rating ? ` [IMDb ${formatScoreAr(nom.imdb_rating)}]` : "";
      const note = nom.note ? ` — ${nom.note}` : "";
      lines.push(`• ${nom.title} (${kind}${imdbTag}) — ${r} / ١٠${note}`);
    }
  }

  if (interested.length > 0) {
    lines.push("");
    lines.push(`🎯 أعمال جديدة شدّتني وهتفرج عليها:`);
    for (const t of interested.slice(0, 12)) {
      lines.push(`• ${t.title_ar} (${t.title_en})`);
    }
    if (interested.length > 12) {
      lines.push(`• و${toArabicDigits(interested.length - 12)} أعمال تانية...`);
    }
  }

  if (compareUrl) {
    lines.push("");
    lines.push(`🔗 قارن ذوقك مع ذوقي وشوف نسبة التوافق + رادار الذوق:`);
    lines.push(compareUrl);
  }

  if (seen.length === 0 && interested.length === 0 && validNominations.length === 0) {
    lines.push("");
    lines.push("لسه ما سجلتش اختياراتي في التحدّي — هبدأ حالاً!");
  }

  return lines.join("\n");
}

export function buildWhatsAppUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand("copy");
  ta.remove();
  return ok;
}

export function showToast(message) {
  const region = document.getElementById("toast-region");
  if (!region) return;
  region.innerHTML = "";
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

export function validateTitleSchema(item) {
  const errors = [];
  if (!item || typeof item !== "object") return ["Title must be an object"];
  const requiredStrings = [
    "slug",
    "title_en",
    "title_ar",
    "country_ar",
    "language_ar",
    "why_worth_your_night",
    "vibe_and_pace",
  ];
  for (const field of requiredStrings) {
    if (!item[field] || typeof item[field] !== "string") {
      errors.push(`Missing string field: ${field}`);
    }
  }
  if (!["limited_series", "movie"].includes(item.type)) {
    errors.push("type must be limited_series or movie");
  }
  if (item.type === "limited_series") {
    if (item.seasons !== 1) errors.push("Limited series must be 1 season");
    if (!Number.isInteger(item.episodes) || item.episodes < 4 || item.episodes > 10) {
      errors.push("Limited series episodes must be between 4 and 10");
    }
  }
  if (item.spoiler_free_shield !== true) {
    errors.push("spoiler_free_shield must be true");
  }
  if (!Array.isArray(item.discussion_questions) || item.discussion_questions.length !== 3) {
    errors.push("discussion_questions must contain exactly 3 items");
  }
  if (!item.watch_context || !item.watch_context.tonight_verdict_ar) {
    errors.push("watch_context.tonight_verdict_ar is required");
  }
  return errors;
}
