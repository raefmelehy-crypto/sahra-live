/**
 * Sahra (سهرة) — Screen 4: مساحتي (AI Gemini Generator + Watchlist + Private Notes + JSON Backup/Restore)
 */

import { generateTitleWithGemini } from "../gemini.js";
import {
  addCustomTitle,
  addWatchlistItem,
  clearGeminiApiKey,
  exportBackupJson,
  getGeminiApiKey,
  importBackupJson,
  loadState,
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

export function renderMySpaceView(container, titles, onCatalogMutated) {
  const renderInner = () => {
    const state = loadState();
    const hasKey = Boolean(getGeminiApiKey());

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
        <p class="section-sub">أضف أعمال جديدة لمكتبتك، احفظ ملاحظاتك، وخد نسخة احتياطية كاملة في أي وقت (كل بياناتك على جهازك فقط).</p>
      </section>

      <!-- Method 1: Instant Gemini AI Card Generator -->
      <section class="section-block panel" aria-labelledby="gemini-heading">
        <div class="badge-row" style="margin-bottom:8px;">
          <span class="badge badge-gold">✨ الطريقة ١: توليد فوري بالذكاء الاصطناعي</span>
          <span class="badge badge-shield">🔒 المفتاح على جهازك فقط</span>
        </div>
        <h2 id="gemini-heading" class="section-title" style="margin-bottom:6px;">أضف أي فيلم أو ميني سيريز بمفتاح Gemini المجاني</h2>
        <p class="section-sub" style="margin-bottom:14px;">
          مفتاحك بيتحفظ محلياً على جهازك فقط ولا يُرفع لأي سيرفر ولا يدخل أبداً في ملف النسخة الاحتياطية JSON.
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
              ✨ ولّد بطاقة «سهرة» بدون حرق وأضفها للمكتبة
            </button>
            <div id="gemini-status" class="helper-text" aria-live="polite"></div>
          </form>
        </div>
      </section>

      <!-- Method 2: Personal Watchlist ("أعمال عايز أتفرج عليها") -->
      <section class="section-block panel" aria-labelledby="wl-heading">
        <div class="badge-row" style="margin-bottom:8px;">
          <span class="badge badge-burgundy">📝 الطريقة ٢: قائمة سريعة بدون أي مفتاح</span>
        </div>
        <h2 id="wl-heading" class="section-title" style="margin-bottom:6px;">أعمال عايز أتفرج عليها</h2>
        <p class="section-sub" style="margin-bottom:14px;">اكتب أي فيلم أو ميني سيريز سمعت عنه، وانسخ القائمة كلها بضغطة واحدة عشان تبعتها في الشات وتضيفها لاحقاً.</p>

        <form id="watchlist-form" class="form-stack">
          <div class="form-row-2">
            <div>
              <label for="wl-title" class="label-text">اسم العمل</label>
              <input id="wl-title" type="text" class="input-field" placeholder="اكتب اسم الفيلم أو الميني سيريز..." required />
            </div>
            <div>
              <label for="wl-type" class="label-text">النوع</label>
              <select id="wl-type" class="select-field">
                <option value="movie">🎬 فيلم</option>
                <option value="limited_series">📺 ميني سيريز</option>
              </select>
            </div>
          </div>
          <div>
            <label for="wl-note" class="label-text">ملاحظة سريعة (مين رشّحهولك؟)</label>
            <input id="wl-note" type="text" class="input-field" placeholder="اختياري..." />
          </div>
          <div class="wa-bar">
            <button type="submit" class="btn btn-burgundy" style="flex:1;">➕ أضف للقائمة</button>
            ${
              state.watchlist.length > 0
                ? `<button type="button" class="btn btn-secondary" id="btn-copy-watchlist">📋 نسخ القائمة للشات</button>`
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
                <button type="button" class="btn btn-ghost" data-rm-wl="${escapeHtml(w.id)}" aria-label="حذف ${escapeHtml(w.title)}">🗑️</button>
              </div>
            `
              )
              .join("")}
          </div>
        `
            : `<p class="helper-text" style="margin-top:12px;">قائمتك فاضية حالياً — أضف أول عمل سمعت عنه!</p>`
        }
      </section>

      <!-- Private Notes & Ratings Overview -->
      <section class="section-block panel" aria-labelledby="notes-heading">
        <h2 id="notes-heading" class="section-title" style="margin-bottom:6px;">ملاحظاتي وتقييماتي الخاصة</h2>
        ${
          notedTitles.length === 0
            ? `<p class="helper-text">لسه ما كتبتش ملاحظات أو تقييمات — افتح أي عمل من المكتبة أو التحدّي وسجّل رأيك.</p>`
            : `
          <div class="simple-list">
            ${notedTitles
              .map(
                ({ title, entry }) => `
              <a href="#/title/${encodeURIComponent(title.slug)}" class="simple-list-item">
                <div>
                  <strong>${escapeHtml(title.title_ar)}</strong> (${bdi(title.title_en)})
                  <div class="helper-text" style="margin:2px 0 0;">
                    ${entry.status === "seen" ? `⭐ تقييمك: ${formatScoreAr(entry.rating ?? 7.5)} / ١٠` : ""}
                    ${entry.note ? ` · 📝 ${escapeHtml(entry.note)}` : ""}
                  </div>
                </div>
                <span class="badge badge-gold">فتح ←</span>
              </a>
            `
              )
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
          <button type="button" class="btn btn-primary" id="btn-export-json">⬇️ تنزيل نسخة احتياطية JSON</button>
          <label class="btn btn-secondary" for="import-json-file" style="cursor:pointer;">
            ⬆️ استعادة من ملف JSON
            <input type="file" id="import-json-file" accept=".json,application/json" style="display:none;" />
          </label>
        </div>
      </section>

      <!-- iPhone & Android PWA Install Tips -->
      <section class="section-block panel" aria-labelledby="pwa-heading">
        <h2 id="pwa-heading" class="section-title" style="margin-bottom:6px;">تثبيت «سهرة» كتطبيق أوفلاين على موبايلك</h2>
        <p class="helper-text" style="font-size:0.92rem;color:var(--text-secondary);">
          • <strong>على الآيفون (<bdi dir="ltr">Safari</bdi>):</strong> اضغط زر المشاركة <strong>⬆️</strong> تحت ← اختار <strong>«إضافة إلى الشاشة الرئيسية» (<bdi dir="ltr">Add to Home Screen</bdi>)</strong>.<br />
          • <strong>على الأندرويد (<bdi dir="ltr">Chrome</bdi>):</strong> اضغط قائمة <strong>⋮</strong> ← اختار <strong>«تثبيت التطبيق»</strong>.<br />
          • بعد الفتح الأول، المكتبة كلها والصور ٣D شغالة <strong>أوفلاين بالكامل</strong> حتى في الطيارة أو من غير إنترنت!
        </p>
      </section>
    `;

    // Key Save / Clear
    container.querySelector("#btn-save-key")?.addEventListener("click", () => {
      const inp = container.querySelector("#gemini-key-input");
      if (!inp?.value.trim()) {
        showToast("اكتب المفتاح أولاً");
        return;
      }
      setGeminiApiKey(inp.value.trim());
      showToast("تم حفظ مفتاح Gemini على هذا الجهاز فقط 🔒");
      renderInner();
    });

    container.querySelector("#btn-clear-key")?.addEventListener("click", () => {
      clearGeminiApiKey();
      showToast("تم مسح المفتاح من الجهاز");
      renderInner();
    });

    // Gemini Generator
    container.querySelector("#gemini-gen-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const qEl = container.querySelector("#gemini-title-query");
      const typeEl = container.querySelector("#gemini-title-type");
      const statusEl = container.querySelector("#gemini-status");
      const btnEl = container.querySelector("#btn-run-gemini");
      if (!qEl?.value.trim()) return;

      if (btnEl) btnEl.disabled = true;
      if (statusEl) statusEl.textContent = "⏳ جاري توليد البطاقة السينمائية بدون حرق...";
      try {
        const created = await generateTitleWithGemini(qEl.value.trim(), typeEl?.value || "auto");
        addCustomTitle(created);
        if (onCatalogMutated) await onCatalogMutated();
        showToast(`تمت إضافة «${created.title_ar}» لمكتبة سهرة! ✨`);
        window.location.hash = `#/title/${encodeURIComponent(created.slug)}`;
      } catch (err) {
        if (statusEl) statusEl.textContent = `⚠️ ${err.message}`;
      } finally {
        if (btnEl) btnEl.disabled = false;
      }
    });

    // Watchlist form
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
      showToast("تمت الإضافة لقائمة «أعمال عايز أتفرج عليها» 📝");
      renderInner();
    });

    container.querySelector("#btn-copy-watchlist")?.addEventListener("click", async () => {
      await copyToClipboard(watchlistText);
      showToast("تم نسخ القائمة للشات 📋");
    });

    container.querySelectorAll("[data-rm-wl]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeWatchlistItem(btn.dataset.rmWl);
        renderInner();
      });
    });

    // JSON Backup Export
    container.querySelector("#btn-export-json")?.addEventListener("click", () => {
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
      showToast("تم تنزيل النسخة الاحتياطية JSON ⬇️");
    });

    // JSON Backup Import
    container.querySelector("#import-json-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const txt = await file.text();
        importBackupJson(txt);
        if (onCatalogMutated) await onCatalogMutated();
        showToast("تمت استعادة بياناتك بنجاح ✅");
        renderInner();
      } catch {
        showToast("⚠️ الملف غير صالح — تأكد إنه نسخة احتياطية من سهرة");
      }
    });
  };

  renderInner();
}
