/**
 * Sahra (سهرة) v2.0 — Screen 3: التحدّي (IMDb >= 7.0 Hard Gate + Story Image Card + Taste Twin + Friday League)
 * PRIVACY: Zero real personal names hardcoded anywhere. Personalization comes dynamically from URL (?to=...&focus=...).
 */

import { getCatalogMeta, loadRatingsIndex, searchRatingsIndex } from "../catalog.js";
import {
  decodeAndVerifyRatings,
  encodeShareRatings,
} from "../compare-codec.js";
import { resolvePosterUrl } from "../effects.js";
import { icon } from "../icons.js";
import {
  addLeagueFriend,
  addNomination,
  loadState,
  removeNomination,
  updateTitleEntry,
} from "../storage.js";
import { shareOrDownloadStoryCard } from "../story-card.js";
import {
  bdi,
  buildChallengeUrl,
  buildChallengeWhatsAppText,
  buildCompareUrl,
  buildWhatsAppUrl,
  clampRating,
  copyToClipboard,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

let activeFocus = "all"; // "series" | "movies" | "all"
let nomDraftRating = 8.2;
let selectedNomCandidate = null; // Must come from ratings-index.json (IMDb >= 7.0)
let ratingsRows = [];

function getConnoisseurRank(pct) {
  if (pct >= 75) return "أسطورة السينما والدراما";
  if (pct >= 50) return "دودة أفلام ومسلسلات محترفة";
  if (pct >= 25) return "ذوّيق سينما عالمية";
  if (pct > 0) return "بداية سهرة واعدة";
  return "جاهز لبدء التحدّي";
}

export async function renderChallengeView(container, titles, urlParams) {
  const recipientName = (urlParams?.get("to") || "").trim();
  const focusParam = urlParams?.get("focus");
  if (focusParam && ["series", "movies", "all"].includes(focusParam)) {
    activeFocus = focusParam;
  }

  // Lazy-load offline IMDb >= 7.0 index (non-blocking)
  if (!ratingsRows.length) {
    loadRatingsIndex().then((rows) => {
      ratingsRows = rows;
    });
  }

  const meta = getCatalogMeta();
  const leaguePicks = (meta.friday_league?.picks || [])
    .map((slug) => titles.find((t) => t.slug === slug))
    .filter(Boolean);

  // Only titles >= 7.0 IMDb enter the challenge
  const eligibleTitles = titles.filter((t) => Number(t.imdb_rating || 0) >= 7.0);

  const renderInner = () => {
    const state = loadState();
    const seriesCount = eligibleTitles.filter((t) => t.type === "limited_series").length;
    const moviesCount = eligibleTitles.filter((t) => t.type === "movie").length;

    const scopedTitles = eligibleTitles.filter((t) => {
      if (activeFocus === "series") return t.type === "limited_series";
      if (activeFocus === "movies") return t.type === "movie";
      return true;
    });

    let seenCount = 0;
    let strongCount = 0;
    let interestedCount = 0;
    let answeredCount = 0;

    for (const t of scopedTitles) {
      const e = state.entries[t.slug];
      if (!e || !e.status) continue;
      answeredCount += 1;
      if (e.status === "seen") {
        seenCount += 1;
        if (clampRating(e.rating ?? 7.5) >= 7.0) strongCount += 1;
      } else if (e.status === "interested") {
        interestedCount += 1;
      }
    }

    const totalScope = scopedTitles.length || 1;
    const seenPct = Math.round((seenCount / totalScope) * 100);
    const progressPct = Math.round((answeredCount / totalScope) * 100);
    const rankLabel = getConnoisseurRank(seenPct);

    const encodedShare = encodeShareRatings({
      name: recipientName,
      entries: state.entries,
      nominations: state.nominations,
      catalog: eligibleTitles,
    });
    const compareUrl =
      seenCount > 0 ? buildCompareUrl(window.location.href, encodedShare) : "";

    const waMessage = buildChallengeWhatsAppText({
      recipientName,
      focus: activeFocus,
      titles: eligibleTitles,
      userEntries: state.entries,
      nominations: state.nominations,
      compareUrl,
    });
    const waHref = buildWhatsAppUrl(waMessage);

    // Friday League local leaderboard
    const leagueSlugs = leaguePicks.map((p) => p.slug);
    const myLeagueScore = leagueSlugs.filter((s) => state.entries[s]?.status === "seen").length;
    const leagueBoard = [
      { name: recipientName || "أنت", count: myLeagueScore, isMe: true },
      ...(state.leagueFriends || []).map((f) => ({
        name: f.name,
        count: leagueSlugs.filter((s) => f.ratings?.[s] != null).length,
        isMe: false,
      })),
    ].sort((a, b) => b.count - a.count);

    container.innerHTML = `
      <section class="challenge-header-card" aria-label="ملخص تحدّي سهرة">
        <div class="badge-row" style="margin-bottom:8px;">
          <span class="badge badge-gold">${icon("trophy", "ico-xs")} تحدّي دودة الأفلام والمسلسلات</span>
          <span class="badge badge-shield">${icon("shield", "ico-xs")} قاعدة IMDb ٧.٠+</span>
        </div>

        <h1 class="page-title">
          ${recipientName ? `أهلاً ${escapeHtml(recipientName)} في تحدّي سهرة!` : "تحدّي «شفته ولا لسه؟»"}
        </h1>
        <p class="section-sub" style="margin-bottom:12px;">
          ${
            recipientName
              ? `علّمي على اللي شفتيه وقيّميه بكسور عشرية، صمّمي بطاقة ستوري بالبوسترات، وشاركي رابط «توأم الذوق» على واتساب!`
              : `علّم على اللي شفته وقيّمه بكسور عشرية، صمّم بطاقة ستوري بالبوسترات، وشارك رابط «توأم الذوق» مع صحابك.`
          }
        </p>

        <!-- Quick Scope Tabs -->
        <div class="chip-scroll" role="tablist" aria-label="نطاق التحدّي" style="margin-bottom:10px;">
          <button type="button" role="tab" aria-selected="${activeFocus === "series"}" class="chip ${activeFocus === "series" ? "is-active" : ""}" data-scope="series">
            مسلسلات قصيرة فقط (${toArabicDigits(seriesCount)})
          </button>
          <button type="button" role="tab" aria-selected="${activeFocus === "movies"}" class="chip ${activeFocus === "movies" ? "is-active" : ""}" data-scope="movies">
            أفلام فقط (${toArabicDigits(moviesCount)})
          </button>
          <button type="button" role="tab" aria-selected="${activeFocus === "all"}" class="chip ${activeFocus === "all" ? "is-active" : ""}" data-scope="all">
            المكتبة كلها (${toArabicDigits(eligibleTitles.length)})
          </button>
        </div>

        <div class="stats-strip">
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(seenCount)} / ${toArabicDigits(scopedTitles.length)}</span>
            <span class="stat-label">شفته (${toArabicDigits(seenPct)}٪)</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(strongCount)}</span>
            <span class="stat-label">ترشيح قوي (٧.٠+)</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(interestedCount)}</span>
            <span class="stat-label">يشدّني</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(state.nominations.length)}</span>
            <span class="stat-label">ترشيحات ٧.٠+</span>
          </div>
        </div>

        <div class="badge-row" style="justify-content:space-between;margin-bottom:4px;">
          <span class="helper-text" style="margin:0;">الرتبة الحالية: <strong>${rankLabel}</strong></span>
          <span class="helper-text" style="margin:0;">التقدّم: ${toArabicDigits(answeredCount)} من ${toArabicDigits(scopedTitles.length)}</span>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width:${progressPct}%;"></div>
        </div>

        <!-- Primary Action Bar: Story Image Card + WhatsApp + Taste Twin Compare Link -->
        <div class="wa-bar">
          <button type="button" class="btn btn-primary" id="btn-story-card">
            ${icon("imageCard", "ico-sm")} بطاقة ستوري بالبوسترات
          </button>
          <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" id="wa-share-top">
            ${icon("share", "ico-sm")} شارك على واتساب
          </a>
          <button type="button" class="btn btn-secondary" id="btn-copy-compare">
            ${icon("radar", "ico-sm")} رابط توأم الذوق
          </button>
          <button type="button" class="btn btn-ghost" id="wa-copy-top">
            ${icon("copy", "ico-sm")} نسخ النص
          </button>
        </div>
      </section>

      ${
        leaguePicks.length > 0
          ? `
        <!-- Friday League («دوري الجمعة») -->
        <section class="section-block">
          <details class="foldable">
            <summary>
              <span>${icon("trophy", "ico-sm")} ${escapeHtml(meta.friday_league?.label_ar || "دوري الجمعة الأسبوعي")}</span>
              <span class="badge badge-gold">${toArabicDigits(myLeagueScore)} / ${toArabicDigits(leaguePicks.length)}</span>
            </summary>
            <div class="form-stack" style="margin-top:12px;">
              <p class="helper-text" style="margin:0;">
                ٣ أعمال مختارة لهذا الأسبوع — من يشاهدها ويقيّمها يبعت رابطه ويتصدر ترتيب الشلّة محلياً!
              </p>
              <div class="league-picks-row">
                ${leaguePicks
                  .map((p) => {
                    const done = state.entries[p.slug]?.status === "seen";
                    return `
                      <a href="#/title/${encodeURIComponent(p.slug)}" class="league-pick-chip ${done ? "is-done" : ""}">
                        <img src="${escapeHtml(resolvePosterUrl(p, "w342"))}" alt="" loading="lazy" decoding="async" />
                        <div>
                          <strong>${escapeHtml(p.title_ar)}</strong>
                          <span>${done ? `✓ ${formatScoreAr(state.entries[p.slug].rating)}` : `★ ${formatScoreAr(p.imdb_rating)}`}</span>
                        </div>
                      </a>
                    `;
                  })
                  .join("")}
              </div>

              <div class="simple-list" style="margin-top:6px;">
                ${leagueBoard
                  .map(
                    (row, i) => `
                  <div class="simple-list-item">
                    <span><strong>#${toArabicDigits(i + 1)} ${escapeHtml(row.name)}</strong> ${i === 0 && row.count > 0 ? `<span class="badge badge-gold">ناقد الأسبوع</span>` : ""}</span>
                    <span>${toArabicDigits(row.count)} / ${toArabicDigits(leaguePicks.length)} أعمال</span>
                  </div>
                `
                  )
                  .join("")}
              </div>

              <div class="search-bar" style="margin:6px 0 0;">
                <input id="league-friend-link" type="text" class="input-field" placeholder="الصق رابط توأم الذوق بتاع صاحبك لإضافته لترتيب الدوري..." />
                <button type="button" class="btn btn-secondary" id="btn-add-league-friend">إضافة</button>
              </div>
            </div>
          </details>
        </section>
      `
          : ""
      }

      <!-- In-page Personalized Link Builder (No real names stored in code) -->
      <section class="section-block">
        <details class="foldable">
          <summary>
            <span>اصنع رابط تحدّي باسم أي شخص</span>
            <span class="badge badge-gold">خصوصية ١٠٠٪</span>
          </summary>
          <div class="form-stack" style="margin-top:12px;">
            <p class="helper-text" style="margin:0;">
              الاسم بيظهر بس في الرابط ومش بيتخزن في كود الموقع العام.
            </p>
            <div class="form-row-2">
              <div>
                <label for="builder-name" class="label-text">اسم الشخص</label>
                <input id="builder-name" type="text" class="input-field" placeholder="اكتب الاسم هنا..." />
              </div>
              <div>
                <label for="builder-focus" class="label-text">نطاق التحدّي</label>
                <select id="builder-focus" class="select-field">
                  <option value="all">المكتبة كلها (${toArabicDigits(eligibleTitles.length)})</option>
                  <option value="series">مسلسلات قصيرة فقط (${toArabicDigits(seriesCount)})</option>
                  <option value="movies">أفلام فقط (${toArabicDigits(moviesCount)})</option>
                </select>
              </div>
            </div>
            <div id="builder-url-preview" class="code-preview">${escapeHtml(buildChallengeUrl(window.location.href, "", "all"))}</div>
            <div class="wa-bar">
              <button type="button" class="btn btn-primary" id="builder-copy-link">نسخ الرابط المخصّص</button>
              <a href="#" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" id="builder-send-wa">ابعت الرابط على واتساب</a>
            </div>
          </div>
        </details>
      </section>

      <!-- Challenge Title List with Real 2:3 Posters -->
      <section class="section-block" aria-label="قائمة أعمال التحدّي">
        <div class="challenge-list">
          ${scopedTitles
            .map((item, idx) => {
              const entry = state.entries[item.slug] || {};
              const st = entry.status || "";
              const r = clampRating(entry.rating ?? 7.5);
              const strong = st === "seen" && r >= 7.0;

              return `
                <article class="challenge-item ${st ? `status-${st}` : ""}" data-slug="${escapeHtml(item.slug)}">
                  <div class="challenge-item-top">
                    <a href="#/title/${encodeURIComponent(item.slug)}" class="challenge-thumb" aria-label="${escapeHtml(item.title_ar)}">
                      <img src="${escapeHtml(resolvePosterUrl(item, "w342"))}" alt="" loading="lazy" decoding="async" />
                    </a>
                    <div class="challenge-item-info">
                      <div class="badge-row" style="margin-bottom:4px;">
                        <span class="badge badge-muted">${toArabicDigits(idx + 1)}</span>
                        <span class="badge badge-burgundy">${formatTypeBadgeAr(item)}</span>
                        <span class="badge badge-imdb">${icon("star", "ico-xs")} ${formatScoreAr(item.imdb_rating)}</span>
                      </div>
                      <h2 class="title-card-h" style="margin-bottom:2px;">
                        <a href="#/title/${encodeURIComponent(item.slug)}">${escapeHtml(item.title_ar)}</a>
                      </h2>
                      <div class="title-card-sub">${bdi(item.title_en)} · ${toArabicDigits(item.year)} · ${formatDurationAr(item)}</div>
                    </div>
                  </div>

                  <div class="challenge-actions" role="group" aria-label="حالة مشاهدة ${escapeHtml(item.title_ar)}">
                    <button type="button" class="status-btn ${st === "seen" ? "is-seen" : ""}" data-ch-action="seen" data-slug="${escapeHtml(item.slug)}">
                      ✓ شفته
                    </button>
                    <button type="button" class="status-btn ${st === "interested" ? "is-interested" : ""}" data-ch-action="interested" data-slug="${escapeHtml(item.slug)}">
                      يشدّني
                    </button>
                    <button type="button" class="status-btn ${st === "skip" ? "is-skip" : ""}" data-ch-action="skip" data-slug="${escapeHtml(item.slug)}">
                      مش جوّي
                    </button>
                  </div>

                  ${
                    st === "seen"
                      ? `
                    <div class="rating-box" data-rating-box="${escapeHtml(item.slug)}">
                      <div class="rating-top-row">
                        <span class="rating-value-display" data-rating-label="${escapeHtml(item.slug)}">${formatScoreAr(r)} / ١٠</span>
                        ${strong ? `<span class="rating-strong-badge">ترشيح قوي للسهرة!</span>` : `<span class="badge badge-muted">أقل من ٧.٠</span>`}
                      </div>
                      <div class="rating-stepper-row">
                        <button type="button" class="step-btn" data-step="-0.1" data-slug="${escapeHtml(item.slug)}" aria-label="إنقاص التقييم 0.1">-٠.١</button>
                        <input
                          type="range"
                          class="rating-slider"
                          min="1.0"
                          max="10.0"
                          step="0.1"
                          value="${r.toFixed(1)}"
                          data-slider="${escapeHtml(item.slug)}"
                          aria-label="تقييم ${escapeHtml(item.title_ar)} من ١ إلى ١٠"
                        />
                        <button type="button" class="step-btn" data-step="0.1" data-slug="${escapeHtml(item.slug)}" aria-label="زيادة التقييم 0.1">+٠.١</button>
                      </div>
                      <div class="quick-scores">
                        ${[5.5, 6.7, 7.0, 7.5, 8.4, 9.2]
                          .map(
                            (q) =>
                              `<button type="button" class="quick-score-btn ${Math.abs(r - q) < 0.05 ? "is-active" : ""}" data-quick="${q}" data-slug="${escapeHtml(item.slug)}">${formatScoreAr(q)}</button>`
                          )
                          .join("")}
                      </div>
                    </div>
                  `
                      : ""
                  }
                </article>
              `;
            })
            .join("")}
        </div>
      </section>

      <!-- IMDb >= 7.0 Autocomplete Nomination Box (P0 #4) -->
      <section class="section-block panel" aria-labelledby="nom-heading">
        <div class="badge-row" style="margin-bottom:6px;">
          <span class="badge badge-shield">${icon("shield", "ico-xs")} حد أدنى IMDb ٧.٠+ (١٠٠٠+ صوت)</span>
        </div>
        <h2 id="nom-heading" class="section-title" style="margin-bottom:6px;">رشّح فيلم أو ميني سيريز مش في القائمة</h2>
        <p class="section-sub" style="margin-bottom:14px;">
          ابحث بالاسم الإنجليزي من فهرس <bdi dir="ltr">IMDb</bdi> الأوفلاين (أكتر من ١٦ ألف فيلم وميني سيريز بتقييم ٧.٠ فأعلى) واختار العمل عشان يدخل التحدّي ورسالة الواتساب!
        </p>

        <form id="nomination-form" class="form-stack" autocomplete="off">
          <div class="autocomplete-wrap">
            <label for="nom-search" class="label-text">ابحث واختر من فهرس <bdi dir="ltr">IMDb</bdi> (٧.٠ فأعلى)</label>
            <input
              id="nom-search"
              type="search"
              class="input-field"
              placeholder="مثال: The Prestige أو Chernobyl أو Band of Brothers..."
              value="${selectedNomCandidate ? escapeHtml(selectedNomCandidate.title) : ""}"
            />
            <div id="nom-results" class="autocomplete-list" role="listbox" hidden></div>
          </div>

          <div id="nom-gate-feedback" class="nom-gate-box" aria-live="polite">
            ${
              selectedNomCandidate
                ? `<div class="nom-selected-pill">
                    <span>✓ تم اختيار: <strong>${bdi(selectedNomCandidate.title)}</strong> (${toArabicDigits(selectedNomCandidate.year)}) · ${selectedNomCandidate.type === "limited_series" ? "ميني سيريز" : "فيلم"} · <bdi dir="ltr">IMDb</bdi> <strong>${formatScoreAr(selectedNomCandidate.rating)}</strong></span>
                    <button type="button" class="btn btn-ghost btn-compact" id="btn-clear-nom-pick">تغيير</button>
                  </div>`
                : ""
            }
          </div>

          <div class="rating-box" style="margin-top:0;">
            <div class="rating-top-row">
              <span class="label-text" style="margin:0;">تقييمك للعمل من ١٠:</span>
              <span class="rating-value-display" id="nom-rating-display">${formatScoreAr(nomDraftRating)} / ١٠</span>
            </div>
            <div class="rating-stepper-row">
              <button type="button" class="step-btn" id="nom-step-down" aria-label="إنقاص تقييم الترشيح">-٠.١</button>
              <input type="range" id="nom-rating-slider" class="rating-slider" min="1.0" max="10.0" step="0.1" value="${nomDraftRating.toFixed(1)}" aria-label="تقييم الترشيح من ١ إلى ١٠" />
              <button type="button" class="step-btn" id="nom-step-up" aria-label="زيادة تقييم الترشيح">+٠.١</button>
            </div>
          </div>

          <div>
            <label for="nom-note" class="label-text">ليه تنصح بيه؟ (اختياري — بدون حرق)</label>
            <input id="nom-note" type="text" class="input-field" placeholder="كلمة سريعة تحمّسهم..." />
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-submit-nom">إضافة الترشيح المُتحقَّق للتحدّي</button>
        </form>

        ${
          state.nominations.length > 0
            ? `
          <div class="simple-list" aria-label="الترشيحات المضافة">
            ${state.nominations
              .map(
                (n) => `
              <div class="simple-list-item">
                <div>
                  <strong>${bdi(n.title)}</strong> ${n.year ? `(${toArabicDigits(n.year)})` : ""}
                  <div class="helper-text" style="margin:2px 0 0;">
                    ${n.type === "limited_series" ? "ميني سيريز" : "فيلم"}
                    ${n.imdb_rating ? ` · IMDb ${formatScoreAr(n.imdb_rating)}` : ""}
                    · تقييمك ${formatScoreAr(n.rating)} / ١٠
                    ${n.note ? ` · ${escapeHtml(n.note)}` : ""}
                  </div>
                </div>
                <button type="button" class="btn btn-ghost" data-remove-nom="${escapeHtml(n.id)}" aria-label="حذف ترشيح ${escapeHtml(n.title)}">${icon("close", "ico-sm")}</button>
              </div>
            `
              )
              .join("")}
          </div>
        `
            : ""
        }
      </section>

      <!-- BOTTOM Prominent Action Bar -->
      <section class="section-block panel" aria-label="إرسال نتيجة التحدّي">
        <div class="wa-bar">
          <button type="button" class="btn btn-primary" id="btn-story-card-bottom">
            ${icon("imageCard", "ico-sm")} بطاقة ستوري بالبوسترات
          </button>
          <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" id="wa-share-bottom">
            ${icon("share", "ico-sm")} ابعت النتيجة على واتساب
          </a>
          <button type="button" class="btn btn-secondary" id="wa-copy-bottom">
            ${icon("copy", "ico-sm")} نسخ النتيجة
          </button>
        </div>
      </section>
    `;

    // Bind scope tabs
    container.querySelectorAll("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFocus = btn.dataset.scope;
        renderInner();
      });
    });

    // Bind status actions
    container.querySelectorAll("[data-ch-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateTitleEntry(btn.dataset.slug, { status: btn.dataset.chAction });
        renderInner();
      });
    });

    // Bind decimal rating sliders & steppers
    const applyRating = (slug, val) => {
      updateTitleEntry(slug, { status: "seen", rating: clampRating(val) });
      renderInner();
    };
    container.querySelectorAll("[data-slider]").forEach((slider) => {
      slider.addEventListener("change", (e) => applyRating(slider.dataset.slider, e.target.value));
    });
    container.querySelectorAll("[data-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.slug;
        const cur = clampRating(loadState().entries[slug]?.rating ?? 7.5);
        applyRating(slug, cur + Number(btn.dataset.step));
      });
    });
    container.querySelectorAll("[data-quick]").forEach((btn) => {
      btn.addEventListener("click", () => applyRating(btn.dataset.slug, btn.dataset.quick));
    });

    // Story Card Generator (1080x1920 Canvas PNG)
    const runStory = async (btnEl) => {
      if (btnEl) btnEl.disabled = true;
      showToast("جاري رسم بطاقة الستوري بالبوسترات...");
      try {
        const res = await shareOrDownloadStoryCard({
          titleLabel: recipientName ? `تحدّي سهرة — ${recipientName}` : "تحدّي سهرة السينمائي",
          rankLabel,
          seenCount,
          totalCount: scopedTitles.length,
          catalog: eligibleTitles,
          entries: state.entries,
        });
        if (res.method === "share") showToast("تم فتح المشاركة كصورة!");
        else if (res.method === "download") showToast("تم تنزيل بطاقة الستوري PNG — جاهزة لواتساب وإنستجرام!");
      } catch (err) {
        showToast(err?.message || "تعذّر توليد البطاقة");
      } finally {
        if (btnEl) btnEl.disabled = false;
      }
    };
    container.querySelector("#btn-story-card")?.addEventListener("click", (e) => runStory(e.currentTarget));
    container.querySelector("#btn-story-card-bottom")?.addEventListener("click", (e) => runStory(e.currentTarget));

    // Copy Taste Twin Compare Link
    container.querySelector("#btn-copy-compare")?.addEventListener("click", async () => {
      if (!compareUrl) {
        showToast("قيّم عمل واحد على الأقل عشان تعمل رابط مقارنة «توأم الذوق»!");
        return;
      }
      await copyToClipboard(compareUrl);
      showToast("تم نسخ رابط «توأم الذوق» — ابعته لصاحبك يشوف نسبة التوافق والرادار!");
    });

    // Copy WhatsApp text
    const copyWa = async () => {
      await copyToClipboard(waMessage);
      showToast("تم نسخ نتيجة التحدّي والتقييمات — الصقها في واتساب");
    };
    container.querySelector("#wa-copy-top")?.addEventListener("click", copyWa);
    container.querySelector("#wa-copy-bottom")?.addEventListener("click", copyWa);

    // Friday League: add friend link locally
    container.querySelector("#btn-add-league-friend")?.addEventListener("click", () => {
      const inp = container.querySelector("#league-friend-link");
      const raw = String(inp?.value || "").trim();
      const m = raw.match(/[?&]d=([^&#]+)/);
      const token = m ? decodeURIComponent(m[1]) : raw;
      const decoded = decodeAndVerifyRatings(token, eligibleTitles);
      if (!decoded) {
        showToast("الرابط غير صالح — الصق رابط «توأم الذوق» اللي بعته صاحبك.");
        return;
      }
      addLeagueFriend(decoded);
      showToast(`تمت إضافة ${decoded.name} لترتيب دوري الجمعة!`);
      renderInner();
    });

    // Link Builder inside page
    const bName = container.querySelector("#builder-name");
    const bFocus = container.querySelector("#builder-focus");
    const bPreview = container.querySelector("#builder-url-preview");
    const bCopy = container.querySelector("#builder-copy-link");
    const bWa = container.querySelector("#builder-send-wa");
    const syncBuilder = () => {
      const nameVal = bName?.value.trim() || "";
      const focusVal = bFocus?.value || "all";
      const url = buildChallengeUrl(window.location.href, nameVal, focusVal);
      if (bPreview) bPreview.textContent = url;
      const inviteText = nameVal
        ? `أهلاً ${nameVal}! ده رابط تحدّي «سهرة» — قيّمي اللي شفتيه من ١٠ بكسور وابعتي بطاقة الستوري ورابط توأم الذوق:\n${url}`
        : `جرب تحدّي «سهرة» للأفلام والمسلسلات القصيرة وابعت لي رابط توأم الذوق:\n${url}`;
      if (bWa) bWa.href = buildWhatsAppUrl(inviteText);
    };
    bName?.addEventListener("input", syncBuilder);
    bFocus?.addEventListener("change", syncBuilder);
    syncBuilder();
    bCopy?.addEventListener("click", async () => {
      if (bPreview?.textContent) {
        await copyToClipboard(bPreview.textContent);
        showToast("تم نسخ الرابط المخصّص");
      }
    });

    // IMDb >= 7.0 Autocomplete Nomination Logic
    const nomSearch = container.querySelector("#nom-search");
    const nomList = container.querySelector("#nom-results");
    const nomFeedback = container.querySelector("#nom-gate-feedback");

    container.querySelector("#btn-clear-nom-pick")?.addEventListener("click", () => {
      selectedNomCandidate = null;
      renderInner();
    });

    nomSearch?.addEventListener("input", async (e) => {
      const q = e.target.value.trim();
      selectedNomCandidate = null;
      if (!ratingsRows.length) {
        ratingsRows = await loadRatingsIndex();
      }
      if (q.length < 2) {
        if (nomList) {
          nomList.hidden = true;
          nomList.innerHTML = "";
        }
        if (nomFeedback) nomFeedback.innerHTML = "";
        return;
      }
      const hits = searchRatingsIndex(ratingsRows, q, 7);
      if (!nomList) return;
      if (hits.length === 0) {
        nomList.hidden = true;
        nomList.innerHTML = "";
        if (nomFeedback) {
          nomFeedback.innerHTML = `<div class="nom-reject-msg">العمل ده تقييمه أقل من ٧ أو لسه ماعندوش تقييم كافي (أو مش فيلم/ميني سيريز)، فمش هيدخل التحدّي.</div>`;
        }
      } else {
        if (nomFeedback) nomFeedback.innerHTML = "";
        nomList.hidden = false;
        nomList.innerHTML = hits
          .map(
            (h, i) => `
          <button type="button" class="autocomplete-option" role="option" data-hit-idx="${i}">
            <span>
              <strong>${bdi(h.title)}</strong> (${toArabicDigits(h.year)})
              <small>${h.type === "limited_series" ? "ميني سيريز" : "فيلم"}</small>
            </span>
            <span class="badge badge-imdb">★ ${formatScoreAr(h.rating)}</span>
          </button>
        `
          )
          .join("");

        nomList.querySelectorAll("[data-hit-idx]").forEach((optBtn) => {
          optBtn.addEventListener("click", () => {
            selectedNomCandidate = hits[Number(optBtn.dataset.hitIdx)];
            nomList.hidden = true;
            renderInner();
          });
        });
      }
    });

    const nomSlider = container.querySelector("#nom-rating-slider");
    const nomDisplay = container.querySelector("#nom-rating-display");
    const syncNomRating = (v) => {
      nomDraftRating = clampRating(v);
      if (nomSlider) nomSlider.value = nomDraftRating.toFixed(1);
      if (nomDisplay) nomDisplay.textContent = `${formatScoreAr(nomDraftRating)} / ١٠`;
    };
    nomSlider?.addEventListener("input", (e) => syncNomRating(e.target.value));
    container.querySelector("#nom-step-down")?.addEventListener("click", () => syncNomRating(nomDraftRating - 0.1));
    container.querySelector("#nom-step-up")?.addEventListener("click", () => syncNomRating(nomDraftRating + 0.1));

    container.querySelector("#nomination-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!selectedNomCandidate) {
        if (nomFeedback) {
          nomFeedback.innerHTML = `<div class="nom-reject-msg">العمل ده تقييمه أقل من ٧ أو لسه ماعندوش تقييم كافي — لازم تختار عمل من قائمة الفهرس (IMDb ٧.٠+).</div>`;
        }
        showToast("اختر عملاً من فهرس IMDb (٧.٠+) أولاً");
        return;
      }
      const noteInput = container.querySelector("#nom-note");
      try {
        addNomination({
          imdb_id: selectedNomCandidate.imdb_id,
          imdb_rating: selectedNomCandidate.rating,
          year: selectedNomCandidate.year,
          title: selectedNomCandidate.title,
          type: selectedNomCandidate.type,
          rating: nomDraftRating,
          note: noteInput?.value || "",
        });
        selectedNomCandidate = null;
        showToast("تمت إضافة الترشيح المُتحقَّق لقائمة التحدّي!");
        renderInner();
      } catch (err) {
        showToast(err.message);
      }
    });

    container.querySelectorAll("[data-remove-nom]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeNomination(btn.dataset.removeNom);
        showToast("تم حذف الترشيح");
        renderInner();
      });
    });
  };

  renderInner();
}
