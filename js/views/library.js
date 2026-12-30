/**
 * Sahra (سهرة) — Screen 2: المكتبة (30+ titles with Arabic/English search & rich filters)
 */

import { filterCatalog } from "../catalog.js";
import { loadState } from "../storage.js";
import {
  bdi,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  moodLabelAr,
  toArabicDigits,
} from "../utils.js";

const libraryFilters = {
  query: "",
  type: "all",
  mood: "all",
  school: "all",
  duration: "all",
  status: "all",
};

const SCHOOLS = [
  "all",
  "بريطاني",
  "أمريكي/منصات",
  "كوري",
  "إسباني/لاتيني",
  "إسكندنافي",
  "فرنسي",
  "ألماني",
  "ياباني",
  "عربي/مصري",
  "إيراني",
];

function statusLabel(entry) {
  if (!entry || !entry.status) return "";
  if (entry.status === "seen") {
    return `<span class="badge badge-gold">✓ شفته · ${formatScoreAr(entry.rating ?? 7.5)}</span>`;
  }
  if (entry.status === "interested") {
    return `<span class="badge badge-shield">🎬 يشدّني</span>`;
  }
  if (entry.status === "skip") {
    return `<span class="badge badge-muted">⏭ مش جوّي</span>`;
  }
  return "";
}

export function renderLibraryView(container, titles) {
  const state = loadState();
  const filtered = filterCatalog(titles, libraryFilters, state.entries);

  const seriesCount = titles.filter((t) => t.type === "limited_series").length;
  const moviesCount = titles.filter((t) => t.type === "movie").length;

  container.innerHTML = `
    <section class="section-block">
      <h1 class="page-title">مكتبة سهرة</h1>
      <p class="section-sub">
        ${toArabicDigits(titles.length)} عملاً منتقى (${toArabicDigits(seriesCount)} ميني سيريز قصيرة + ${toArabicDigits(moviesCount)} فيلماً) · كلها بدرع «بدون حرق النهاية».
      </p>
    </section>

    <section class="section-block panel" aria-label="البحث والفلاتر">
      <div class="search-bar">
        <label for="library-search" class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;">ابحث بالعربي أو الإنجليزي</label>
        <input
          id="library-search"
          type="search"
          class="input-field"
          placeholder="ابحث بالعربي أو الإنجليزي (اسم العمل، المخرج، البلد، النوع)..."
          value="${escapeHtml(libraryFilters.query)}"
          autocomplete="off"
        />
        ${
          libraryFilters.query ||
          libraryFilters.type !== "all" ||
          libraryFilters.mood !== "all" ||
          libraryFilters.school !== "all" ||
          libraryFilters.duration !== "all" ||
          libraryFilters.status !== "all"
            ? `<button type="button" class="btn btn-secondary" id="btn-reset-filters">مسح</button>`
            : ""
        }
      </div>

      <div class="chip-scroll" role="group" aria-label="تصفية حسب النوع">
        <button type="button" class="chip ${libraryFilters.type === "all" ? "is-active" : ""}" data-filter-type="all">الكل (${toArabicDigits(titles.length)})</button>
        <button type="button" class="chip ${libraryFilters.type === "limited_series" ? "is-active" : ""}" data-filter-type="limited_series">📺 مسلسلات قصيرة (${toArabicDigits(seriesCount)})</button>
        <button type="button" class="chip ${libraryFilters.type === "movie" ? "is-active" : ""}" data-filter-type="movie">🎬 أفلام (${toArabicDigits(moviesCount)})</button>
      </div>

      <div class="chip-scroll" style="margin-top:6px;" role="group" aria-label="تصفية حسب المزاج">
        ${[
          ["all", "كل التصنيفات"],
          ["espionage", "🕵️ مخابرات وجاسوسية"],
          ["mystery", "🔑 غموض وتويستات"],
          ["comedy", "☕ كوميديا ذكية"],
          ["drama", "🏮 دراما إنسانية"],
        ]
          .map(
            ([val, label]) =>
              `<button type="button" class="chip ${libraryFilters.mood === val ? "is-active" : ""}" data-filter-mood="${val}">${label}</button>`
          )
          .join("")}
      </div>

      <div class="filter-grid">
        <div>
          <label for="filter-school" class="label-text">المدرسة السينمائية / البلد</label>
          <select id="filter-school" class="select-field">
            ${SCHOOLS.map(
              (sc) =>
                `<option value="${escapeHtml(sc)}" ${libraryFilters.school === sc ? "selected" : ""}>${sc === "all" ? "كل المدارس والبلاد" : escapeHtml(sc)}</option>`
            ).join("")}
          </select>
        </div>

        <div>
          <label for="filter-duration" class="label-text">المدة</label>
          <select id="filter-duration" class="select-field">
            <option value="all" ${libraryFilters.duration === "all" ? "selected" : ""}>كل المدد</option>
            <option value="short" ${libraryFilters.duration === "short" ? "selected" : ""}>سهرة سريعة (حتى ساعتين وربع)</option>
            <option value="medium" ${libraryFilters.duration === "medium" ? "selected" : ""}>متوسط (٢.٥ – ٦ ساعات)</option>
            <option value="weekend" ${libraryFilters.duration === "weekend" ? "selected" : ""}>ميني سيريز لويكند (٦+ ساعات)</option>
          </select>
        </div>

        <div>
          <label for="filter-status" class="label-text">حالة المشاهدة</label>
          <select id="filter-status" class="select-field">
            <option value="all" ${libraryFilters.status === "all" ? "selected" : ""}>كل الحالات</option>
            <option value="unseen" ${libraryFilters.status === "unseen" ? "selected" : ""}>لسه ما شفتوش</option>
            <option value="seen" ${libraryFilters.status === "seen" ? "selected" : ""}>شفته قبل كده</option>
            <option value="interested" ${libraryFilters.status === "interested" ? "selected" : ""}>يشدّني للسهرة</option>
            <option value="skip" ${libraryFilters.status === "skip" ? "selected" : ""}>مش جوّي</option>
          </select>
        </div>
      </div>
    </section>

    <section class="section-block" aria-live="polite">
      <div class="section-head">
        <p class="section-sub">النتائج الظاهرة: <strong>${toArabicDigits(filtered.length)}</strong> من ${toArabicDigits(titles.length)}</p>
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state">
              <p>مفيش أعمال مطابقة للفلاتر الحالية.</p>
              <button type="button" class="btn btn-primary" id="btn-empty-reset">اعرض المكتبة كلها</button>
            </div>`
          : `<div class="titles-grid">
              ${filtered
                .map((item) => {
                  const entry = state.entries[item.slug];
                  return `
                    <article class="title-card">
                      <a href="#/title/${encodeURIComponent(item.slug)}" class="title-card-art" aria-label="${escapeHtml(item.title_ar)}">
                        <img src="./${escapeHtml(item.artwork)}" alt="" loading="lazy" />
                        <span class="spotlight-imdb">★ ${formatScoreAr(item.imdb_rating)}</span>
                        <span class="card-type-pill">${formatTypeBadgeAr(item)}</span>
                      </a>
                      <div class="title-card-body">
                        <div class="badge-row">
                          <span class="badge badge-gold">${escapeHtml(item.school)}</span>
                          <span class="badge badge-muted">${moodLabelAr(item.mood)}</span>
                          <span class="badge badge-shield">🛡️ بدون حرق</span>
                        </div>
                        <h2 class="title-card-h">
                          <a href="#/title/${encodeURIComponent(item.slug)}">${escapeHtml(item.title_ar)}</a>
                        </h2>
                        <div class="title-card-sub">${bdi(item.title_en)} · ${toArabicDigits(item.year)}</div>
                        <div class="title-card-meta">${formatDurationAr(item)} · ${escapeHtml(item.country_ar)}</div>
                        <p class="title-card-excerpt">${escapeHtml(item.why_worth_your_night)}</p>
                        <div class="title-card-footer">
                          <div>${statusLabel(entry) || `<span class="badge badge-muted">${escapeHtml(item.rarity_tier)}</span>`}</div>
                          <a href="#/title/${encodeURIComponent(item.slug)}" class="btn btn-secondary">التفاصيل</a>
                        </div>
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    </section>
  `;

  const searchInput = container.querySelector("#library-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      const pos = e.target.selectionStart;
      libraryFilters.query = e.target.value;
      renderLibraryView(container, titles);
      const nextInput = container.querySelector("#library-search");
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });
  }

  container.querySelectorAll("[data-filter-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      libraryFilters.type = btn.dataset.filterType;
      renderLibraryView(container, titles);
    });
  });

  container.querySelectorAll("[data-filter-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      libraryFilters.mood = btn.dataset.filterMood;
      renderLibraryView(container, titles);
    });
  });

  const bindSelect = (id, key) => {
    const el = container.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("change", () => {
        libraryFilters[key] = el.value;
        renderLibraryView(container, titles);
      });
    }
  };
  bindSelect("filter-school", "school");
  bindSelect("filter-duration", "duration");
  bindSelect("filter-status", "status");

  const resetAction = () => {
    libraryFilters.query = "";
    libraryFilters.type = "all";
    libraryFilters.mood = "all";
    libraryFilters.school = "all";
    libraryFilters.duration = "all";
    libraryFilters.status = "all";
    renderLibraryView(container, titles);
  };
  container.querySelector("#btn-reset-filters")?.addEventListener("click", resetAction);
  container.querySelector("#btn-empty-reset")?.addEventListener("click", resetAction);
}
