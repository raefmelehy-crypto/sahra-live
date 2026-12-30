/**
 * Sahra (سهرة) — Screen 3: التحدّي (تحدّي دودة الأفلام والمسلسلات)
 * PRIVACY: Zero real personal names hardcoded anywhere. Personalization comes dynamically from URL (?to=...&focus=...).
 */

import {
  addNomination,
  loadState,
  removeNomination,
  updateTitleEntry,
} from "../storage.js";
import {
  bdi,
  buildChallengeUrl,
  buildChallengeWhatsAppText,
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

function getConnoisseurRank(pct) {
  if (pct >= 75) return "👑 أسطورة السينما والدراما";
  if (pct >= 50) return "🏆 دودة أفلام ومسلسلات محترفة";
  if (pct >= 25) return "🎬 ذوّيق سينما عالمية";
  if (pct > 0) return "🌙 بداية سهرة واعدة";
  return "✨ جاهز لبدء التحدّي";
}

export function renderChallengeView(container, titles, urlParams) {
  const recipientName = (urlParams?.get("to") || "").trim();
  const focusParam = urlParams?.get("focus");
  if (focusParam && ["series", "movies", "all"].includes(focusParam)) {
    activeFocus = focusParam;
  }

  const renderInner = () => {
    const state = loadState();
    const seriesCount = titles.filter((t) => t.type === "limited_series").length;
    const moviesCount = titles.filter((t) => t.type === "movie").length;

    const scopedTitles = titles.filter((t) => {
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

    const waMessage = buildChallengeWhatsAppText({
      recipientName,
      focus: activeFocus,
      titles,
      userEntries: state.entries,
      nominations: state.nominations,
    });
    const waHref = buildWhatsAppUrl(waMessage);

    container.innerHTML = `
      <section class="challenge-header-card" aria-label="ملخص تحدّي سهرة">
        <div class="badge-row" style="margin-bottom:8px;">
          <span class="badge badge-gold">🏆 تحدّي دودة الأفلام والمسلسلات</span>
          <span class="badge badge-shield">🛡️ بدون حرق النهاية</span>
        </div>

        <h1 class="page-title">
          ${recipientName ? `أهلاً ${escapeHtml(recipientName)} في تحدّي سهرة!` : "تحدّي «شفته ولا لسه؟»"}
        </h1>
        <p class="section-sub" style="margin-bottom:12px;">
          ${
            recipientName
              ? `علمي على اللي شفتيه من القائمة وقيّميه من ١٠ بكسور عشرية (زي ٧.٥ أو ٨.٤)، ورشّحي أعمال مش موجودة، وبعدين ابعتي النتيجة بضغطة على واتساب!`
              : `علّم على اللي شفته وقيّمه من ١٠ بكسور عشرية، رشّح أعمال جامدة مش في القائمة، وشارك نتيجتك على واتساب مع صحابك.`
          }
        </p>

        <!-- Quick Scope Tabs -->
        <div class="chip-scroll" role="tablist" aria-label="نطاق التحدّي" style="margin-bottom:10px;">
          <button type="button" role="tab" aria-selected="${activeFocus === "series"}" class="chip ${activeFocus === "series" ? "is-active" : ""}" data-scope="series">
            📺 مسلسلات قصيرة فقط (${toArabicDigits(seriesCount)})
          </button>
          <button type="button" role="tab" aria-selected="${activeFocus === "movies"}" class="chip ${activeFocus === "movies" ? "is-active" : ""}" data-scope="movies">
            🎬 أفلام فقط (${toArabicDigits(moviesCount)})
          </button>
          <button type="button" role="tab" aria-selected="${activeFocus === "all"}" class="chip ${activeFocus === "all" ? "is-active" : ""}" data-scope="all">
            ✨ المكتبة كلها (${toArabicDigits(titles.length)})
          </button>
        </div>

        <div class="stats-strip">
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(seenCount)} / ${toArabicDigits(scopedTitles.length)}</span>
            <span class="stat-label">شفته (${toArabicDigits(seenPct)}٪)</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(strongCount)}</span>
            <span class="stat-label">⭐ ترشيح قوي (٧.٠+)</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(interestedCount)}</span>
            <span class="stat-label">🎬 يشدّني</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(state.nominations.length)}</span>
            <span class="stat-label">➕ ترشيحات مضافة</span>
          </div>
        </div>

        <div class="badge-row" style="justify-content:space-between;margin-bottom:4px;">
          <span class="helper-text" style="margin:0;">الرتبة الحالية: <strong>${getConnoisseurRank(seenPct)}</strong></span>
          <span class="helper-text" style="margin:0;">التقدّم: ${toArabicDigits(answeredCount)} من ${toArabicDigits(scopedTitles.length)}</span>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width:${progressPct}%;"></div>
        </div>

        <!-- TOP WhatsApp Action Bar -->
        <div class="wa-bar">
          <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" id="wa-share-top">
            📲 ابعت النتيجة والتقييمات على واتساب
          </a>
          <button type="button" class="btn btn-secondary" id="wa-copy-top">📋 نسخ النتيجة</button>
        </div>
      </section>

      <!-- In-page Personalized Link Builder (No real names stored in code) -->
      <section class="section-block">
        <details class="foldable">
          <summary>
            <span>🔗 اصنع رابط تحدّي باسم أي شخص</span>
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
                  <option value="all">المكتبة كلها (${toArabicDigits(titles.length)})</option>
                  <option value="series">مسلسلات قصيرة فقط (${toArabicDigits(seriesCount)})</option>
                  <option value="movies">أفلام فقط (${toArabicDigits(moviesCount)})</option>
                </select>
              </div>
            </div>
            <div id="builder-url-preview" class="code-preview">${escapeHtml(buildChallengeUrl(window.location.href, "", "all"))}</div>
            <div class="wa-bar">
              <button type="button" class="btn btn-primary" id="builder-copy-link">📋 نسخ الرابط المخصّص</button>
              <a href="#" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" id="builder-send-wa">📲 ابعت الرابط على واتساب</a>
            </div>
          </div>
        </details>
      </section>

      <!-- Challenge Title List -->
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
                    <div>
                      <div class="badge-row" style="margin-bottom:4px;">
                        <span class="badge badge-muted">${toArabicDigits(idx + 1)}</span>
                        <span class="badge badge-burgundy">${formatTypeBadgeAr(item)}</span>
                        <span class="badge badge-gold">★ ${formatScoreAr(item.imdb_rating)}</span>
                        <span class="badge badge-muted">${escapeHtml(item.school)}</span>
                      </div>
                      <h2 class="title-card-h" style="margin-bottom:2px;">
                        <a href="#/title/${encodeURIComponent(item.slug)}">${escapeHtml(item.title_ar)}</a>
                      </h2>
                      <div class="title-card-sub">${bdi(item.title_en)} · ${toArabicDigits(item.year)} · ${formatDurationAr(item)}</div>
                    </div>
                    <a href="#/title/${encodeURIComponent(item.slug)}" class="btn btn-ghost" aria-label="تفاصيل ${escapeHtml(item.title_ar)}">التفاصيل</a>
                  </div>

                  <div class="challenge-actions" role="group" aria-label="حالة مشاهدة ${escapeHtml(item.title_ar)}">
                    <button type="button" class="status-btn ${st === "seen" ? "is-seen" : ""}" data-ch-action="seen" data-slug="${escapeHtml(item.slug)}">
                      ✓ شفته قبل كده
                    </button>
                    <button type="button" class="status-btn ${st === "interested" ? "is-interested" : ""}" data-ch-action="interested" data-slug="${escapeHtml(item.slug)}">
                      🎬 ما شفتوش — يشدّني!
                    </button>
                    <button type="button" class="status-btn ${st === "skip" ? "is-skip" : ""}" data-ch-action="skip" data-slug="${escapeHtml(item.slug)}">
                      ⏭ مش جوّي
                    </button>
                  </div>

                  ${
                    st === "seen"
                      ? `
                    <div class="rating-box" data-rating-box="${escapeHtml(item.slug)}">
                      <div class="rating-top-row">
                        <span class="rating-value-display" data-rating-label="${escapeHtml(item.slug)}">${formatScoreAr(r)} / ١٠</span>
                        ${strong ? `<span class="rating-strong-badge">⭐ ترشيح قوي للسهرة!</span>` : `<span class="badge badge-muted">أقل من ٧.٠</span>`}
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

      <!-- Custom Nomination Box (Bottom) -->
      <section class="section-block panel" aria-labelledby="nom-heading">
        <h2 id="nom-heading" class="section-title" style="margin-bottom:6px;">➕ رشّح فيلم أو ميني سيريز مش في القائمة</h2>
        <p class="section-sub" style="margin-bottom:14px;">عندك جوهرة جامدة مش موجودة هنا؟ ضيفها بتقييمك من ١٠ وهتتضمّن تلقائياً في رسالة الواتساب!</p>

        <form id="nomination-form" class="form-stack">
          <div class="form-row-2">
            <div>
              <label for="nom-title" class="label-text">اسم الفيلم أو الميني سيريز</label>
              <input id="nom-title" type="text" class="input-field" placeholder="مثال: Broadchurch أو The Prestige..." required />
            </div>
            <div>
              <label for="nom-type" class="label-text">النوع</label>
              <select id="nom-type" class="select-field">
                <option value="limited_series">📺 ميني سيريز قصيرة</option>
                <option value="movie">🎬 فيلم</option>
              </select>
            </div>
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

          <button type="submit" class="btn btn-primary btn-block">➕ إضافة الترشيح للقائمة</button>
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
                  <strong>${escapeHtml(n.title)}</strong>
                  <div class="helper-text" style="margin:2px 0 0;">
                    ${n.type === "limited_series" ? "ميني سيريز" : "فيلم"} · ⭐ ${formatScoreAr(n.rating)} / ١٠
                    ${n.note ? ` · ${escapeHtml(n.note)}` : ""}
                  </div>
                </div>
                <button type="button" class="btn btn-ghost" data-remove-nom="${escapeHtml(n.id)}" aria-label="حذف ترشيح ${escapeHtml(n.title)}">🗑️</button>
              </div>
            `
              )
              .join("")}
          </div>
        `
            : ""
        }
      </section>

      <!-- BOTTOM Prominent WhatsApp Action Bar -->
      <section class="section-block panel" aria-label="إرسال نتيجة التحدّي">
        <div class="wa-bar">
          <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" id="wa-share-bottom">
            📲 ابعت النتيجة والتقييمات على واتساب
          </a>
          <button type="button" class="btn btn-secondary" id="wa-copy-bottom">📋 نسخ النتيجة</button>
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
        const slug = btn.dataset.slug;
        const action = btn.dataset.chAction;
        updateTitleEntry(slug, { status: action });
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
        const delta = Number(btn.dataset.step);
        const cur = clampRating(loadState().entries[slug]?.rating ?? 7.5);
        applyRating(slug, cur + delta);
      });
    });

    container.querySelectorAll("[data-quick]").forEach((btn) => {
      btn.addEventListener("click", () => applyRating(btn.dataset.slug, btn.dataset.quick));
    });

    // Copy WhatsApp text
    const copyWa = async () => {
      await copyToClipboard(waMessage);
      showToast("تم نسخ نتيجة التحدّي والتقييمات — الصقها في واتساب 📲");
    };
    container.querySelector("#wa-copy-top")?.addEventListener("click", copyWa);
    container.querySelector("#wa-copy-bottom")?.addEventListener("click", copyWa);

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
        ? `أهلاً ${nameVal}! ده رابط تحدّي «سهرة» — قيّمي اللي شفتيه من ١٠ بكسور ورشّحي أي عمل مش في القائمة وابعتي النتيجة على واتساب:\n${url}`
        : `جرب تحدّي «سهرة» للأفلام والمسلسلات القصيرة وابعث لي نتيجتك على واتساب:\n${url}`;
      if (bWa) bWa.href = buildWhatsAppUrl(inviteText);
    };
    bName?.addEventListener("input", syncBuilder);
    bFocus?.addEventListener("change", syncBuilder);
    syncBuilder();

    bCopy?.addEventListener("click", async () => {
      if (bPreview?.textContent) {
        await copyToClipboard(bPreview.textContent);
        showToast("تم نسخ الرابط المخصّص 🔗");
      }
    });

    // Nomination form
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
      const titleInput = container.querySelector("#nom-title");
      const typeInput = container.querySelector("#nom-type");
      const noteInput = container.querySelector("#nom-note");
      if (!titleInput?.value.trim()) return;
      addNomination({
        title: titleInput.value.trim(),
        type: typeInput?.value || "movie",
        rating: nomDraftRating,
        note: noteInput?.value || "",
      });
      showToast("تمت إضافة ترشيحك لقائمة التحدّي ⭐");
      renderInner();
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
