/**
 * Sahra (سهرة) — Title Detail Screen (#/title/<slug>)
 * Renders all 6 required sections + decimal rating + private notes + WhatsApp discussion share.
 */

import { loadTitleBySlug } from "../catalog.js";
import { loadState, updateTitleEntry } from "../storage.js";
import {
  bdi,
  buildWhatsAppUrl,
  clampRating,
  copyToClipboard,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  moodLabelAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

export async function renderDetailView(container, slug) {
  const item = await loadTitleBySlug(slug);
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

  const renderInner = () => {
    const state = loadState();
    const entry = state.entries[item.slug] || {};
    const ratingVal = clampRating(entry.rating ?? 8.0);
    const isStrong = entry.status === "seen" && ratingVal >= 7.0;

    const waQuestionsText = [
      `🎬 أسئلة نقاش بعد مشاهدة «${item.title_ar}» (${item.title_en}) — بدون حرق:`,
      ...item.discussion_questions.map((q, idx) => `${toArabicDigits(idx + 1)}. ${q}`),
    ].join("\n");

    container.innerHTML = `
      <div style="margin-bottom:14px;">
        <a href="#/library" class="btn btn-ghost">→ رجوع للمكتبة</a>
      </div>

      <article class="detail-hero">
        <div class="detail-hero-media">
          <img src="./${escapeHtml(item.artwork)}" alt="" />
          <span class="spotlight-imdb">★ ${formatScoreAr(item.imdb_rating)} <bdi dir="ltr">IMDb</bdi></span>
          <span class="card-type-pill">${formatTypeBadgeAr(item)}</span>
        </div>
        <div class="detail-hero-body">
          <div class="badge-row">
            <span class="badge badge-shield">🛡️ بدون حرق النهاية</span>
            <span class="badge badge-gold">${escapeHtml(item.rarity_tier)}</span>
            <span class="badge badge-burgundy">${escapeHtml(item.school)}</span>
            <span class="badge badge-muted">${moodLabelAr(item.mood)}</span>
          </div>

          <h1 class="page-title" style="margin:4px 0 0;">${escapeHtml(item.title_ar)}</h1>
          <div class="spotlight-title-en">
            ${bdi(item.title_en)}
            ${item.original_title && item.original_title !== item.title_en ? ` · ${bdi(item.original_title)}` : ""}
          </div>

          <div class="title-card-meta">
            ${toArabicDigits(item.year)} · ${formatDurationAr(item)} · ${escapeHtml(item.country_ar)} (${escapeHtml(item.language_ar)})
          </div>
          <div class="title-card-meta">
            المخرج/المؤلف: ${bdi(item.director_or_creator)} · ${escapeHtml(item.awards_badge)}
          </div>
          <div class="badge-row" style="margin-top:4px;">
            ${(item.genres_ar || []).map((g) => `<span class="badge badge-muted">${escapeHtml(g)}</span>`).join("")}
          </div>
        </div>
      </article>

      <div class="detail-grid">
        <div class="form-stack">
          <section class="panel">
            <h2 class="detail-section-title">ليه العمل ده يستاهل سهرتك؟</h2>
            <p style="margin:0;">${escapeHtml(item.why_worth_your_night)}</p>
          </section>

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
                📲 شارك أسئلة النقاش على واتساب
              </a>
              <button type="button" class="btn btn-secondary" id="btn-copy-questions">📋 نسخ الأسئلة</button>
            </div>
          </section>
        </div>

        <div class="form-stack">
          <section class="panel">
            <h2 class="detail-section-title">تتفرج عليه إمتى ومع مين؟</h2>
            <p style="margin:0 0 8px;"><strong>⏰ إمتى:</strong> ${escapeHtml(item.watch_context.when_ar)}</p>
            <p style="margin:0 0 12px;"><strong>👥 مع مين:</strong> ${escapeHtml(item.watch_context.with_whom_ar)}</p>
            <div class="verdict-box">
              <strong>هل يستاهل تسهر عليه النهاردة؟</strong><br />
              ${escapeHtml(item.watch_context.tonight_verdict_ar)}
            </div>
          </section>

          <section class="panel">
            <h2 class="detail-section-title">فين ممكن تلاقيه؟</h2>
            <div class="badge-row">
              ${(item.where_to_watch || []).map((p) => `<span class="badge badge-gold">${bdi(p)}</span>`).join("")}
            </div>
            <p class="helper-text">التوفّر على المنصات بيتغير دورياً حسب المنطقة (مصر والشرق الأوسط).</p>
          </section>

          <section class="panel">
            <h2 class="detail-section-title">تقييمك وملاحظاتك الخاصة</h2>
            <div class="challenge-actions" style="grid-template-columns:1fr;">
              <button type="button" class="status-btn ${entry.status === "seen" ? "is-seen" : ""}" data-detail-status="seen">✓ شفته قبل كده</button>
              <button type="button" class="status-btn ${entry.status === "interested" ? "is-interested" : ""}" data-detail-status="interested">🎬 ما شفتوش — يشدّني!</button>
              <button type="button" class="status-btn ${entry.status === "skip" ? "is-skip" : ""}" data-detail-status="skip">⏭ مش جوّي</button>
            </div>

            ${
              entry.status === "seen"
                ? `
              <div class="rating-box">
                <div class="rating-top-row">
                  <span class="rating-value-display">${formatScoreAr(ratingVal)} / ١٠</span>
                  ${isStrong ? `<span class="rating-strong-badge">⭐ ترشيح قوي للسهرة!</span>` : ""}
                </div>
                <div class="rating-stepper-row">
                  <button type="button" class="step-btn" id="detail-step-down" aria-label="إنقاص 0.1">-٠.١</button>
                  <input type="range" id="detail-rating-slider" class="rating-slider" min="1.0" max="10.0" step="0.1" value="${ratingVal.toFixed(1)}" aria-label="تقييم العمل من ١ إلى ١٠" />
                  <button type="button" class="step-btn" id="detail-step-up" aria-label="زيادة 0.1">+٠.١</button>
                </div>
                <div class="quick-scores">
                  ${[6.0, 7.0, 7.8, 8.5, 9.2]
                    .map(
                      (q) =>
                        `<button type="button" class="quick-score-btn ${Math.abs(ratingVal - q) < 0.05 ? "is-active" : ""}" data-detail-quick="${q}">${formatScoreAr(q)}</button>`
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
              <button type="button" class="btn btn-secondary btn-block" id="btn-save-note" style="margin-top:8px;">💾 حفظ الملاحظة</button>
            </div>
          </section>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-detail-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const st = btn.dataset.detailStatus;
        updateTitleEntry(item.slug, { status: st });
        renderInner();
      });
    });

    const setRating = (val) => {
      updateTitleEntry(item.slug, { status: "seen", rating: clampRating(val) });
      renderInner();
    };

    container.querySelector("#detail-rating-slider")?.addEventListener("change", (e) => setRating(e.target.value));
    container.querySelector("#detail-step-down")?.addEventListener("click", () => setRating(ratingVal - 0.1));
    container.querySelector("#detail-step-up")?.addEventListener("click", () => setRating(ratingVal + 0.1));
    container.querySelectorAll("[data-detail-quick]").forEach((btn) => {
      btn.addEventListener("click", () => setRating(btn.dataset.detailQuick));
    });

    container.querySelector("#btn-save-note")?.addEventListener("click", () => {
      const val = container.querySelector("#detail-note")?.value || "";
      updateTitleEntry(item.slug, { note: val });
      showToast("تم حفظ ملاحظتك الخاصة 💾");
    });

    container.querySelector("#btn-copy-questions")?.addEventListener("click", async () => {
      await copyToClipboard(waQuestionsText);
      showToast("تم نسخ أسئلة النقاش — الصقها على واتساب 📋");
    });
  };

  renderInner();
}
