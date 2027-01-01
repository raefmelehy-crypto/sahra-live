/**
 * Sahra (سهرة) v2.0 — Title Detail Screen (#/title/<slug>)
 * - View Transitions poster morph (view-transition-name: poster-<slug>)
 * - Real backdrop + pre-extracted --glow ambient halo
 * - Click-to-Play YouTube trailer (youtube-nocookie.com, playsinline=1, mounted ONLY on click!)
 * - Lights-Out Mode («إطفاء الأنوار») with cinema letterbox bars & large pitch text
 * - Honest Egypt watch providers with JustWatch attribution & last checked date
 */

import { loadReservePool, loadTitleBySlug } from "../catalog.js";
import {
  attachPointerTilt,
  paletteStyleAttr,
  resolveBackdropUrl,
  resolvePosterUrl,
} from "../effects.js";
import { icon } from "../icons.js";
import {
  clearTitleRating,
  loadState,
  markTitleWatchedWithReplacement,
  updateTitleEntry,
} from "../storage.js";
import {
  bdi,
  buildWhatsAppUrl,
  clampRating,
  copyToClipboard,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  formatVotesAr,
  moodLabelAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

function openLightsOutModal(item) {
  document.querySelector(".lights-out-overlay")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "lights-out-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", `وضع إطفاء الأنوار — ${item.title_ar}`);
  overlay.style.cssText = paletteStyleAttr(item);

  overlay.innerHTML = `
    <div class="letterbox-bar is-top" aria-hidden="true"></div>
    <div class="lights-out-stage">
      <img src="${escapeHtml(resolveBackdropUrl(item, "w1280"))}" alt="" class="lights-out-bg ken-burns-img" />
      <div class="lights-out-scrim"></div>
      <button type="button" class="lights-out-close icon-btn" id="btn-close-lights-out" aria-label="إغلاق وضع إطفاء الأنوار">
        ${icon("close", "ico-sm")}
      </button>
      <div class="lights-out-content">
        <div class="badge-row" style="justify-content:center;margin-bottom:10px;">
          <span class="badge badge-shield">${icon("shield", "ico-xs")} بدون حرق</span>
          ${item.imdb_rating ? `<span class="badge badge-imdb">${icon("star", "ico-xs")} ${formatScoreAr(item.imdb_rating)} <bdi dir="ltr">IMDb</bdi></span>` : ""}
        </div>
        <h2 class="lights-out-title">${escapeHtml(item.title_ar)}</h2>
        <div class="lights-out-en">${bdi(item.title_en)} · ${toArabicDigits(item.year)} · ${formatDurationAr(item)}</div>
        <p class="lights-out-pitch">${escapeHtml(item.why_worth_your_night)}</p>
        <div class="lights-out-verdict">${escapeHtml(item.watch_context?.tonight_verdict_ar || "")}</div>
      </div>
    </div>
    <div class="letterbox-bar is-bottom" aria-hidden="true"></div>
  `;

  document.body.appendChild(overlay);
  document.body.classList.add("no-scroll");

  const close = () => {
    overlay.remove();
    document.body.classList.remove("no-scroll");
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);
  overlay.querySelector("#btn-close-lights-out")?.addEventListener("click", close);
}

export async function renderDetailView(
  container,
  slug,
  { reservePool = null, onCatalogMutated = null } = {}
) {
  const [item, pool] = await Promise.all([
    loadTitleBySlug(slug),
    reservePool && reservePool.length ? Promise.resolve(reservePool) : loadReservePool(),
  ]);
  if (!item) {
    container.innerHTML = `
      <div class="empty-state">
        <h1>العمل غير موجود</h1>
        <p>ممكن يكون الرابط قديم أو العنوان اتمسح من القائمة.</p>
        <a href="#/library" class="btn btn-primary">ارجع للمكتبة</a>
      </div>
    `;
    return;
  }

  let trailerMounted = false;

  const renderInner = () => {
    const state = loadState();
    const entry = state.entries[item.slug] || {};
    const hasRating = entry.rating != null;
    const ratingVal = hasRating ? clampRating(entry.rating) : 8.0;
    const isStrong = entry.status === "seen" && hasRating && ratingVal >= 7.0;

    // Look up unlocked replacement for this title if any
    const replacementSlug = state.replacements?.[item.slug] || null;
    const replacementItem = replacementSlug
      ? pool.find((r) => r.slug === replacementSlug) || null
      : null;

    const waQuestionsText = [
      `🎬 أسئلة نقاش بعد مشاهدة «${item.title_ar}» (${item.title_en}) — بدون حرق:`,
      ...item.discussion_questions.map((q, idx) => `${toArabicDigits(idx + 1)}. ${q}`),
    ].join("\n");

    const eg = item.providers_eg || {};
    const flatrate = Array.isArray(eg.flatrate) ? eg.flatrate : [];
    const rent = Array.isArray(eg.rent) ? eg.rent : [];
    const exited = Array.isArray(eg.exited) ? eg.exited : [];

    container.innerHTML = `
      <div class="detail-nav-bar">
        <a href="#/library" class="btn btn-ghost">→ رجوع للمكتبة</a>
        <button type="button" class="btn btn-secondary" id="btn-lights-out">
          ${icon("lightsOut", "ico-sm")} إطفاء الأنوار
        </button>
      </div>

      <article class="detail-stage" style="${paletteStyleAttr(item)}">
        <div class="detail-stage-bg">
          <img src="${escapeHtml(resolveBackdropUrl(item, "w1280"))}" alt="" decoding="async" />
          <div class="detail-stage-scrim"></div>
        </div>

        <div class="detail-stage-inner">
          <div class="detail-poster-col tilt-card">
            <div class="poster-frame" style="view-transition-name: poster-${escapeHtml(item.slug)}">
              <img src="${escapeHtml(resolvePosterUrl(item, "w780"))}" alt="${escapeHtml(item.title_ar)}" />
              <div class="tilt-glint" aria-hidden="true"></div>
            </div>
          </div>

          <div class="detail-hero-body">
            <div class="badge-row">
              <span class="badge badge-shield">${icon("shield", "ico-xs")} بدون حرق</span>
              ${item.is_unverified_ai ? `<span class="badge badge-ai">مُولّدة وغير مُتحقق منها</span>` : ""}
              ${item.is_replacement ? `<span class="badge badge-replacement">بديل جديد من المخزون</span>` : ""}
              ${item.is_sahra_pick ? `<span class="badge badge-gold">اختيار سهرة</span>` : ""}
              ${item.is_new ? `<span class="badge badge-new">جديد</span>` : ""}
              <span class="badge badge-burgundy">${formatTypeBadgeAr(item)}</span>
            </div>

            <h1 class="page-title" style="margin:6px 0 2px;">${escapeHtml(item.title_ar)}</h1>
            <div class="spotlight-title-en">
              ${bdi(item.title_en)}
              ${item.original_title && item.original_title !== item.title_en ? ` · ${bdi(item.original_title)}` : ""}
            </div>

            <div class="detail-rating-row">
              ${
                item.imdb_rating
                  ? `<span class="badge badge-imdb">${icon("star", "ico-xs")} ${formatScoreAr(item.imdb_rating)} / ١٠ <bdi dir="ltr">IMDb</bdi></span>`
                  : `<span class="badge badge-muted">تقييم <bdi dir="ltr">IMDb</bdi> غير مُتحقق</span>`
              }
              ${item.imdb_votes ? `<span class="helper-text" style="margin:0;">${formatVotesAr(item.imdb_votes)}</span>` : ""}
              ${item.imdb_checked ? `<span class="helper-text" style="margin:0;">· آخر تحديث ${toArabicDigits(item.imdb_checked)}</span>` : ""}
            </div>

            <div class="title-card-meta">
              ${toArabicDigits(item.year)} · ${formatDurationAr(item)} · ${escapeHtml(item.country_ar)} (${escapeHtml(item.language_ar)})
            </div>
            <div class="title-card-meta">
              المخرج/المؤلف: ${bdi(item.director_or_creator)} · ${escapeHtml(item.awards_badge || "")}
            </div>
            <div class="badge-row" style="margin-top:6px;">
              <span class="badge badge-muted">${escapeHtml(item.school)}</span>
              <span class="badge badge-muted">${moodLabelAr(item.mood)}</span>
              ${(item.genres_ar || []).map((g) => `<span class="badge badge-muted">${escapeHtml(g)}</span>`).join("")}
            </div>
          </div>
        </div>
      </article>

      <div class="detail-grid">
        <div class="form-stack">
          <section class="panel">
            <h2 class="detail-section-title">ليه العمل ده يستاهل سهرتك؟</h2>
            <p style="margin:0;">${escapeHtml(item.why_worth_your_night)}</p>
          </section>

          ${
            item.trailer_youtube
              ? `
            <section class="panel" aria-labelledby="trailer-heading">
              <div class="section-head" style="margin-bottom:10px;">
                <h2 id="trailer-heading" class="detail-section-title" style="margin:0;">الإعلان التشويقي الرسمي</h2>
                <span class="helper-text" style="margin:0;">يُحمَّل عند النقر فقط</span>
              </div>
              <div class="trailer-box" id="trailer-box">
                ${
                  trailerMounted
                    ? `<iframe
                        class="trailer-iframe"
                        src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.trailer_youtube)}?playsinline=1&rel=0&autoplay=1"
                        title="الإعلان الرسمي لـ ${escapeHtml(item.title_ar)}"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowfullscreen
                      ></iframe>`
                    : `<button type="button" class="trailer-poster-btn" id="btn-play-trailer" aria-label="شاهد الإعلان التشويقي لـ ${escapeHtml(item.title_ar)}">
                        <img src="${escapeHtml(resolveBackdropUrl(item, "w1280"))}" alt="" loading="lazy" decoding="async" />
                        <span class="trailer-scrim"></span>
                        <span class="trailer-play-pill">
                          ${icon("play", "ico-play")}
                          <span>شاهد الإعلان</span>
                        </span>
                      </button>`
                }
              </div>
            </section>
          `
              : ""
          }

          <section class="panel">
            <h2 class="detail-section-title">الجو العام والإيقاع + لو عجبك ده هتحب ده</h2>
            <p style="margin:0;">${escapeHtml(item.vibe_and_pace)}</p>
            <ul class="liked-list">
              ${(item.if_you_liked || [])
                .map(
                  (ref) =>
                    `<li><strong>لو عجبك ${bdi(ref.title)}:</strong> ${escapeHtml(ref.note)}</li>`
                )
                .join("")}
            </ul>
          </section>

          <section class="panel">
            <h2 class="detail-section-title">٣ أسئلة نقاش لبعد المشاهدة (بدون حرق)</h2>
            <ol class="question-list">
              ${(item.discussion_questions || []).map((q) => `<li>${escapeHtml(q)}</li>`).join("")}
            </ol>
            <div class="wa-bar">
              <a href="${buildWhatsAppUrl(waQuestionsText)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp">
                ${icon("share", "ico-sm")} شارك أسئلة النقاش على واتساب
              </a>
              <button type="button" class="btn btn-secondary" id="btn-copy-questions">
                ${icon("copy", "ico-sm")} نسخ الأسئلة
              </button>
            </div>
          </section>
        </div>

        <div class="form-stack">
          <section class="panel">
            <h2 class="detail-section-title">تتفرج عليه إمتى ومع مين؟</h2>
            <p style="margin:0 0 8px;"><strong>إمتى:</strong> ${escapeHtml(item.watch_context.when_ar)}</p>
            <p style="margin:0 0 12px;"><strong>مع مين:</strong> ${escapeHtml(item.watch_context.with_whom_ar)}</p>
            <div class="verdict-box">
              <strong>هل يستاهل تسهر عليه النهاردة؟</strong><br />
              ${escapeHtml(item.watch_context.tonight_verdict_ar)}
            </div>
          </section>

          <!-- Honest Egypt Providers with JustWatch Attribution -->
          <section class="panel">
            <h2 class="detail-section-title">فين تلاقيه في مصر؟</h2>
            ${
              exited.length > 0
                ? `<div class="alert-exit-pill">خرج مؤخراً في مصر من: ${exited.map((x) => bdi(x)).join(" · ")}</div>`
                : ""
            }
            ${
              eg.verified_eg && flatrate.length > 0
                ? `
                  <div class="badge-row">
                    ${flatrate.map((p) => `<span class="badge badge-gold">${bdi(p)}</span>`).join("")}
                  </div>
                  <p class="helper-text">
                    متاح بالاشتراك في مصر · آخر مراجعة: ${toArabicDigits(eg.checked || "٢٠٢٧-٠١-٠١")}.
                  </p>
                `
                : `
                  <div class="badge-row">
                    <span class="badge badge-muted">غير مؤكد في مصر</span>
                    ${rent.map((p) => `<span class="badge badge-muted">${escapeHtml(p)}</span>`).join("")}
                  </div>
                  <p class="helper-text">
                    ${escapeHtml(eg.note_ar || "التوفّر بالاشتراك في مصر غير مؤكد حالياً — يُحدَّث دورياً.")}
                  </p>
                `
            }
            <p class="provider-credit">
              مصدر بيانات منصات العرض: <bdi dir="ltr">JustWatch</bdi> عبر <bdi dir="ltr">TMDB</bdi>.
            </p>
          </section>

          <section class="panel">
            <h2 class="detail-section-title">حالتك مع العمل وتقييمك (اختياري)</h2>
            <p class="helper-text" style="margin:0 0 10px;">
              أول ما تضغط <strong>«✓ شفته»</strong> (بتقييم أو بدون تقييم)، العمل بيتشال من المقترحات النشطة وبيتفتحلك فوراً بديل جديد من نفس النوع!
            </p>
            <div class="challenge-actions" style="grid-template-columns:1fr;">
              <button type="button" class="status-btn ${entry.status === "seen" ? "is-seen" : ""}" data-detail-status="seen">
                ✓ شفته (قبل كده أو بعد الترشيح) — بدّله بجديد
              </button>
              <button type="button" class="status-btn ${entry.status === "interested" ? "is-interested" : ""}" data-detail-status="interested">
                ما شفتوش — يشدّني!
              </button>
              <button type="button" class="status-btn ${entry.status === "skip" ? "is-skip" : ""}" data-detail-status="skip">
                مش جوّي
              </button>
            </div>

            ${
              entry.status === "seen" && replacementItem
                ? `
              <div class="replacement-unlocked-card" id="detail-replacement-card" style="${paletteStyleAttr(replacementItem)}">
                <a href="#/title/${encodeURIComponent(replacementItem.slug)}" class="replacement-banner-thumb">
                  <img src="${escapeHtml(resolvePosterUrl(replacementItem, "w342"))}" alt="${escapeHtml(replacementItem.title_ar)}" />
                </a>
                <div class="replacement-banner-body">
                  <span class="badge badge-replacement" style="margin-bottom:4px;">بديل جديد انفتحلك مكان العمل ده!</span>
                  <div class="replacement-banner-title"><strong>${escapeHtml(replacementItem.title_ar)}</strong> (${bdi(replacementItem.title_en)})</div>
                  <div class="helper-text" style="margin:2px 0 8px;">
                    ${formatTypeBadgeAr(replacementItem)} · ${toArabicDigits(replacementItem.year)} · ★ ${formatScoreAr(replacementItem.imdb_rating)} <bdi dir="ltr">IMDb</bdi>
                  </div>
                  <a href="#/title/${encodeURIComponent(replacementItem.slug)}" class="btn btn-primary btn-compact">افتح البديل الجديد ←</a>
                </div>
              </div>
            `
                : ""
            }

            ${
              entry.status === "seen"
                ? `
              <div class="rating-box">
                <div class="rating-top-row">
                  <span class="rating-value-display">
                    ${hasRating ? `${formatScoreAr(ratingVal)} / ١٠` : "✓ شفته (بدون تقييم)"}
                  </span>
                  ${
                    hasRating
                      ? isStrong
                        ? `<span class="rating-strong-badge">ترشيح قوي للسهرة!</span>`
                        : `<button type="button" class="mini-pill" id="btn-clear-detail-rating">مسح التقييم</button>`
                      : `<span class="badge badge-muted">تقييم اختياري</span>`
                  }
                </div>
                ${
                  hasRating && isStrong
                    ? `<div style="margin-bottom:6px;"><button type="button" class="mini-pill" id="btn-clear-detail-rating">إلغاء الرقم (إبقاء «شفته» فقط)</button></div>`
                    : !hasRating
                      ? `<p class="helper-text" style="margin:0 0 8px;">مش لازم تقيّمه عشان يتبدّل — ولو حابب تدي تقييم، حرّك الشريط أو اختار رقم تحت:</p>`
                      : ""
                }
                <div class="rating-stepper-row">
                  <button type="button" class="step-btn" id="detail-step-down" aria-label="إنقاص 0.1">-٠.١</button>
                  <input type="range" id="detail-rating-slider" class="rating-slider" min="1.0" max="10.0" step="0.1" value="${ratingVal.toFixed(1)}" aria-label="تقييم العمل من ١ إلى ١٠" />
                  <button type="button" class="step-btn" id="detail-step-up" aria-label="زيادة 0.1">+٠.١</button>
                </div>
                <div class="quick-scores">
                  ${[6.0, 7.0, 7.8, 8.5, 9.2]
                    .map(
                      (q) =>
                        `<button type="button" class="quick-score-btn ${hasRating && Math.abs(ratingVal - q) < 0.05 ? "is-active" : ""}" data-detail-quick="${q}">${formatScoreAr(q)}</button>`
                    )
                    .join("")}
                </div>
              </div>
            `
                : ""
            }

            <div style="margin-top:14px;">
              <label for="detail-note" class="label-text">ملاحظاتك الخاصة (بتتحفظ على جهازك)</label>
              <textarea id="detail-note" class="textarea-field" placeholder="اكتب انطباعك، مشهد عجبك، أو مع مين عايز تشوفه...">${escapeHtml(entry.note || "")}</textarea>
              <button type="button" class="btn btn-secondary btn-block" id="btn-save-note" style="margin-top:8px;">حفظ الملاحظة</button>
            </div>
          </section>
        </div>
      </div>
    `;

    attachPointerTilt(container);

    container.querySelector("#btn-lights-out")?.addEventListener("click", () => {
      openLightsOutModal(item);
    });

    container.querySelector("#btn-play-trailer")?.addEventListener("click", () => {
      trailerMounted = true;
      renderInner();
    });

    container.querySelectorAll("[data-detail-status]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextStatus = btn.dataset.detailStatus;
        if (nextStatus === "seen") {
          const res = markTitleWatchedWithReplacement(item.slug, item.type, pool);
          if (onCatalogMutated) await onCatalogMutated();
          if (res.unlocked) {
            showToast(`✓ خلاص شفت «${item.title_ar}»! بدّلناهولك بـ «${res.unlocked.title_ar}»`);
          } else if (res.alreadyReplaced) {
            showToast(`✓ مسجّل إنك شفت «${item.title_ar}»`);
          } else {
            showToast(`✓ تم نقل «${item.title_ar}» لأرشيف اللي شفته`);
          }
        } else {
          updateTitleEntry(item.slug, { status: nextStatus });
          if (nextStatus === "interested") {
            showToast("تمت الإضافة لـ «يشدّني» — المخزون النشط ثابت كما هو");
          }
        }
        renderInner();
      });
    });

    const setRating = async (val) => {
      const res = markTitleWatchedWithReplacement(item.slug, item.type, pool, {
        rating: clampRating(val),
      });
      if (res.unlocked && onCatalogMutated) await onCatalogMutated();
      renderInner();
    };

    container.querySelector("#btn-clear-detail-rating")?.addEventListener("click", () => {
      clearTitleRating(item.slug);
      showToast("تم مسح التقييم مع الإبقاء على «شفته»");
      renderInner();
    });

    container.querySelector("#detail-rating-slider")?.addEventListener("change", (e) => setRating(e.target.value));
    container.querySelector("#detail-step-down")?.addEventListener("click", () => setRating(ratingVal - 0.1));
    container.querySelector("#detail-step-up")?.addEventListener("click", () => setRating(ratingVal + 0.1));
    container.querySelectorAll("[data-detail-quick]").forEach((btn) => {
      btn.addEventListener("click", () => setRating(btn.dataset.detailQuick));
    });

    container.querySelector("#btn-save-note")?.addEventListener("click", () => {
      const val = container.querySelector("#detail-note")?.value || "";
      updateTitleEntry(item.slug, { note: val });
      showToast("تم حفظ ملاحظتك الخاصة");
    });

    container.querySelector("#btn-copy-questions")?.addEventListener("click", async () => {
      await copyToClipboard(waQuestionsText);
      showToast("تم نسخ أسئلة النقاش — الصقها على واتساب");
    });
  };

  renderInner();
}
