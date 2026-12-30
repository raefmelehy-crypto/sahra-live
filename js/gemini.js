/**
 * Sahra (سهرة) — Optional Client-Side Gemini Generator (Free Tier Key Stored On Device Only)
 */

import { getGeminiApiKey } from "./storage.js";
import { validateTitleSchema } from "./utils.js";

const ART_BY_MOOD = {
  espionage: "assets/art/espionage.webp",
  mystery: "assets/art/mystery.webp",
  comedy: "assets/art/comedy.webp",
  drama: "assets/art/drama.webp",
};

export async function generateTitleWithGemini(userTitleQuery, preferredType = "auto") {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("احفظ مفتاح Gemini المجاني الأول على جهازك من الخانة فوق.");
  }

  const cleanQuery = String(userTitleQuery || "").trim();
  if (!cleanQuery) {
    throw new Error("اكتب اسم الفيلم أو الميني سيريز اللي عايز تولّد له بطاقة.");
  }

  const prompt = `أنت محرر سينمائي مصري خبير لتطبيق «سهرة» (أفلام ومسلسلات قصيرة Limited Series من موسم واحد فقط 4-10 حلقات).
أعد لي كائن JSON صالح فقط (بدون markdown أو شرح خارجه) عن العمل: "${cleanQuery}" (النوع المطلوب إن أمكن: ${preferredType}).
قواعد صارمة:
- ممنوع حرق النهاية أو أي تويست.
- اللهجة في why_worth_your_night وwatch_context بالعامية المصرية الدافئة والمشوقة.
- لا تخمّن حقائق خاطئة؛ اذكر الحقائق الدقيقة المعروفة عن العمل.
- الحقول المطلوبة بالضبط:
{
  "slug": "english-kebab-slug",
  "title_en": "English Title",
  "title_ar": "الاسم بالعربي",
  "original_title": "Original Title",
  "type": "movie" | "limited_series",
  "year": 2022,
  "seasons": 1 (للميني سيريز فقط أو null للفيلم),
  "episodes": 6 (للميني سيريز بين 4 و10 أو null للفيلم),
  "runtime_mins": 115,
  "total_hours": 1.9,
  "director_or_creator": "Director Name",
  "country_ar": "البلد",
  "school": "بريطاني" | "أمريكي/منصات" | "كوري" | "إسباني/لاتيني" | "إسكندنافي" | "فرنسي" | "ألماني" | "ياباني" | "عربي/مصري" | "إيراني",
  "network": "المنصة أو السينما",
  "language_ar": "اللغة",
  "genres_ar": ["تصنيف ١", "تصنيف ٢"],
  "mood": "espionage" | "mystery" | "comedy" | "drama",
  "imdb_rating": 7.8,
  "awards_badge": "أبرز جائزة أو إشادة",
  "rarity_tier": "إضافة خاصة",
  "challenge_tier": "gem",
  "spoiler_free_shield": true,
  "why_worth_your_night": "فقرة مشوقة بالعامية المصرية بدون حرق",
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
  "where_to_watch": ["منصة ١", "منصة ٢"],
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
        temperature: 0.4,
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

  item.slug =
    String(item.slug || cleanQuery)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `custom-${Date.now()}`;
  item.artwork = ART_BY_MOOD[item.mood] || ART_BY_MOOD.drama;
  item.spoiler_free_shield = true;
  item.is_custom = true;

  if (item.type === "limited_series") {
    item.seasons = 1;
    item.episodes = Math.min(10, Math.max(4, Number(item.episodes) || 6));
  } else {
    item.type = "movie";
    item.seasons = null;
    item.episodes = null;
  }

  const errs = validateTitleSchema(item);
  if (errs.length > 0) {
    throw new Error(`البيانات المُولّدة غير مكتملة: ${errs[0]}`);
  }
  return item;
}
