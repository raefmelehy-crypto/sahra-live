/**
 * Sahra (سهرة) — Hardened Optional Client-Side Gemini Generator (P1 #14)
 * - Checks existing catalog first (returns existing verified card instead of hallucinating)
 * - Never trusts LLM for IMDb ratings or Egypt streaming providers (looks up ratings-index.json or leaves null)
 * - Marks every generated card with is_unverified_ai = true ("مُولّدة وغير مُتحقق منها")
 * - Runs structural spoiler check before returning
 */

import { loadCatalog, loadRatingsIndex, searchRatingsIndex } from "./catalog.js";
import { getGeminiApiKey } from "./storage.js";
import { validateTitleSchema } from "./utils.js";

const ART_BY_MOOD = {
  espionage: "assets/art/espionage.webp",
  mystery: "assets/art/mystery.webp",
  comedy: "assets/art/comedy.webp",
  drama: "assets/art/drama.webp",
};

const SPOILER_BLOCK = /تويست|الفصل\s+التان|الفصل\s+الثان|لعبة\s+تانية|صاعقة|هتكتشف|هتغيّر\s+حكمك|مفاجأ/iu;

export async function generateTitleWithGemini(userTitleQuery, preferredType = "auto") {
  const cleanQuery = String(userTitleQuery || "").trim();
  if (!cleanQuery) {
    throw new Error("اكتب اسم الفيلم أو الميني سيريز اللي عايز تولّد له بطاقة.");
  }

  // Step 1: Check existing verified catalog FIRST
  const catalog = await loadCatalog();
  const qNorm = cleanQuery.toLowerCase();
  const existing = catalog.find(
    (t) =>
      String(t.title_en || "").toLowerCase() === qNorm ||
      String(t.title_ar || "").toLowerCase() === qNorm ||
      String(t.original_title || "").toLowerCase() === qNorm
  );
  if (existing) {
    return { ...existing, alreadyInCatalog: true };
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("احفظ مفتاح Gemini المجاني الأول على جهازك من الخانة فوق.");
  }

  const prompt = `أنت محرر سينمائي مصري خبير لتطبيق «سهرة» (أفلام ومسلسلات قصيرة Limited Series من موسم واحد فقط 4-10 حلقات).
أعد لي كائن JSON صالح فقط (بدون markdown أو شرح خارجه) عن العمل: "${cleanQuery}" (النوع المطلوب إن أمكن: ${preferredType}).
قواعد صارمة:
- ممنوع حرق النهاية أو التلميح لوجود مفاجأة أو انقلاب أو تغيير في الأحداث.
- اللهجة في why_worth_your_night وwatch_context بالعامية المصرية الدافئة والمشوقة.
- لا تخمّن تقييم IMDb أو منصات العرض؛ اتركهما فارغين لأن التطبيق يتحقق منهما من فهرسه الرسمي.
- الحقول المطلوبة بالضبط:
{
  "slug": "english-kebab-slug",
  "title_en": "English Title",
  "title_ar": "الاسم بالعربي",
  "original_title": "Original Title",
  "type": "movie" | "limited_series",
  "year": 2022,
  "seasons": 1,
  "episodes": 6,
  "runtime_mins": 115,
  "total_hours": 1.9,
  "director_or_creator": "Director Name",
  "country_ar": "البلد",
  "school": "بريطاني" | "أمريكي/منصات" | "كوري" | "إسباني/لاتيني" | "إسكندنافي" | "فرنسي" | "ألماني" | "ياباني" | "عربي/مصري" | "إيراني",
  "language_ar": "اللغة",
  "genres_ar": ["تصنيف ١", "تصنيف ٢"],
  "mood": "espionage" | "mystery" | "comedy" | "drama",
  "awards_badge": "أبرز إشادة",
  "spoiler_free_shield": true,
  "why_worth_your_night": "فقرة مشوقة بالعامية المصرية بدون حرق أو تلميح لمفاجآت",
  "vibe_and_pace": "وصف الجو والإيقاع",
  "if_you_liked": [
    {"title": "عمل مشابه ١", "note": "سبب التشابه"},
    {"title": "عمل مشابه ٢", "note": "سبب التشابه"}
  ],
  "watch_context": {
    "when_ar": "أفضل وقت للمشاهدة",
    "with_whom_ar": "مع مين تتفرج عليه",
    "tonight_verdict_ar": "سطر صريح هل يستاهل تسهر عليه النهاردة"
  },
  "discussion_questions": ["سؤال ١ بدون حرق", "سؤال ٢ بدون حرق", "سؤال ٣ بدون حرق"]
}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.35,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`تعذّر الاتصال بـ Gemini (كود ${res.status}). تأكد من صلاحية المفتاح المجاني.`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  const item = JSON.parse(cleaned);

  // Strip any LLM-invented IMDb rating or watch providers — NEVER take them from Gemini!
  delete item.imdb_rating;
  delete item.where_to_watch;
  delete item.providers_eg;

  // Optionally match real IMDb rating strictly from our local verified ratings-index.json
  const rows = await loadRatingsIndex();
  const hits = searchRatingsIndex(rows, item.title_en || cleanQuery, 3);
  const exactHit = hits.find(
    (h) => h.title.toLowerCase() === String(item.title_en || "").toLowerCase()
  );
  item.imdb_id = exactHit ? exactHit.imdb_id : null;
  item.imdb_rating = exactHit ? exactHit.rating : null;
  item.providers_eg = {
    flatrate: [],
    rent: [],
    checked: null,
    verified_eg: false,
    note_ar: "بطاقة مُولّدة — منصات العرض في مصر غير مُتحقق منها",
  };
  item.where_to_watch = [];

  item.slug =
    String(item.slug || cleanQuery)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `custom-${Date.now()}`;
  const fallbackArt = ART_BY_MOOD[item.mood] || ART_BY_MOOD.drama;
  item.artwork = fallbackArt;
  item.poster = fallbackArt;
  item.backdrop = fallbackArt;
  item.palette = { dominant: "#2b1a28", vibrant: "#d8ae5e", muted: "#52464f" };
  item.spoiler_free_shield = true;
  item.is_custom = true;
  item.is_unverified_ai = true;
  item.is_sahra_pick = false;
  item.rarity_tier = "مُولّدة وغير مُتحقق منها";

  if (item.type === "limited_series") {
    item.seasons = 1;
    item.episodes = Math.min(10, Math.max(4, Number(item.episodes) || 6));
  } else {
    item.type = "movie";
    item.seasons = null;
    item.episodes = null;
  }

  if (SPOILER_BLOCK.test(`${item.why_worth_your_night} ${item.vibe_and_pace}`)) {
    throw new Error("البطاقة المُولّدة احتوت على تلميح لمفاجآت وتم رفضها تلقائياً — جرب تاني.");
  }

  const errs = validateTitleSchema(item);
  if (errs.length > 0) {
    throw new Error(`البيانات المُولّدة غير مكتملة: ${errs[0]}`);
  }
  return item;
}
