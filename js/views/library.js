/**
 * Sahra (سهرة) v2.0 — Screen 2: المكتبة (Poster-First 3-Column Grid + Bottom-Sheet Filter Drawer)
 * P0 #7: On mobile, top shows ONLY Search + «فلترة» button so the 3-column 2:3 poster grid is immediately above the fold!
 */

import { filterCatalog, isAvailableInEgypt } from "../catalog.js";
import {
  attachPointerTilt,
  paletteStyleAttr,
  resolvePosterUrl,
} from "../effects.js";
import { icon } from "../icons.js";
import { loadState } from "../storage.js";
import {
  escapeHtml,
  formatScoreAr,
  toArabicDigits,
} from "../utils.js";

const libraryFilters = {
  query: "",
  type: "all",
  mood: "all",
  school: "all",
  duration: "all",
  status: "active", // Default: active unwatched recommendations (retires watched & swaps in 1-for-1 replacements!)
  availableEg: false,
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

let sheetOpen = false;

function countActiveFilters() {
  let n = 0;
  if (libraryFilters.type !== "all") n++;
  if (libraryFilters.mood !== "all") n++;
  if (libraryFilters.school !== "all") n++;
  if (libraryFilters.duration !== "all") n++;
  if (libraryFilters.status !== "active") n++;
  if (libraryFilters.availableEg) n++;
  return n;
}

export function renderLibraryView(container, titles, { reservePool = [] } = {}) {
  const state = loadState();
  const filtered = filterCatalog(titles, libraryFilters, state.entries);
  const activeCount = countActiveFilters();

  const activePool = titles.filter((t) => state.entries[t.slug]?.status !== "seen");
  const seenArchiveCount = titles.filter((t) => state.entries[t.slug]?.status === "seen").length;
  const egCount = activePool.filter((t) => isAvailableInEgypt(t)).length;

  const lastRep = state.lastReplacement || null;
  const lastRepNew = lastRep ? titles.find((t) => t.slug === lastRep.replacementSlug) : null;
  const lastRepOld = lastRep ? titles.find((t) => t.slug === lastRep.replacedSlug) : null;

  container.innerHTML = `
    <!-- Ultra-compact Search + Filter Button bar so 3-column poster grid starts above the fold! -->
    <section class="library-topbar" aria-label="البحث والفلترة">
      <div class="library-search-row">
        <div class="search-input-wrap">
          <span class="search-icon-slot">${icon("search", "ico-sm")}</span>
          <label for="library-search" class="sr-only">ابحث بالعربي أو الإنجليزي</label>
          <input
            id="library-search"
            type="search"
            class="input-field has-icon"
            placeholder="ابحث باسم العمل، المخرج، البلد..."
            value="${escapeHtml(libraryFilters.query)}"
            autocomplete="off"
          />
        </div>
        <button
          type="button"
          class="btn ${activeCount > 0 ? "btn-primary" : "btn-secondary"} filter-trigger-btn"
          id="btn-open-filters"
          aria-expanded="${sheetOpen}"
          aria-controls="filter-sheet"
        >
          ${icon("filter", "ico-sm")}
          <span>فلترة</span>
          ${activeCount > 0 ? `<span class="filter-count-dot">${toArabicDigits(activeCount)}</span>` : ""}
        </button>
      </div>

      <div class="library-status-row">
        <span class="library-count-text">
          ${
            libraryFilters.status === "seen"
              ? `أرشيف اللي شفته: <strong>${toArabicDigits(filtered.length)}</strong> عمل`
              : `<strong>${toArabicDigits(filtered.length)}</strong> من ${toArabicDigits(activePool.length)} عمل نشط · بدون حرق`
          }
        </span>
        <div class="library-quick-pills">
          <button
            type="button"
            class="mini-pill ${libraryFilters.status === "seen" ? "is-active" : ""}"
            id="btn-quick-archive"
          >
            أرشيف اللي شفته (${toArabicDigits(seenArchiveCount)})
          </button>
          <button
            type="button"
            class="mini-pill ${libraryFilters.availableEg ? "is-active" : ""}"
            id="btn-quick-eg"
          >
            متاح بمصر (${toArabicDigits(egCount)})
          </button>
          ${
            activeCount > 0 || libraryFilters.query
              ? `<button type="button" class="mini-pill is-reset" id="btn-reset-filters">مسح</button>`
              : ""
          }
        </div>
      </div>

      ${
        lastRepNew && libraryFilters.status === "active"
          ? `
        <div class="library-swap-note">
          <span class="badge badge-replacement">بديل جديد</span>
          <span>
            ${
              lastRepOld
                ? `اتبدّل «${escapeHtml(lastRepOld.title_ar)}» بـ `
                : "انفتحلك من الاحتياطي: "
            }
            <a href="#/title/${encodeURIComponent(lastRepNew.slug)}"><strong>${escapeHtml(lastRepNew.title_ar)}</strong> ←</a>
          </span>
        </div>
      `
          : ""
      }
    </section>

    <!-- Poster-First 3-Column 2:3 Grid -->
    <section class="section-block" aria-live="polite" style="margin-bottom:12px;">
      ${
        filtered.length === 0
          ? `<div class="empty-state">
              <p>${libraryFilters.status === "seen" ? "لسه ما سجّلتش أعمال في أرشيف اللي شفته." : "مفيش أعمال مطابقة للفلاتر الحالية."}</p>
              <button type="button" class="btn btn-primary" id="btn-empty-reset">اعرض المقترحات النشطة</button>
            </div>`
          : `<div class="poster-grid" role="list">
              ${filtered
                .map((item, idx) => {
                  const entry = state.entries[item.slug];
                  const userBadge =
                    entry?.status === "seen"
                      ? `<span class="poster-user-dot is-seen" title="شفته">${entry.rating != null ? `✓ ${formatScoreAr(entry.rating)}` : "✓ شفته"}</span>`
                      : entry?.status === "interested"
                        ? `<span class="poster-user-dot is-interested" title="يشدّني">يشدّني</span>`
                        : "";

                  // Single clear badge rule: «بديل جديد» OR «اختيار سهرة» OR «جديد» OR unverified AI badge
                  const cornerBadge = item.is_unverified_ai
                    ? `<span class="poster-corner-pill is-ai">مُولّدة</span>`
                    : item.is_replacement
                      ? `<span class="poster-corner-pill is-replacement">بديل جديد</span>`
                      : item.is_sahra_pick
                        ? `<span class="poster-corner-pill is-pick">اختيار سهرة</span>`
                        : item.is_new
                          ? `<span class="poster-corner-pill is-new">جديد</span>`
                          : "";

                  return `
                    <a
                      href="#/title/${encodeURIComponent(item.slug)}"
                      class="poster-card tilt-card"
                      style="${paletteStyleAttr(item)}"
                      role="listitem"
                      aria-label="${escapeHtml(item.title_ar)} (${escapeHtml(item.title_en)})"
                    >
                      <div class="poster-frame" data-vt-slug="${escapeHtml(item.slug)}">
                        <img
                          src="${escapeHtml(resolvePosterUrl(item, "w342"))}"
                          alt="${escapeHtml(item.title_ar)}"
                          loading="${idx < 9 ? "eager" : "lazy"}"
                          decoding="async"
                        />
                        ${item.imdb_rating ? `<span class="poster-score">${icon("star", "ico-xs")} ${formatScoreAr(item.imdb_rating)}</span>` : ""}
                        ${cornerBadge}
                        ${userBadge}
                        <div class="tilt-glint" aria-hidden="true"></div>
                      </div>
                      <div class="poster-caption">
                        <h2 class="poster-title">${escapeHtml(item.title_ar)}</h2>
                        <div class="poster-meta">
                          ${toArabicDigits(item.year)} · ${item.type === "limited_series" ? `${toArabicDigits(item.episodes)} ح` : "فيلم"}
                        </div>
                      </div>
                    </a>
                  `;
                })
                .join("")}
            </div>`
      }
    </section>

    <!-- Bottom Sheet Filter Drawer -->
    <div class="filter-sheet-backdrop ${sheetOpen ? "is-open" : ""}" id="filter-sheet-backdrop" ${sheetOpen ? "" : "hidden"}></div>
    <aside
      id="filter-sheet"
      class="filter-sheet ${sheetOpen ? "is-open" : ""}"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filter-sheet-title"
      ${sheetOpen ? "" : "hidden"}
    >
      <div class="filter-sheet-handle" aria-hidden="true"></div>
      <div class="filter-sheet-head">
        <h2 id="filter-sheet-title" class="section-title" style="margin:0;">فلترة المكتبة</h2>
        <button type="button" class="icon-btn" id="btn-close-sheet" aria-label="إغلاق الفلاتر">
          ${icon("close", "ico-sm")}
        </button>
      </div>

      <div class="filter-sheet-body">
        <div class="filter-group">
          <div class="label-text">النوع</div>
          <div class="chip-wrap" role="group" aria-label="النوع">
            <button type="button" class="chip ${libraryFilters.type === "all" ? "is-active" : ""}" data-filter-type="all">الكل</button>
            <button type="button" class="chip ${libraryFilters.type === "limited_series" ? "is-active" : ""}" data-filter-type="limited_series">مسلسلات قصيرة</button>
            <button type="button" class="chip ${libraryFilters.type === "movie" ? "is-active" : ""}" data-filter-type="movie">أفلام</button>
          </div>
        </div>

        <div class="filter-group">
          <div class="label-text">المزاج السينمائي</div>
          <div class="chip-wrap" role="group" aria-label="المزاج">
            ${[
              ["all", "الكل"],
              ["espionage", "مخابرات وجاسوسية"],
              ["mystery", "غموض وتشويق"],
              ["comedy", "كوميديا ذكية"],
              ["drama", "دراما إنسانية"],
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="chip ${libraryFilters.mood === val ? "is-active" : ""}" data-filter-mood="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="filter-group">
          <label class="toggle-row" for="filter-available-eg">
            <span>متاح الآن بالاشتراك في مصر (${toArabicDigits(egCount)})</span>
            <input type="checkbox" id="filter-available-eg" ${libraryFilters.availableEg ? "checked" : ""} />
          </label>
        </div>

        <div class="filter-grid">
          <div>
            <label for="filter-school" class="label-text">المدرسة / البلد</label>
            <select id="filter-school" class="select-field">
              ${SCHOOLS.map(
                (sc) =>
                  `<option value="${escapeHtml(sc)}" ${libraryFilters.school === sc ? "selected" : ""}>${sc === "all" ? "كل المدارس" : escapeHtml(sc)}</option>`
              ).join("")}
            </select>
          </div>

          <div>
            <label for="filter-duration" class="label-text">المدة</label>
            <select id="filter-duration" class="select-field">
              <option value="all" ${libraryFilters.duration === "all" ? "selected" : ""}>كل المدد</option>
              <option value="short" ${libraryFilters.duration === "short" ? "selected" : ""}>حتى ساعتين وربع</option>
              <option value="medium" ${libraryFilters.duration === "medium" ? "selected" : ""}>٢.٥ – ٦ ساعات</option>
              <option value="weekend" ${libraryFilters.duration === "weekend" ? "selected" : ""}>ويكند (٦+ ساعات)</option>
            </select>
          </div>

          <div>
            <label for="filter-status" class="label-text">حالة المشاهدة</label>
            <select id="filter-status" class="select-field">
              <option value="active" ${libraryFilters.status === "active" ? "selected" : ""}>المقترحات النشطة (بدون اللي شفته)</option>
              <option value="unseen" ${libraryFilters.status === "unseen" ? "selected" : ""}>لسه ما اخترتش فيه</option>
              <option value="seen" ${libraryFilters.status === "seen" ? "selected" : ""}>أرشيف اللي شفته (${toArabicDigits(seenArchiveCount)})</option>
              <option value="interested" ${libraryFilters.status === "interested" ? "selected" : ""}>يشدّني للسهرة</option>
              <option value="skip" ${libraryFilters.status === "skip" ? "selected" : ""}>مش جوّي</option>
              <option value="all" ${libraryFilters.status === "all" ? "selected" : ""}>الكل (النشط + الأرشيف)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="filter-sheet-footer">
        <button type="button" class="btn btn-primary" id="btn-apply-sheet" style="flex:1;">
          اعرض ${toArabicDigits(filtered.length)} نتيجة
        </button>
        <button type="button" class="btn btn-secondary" id="btn-sheet-reset">مسح الكل</button>
      </div>
    </aside>
  `;

  attachPointerTilt(container);

  const rerender = () => renderLibraryView(container, titles, { reservePool });

  const searchInput = container.querySelector("#library-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      const pos = e.target.selectionStart;
      libraryFilters.query = e.target.value;
      rerender();
      const nextInput = container.querySelector("#library-search");
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });
  }

  const toggleSheet = (open) => {
    sheetOpen = open;
    rerender();
  };

  container.querySelector("#btn-open-filters")?.addEventListener("click", () => toggleSheet(true));
  container.querySelector("#btn-close-sheet")?.addEventListener("click", () => toggleSheet(false));
  container.querySelector("#btn-apply-sheet")?.addEventListener("click", () => toggleSheet(false));
  container.querySelector("#filter-sheet-backdrop")?.addEventListener("click", () => toggleSheet(false));

  container.querySelector("#btn-quick-archive")?.addEventListener("click", () => {
    libraryFilters.status = libraryFilters.status === "seen" ? "active" : "seen";
    rerender();
  });

  container.querySelector("#btn-quick-eg")?.addEventListener("click", () => {
    libraryFilters.availableEg = !libraryFilters.availableEg;
    rerender();
  });

  container.querySelector("#filter-available-eg")?.addEventListener("change", (e) => {
    libraryFilters.availableEg = e.target.checked;
    rerender();
  });

  container.querySelectorAll("[data-filter-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      libraryFilters.type = btn.dataset.filterType;
      rerender();
    });
  });

  container.querySelectorAll("[data-filter-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      libraryFilters.mood = btn.dataset.filterMood;
      rerender();
    });
  });

  const bindSelect = (id, key) => {
    container.querySelector(`#${id}`)?.addEventListener("change", (e) => {
      libraryFilters[key] = e.target.value;
      rerender();
    });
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
    libraryFilters.status = "active";
    libraryFilters.availableEg = false;
    sheetOpen = false;
    rerender();
  };
  container.querySelector("#btn-reset-filters")?.addEventListener("click", resetAction);
  container.querySelector("#btn-empty-reset")?.addEventListener("click", resetAction);
  container.querySelector("#btn-sheet-reset")?.addEventListener("click", resetAction);
}
