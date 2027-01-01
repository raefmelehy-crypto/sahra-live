/**
 * Sahra (سهرة) v2.0 — Screen 4: مساحتي
 * - Hardened Gemini Card Generator (checks catalog first, never takes IMDb/providers from LLM, stamps unverified badge)
 * - Personal Watchlist + Private Notes
 * - JSON Backup/Restore (device-only Gemini key NEVER exported) + Monthly backup nudge
 * - iPhone Safari Add-to-Home-Screen storage persistence tip
 * - «عن سهرة والمصادر» with mandatory TMDB disclaimer + JustWatch + IMDb attribution (P0 #5)
 */

import { getReserveStats } from "../catalog.js";
import { generateTitleWithGemini } from "../gemini.js";
import { icon } from "../icons.js";
import {
  addCustomTitle,
  addWatchlistItem,
  clearGeminiApiKey,
  exportBackupJson,
  getGeminiApiKey,
  importBackupJson,
  loadState,
  needsMonthlyBackupNudge,
  removeWatchlistItem,
  setGeminiApiKey,
} from "../storage.js";
import {
  bdi,
  copyToClipboard,
  escapeHtml,
  formatScoreAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

export function renderMySpaceView(container, titles, onCatalogMutated, { reservePool = [] } = {}) {
  const renderInner = () => {
    const state = loadState();
    const hasKey = Boolean(getGeminiApiKey());
    const showBackupNudge = needsMonthlyBackupNudge();
    const reserveStats = getReserveStats(reservePool, state);
    const activeStockCount = titles.filter((t) => state.entries[t.slug]?.status !== "seen").length;
    const seenArchiveCount = titles.filter((t) => state.entries[t.slug]?.status === "seen").length;

    const notedTitles = titles
      .map((t) => ({ title: t, entry: state.entries[t.slug] }))
      .filter(({ entry }) => entry && (entry.note?.trim() || entry.status === "seen"));

    const watchlistText = state.watchlist.length
      ? [
          "🎬 قائمة أعمال عايز أتفرج عليها (من تطبيق سهرة):",
          ...state.watchlist.map(
            (w, i) =>
              `${toArabicDigits(i + 1)}. ${w.title} (${w.type === "limited_series" ? "ميني سيريز" : "فيلم"})${w.note ? ` — ${w.note}` : ""}`
          ),
        ].join("\n")
      : "";

    container.innerHTML = `
      <section class="section-block">
        <h1 class="page-title">مساحتي الخاصة</h1>
        <p class="section-sub">أضف أعمال جديدة لمكتبتك، تابع مخزونك النشط والبدائل الاحتياطية، وخد نسخة احتياطية كاملة في أي وقت (كل بياناتك على جهازك فقط).</p>
      </section>

      <!-- Stock Cap & Reserve Vault Status Panel -->
      <section class="section-block panel" aria-labelledby="stock-vault-heading">
        <div class="badge-row" style="margin-bottom:6px;">
          <span class="badge badge-replacement">قاعدة المخزون الثابت (١ قصاد ١)</span>
        </div>
        <h2 id="stock-vault-heading" class="section-title" style="margin-bottom:6px;">مخزونك النشط والاحتياطي</h2>
        <p class="section-sub" style="margin-bottom:12px;">
          طول ما ما قلتش «شفته»، المخزون النشط بيفضل ثابت بدون زحمة اقتراحات جديدة. وأول ما تقول «شفته» (بتقييم أو بدون تقييم)، بيتشال من المقترحات وبيتفتحلك فوراً بديل جديد من نفس النوع!
        </p>
        <div class="stats-strip">
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(activeStockCount)}</span>
            <span class="stat-label">مقترح نشط حالياً</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(seenArchiveCount)}</span>
            <span class="stat-label">أرشيف اللي شفته</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(reserveStats.unlockedCount)}</span>
            <span class="stat-label">بدائل انفتحتلك</span>
          </div>
          <div class="stat-tile">
            <span class="stat-num">${toArabicDigits(reserveStats.remaining)}</span>
            <span class="stat-label">متبقي في الاحتياطي</span>
          </div>
        </div>
        <p class="helper-text" style="margin:6px 0 0;">
          الاحتياطي المتبقي: <strong>${toArabicDigits(reserveStats.remainingMovies)}</strong> فيلم + <strong>${toArabicDigits(reserveStats.remainingSeries)}</strong> ميني سيريز جاهزين للتبديل الفوري أوفلاين.
        </p>
      </section>

      ${
        showBackupNudge
          ? `
        <section class="section-block">
          <div class="verdict-box" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span>تذكير شهري لطيف: احفظ نسخة احتياطية <bdi dir="ltr">JSON</bdi> لتقييماتك عشان تفضل في أمان دايماً.</span>
            <button type="button" class="btn btn-primary btn-compact" id="btn-nudge-export">${icon("download", "ico-sm")} تنزيل الآن</button>
          </div>
        </section>
      `
          : ""
      }

      <!-- Method 1: Hardened Gemini AI Card Generator -->
      <section class="section-block panel" aria-labelledby="gemini-heading">
        <div class="badge-row" style="margin-bottom:8px;">
          <span class="badge badge-gold">${icon("sparkles", "ico-xs")} توليد بطاقة بـ Gemini</span>
          <span class="badge badge-shield">${icon("shield", "ico-xs")} المفتاح على جهازك فقط</span>
        </div>
        <h2 id="gemini-heading" class="section-title" style="margin-bottom:6px;">أضف عمل جديد لمكتبتك</h2>
        <p class="section-sub" style="margin-bottom:14px;">
          التطبيق يبحث في الكتالوج الرسمي أولاً قبل التوليد، ولا يأخذ أبداً تقييم <bdi dir="ltr">IMDb</bdi> أو منصات العرض من الذكاء الاصطناعي، وتحمل البطاقة المولّدة شارة «مُولّدة وغير مُتحقق منها».
        </p>

        <div class="form-stack">
          <div>
            <label for="gemini-key-input" class="label-text">مفتاح <bdi dir="ltr">Gemini API</bdi> المجاني (${hasKey ? "✓ محفوظ على الجهاز" : "غير محفوظ"})</label>
            <div class="search-bar" style="margin-bottom:0;">
              <input
                id="gemini-key-input"
                type="password"
                class="input-field"
                placeholder="${hasKey ? "•••••••••••••••• (محفوظ على هذا الجهاز)" : "الصق مفتاح Gemini المجاني هنا..."}"
                autocomplete="off"
              />
              <button type="button" class="btn btn-secondary" id="btn-save-key">حفظ</button>
              ${hasKey ? `<button type="button" class="btn btn-ghost" id="btn-clear-key">مسح</button>` : ""}
            </div>
          </div>

          <form id="gemini-gen-form" class="form-stack">
            <div class="form-row-2">
              <div>
                <label for="gemini-title-query" class="label-text">اسم الفيلم أو الميني سيريز</label>
                <input id="gemini-title-query" type="text" class="input-field" placeholder="مثال: The Prestige أو Ripley..." required />
              </div>
              <div>
                <label for="gemini-title-type" class="label-text">النوع المفضّل</label>
                <select id="gemini-title-type" class="select-field">
                  <option value="auto">تلقائي</option>
                  <option value="limited_series">ميني سيريز قصيرة (٤–١٠ حلقات)</option>
                  <option value="movie">فيلم</option>
                </select>
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block" id="btn-run-gemini">
              ولّد بطاقة «سهرة» بدون حرق وأضفها للمكتبة
            </button>
            <div id="gemini-status" class="helper-text" aria-live="polite"></div>
          </form>
        </div>
      </section>

      <!-- Method 2: Personal Watchlist -->
      <section class="section-block panel" aria-labelledby="wl-heading">
        <h2 id="wl-heading" class="section-title" style="margin-bottom:6px;">أعمال عايز أتفرج عليها</h2>
        <p class="section-sub" style="margin-bottom:14px;">اكتب أي فيلم أو ميني سيريز سمعت عنه بدون أي مفتاح، وانسخ القائمة كلها بضغطة واحدة.</p>

        <form id="watchlist-form" class="form-stack">
          <div class="form-row-2">
            <div>
              <label for="wl-title" class="label-text">اسم العمل</label>
              <input id="wl-title" type="text" class="input-field" placeholder="اكتب اسم الفيلم أو الميني سيريز..." required />
            </div>
            <div>
              <label for="wl-type" class="label-text">النوع</label>
              <select id="wl-type" class="select-field">
                <option value="movie">فيلم</option>
                <option value="limited_series">ميني سيريز</option>
              </select>
            </div>
          </div>
          <div>
            <label for="wl-note" class="label-text">ملاحظة سريعة (مين رشّحهولك؟)</label>
            <input id="wl-note" type="text" class="input-field" placeholder="اختياري..." />
          </div>
          <div class="wa-bar">
            <button type="submit" class="btn btn-burgundy" style="flex:1;">أضف للقائمة</button>
            ${
              state.watchlist.length > 0
                ? `<button type="button" class="btn btn-secondary" id="btn-copy-watchlist">${icon("copy", "ico-sm")} نسخ القائمة</button>`
                : ""
            }
          </div>
        </form>

        ${
          state.watchlist.length > 0
            ? `
          <div class="simple-list">
            ${state.watchlist
              .map(
                (w) => `
              <div class="simple-list-item">
                <div>
                  <strong>${escapeHtml(w.title)}</strong>
                  <div class="helper-text" style="margin:2px 0 0;">
                    ${w.type === "limited_series" ? "ميني سيريز" : "فيلم"}${w.note ? ` · ${escapeHtml(w.note)}` : ""}
                  </div>
                </div>
                <button type="button" class="btn btn-ghost" data-rm-wl="${escapeHtml(w.id)}" aria-label="حذف ${escapeHtml(w.title)}">${icon("close", "ico-sm")}</button>
              </div>
            `
              )
              .join("")}
          </div>
        `
            : `<p class="helper-text" style="margin-top:12px;">قائمتك فاضية حالياً — أضف أول عمل سمعت عنه!</p>`
        }
      </section>

      <!-- Private Notes, Watched Archive & Replacements Overview -->
      <section class="section-block panel" aria-labelledby="notes-heading">
        <h2 id="notes-heading" class="section-title" style="margin-bottom:6px;">أرشيف اللي شفته وملاحظاتي الخاصة</h2>
        ${
          notedTitles.length === 0
            ? `<p class="helper-text">لسه ما سجّلتش أعمال شفتها أو ملاحظات — افتح أي عمل من المكتبة أو التحدّي وسجّل رأيك.</p>`
            : `
          <div class="simple-list">
            ${notedTitles
              .map(({ title, entry }) => {
                const repSlug = state.replacements?.[title.slug];
                const repTitle = repSlug ? titles.find((x) => x.slug === repSlug) : null;
                return `
              <a href="#/title/${encodeURIComponent(title.slug)}" class="simple-list-item">
                <div>
                  <strong>${escapeHtml(title.title_ar)}</strong> (${bdi(title.title_en)})
                  <div class="helper-text" style="margin:2px 0 0;">
                    ${
                      entry.status === "seen"
                        ? entry.rating != null
                          ? `✓ شفته · تقييمك: ${formatScoreAr(entry.rating)} / ١٠`
                          : "✓ شفته (بدون تقييم)"
                        : ""
                    }
                    ${repTitle ? ` · اتبدّل بـ «${escapeHtml(repTitle.title_ar)}»` : ""}
                    ${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}
                  </div>
                </div>
                <span class="badge badge-gold">فتح ←</span>
              </a>
            `;
              })
              .join("")}
          </div>
        `
        }
      </section>

      <!-- JSON Backup & Restore -->
      <section class="section-block panel" aria-labelledby="backup-heading">
        <h2 id="backup-heading" class="section-title" style="margin-bottom:6px;">النسخ الاحتياطي والاستعادة (<bdi dir="ltr">JSON</bdi>)</h2>
        <p class="section-sub" style="margin-bottom:14px;">
          انقل تقييماتك وملاحظاتك وترشيحاتك بين الآيفون والكمبيوتر بملف <bdi dir="ltr">JSON</bdi> نظيف وآمن (لا يحتوي أبداً على أي مفتاح API).
        </p>
        <div class="wa-bar">
          <button type="button" class="btn btn-primary" id="btn-export-json">${icon("download", "ico-sm")} تنزيل نسخة احتياطية JSON</button>
          <label class="btn btn-secondary" for="import-json-file" style="cursor:pointer;">
            استعادة من ملف JSON
            <input type="file" id="import-json-file" accept=".json,application/json" style="display:none;" />
          </label>
        </div>
      </section>

      <!-- iPhone & Android PWA Install Tips (with Safari 7-day storage persistence warning!) -->
      <section class="section-block panel" aria-labelledby="pwa-heading">
        <h2 id="pwa-heading" class="section-title" style="margin-bottom:6px;">تثبيت «سهرة» كتطبيق أوفلاين على الآيفون</h2>
        <p class="helper-text" style="font-size:0.92rem;color:var(--text-secondary);">
          • <strong>مهم لمستخدمي الآيفون (<bdi dir="ltr">Safari</bdi>):</strong> متصفح Safari قد يمسح بيانات المواقع غير المثبّتة بعد عدة أيام من عدم الاستخدام؛ أما <strong>التطبيق المثبّت على الشاشة الرئيسية</strong> فيحفظ بياناتك وبوستراتك أوفلاين بأمان!<br />
          • <strong>طريقة التثبيت:</strong> اضغط زر المشاركة تحت ← اختار <strong>«إضافة إلى الشاشة الرئيسية» (<bdi dir="ltr">Add to Home Screen</bdi>)</strong>.<br />
          • <strong>على الأندرويد (<bdi dir="ltr">Chrome</bdi>):</strong> اضغط قائمة <strong>⋮</strong> ← اختار <strong>«تثبيت التطبيق»</strong>.
        </p>
      </section>

      <!-- About Sahra & Mandatory Attribution (P0 #5: TMDB + JustWatch + IMDb) -->
      <section class="section-block panel about-sources-panel" aria-labelledby="about-heading">
        <div class="badge-row" style="margin-bottom:8px;">
          <span class="badge badge-muted">${icon("info", "ico-xs")} عن سهرة والمصادر</span>
        </div>
        <h2 id="about-heading" class="section-title" style="margin-bottom:8px;">المصادر والنسبة الرسمية</h2>

        <div class="tmdb-credit-box">
          <div class="tmdb-wordmark" dir="ltr" aria-label="TMDB">
            <span class="tmdb-pill">TMDB</span>
          </div>
          <p class="helper-text" style="margin:0;color:var(--text-secondary);" dir="ltr">
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
        </div>

        <ul class="sources-list">
          <li><strong>تقييمات وعدد الأصوات:</strong> مستقاة من مجموعات بيانات <bdi dir="ltr">IMDb</bdi> المفتوحة للاستخدام الشخصي غير التجاري (<bdi dir="ltr">title.ratings.tsv.gz</bdi>).</li>
          <li><strong>منصات العرض في مصر:</strong> بيانات التوفّر مقدّمة من <bdi dir="ltr">JustWatch</bdi> عبر <bdi dir="ltr">TMDB Watch Providers</bdi> مع الإشارة الصريحة عند عدم التأكد.</li>
          <li><strong>الخصوصية:</strong> لا يحتوي التطبيق العام على أي أسماء شخصية أو مفاتيح API، وكل التقييمات وروابط «توأم الذوق» تُعالَج محلياً على جهازك فقط.</li>
        </ul>
      </section>
    `;

    const doExport = () => {
      const jsonStr = exportBackupJson();
      const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sahra-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("تم تنزيل النسخة الاحتياطية JSON");
      renderInner();
    };

    container.querySelector("#btn-export-json")?.addEventListener("click", doExport);
    container.querySelector("#btn-nudge-export")?.addEventListener("click", doExport);

    container.querySelector("#btn-save-key")?.addEventListener("click", () => {
      const inp = container.querySelector("#gemini-key-input");
      if (!inp?.value.trim()) {
        showToast("اكتب المفتاح أولاً");
        return;
      }
      setGeminiApiKey(inp.value.trim());
      showToast("تم حفظ مفتاح Gemini على هذا الجهاز فقط");
      renderInner();
    });

    container.querySelector("#btn-clear-key")?.addEventListener("click", () => {
      clearGeminiApiKey();
      showToast("تم مسح المفتاح من الجهاز");
      renderInner();
    });

    container.querySelector("#gemini-gen-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const qEl = container.querySelector("#gemini-title-query");
      const typeEl = container.querySelector("#gemini-title-type");
      const statusEl = container.querySelector("#gemini-status");
      const btnEl = container.querySelector("#btn-run-gemini");
      if (!qEl?.value.trim()) return;

      if (btnEl) btnEl.disabled = true;
      if (statusEl) statusEl.textContent = "جاري الفحص في المكتبة وتوليد البطاقة بدون حرق...";
      try {
        const created = await generateTitleWithGemini(qEl.value.trim(), typeEl?.value || "auto");
        if (created.alreadyInCatalog) {
          showToast(`«${created.title_ar}» موجود بالفعل في مكتبة سهرة المُتحقَّق منها!`);
          window.location.hash = `#/title/${encodeURIComponent(created.slug)}`;
          return;
        }
        addCustomTitle(created);
        if (onCatalogMutated) await onCatalogMutated();
        showToast(`تمت إضافة «${created.title_ar}» بشارة مُولّدة وغير مُتحقق منها`);
        window.location.hash = `#/title/${encodeURIComponent(created.slug)}`;
      } catch (err) {
        if (statusEl) statusEl.textContent = `تنبيه: ${err.message}`;
      } finally {
        if (btnEl) btnEl.disabled = false;
      }
    });

    container.querySelector("#watchlist-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const tEl = container.querySelector("#wl-title");
      const tyEl = container.querySelector("#wl-type");
      const nEl = container.querySelector("#wl-note");
      if (!tEl?.value.trim()) return;
      addWatchlistItem({
        title: tEl.value.trim(),
        type: tyEl?.value || "movie",
        note: nEl?.value || "",
      });
      showToast("تمت الإضافة لقائمة «أعمال عايز أتفرج عليها»");
      renderInner();
    });

    container.querySelector("#btn-copy-watchlist")?.addEventListener("click", async () => {
      await copyToClipboard(watchlistText);
      showToast("تم نسخ القائمة");
    });

    container.querySelectorAll("[data-rm-wl]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeWatchlistItem(btn.dataset.rmWl);
        renderInner();
      });
    });

    container.querySelector("#import-json-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const txt = await file.text();
        importBackupJson(txt);
        if (onCatalogMutated) await onCatalogMutated();
        showToast("تمت استعادة بياناتك بنجاح");
        renderInner();
      } catch {
        showToast("الملف غير صالح — تأكد إنه نسخة احتياطية من سهرة");
      }
    });
  };

  renderInner();
}
