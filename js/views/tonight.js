/**
 * Sahra (سهرة) v2.0 — Screen 1: سهرة الليلة (اليوم)
 * - Full-bleed Ken Burns cinema hero on real backdrop with pre-extracted --glow & 1 clear CTA «افتح السهرة»
 * - «وصل جديد في سهرة» horizontal poster strip (added within 30 days)
 * - Film-strip CSS dividers between sections
 * - Real 2:3 poster cards with ambient --glow + 3D pointer tilt (max 6 deg) + single «اختيار سهرة» badge
 * - Quick 3-Second Swipe Picker & Taste Twin CTAs
 */

import { getReserveStats, isRecentlyAdded, pickTonightCandidates } from "../catalog.js";
import {
  attachPointerTilt,
  paletteStyleAttr,
  resolveBackdropUrl,
  resolvePosterUrl,
} from "../effects.js";
import { icon } from "../icons.js";
import {
  loadState,
  markTitleWatchedWithReplacement,
  updateTitleEntry,
} from "../storage.js";
import {
  bdi,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

let pickerState = {
  format: "movie",
  mood: "all",
  index: 0,
};

let heroIndex = 0;

export function renderTonightView(
  container,
  titles,
  { meta = {}, isFreshUpdate = false, reservePool = [], onCatalogMutated = null } = {}
) {
  const state = loadState();
  if (!titles.length) {
    container.innerHTML = `<div class="empty-state"><p>جاري تحميل مكتبة سهرة...</p></div>`;
    return;
  }

  // Active unwatched stock ONLY (retire anything marked "seen" so stock stays clean & constant!)
  const activeStock = titles.filter((t) => state.entries[t.slug]?.status !== "seen");
  const effectivePool = activeStock.length ? activeStock : titles;
  const reserveStats = getReserveStats(reservePool, state);

  // Latest unlocked 1-for-1 replacement banner info
  const lastRep = state.lastReplacement || null;
  const lastRepNewItem = lastRep
    ? titles.find((t) => t.slug === lastRep.replacementSlug) ||
      reservePool.find((t) => t.slug === lastRep.replacementSlug)
    : null;
  const lastRepOldItem = lastRep
    ? titles.find((t) => t.slug === lastRep.replacedSlug)
    : null;

  // Hero pool: prioritize freshly unlocked replacements, fresh 2025-2026 & Sahra Top 10 picks (all unwatched!)
  const heroPool = effectivePool.filter((t) => t.is_replacement || t.is_new || t.is_sahra_pick);
  const heroItem = heroPool[heroIndex % Math.max(1, heroPool.length)] || effectivePool[0];

  // Newly added within 30 days ("جديد السهرة") + unlocked replacements
  const freshTitles = effectivePool.filter((t) => t.is_replacement || isRecentlyAdded(t, 30));

  // Top 10 Sahra Picks carousel (unwatched active picks)
  const sahraPicks = effectivePool.filter((t) => t.is_sahra_pick);

  // Instant tonight picker
  const candidates = pickTonightCandidates(effectivePool, pickerState, state.entries);
  const safeIdx = candidates.length ? pickerState.index % candidates.length : 0;
  const pick = candidates[safeIdx] || effectivePool[0];
  const pickEntry = state.entries[pick.slug] || {};

  const seenCount = Object.values(state.entries).filter((e) => e.status === "seen").length;

  container.innerHTML = `
    <!-- Full-Bleed Ken Burns Cinema Hero -->
    <section
      class="cinema-hero"
      style="${paletteStyleAttr(heroItem)}"
      aria-label="سهرة الليلة السينمائية"
    >
      <div class="cinema-hero-bg">
        <img
          src="${escapeHtml(resolveBackdropUrl(heroItem, "w1280"))}"
          alt=""
          class="ken-burns-img"
          decoding="async"
        />
        <div class="cinema-hero-scrim"></div>
      </div>

      <div class="cinema-hero-content">
        <div class="cinema-hero-meta-top">
          <span class="badge badge-shield">${icon("shield", "ico-xs")} بدون حرق</span>
          ${heroItem.is_replacement ? `<span class="badge badge-replacement">بديل جديد من المخزون</span>` : ""}
          ${heroItem.is_new ? `<span class="badge badge-new">وصل جديد · ${toArabicDigits(heroItem.year)}</span>` : ""}
          ${heroItem.is_sahra_pick ? `<span class="badge badge-gold">اختيار سهرة</span>` : ""}
          ${heroItem.imdb_rating ? `<span class="badge badge-imdb">${icon("star", "ico-xs")} ${formatScoreAr(heroItem.imdb_rating)} <bdi dir="ltr">IMDb</bdi></span>` : ""}
        </div>

        <h1 class="cinema-hero-title">${escapeHtml(heroItem.title_ar)}</h1>
        <div class="cinema-hero-sub">
          ${bdi(heroItem.title_en)} · ${formatTypeBadgeAr(heroItem)} · ${formatDurationAr(heroItem)} · ${escapeHtml(heroItem.school)}
        </div>
        <p class="cinema-hero-verdict">${escapeHtml(heroItem.watch_context?.tonight_verdict_ar || "")}</p>

        <div class="cinema-hero-actions">
          <a href="#/title/${encodeURIComponent(heroItem.slug)}" class="btn btn-primary btn-hero-cta">
            افتح السهرة
          </a>
          <button type="button" class="btn btn-glass-subtle" id="btn-next-hero" aria-label="عرض عمل آخر في الواجهة">
            ${icon("shuffle", "ico-sm")} غيّر الواجهة
          </button>
        </div>
      </div>
    </section>

    ${
      lastRepNewItem && reserveStats.unlockedCount > 0
        ? `
      <!-- Smart 1-for-1 Replacement Banner -->
      <section class="section-block" aria-label="تحديث التبديل الذكي للمخزون">
        <div class="replacement-banner" style="${paletteStyleAttr(lastRepNewItem)}">
          <a href="#/title/${encodeURIComponent(lastRepNewItem.slug)}" class="replacement-banner-thumb">
            <img src="${escapeHtml(resolvePosterUrl(lastRepNewItem, "w342"))}" alt="${escapeHtml(lastRepNewItem.title_ar)}" />
          </a>
          <div class="replacement-banner-body">
            <div class="badge-row" style="margin-bottom:4px;">
              <span class="badge badge-replacement">تبديل ذكي ١ قصاد ١</span>
              <span class="badge badge-muted">المخزون ثابت: ${toArabicDigits(activeStock.length)} عمل</span>
            </div>
            <div class="replacement-banner-title">
              ${
                lastRepOldItem
                  ? `✓ شفت «${escapeHtml(lastRepOldItem.title_ar)}» ← بدّلناهولك بـ <strong>${escapeHtml(lastRepNewItem.title_ar)}</strong>`
                  : `انفتحلك بديل جديد: <strong>${escapeHtml(lastRepNewItem.title_ar)}</strong>`
              }
            </div>
            <div class="helper-text" style="margin:2px 0 0;">
              تم استبدال ${toArabicDigits(reserveStats.unlockedCount)} عمل شفته · متبقي ${toArabicDigits(reserveStats.remaining)} بديل جاهز في الاحتياطي (${toArabicDigits(reserveStats.remainingMovies)} فيلم · ${toArabicDigits(reserveStats.remainingSeries)} ميني سيريز).
            </div>
          </div>
          <a href="#/title/${encodeURIComponent(lastRepNewItem.slug)}" class="btn btn-primary btn-compact">
            افتح البديل
          </a>
        </div>
      </section>
    `
        : ""
    }

    ${
      freshTitles.length > 0
        ? `
      <!-- «جديد السهرة» Strip (Added within 30 days + newly unlocked replacements) -->
      <section class="section-block" aria-labelledby="fresh-heading">
        <div class="section-head">
          <div>
            <div class="badge-row" style="margin-bottom:4px;">
              <span class="badge badge-new">${isFreshUpdate ? "تحديث جديد · " : ""}وصل ${toArabicDigits(freshTitles.length)} جديد</span>
              ${meta.version ? `<span class="helper-text" style="margin:0;">المخزون النشط: ${toArabicDigits(activeStock.length)} عمل</span>` : ""}
            </div>
            <h2 id="fresh-heading" class="section-title">جديد السهرة وبدائلك المفتوحة</h2>
          </div>
          <a href="#/swipe" class="btn btn-secondary btn-compact">
            ${icon("swipe", "ico-sm")} سحب ٣ ثوانٍ
          </a>
        </div>

        <div class="poster-strip" role="list">
          ${freshTitles
            .map(
              (item) => `
            <a
              href="#/title/${encodeURIComponent(item.slug)}"
              class="poster-tile tilt-card"
              style="${paletteStyleAttr(item)}"
              role="listitem"
            >
              <div class="poster-frame" data-vt-slug="${escapeHtml(item.slug)}">
                <img
                  src="${escapeHtml(resolvePosterUrl(item, "w342"))}"
                  alt="${escapeHtml(item.title_ar)}"
                  loading="eager"
                  decoding="async"
                />
                <span class="poster-score">${icon("star", "ico-xs")} ${formatScoreAr(item.imdb_rating)}</span>
                <span class="poster-corner-pill ${item.is_replacement ? "is-replacement" : "is-new"}">${item.is_replacement ? "بديل جديد" : "جديد"}</span>
                <div class="tilt-glint" aria-hidden="true"></div>
              </div>
              <div class="poster-caption">
                <div class="poster-title">${escapeHtml(item.title_ar)}</div>
                <div class="poster-meta">${toArabicDigits(item.year)} · ${formatTypeBadgeAr(item)}</div>
              </div>
            </a>
          `
            )
            .join("")}
        </div>
      </section>
    `
        : ""
    }

    <div class="film-strip-divider" aria-hidden="true"></div>

    <!-- Quick Interactive Picker -->
    <section class="section-block panel" aria-labelledby="picker-heading">
      <div class="section-head">
        <div>
          <h2 id="picker-heading" class="section-title">اختار سهرتك حسب وقتك</h2>
          <p class="section-sub">
            المخزون النشط ثابت على <strong>${toArabicDigits(activeStock.length)}</strong> عمل — مفيش زحمة اقتراحات، وأول ما تقول «شفته» بيتبدّل فوراً ببديل جديد من الاحتياطي (${toArabicDigits(reserveStats.remaining)} جاهز).
          </p>
        </div>
      </div>

      <div class="picker-controls">
        <div class="picker-row" role="group" aria-label="الوقت المتاح">
          <button type="button" class="chip ${pickerState.format === "movie" ? "is-active" : ""}" data-pick-format="movie">
            فيلم في ساعتين (${toArabicDigits(effectivePool.filter((t) => t.type === "movie").length)})
          </button>
          <button type="button" class="chip ${pickerState.format === "limited_series" ? "is-active" : ""}" data-pick-format="limited_series">
            ميني سيريز للويكند (${toArabicDigits(effectivePool.filter((t) => t.type === "limited_series").length)})
          </button>
        </div>

        <div class="chip-scroll" role="group" aria-label="المزاج السينمائي">
          ${[
            ["all", "كل الأجواء"],
            ["espionage", "مخابرات وجاسوسية"],
            ["mystery", "غموض وتشويق"],
            ["comedy", "كوميديا ذكية"],
            ["drama", "دراما إنسانية"],
          ]
            .map(
              ([val, label]) =>
                `<button type="button" class="chip ${pickerState.mood === val ? "is-active" : ""}" data-pick-mood="${val}">${label}</button>`
            )
            .join("")}
        </div>
      </div>

      <article class="spotlight-v2" style="${paletteStyleAttr(pick)}" aria-label="الترشيح المقترح لليلة">
        <a href="#/title/${encodeURIComponent(pick.slug)}" class="spotlight-poster-link tilt-card">
          <div class="poster-frame">
            <img
              src="${escapeHtml(resolvePosterUrl(pick, "w342"))}"
              alt="${escapeHtml(pick.title_ar)}"
              loading="lazy"
              decoding="async"
            />
            <span class="poster-score">${icon("star", "ico-xs")} ${formatScoreAr(pick.imdb_rating)}</span>
            ${pick.is_replacement ? `<span class="poster-corner-pill is-replacement">بديل جديد</span>` : ""}
            <div class="tilt-glint" aria-hidden="true"></div>
          </div>
        </a>
        <div class="spotlight-body">
          <div class="badge-row">
            <span class="badge badge-burgundy">${formatTypeBadgeAr(pick)}</span>
            <span class="badge badge-muted">${escapeHtml(pick.school)}</span>
            ${pick.is_replacement ? `<span class="badge badge-replacement">بديل جديد</span>` : ""}
            ${pick.is_sahra_pick ? `<span class="badge badge-gold">اختيار سهرة</span>` : ""}
          </div>
          <h3 class="spotlight-title-ar">${escapeHtml(pick.title_ar)}</h3>
          <div class="spotlight-title-en">${bdi(pick.title_en)} · ${toArabicDigits(pick.year)} · ${formatDurationAr(pick)}</div>
          <p class="spotlight-pitch">${escapeHtml(pick.why_worth_your_night)}</p>
          <div class="verdict-box">${escapeHtml(pick.watch_context?.tonight_verdict_ar || "")}</div>
          <div class="spotlight-actions">
            <a href="#/title/${encodeURIComponent(pick.slug)}" class="btn btn-primary">افتح السهرة</a>
            <button type="button" class="btn btn-secondary" id="btn-shuffle-pick">
              ${icon("shuffle", "ico-sm")} اقترحلي غيره
            </button>
            <button type="button" class="btn btn-ghost" id="btn-quick-seen" data-slug="${escapeHtml(pick.slug)}" data-type="${escapeHtml(pick.type)}" data-title="${escapeHtml(pick.title_ar)}">
              ${icon("check", "ico-sm")} شفته (بدّله بجديد)
            </button>
            <button type="button" class="btn btn-ghost" id="btn-quick-interest" data-slug="${escapeHtml(pick.slug)}">
              ${pickEntry.status === "interested" ? `${icon("check", "ico-sm")} في يشدّني` : "يشدّني للسهرة"}
            </button>
          </div>
        </div>
      </article>
    </section>

    <div class="film-strip-divider" aria-hidden="true"></div>

    <!-- Top 10 Sahra Picks Real Poster Carousel -->
    <section class="section-block" aria-labelledby="gems-heading">
      <div class="section-head">
        <div>
          <h2 id="gems-heading" class="section-title">اختيارات سهرة الذهبية</h2>
          <p class="section-sub">أقوى أعمال في مخزونك النشط — اسحب يمين وشمال.</p>
        </div>
        <a href="#/library" class="btn btn-ghost">المكتبة كلها ←</a>
      </div>

      <div class="poster-strip" role="list">
        ${sahraPicks
          .map(
            (g) => `
          <a
            href="#/title/${encodeURIComponent(g.slug)}"
            class="poster-tile tilt-card"
            style="${paletteStyleAttr(g)}"
            role="listitem"
          >
            <div class="poster-frame">
              <img
                src="${escapeHtml(resolvePosterUrl(g, "w342"))}"
                alt="${escapeHtml(g.title_ar)}"
                loading="lazy"
                decoding="async"
              />
              <span class="poster-score">${icon("star", "ico-xs")} ${formatScoreAr(g.imdb_rating)}</span>
              <span class="poster-corner-pill is-pick">اختيار سهرة</span>
              <div class="tilt-glint" aria-hidden="true"></div>
            </div>
            <div class="poster-caption">
              <div class="poster-title">${escapeHtml(g.title_ar)}</div>
              <div class="poster-meta">${toArabicDigits(g.year)} · ${escapeHtml(g.school)}</div>
            </div>
          </a>
        `
          )
          .join("")}
      </div>
    </section>

    <div class="film-strip-divider" aria-hidden="true"></div>

    <!-- Social Feature Cards: 3-Second Swipe + Challenge & Taste Twin -->
    <section class="section-block" aria-label="أدوات سهرة التفاعلية">
      <div class="feature-duo-grid">
        <div class="panel feature-cta-card">
          <div class="badge-row" style="margin-bottom:6px;">
            <span class="badge badge-gold">${icon("swipe", "ico-xs")} سهرة في ٣ ثوانٍ</span>
          </div>
          <h2 class="section-title">مش قادر تقرر؟ اسحب البطاقات!</h2>
          <p class="section-sub" style="margin-bottom:14px;">
            ١٠ بوسترات بالحجم الكامل: يمين «يشدّني»، شمال «مش جوّي»، فوق «شفته» (ويتبدّل تلقائياً) — أو ابعت رابط «وضع الشلة»!
          </p>
          <a href="#/swipe" class="btn btn-primary">ابدأ السحب السريع</a>
        </div>

        <div class="panel feature-cta-card">
          <div class="badge-row" style="margin-bottom:6px;">
            <span class="badge badge-burgundy">${icon("trophy", "ico-xs")} تحدّي قعدة الفشار (٥ أعمال)</span>
          </div>
          <h2 class="section-title">اختبر شلّتك في دقيقة وابعت كارت VIP</h2>
          <p class="section-sub" style="margin-bottom:14px;">
            ٥ جواهر بين أفلام وميني سيريز — قيّمهم، ارسم تذكرة قعدة الفشار بالبوسترات، وقارن ذوقك برادار ٦ أذرع!
            ${seenCount > 0 ? ` (سجّلت ${toArabicDigits(seenCount)} عمل في أرشيفك)` : ""}
          </p>
          <div class="spotlight-actions">
            <a href="#/challenge" class="btn btn-burgundy">افتح قعدة الفشار</a>
            <a href="#/compare" class="btn btn-secondary">توأم الذوق</a>
          </div>
        </div>
      </div>
    </section>
  `;

  attachPointerTilt(container);

  const rerenderSelf = async () => {
    const freshList = onCatalogMutated ? await onCatalogMutated() : titles;
    renderTonightView(container, freshList, {
      meta,
      isFreshUpdate: false,
      reservePool,
      onCatalogMutated,
    });
  };

  container.querySelector("#btn-next-hero")?.addEventListener("click", () => {
    heroIndex = (heroIndex + 1) % Math.max(1, heroPool.length);
    renderTonightView(container, titles, {
      meta,
      isFreshUpdate: false,
      reservePool,
      onCatalogMutated,
    });
  });

  container.querySelectorAll("[data-pick-format]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pickerState.format = btn.dataset.pickFormat;
      pickerState.index = 0;
      renderTonightView(container, titles, {
        meta,
        isFreshUpdate: false,
        reservePool,
        onCatalogMutated,
      });
    });
  });

  container.querySelectorAll("[data-pick-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pickerState.mood = btn.dataset.pickMood;
      pickerState.index = 0;
      renderTonightView(container, titles, {
        meta,
        isFreshUpdate: false,
        reservePool,
        onCatalogMutated,
      });
    });
  });

  container.querySelector("#btn-shuffle-pick")?.addEventListener("click", () => {
    pickerState.index = (pickerState.index + 1) % Math.max(1, candidates.length);
    renderTonightView(container, titles, {
      meta,
      isFreshUpdate: false,
      reservePool,
      onCatalogMutated,
    });
  });

  container.querySelector("#btn-quick-seen")?.addEventListener("click", async (e) => {
    const { slug, type, title } = e.currentTarget.dataset;
    const res = markTitleWatchedWithReplacement(slug, type, reservePool);
    if (res.unlocked) {
      showToast(`✓ خلاص شفت «${title}»! بدّلناهولك بـ «${res.unlocked.title_ar}» من المخزون`);
    } else {
      showToast(`✓ تم نقل «${title}» لأرشيف اللي شفته`);
    }
    await rerenderSelf();
  });

  container.querySelector("#btn-quick-interest")?.addEventListener("click", (e) => {
    const slug = e.currentTarget.dataset.slug;
    updateTitleEntry(slug, { status: "interested" });
    showToast("تمت الإضافة لقائمة «يشدّني للسهرة» (المخزون كما هو)");
    renderTonightView(container, titles, {
      meta,
      isFreshUpdate: false,
      reservePool,
      onCatalogMutated,
    });
  });
}
