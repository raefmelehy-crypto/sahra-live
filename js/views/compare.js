/**
 * Sahra (سهرة) v2.0 — Taste Twin, 6-Axis SVG Radar & «خمّن تقييم صاحبك» (#/compare?d=...)
 * 100% Serverless: friend ratings arrive encoded in URL hash base64url, verified against IMDb >= 7.0 gate.
 */

import { getRatingsIndexMap } from "../catalog.js";
import {
  computeTasteCompatibility,
  computeTasteRadar,
  decodeAndVerifyRatings,
  encodeShareRatings,
  renderTasteRadarSvg,
} from "../compare-codec.js";
import { resolvePosterUrl } from "../effects.js";
import { icon } from "../icons.js";
import { loadState } from "../storage.js";
import { shareOrDownloadStoryCard } from "../story-card.js";
import {
  bdi,
  buildCompareUrl,
  buildWhatsAppUrl,
  clampRating,
  copyToClipboard,
  escapeHtml,
  formatScoreAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

export async function renderCompareView(container, titles, urlParams) {
  const ratingsMap = await getRatingsIndexMap();
  let friendToken = urlParams?.get("d") || "";

  // Interactive "Guess Friend's Rating" state
  const guessState = {
    guesses: {}, // slug -> { guessed: 8.0, revealed: true, points: 3 }
  };

  const renderInner = () => {
    const state = loadState();
    const myRadar = computeTasteRadar(state.entries, titles);
    const mySeenCount = Object.values(state.entries).filter((e) => e.status === "seen").length;
    const myRatedCount = Object.values(state.entries).filter(
      (e) => e.status === "seen" && e.rating != null
    ).length;
    const myToken = encodeShareRatings({
      entries: state.entries,
      nominations: state.nominations,
      catalog: titles,
    });
    const myCompareUrl = buildCompareUrl(window.location.href, myToken);

    const friend = friendToken ? decodeAndVerifyRatings(friendToken, titles, ratingsMap) : null;
    const comp = friend ? computeTasteCompatibility(state.entries, friend.ratings, titles) : null;
    const friendRadar = friend ? computeTasteRadar(friend.ratings, titles) : null;

    // Pick up to 5 titles friend rated for the "Guess Friend's Rating" mini-game
    const friendRatedItems = friend
      ? Object.entries(friend.ratings)
          .map(([slug, score]) => ({
            item: titles.find((t) => t.slug === slug),
            score,
          }))
          .filter((x) => x.item)
          .slice(0, 5)
      : [];

    const totalGuessPts = Object.values(guessState.guesses).reduce(
      (sum, g) => sum + (g.points || 0),
      0
    );
    const revealedCount = Object.values(guessState.guesses).filter((g) => g.revealed).length;

    container.innerHTML = `
      <section class="section-block">
        <div class="badge-row" style="margin-bottom:6px;">
          <span class="badge badge-gold">${icon("radar", "ico-xs")} توأم الذوق + رادار ٦ أذرع</span>
          <span class="badge badge-shield">${icon("shield", "ico-xs")} حساب محلي ١٠٠٪ بدون خادم</span>
        </div>
        <h1 class="page-title">توأم الذوق السينمائي</h1>
        <p class="section-sub">
          قارن تقييماتك مع أي صاحب — كل الحسابات بتتم على موبايلك فقط مع تطبيق قاعدة <bdi dir="ltr">IMDb 7.0+</bdi>.
        </p>
      </section>

      ${
        friend
          ? `
        <!-- Friend Comparison Hero -->
        <section class="challenge-header-card" aria-label="نتيجة التوافق">
          ${
            friend.rejectedCount > 0
              ? `<div class="nom-reject-msg" style="margin-bottom:10px;">تم استبعاد ${toArabicDigits(friend.rejectedCount)} عمل من الرابط لأنه أقل من IMDb ٧.٠ أو غير مُدرج في الفهرس.</div>`
              : ""
          }
          <div class="compare-hero-grid">
            <div class="compat-ring-wrap">
              <div class="compat-ring">
                <span class="compat-pct">${comp.compatibility !== null ? `${toArabicDigits(comp.compatibility)}٪` : "—"}</span>
                <span class="compat-sub">نسبة التوافق</span>
              </div>
              <p class="helper-text" style="text-align:center;margin:8px 0 0;">
                ${
                  comp.commonCount > 0
                    ? `بناءً على ${toArabicDigits(comp.commonCount)} أعمال مشتركة بينك وبين ${escapeHtml(friend.name)}${comp.commonCount < 5 ? " (مع خصم قِلّة الأعمال المشتركة)" : ""}`
                    : `لسه مفيش أعمال مشتركة قيّمتها أنت و${escapeHtml(friend.name)} — قيّم كام عمل في التحدّي وهتظهر النسبة فوراً!`
                }
              </p>
            </div>

            <div class="radar-card-wrap">
              ${renderTasteRadarSvg(myRadar, friendRadar, 260)}
              <div class="radar-legend">
                <span><i class="legend-dot is-me"></i> ذوقك أنت</span>
                <span><i class="legend-dot is-friend"></i> ذوق ${escapeHtml(friend.name)}</span>
              </div>
            </div>
          </div>

          <div class="wa-bar" style="margin-top:14px;">
            <button type="button" class="btn btn-primary" id="btn-compare-story">
              ${icon("imageCard", "ico-sm")} بطاقة ستوري للتوافق
            </button>
            <a href="${buildWhatsAppUrl(`🎬 نسبة توافق ذوقي مع ${friend.name} على «سهرة»: ${comp.compatibility !== null ? toArabicDigits(comp.compatibility) + "٪" : "جاهزين للمقارنة!"}\nقارن ذوقك مع ذوقي من هنا:\n${myCompareUrl}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp">
              ${icon("share", "ico-sm")} شارك النتيجة على واتساب
            </a>
          </div>
        </section>

        ${
          comp.bestMatch || comp.biggestClash
            ? `
          <section class="section-block">
            <div class="feature-duo-grid">
              ${
                comp.bestMatch
                  ? `
                <article class="panel compare-highlight-card is-agree">
                  <span class="badge badge-shield" style="margin-bottom:8px;">أكثر عمل اتفقتما عليه</span>
                  <div class="compare-poster-row">
                    <img src="${escapeHtml(resolvePosterUrl(comp.bestMatch.item, "w342"))}" alt="" />
                    <div>
                      <h3 class="title-card-h">${escapeHtml(comp.bestMatch.item.title_ar)}</h3>
                      <div class="title-card-sub">${bdi(comp.bestMatch.item.title_en)}</div>
                      <div class="compare-scores-pills">
                        <span class="badge badge-gold">أنت: ${formatScoreAr(comp.bestMatch.myScore)}</span>
                        <span class="badge badge-shield">${escapeHtml(friend.name)}: ${formatScoreAr(comp.bestMatch.friendScore)}</span>
                      </div>
                    </div>
                  </div>
                </article>
              `
                  : ""
              }

              ${
                comp.biggestClash
                  ? `
                <article class="panel compare-highlight-card is-clash">
                  <span class="badge badge-burgundy" style="margin-bottom:8px;">أكبر خلاف بينكما (وقود النقاش!)</span>
                  <div class="compare-poster-row">
                    <img src="${escapeHtml(resolvePosterUrl(comp.biggestClash.item, "w342"))}" alt="" />
                    <div>
                      <h3 class="title-card-h">${escapeHtml(comp.biggestClash.item.title_ar)}</h3>
                      <div class="title-card-sub">${bdi(comp.biggestClash.item.title_en)}</div>
                      <div class="compare-scores-pills">
                        <span class="badge badge-gold">أنت: ${formatScoreAr(comp.biggestClash.myScore)}</span>
                        <span class="badge badge-burgundy">${escapeHtml(friend.name)}: ${formatScoreAr(comp.biggestClash.friendScore)}</span>
                      </div>
                    </div>
                  </div>
                </article>
              `
                  : ""
              }
            </div>
          </section>
        `
            : ""
        }

        ${
          friendRatedItems.length > 0
            ? `
          <!-- Interactive Mini-Game: «خمّن تقييم صاحبك» (P2 #16) -->
          <section class="section-block panel" aria-labelledby="guess-heading">
            <div class="section-head">
              <div>
                <h2 id="guess-heading" class="section-title">لعبة: خمّن تقييم ${escapeHtml(friend.name)}!</h2>
                <p class="section-sub">قبل ما تشوف رقم ${escapeHtml(friend.name)}، خمّن أدّاه كام من ١٠! (فرق ٠.٥ أو أقل = ٣ نقاط)</p>
              </div>
              <span class="badge badge-gold">نقاطك: ${toArabicDigits(totalGuessPts)} / ${toArabicDigits(friendRatedItems.length * 3)}</span>
            </div>

            <div class="guess-list">
              ${friendRatedItems
                .map(({ item, score }) => {
                  const g = guessState.guesses[item.slug] || { guessed: 8.0, revealed: false, points: 0 };
                  return `
                    <div class="guess-row" data-guess-slug="${escapeHtml(item.slug)}">
                      <img src="${escapeHtml(resolvePosterUrl(item, "w342"))}" alt="" class="guess-thumb" />
                      <div class="guess-body">
                        <strong>${escapeHtml(item.title_ar)}</strong>
                        <span class="helper-text" style="margin:0;">${bdi(item.title_en)}</span>
                        ${
                          g.revealed
                            ? `
                              <div class="compare-scores-pills" style="margin-top:6px;">
                                <span class="badge badge-muted">تخمينك: ${formatScoreAr(g.guessed)}</span>
                                <span class="badge badge-gold">تقييم ${escapeHtml(friend.name)}: ${formatScoreAr(score)}</span>
                                <span class="badge ${g.points === 3 ? "badge-shield" : "badge-burgundy"}">+${toArabicDigits(g.points)} نقاط</span>
                              </div>
                            `
                            : `
                              <div class="guess-controls">
                                <input
                                  type="range"
                                  min="1.0"
                                  max="10.0"
                                  step="0.1"
                                  value="${g.guessed.toFixed(1)}"
                                  class="rating-slider"
                                  data-guess-slider="${escapeHtml(item.slug)}"
                                  aria-label="تخمين تقييم ${escapeHtml(item.title_ar)}"
                                />
                                <span class="guess-val" data-guess-val="${escapeHtml(item.slug)}">${formatScoreAr(g.guessed)}</span>
                                <button type="button" class="btn btn-primary btn-compact" data-guess-reveal="${escapeHtml(item.slug)}" data-actual="${score}">
                                  اكشف
                                </button>
                              </div>
                            `
                        }
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
            ${
              revealedCount === friendRatedItems.length && friendRatedItems.length > 0
                ? `<div class="verdict-box" style="margin-top:12px;">انتهت الجولة! جبت ${toArabicDigits(totalGuessPts)} من ${toArabicDigits(friendRatedItems.length * 3)} في تخمين ذوق ${escapeHtml(friend.name)}!</div>`
                : ""
            }
          </section>
        `
            : ""
        }
      `
          : `
        <!-- Solo Radar + Share My Taste Twin Link -->
        <section class="section-block panel">
          <div class="compare-hero-grid">
            <div class="radar-card-wrap">
              ${renderTasteRadarSvg(myRadar, null, 270)}
              <div class="radar-legend">
                <span><i class="legend-dot is-me"></i> بصمة ذوقك السينمائي (${toArabicDigits(mySeenCount)} أعمال مقيّمة)</span>
              </div>
            </div>
            <div class="form-stack">
              <h2 class="section-title">ابعت رابط ذوقك لصاحبك</h2>
              <p class="section-sub">
                لما صاحبك يفتح الرابط، هيشوف نسبة توافقكم، رادار ٦ أذرع مرسومين فوق بعض، وأكبر خلاف بينكم — وكل ده بدون سيرفر أو تسجيل دخول!
              </p>
              <div class="wa-bar">
                <button type="button" class="btn btn-primary" id="btn-copy-my-compare">
                  ${icon("copy", "ico-sm")} نسخ رابط توأم الذوق
                </button>
                <a href="${buildWhatsAppUrl(`🎬 شوف نسبة توافق ذوقنا السينمائي + رادار ٦ أذرع على تطبيق «سهرة»:\n${myCompareUrl}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp">
                  ${icon("share", "ico-sm")} ابعت على واتساب
                </a>
              </div>
            </div>
          </div>
        </section>
      `
      }

      <!-- Paste Friend's Compare Link Manually -->
      <section class="section-block panel">
        <h2 class="section-title" style="margin-bottom:6px;">قارن مع رابط صاحبك</h2>
        <p class="section-sub" style="margin-bottom:10px;">لو صاحبك بعتلك رابط «توأم الذوق»، الصقه هنا عشان تحسب التوافق والرادار فوراً.</p>
        <div class="search-bar" style="margin:0;">
          <input id="paste-compare-input" type="text" class="input-field" placeholder="الصق رابط #/compare?d=... هنا" />
          <button type="button" class="btn btn-primary" id="btn-load-compare-link">قارن الآن</button>
        </div>
      </section>
    `;

    // Bind guess sliders & reveal buttons
    container.querySelectorAll("[data-guess-slider]").forEach((sl) => {
      sl.addEventListener("input", (e) => {
        const slug = sl.dataset.guessSlider;
        const v = clampRating(e.target.value);
        guessState.guesses[slug] = { ...(guessState.guesses[slug] || {}), guessed: v, revealed: false };
        const lbl = container.querySelector(`[data-guess-val="${slug}"]`);
        if (lbl) lbl.textContent = formatScoreAr(v);
      });
    });

    container.querySelectorAll("[data-guess-reveal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.guessReveal;
        const actual = Number(btn.dataset.actual);
        const guessed = guessState.guesses[slug]?.guessed ?? 8.0;
        const diff = Math.abs(actual - guessed);
        const points = diff <= 0.5 ? 3 : diff <= 1.0 ? 2 : diff <= 1.5 ? 1 : 0;
        guessState.guesses[slug] = { guessed, revealed: true, points };
        renderInner();
      });
    });

    container.querySelector("#btn-copy-my-compare")?.addEventListener("click", async () => {
      if (myRatedCount === 0) {
        showToast("قيّم عمل واحد على الأقل (برقم) في التحدّي أو التفاصيل الأول!");
        return;
      }
      await copyToClipboard(myCompareUrl);
      showToast("تم نسخ رابط توأم الذوق!");
    });

    container.querySelector("#btn-compare-story")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      showToast("جاري رسم بطاقة ستوري توأم الذوق...");
      try {
        await shareOrDownloadStoryCard({
          titleLabel: "توأم الذوق السينمائي — سهرة",
          compatibilityPct: comp?.compatibility ?? null,
          friendName: friend?.name || "صاحبك",
          seenCount: mySeenCount,
          totalCount: titles.length,
          catalog: titles,
          entries: state.entries,
          friendRatings: friend?.ratings || null,
        });
        showToast("بطاقة التوافق جاهزة للمشاركة!");
      } catch (err) {
        showToast(err?.message || "تعذّر توليد البطاقة");
      } finally {
        btn.disabled = false;
      }
    });

    container.querySelector("#btn-load-compare-link")?.addEventListener("click", () => {
      const raw = String(container.querySelector("#paste-compare-input")?.value || "").trim();
      const m = raw.match(/[?&]d=([^&#]+)/);
      const tok = m ? decodeURIComponent(m[1]) : raw;
      const testDecode = decodeAndVerifyRatings(tok, titles, ratingsMap);
      if (!testDecode) {
        showToast("الرابط غير صالح — تأكد إنك نسخت رابط المقارنة كامل.");
        return;
      }
      friendToken = tok;
      renderInner();
    });
  };

  renderInner();
}
