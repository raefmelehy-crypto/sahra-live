/**
 * Sahra (سهرة) — Screen 1: سهرة الليلة (اليوم)
 */

import { pickTonightCandidates } from "../catalog.js";
import { loadState, updateTitleEntry } from "../storage.js";
import {
  bdi,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  moodLabelAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

let pickerState = {
  format: "movie", // "movie" | "limited_series"
  mood: "all", // "all" | "espionage" | "mystery" | "comedy" | "drama"
  index: 0,
};

export function renderTonightView(container, titles) {
  const state = loadState();
  const candidates = pickTonightCandidates(titles, pickerState, state.entries);
  const safeIdx = candidates.length ? pickerState.index % candidates.length : 0;
  const pick = candidates[safeIdx] || titles[0];

  const topGems = [...titles]
    .filter((t) => t.challenge_tier === "gem")
    .sort((a, b) => b.imdb_rating - a.imdb_rating)
    .slice(0, 10);

  const seenCount = Object.values(state.entries).filter((e) => e.status === "seen").length;
  const pickEntry = state.entries[pick.slug] || {};

  container.innerHTML = `
    <section class="hero-card" aria-label="ترحيب سهرة الليلة">
      <div class="hero-media">
        <img src="./assets/art/hero-cinema.webp" alt="مشهد سينمائي ثلاثي الأبعاد لسهرة الليلة" />
        <div class="hero-overlay">
          <div class="badge-row">
            <span class="badge badge-shield">🛡️ بدون حرق النهاية</span>
            <span class="badge badge-gold">⭐ ${toArabicDigits(titles.length)} جوهرة مختارة</span>
          </div>
          <h1>سهرة الليلة على مزاجك</h1>
          <p>أفلام عالمية وعربية ومسلسلات قصيرة (موسم واحد فقط من ٤ إلى ١٠ حلقات) — مُنتقاة بدقة ومستبعد منها كل اللي شفته قبل كده.</p>
        </div>
      </div>
    </section>

    <section class="section-block panel" aria-labelledby="picker-heading">
      <div class="section-head">
        <div>
          <h2 id="picker-heading" class="section-title">اختار سهرتك حسب وقتك</h2>
          <p class="section-sub">عندك ساعتين النهاردة ولا ويكند كامل؟ اختار المدة والمزاج وخد ترشيح فوري.</p>
        </div>
      </div>

      <div class="picker-controls">
        <div class="picker-row" role="group" aria-label="الوقت المتاح">
          <button type="button" class="chip ${pickerState.format === "movie" ? "is-active" : ""}" data-pick-format="movie">
            🎬 فيلم في ساعتين (${toArabicDigits(titles.filter((t) => t.type === "movie").length)})
          </button>
          <button type="button" class="chip ${pickerState.format === "limited_series" ? "is-active" : ""}" data-pick-format="limited_series">
            📺 ميني سيريز للويكند (${toArabicDigits(titles.filter((t) => t.type === "limited_series").length)})
          </button>
        </div>

        <div class="chip-scroll" role="group" aria-label="المزاج السينمائي">
          ${[
            ["all", "✨ كل الأجواء"],
            ["espionage", "🕵️ مخابرات وجاسوسية"],
            ["mystery", "🔑 غموض وتويستات"],
            ["comedy", "☕ كوميديا ذكية"],
            ["drama", "🏮 دراما إنسانية وعربي"],
          ]
            .map(
              ([val, label]) =>
                `<button type="button" class="chip ${pickerState.mood === val ? "is-active" : ""}" data-pick-mood="${val}">${label}</button>`
            )
            .join("")}
        </div>
      </div>

      <article class="spotlight-card" aria-label="الترشيح المقترح لليلة">
        <div class="spotlight-art">
          <img src="./${escapeHtml(pick.artwork)}" alt="" loading="lazy" />
          <span class="spotlight-imdb">★ ${formatScoreAr(pick.imdb_rating)} <bdi dir="ltr">IMDb</bdi></span>
        </div>
        <div class="spotlight-body">
          <div class="badge-row">
            <span class="badge badge-burgundy">${formatTypeBadgeAr(pick)}</span>
            <span class="badge badge-gold">${escapeHtml(pick.school)}</span>
            <span class="badge badge-shield">🛡️ بدون حرق</span>
          </div>
          <h3 class="spotlight-title-ar">${escapeHtml(pick.title_ar)}</h3>
          <div class="spotlight-title-en">${bdi(pick.title_en)} · ${toArabicDigits(pick.year)} · ${formatDurationAr(pick)}</div>
          <p class="spotlight-pitch">${escapeHtml(pick.why_worth_your_night)}</p>
          <div class="verdict-box">💡 ${escapeHtml(pick.watch_context.tonight_verdict_ar)}</div>
          <div class="spotlight-actions">
            <a href="#/title/${encodeURIComponent(pick.slug)}" class="btn btn-primary">افتح تفاصيل العمل</a>
            <button type="button" class="btn btn-secondary" id="btn-shuffle-pick">🎲 اقترحلي غيره</button>
            <button type="button" class="btn btn-ghost" id="btn-quick-interest" data-slug="${escapeHtml(pick.slug)}">
              ${pickEntry.status === "interested" ? "✓ في قائمة يشدّني" : "🎬 يشدّني للسهرة"}
            </button>
          </div>
        </div>
      </article>
    </section>

    <section class="section-block" aria-labelledby="gems-heading">
      <div class="section-head">
        <div>
          <h2 id="gems-heading" class="section-title">معرض أقوى الجواهر</h2>
          <p class="section-sub">أعمال عالمية وعربية ثقيلة غالباً عدّت على الكل — اسحب يمين وشمال.</p>
        </div>
        <a href="#/library" class="btn btn-ghost">المكتبة كلها ←</a>
      </div>

      <div class="gems-carousel" role="list">
        ${topGems
          .map(
            (g) => `
          <a href="#/title/${encodeURIComponent(g.slug)}" class="gem-slide" role="listitem">
            <div class="gem-slide-art">
              <img src="./${escapeHtml(g.artwork)}" alt="" loading="lazy" />
              <span class="spotlight-imdb">★ ${formatScoreAr(g.imdb_rating)}</span>
              <span class="card-type-pill">${g.type === "limited_series" ? `${toArabicDigits(g.episodes)} حلقات` : "فيلم"}</span>
            </div>
            <div class="gem-slide-body">
              <div class="badge-row">
                <span class="badge badge-gold">${escapeHtml(g.school)}</span>
                <span class="badge badge-muted">${moodLabelAr(g.mood)}</span>
              </div>
              <h3 class="gem-slide-title">${escapeHtml(g.title_ar)}</h3>
              <div class="gem-slide-en">${bdi(g.title_en)}</div>
              <div class="gem-slide-meta">${toArabicDigits(g.year)} · ${escapeHtml(g.awards_badge)}</div>
            </div>
          </a>
        `
          )
          .join("")}
      </div>
    </section>

    <section class="section-block" aria-labelledby="challenge-cta-heading">
      <div class="challenge-cta-card">
        <div class="challenge-cta-art">
          <img src="./assets/art/challenge.webp" alt="كأس وتذاكر تحدّي دودة الأفلام والمسلسلات" loading="lazy" />
        </div>
        <div class="challenge-cta-content">
          <span class="badge badge-gold" style="width: fit-content;">🏆 تحدّي دودة الأفلام والمسلسلات</span>
          <h2 id="challenge-cta-heading">شفته ولا لسه؟ اختبر نفسك وصحابك!</h2>
          <p>قيّم اللي شفته من القائمة بتقييم دقيق من ١٠ بكسور عشرية، رشّح أعمال مش في القائمة، وابعت النتيجة في رسالة واتساب جاهزة بضغطة واحدة.
            ${seenCount > 0 ? `سجلت حتى الآن ${toArabicDigits(seenCount)} من ${toArabicDigits(titles.length)}.` : ""}
          </p>
          <div class="spotlight-actions">
            <a href="#/challenge" class="btn btn-burgundy">ابدأ التحدّي الآن 🏆</a>
            <a href="#/library" class="btn btn-secondary">تصفح الـ ${toArabicDigits(titles.length)} عمل</a>
          </div>
        </div>
      </div>
    </section>
  `;

  container.querySelectorAll("[data-pick-format]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pickerState.format = btn.dataset.pickFormat;
      pickerState.index = 0;
      renderTonightView(container, titles);
    });
  });

  container.querySelectorAll("[data-pick-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pickerState.mood = btn.dataset.pickMood;
      pickerState.index = 0;
      renderTonightView(container, titles);
    });
  });

  const shuffleBtn = container.querySelector("#btn-shuffle-pick");
  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", () => {
      pickerState.index = (pickerState.index + 1) % Math.max(1, candidates.length);
      renderTonightView(container, titles);
    });
  }

  const quickBtn = container.querySelector("#btn-quick-interest");
  if (quickBtn) {
    quickBtn.addEventListener("click", () => {
      updateTitleEntry(quickBtn.dataset.slug, { status: "interested" });
      showToast("تمت الإضافة لقائمة «يشدّني للسهرة» 🎬");
      renderTonightView(container, titles);
    });
  }
}
