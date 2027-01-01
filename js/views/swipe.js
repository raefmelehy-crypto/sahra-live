/**
 * Sahra (سهرة) v2.0 — 3-Second Swipe Picker («سهرة في ٣ ثوانٍ» — #/swipe & #/swipe?seed=...)
 * - Zero libraries: smooth CSS transform + pointer events
 * - Swipe Right = يشدّني (interested), Left = مش جوّي (skip), Up = شفته (seen)
 * - Group Seed Mode («وضع الشلة»): everyone swipes the same 10 titles & host computes group match!
 */

import {
  decodeSwipeResult,
  encodeSwipeResult,
  seededPickDeck,
} from "../compare-codec.js";
import { paletteStyleAttr, resolvePosterUrl } from "../effects.js";
import { icon } from "../icons.js";
import {
  loadState,
  markTitleWatchedWithReplacement,
  updateTitleEntry,
} from "../storage.js";
import {
  bdi,
  buildWhatsAppUrl,
  copyToClipboard,
  escapeHtml,
  formatDurationAr,
  formatScoreAr,
  formatTypeBadgeAr,
  showToast,
  toArabicDigits,
} from "../utils.js";

export function renderSwipeView(
  container,
  titles,
  urlParams,
  { reservePool = [], onCatalogMutated = null } = {}
) {
  let seed = (urlParams?.get("seed") || "").trim();
  const isGroupMode = Boolean(seed);
  const deck = isGroupMode
    ? seededPickDeck(titles, seed, 10)
    : (() => {
        const st = loadState().entries;
        const unseen = titles.filter((t) => !st[t.slug]?.status);
        const pool = unseen.length >= 4 ? unseen : titles.filter((t) => st[t.slug]?.status !== "seen");
        const finalPool = pool.length ? pool : titles;
        return seededPickDeck(finalPool, `solo-${new Date().toISOString().slice(0, 10)}`, 10);
      })();

  let currentIdx = 0;
  const sessionResult = { likes: [], skips: [], seen: [] };
  const groupFriends = [];

  // If URL already includes a friend's swipe token (?r=...), decode it automatically
  const incomingR = urlParams?.get("r");
  if (incomingR) {
    const dec = decodeSwipeResult(incomingR);
    if (dec) groupFriends.push(dec);
  }

  const recordDecision = async (item, action) => {
    if (action === "interested") {
      sessionResult.likes.push(item.slug);
      updateTitleEntry(item.slug, { status: "interested" });
    } else if (action === "skip") {
      sessionResult.skips.push(item.slug);
      updateTitleEntry(item.slug, { status: "skip" });
    } else if (action === "seen") {
      sessionResult.seen.push(item.slug);
      const res = markTitleWatchedWithReplacement(item.slug, item.type, reservePool);
      if (res.unlocked) {
        if (onCatalogMutated) await onCatalogMutated();
        showToast(`✓ شفت «${item.title_ar}» ← بدّلناهولك بـ «${res.unlocked.title_ar}»`);
      }
    }
    currentIdx += 1;
    renderInner();
  };

  const renderInner = () => {
    const remaining = deck.slice(currentIdx);
    const topCard = remaining[0];
    const nextCard = remaining[1];

    const baseHref = window.location.href.split("#")[0];
    const mySeed = seed || `sh${Math.random().toString(36).slice(2, 7)}`;
    const groupInviteUrl = `${baseHref}#/swipe?seed=${encodeURIComponent(mySeed)}`;
    const myResultToken = encodeSwipeResult({
      seed: mySeed,
      name: "أنا",
      ...sessionResult,
    });
    const myResultUrl = `${baseHref}#/swipe?seed=${encodeURIComponent(mySeed)}&r=${encodeURIComponent(myResultToken)}`;

    // Compute group intersection matches when friends' results are added
    const groupMatches = (() => {
      if (!groupFriends.length) return [];
      const allLikedSets = [
        new Set(sessionResult.likes),
        ...groupFriends.map((f) => new Set(f.likes)),
      ];
      return deck
        .map((t) => ({
          item: t,
          votes: allLikedSets.filter((s) => s.has(t.slug)).length,
          total: allLikedSets.length,
        }))
        .filter((x) => x.votes >= 2)
        .sort((a, b) => b.votes - a.votes || b.item.imdb_rating - a.item.imdb_rating);
    })();

    container.innerHTML = `
      <section class="section-block" style="margin-bottom:14px;">
        <div class="section-head">
          <div>
            <div class="badge-row" style="margin-bottom:4px;">
              <span class="badge badge-gold">${icon("swipe", "ico-xs")} سهرة في ٣ ثوانٍ</span>
              ${isGroupMode ? `<span class="badge badge-burgundy">وضع الشلّة · بذرة ${bdi(seed)}</span>` : ""}
            </div>
            <h1 class="page-title" style="margin:0;">اسحب وقرّر سهرتك</h1>
          </div>
          <button type="button" class="btn btn-secondary btn-compact" id="btn-group-seed">
            ${icon("share", "ico-sm")} وضع الشلّة
          </button>
        </div>
        <p class="section-sub">
          يمين: <strong>يشدّني</strong> · شمال: <strong>مش جوّي</strong> · فوق: <strong>شفته</strong> (${toArabicDigits(Math.min(currentIdx + 1, deck.length))} / ${toArabicDigits(deck.length)})
        </p>
      </section>

      ${
        topCard
          ? `
        <section class="swipe-stage" aria-label="كومة بطاقات السحب">
          <div class="swipe-stack">
            ${
              nextCard
                ? `
              <div class="swipe-card is-behind" aria-hidden="true" style="${paletteStyleAttr(nextCard)}">
                <img src="${escapeHtml(resolvePosterUrl(nextCard, "w780"))}" alt="" />
              </div>
            `
                : ""
            }
            <article class="swipe-card is-active" id="active-swipe-card" style="${paletteStyleAttr(topCard)}">
              <img src="${escapeHtml(resolvePosterUrl(topCard, "w780"))}" alt="${escapeHtml(topCard.title_ar)}" draggable="false" />
              <div class="swipe-card-scrim"></div>
              <div class="swipe-stamp is-like" id="stamp-like">يشدّني</div>
              <div class="swipe-stamp is-skip" id="stamp-skip">مش جوّي</div>
              <div class="swipe-stamp is-seen" id="stamp-seen">شفته</div>

              <div class="swipe-card-info">
                <div class="badge-row" style="margin-bottom:6px;">
                  <span class="badge badge-imdb">${icon("star", "ico-xs")} ${formatScoreAr(topCard.imdb_rating)} <bdi dir="ltr">IMDb</bdi></span>
                  <span class="badge badge-burgundy">${formatTypeBadgeAr(topCard)}</span>
                  <span class="badge badge-muted">${escapeHtml(topCard.school)}</span>
                </div>
                <h2 class="swipe-card-title">${escapeHtml(topCard.title_ar)}</h2>
                <div class="swipe-card-meta">${bdi(topCard.title_en)} · ${toArabicDigits(topCard.year)} · ${formatDurationAr(topCard)}</div>
                <p class="swipe-card-verdict">${escapeHtml(topCard.watch_context?.tonight_verdict_ar || "")}</p>
              </div>
            </article>
          </div>

          <div class="swipe-controls" role="group" aria-label="أزرار قرار السحب">
            <button type="button" class="swipe-btn is-skip" id="btn-swipe-skip" aria-label="مش جوّي">
              ${icon("close", "ico-sm")}
              <span>مش جوّي</span>
            </button>
            <button type="button" class="swipe-btn is-seen" id="btn-swipe-seen" aria-label="شفته قبل كده">
              ${icon("check", "ico-sm")}
              <span>شفته</span>
            </button>
            <button type="button" class="swipe-btn is-like" id="btn-swipe-like" aria-label="يشدّني للسهرة">
              ${icon("sparkles", "ico-sm")}
              <span>يشدّني!</span>
            </button>
          </div>
        </section>
      `
          : `
        <section class="section-block panel" style="text-align:center;">
          <h2 class="section-title">خلصت الـ ${toArabicDigits(deck.length)} بطاقات!</h2>
          <p class="section-sub" style="margin-bottom:14px;">
            اخترت <strong>${toArabicDigits(sessionResult.likes.length)}</strong> «يشدّني»، و<strong>${toArabicDigits(sessionResult.seen.length)}</strong> «شفته» — واتحفظوا فوراً في سجلّك.
          </p>

          ${
            sessionResult.likes.length > 0
              ? `
            <div class="poster-strip" style="justify-content:center;margin-bottom:16px;">
              ${sessionResult.likes
                .map((slug) => titles.find((t) => t.slug === slug))
                .filter(Boolean)
                .map(
                  (t) => `
                <a href="#/title/${encodeURIComponent(t.slug)}" class="poster-tile" style="${paletteStyleAttr(t)}">
                  <div class="poster-frame">
                    <img src="${escapeHtml(resolvePosterUrl(t, "w342"))}" alt="${escapeHtml(t.title_ar)}" />
                    <span class="poster-score">★ ${formatScoreAr(t.imdb_rating)}</span>
                  </div>
                  <div class="poster-caption">
                    <div class="poster-title">${escapeHtml(t.title_ar)}</div>
                  </div>
                </a>
              `
                )
                .join("")}
            </div>
          `
              : ""
          }

          <div class="wa-bar" style="justify-content:center;">
            <button type="button" class="btn btn-primary" id="btn-restart-swipe">جولة جديدة</button>
            <a href="${buildWhatsAppUrl(`🎬 خلّصت جولة «سهرة في ٣ ثوانٍ» — ده رابط نتيجتي لوضع الشلّة:\n${myResultUrl}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp">
              ${icon("share", "ico-sm")} ابعت نتيجتي للشلّة
            </a>
          </div>
        </section>
      `
      }

      <!-- Group Swipe Match Combiner («وضع الشلة») -->
      <section class="section-block panel">
        <h2 class="section-title" style="margin-bottom:6px;">وضع الشلّة: العمل الذي اتفقتم عليه الليلة</h2>
        <p class="section-sub" style="margin-bottom:10px;">
          ابعت رابط البذرة لشلّتك عشان تسحبوا نفس الـ ١٠ أعمال، ولما يبعتولك روابط نتائجهم الصقها هنا وهنطلع العمل المشترك!
        </p>
        <div class="wa-bar" style="margin-bottom:12px;">
          <button type="button" class="btn btn-secondary" id="btn-copy-group-seed">نسخ رابط دعوة الشلّة</button>
          <a href="${buildWhatsAppUrl(`🎬 تعالوا نقرر فيلم الليلة في ٣ ثوانٍ! افتحوا نفس الـ ١٠ أعمال من هنا وابعتولي رابط النتيجة:\n${groupInviteUrl}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp">
            دعوة الشلّة على واتساب
          </a>
        </div>

        <div class="search-bar" style="margin:0;">
          <input id="group-result-input" type="text" class="input-field" placeholder="الصق رابط نتيجة صاحبك (#/swipe?seed=...&r=...) هنا..." />
          <button type="button" class="btn btn-primary" id="btn-add-group-result">أضف النتيجة</button>
        </div>

        ${
          groupMatches.length > 0
            ? `
          <div class="verdict-box" style="margin-top:12px;">
            <strong>العمل الذي اتفقتم عليه الليلة:</strong>
            ${groupMatches
              .slice(0, 3)
              .map(
                (m) =>
                  `<div style="margin-top:6px;"><a href="#/title/${encodeURIComponent(m.item.slug)}"><strong>${escapeHtml(m.item.title_ar)}</strong></a> (${bdi(m.item.title_en)}) — اتفق عليه ${toArabicDigits(m.votes)} من ${toArabicDigits(m.total)}</div>`
              )
              .join("")}
          </div>
        `
            : groupFriends.length > 0
              ? `<p class="helper-text" style="margin-top:10px;">تمت إضافة ${toArabicDigits(groupFriends.length)} من الشلّة — اسحب اختياراتك وهنطلع التقاطع فوراً!</p>`
              : ""
        }
      </section>
    `;

    // Bind Pointer Drag Gesture on Active Card (zero libraries, pure transform)
    const card = container.querySelector("#active-swipe-card");
    if (card && topCard) {
      let startX = 0;
      let startY = 0;
      let dx = 0;
      let dy = 0;
      let dragging = false;

      const stampLike = container.querySelector("#stamp-like");
      const stampSkip = container.querySelector("#stamp-skip");
      const stampSeen = container.querySelector("#stamp-seen");

      const updateVisual = () => {
        const rot = dx * 0.05;
        card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rot.toFixed(2)}deg)`;
        if (stampLike) stampLike.style.opacity = String(Math.max(0, Math.min(1, dx / 90)));
        if (stampSkip) stampSkip.style.opacity = String(Math.max(0, Math.min(1, -dx / 90)));
        if (stampSeen) stampSeen.style.opacity = String(Math.max(0, Math.min(1, -dy / 90)));
      };

      card.addEventListener("pointerdown", (e) => {
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        dx = 0;
        dy = 0;
        card.style.transition = "none";
        card.setPointerCapture?.(e.pointerId);
      });

      card.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        dx = e.clientX - startX;
        dy = e.clientY - startY;
        updateVisual();
      });

      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        card.style.transition = "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease";

        if (dx > 95) {
          card.style.transform = "translate3d(460px, 20px, 0) rotate(18deg)";
          card.style.opacity = "0";
          setTimeout(() => recordDecision(topCard, "interested"), 220);
        } else if (dx < -95) {
          card.style.transform = "translate3d(-460px, 20px, 0) rotate(-18deg)";
          card.style.opacity = "0";
          setTimeout(() => recordDecision(topCard, "skip"), 220);
        } else if (dy < -95) {
          card.style.transform = "translate3d(0, -460px, 0) scale(0.92)";
          card.style.opacity = "0";
          setTimeout(() => recordDecision(topCard, "seen"), 220);
        } else {
          dx = 0;
          dy = 0;
          updateVisual();
        }
      };

      card.addEventListener("pointerup", endDrag);
      card.addEventListener("pointercancel", endDrag);

      container.querySelector("#btn-swipe-like")?.addEventListener("click", () => recordDecision(topCard, "interested"));
      container.querySelector("#btn-swipe-skip")?.addEventListener("click", () => recordDecision(topCard, "skip"));
      container.querySelector("#btn-swipe-seen")?.addEventListener("click", () => recordDecision(topCard, "seen"));
    }

    container.querySelector("#btn-restart-swipe")?.addEventListener("click", () => {
      currentIdx = 0;
      sessionResult.likes = [];
      sessionResult.skips = [];
      sessionResult.seen = [];
      renderInner();
    });

    const copySeed = async () => {
      seed = mySeed;
      await copyToClipboard(groupInviteUrl);
      showToast("تم نسخ رابط وضع الشلّة — ابعته لأصحابك!");
    };
    container.querySelector("#btn-group-seed")?.addEventListener("click", copySeed);
    container.querySelector("#btn-copy-group-seed")?.addEventListener("click", copySeed);

    container.querySelector("#btn-add-group-result")?.addEventListener("click", () => {
      const inp = container.querySelector("#group-result-input");
      const raw = String(inp?.value || "").trim();
      const m = raw.match(/[?&]r=([^&#]+)/);
      const tok = m ? decodeURIComponent(m[1]) : raw;
      const dec = decodeSwipeResult(tok);
      if (!dec) {
        showToast("رابط النتيجة غير صالح — تأكد إنك نسخته كامل.");
        return;
      }
      groupFriends.push(dec);
      showToast("تم دمج اختيارات صاحبك في وضع الشلّة!");
      renderInner();
    });
  };

  renderInner();
}
