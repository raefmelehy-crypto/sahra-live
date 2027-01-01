/**
 * Sahra (سهرة) v2.1 — VIP Cinema Ticket Result Card («كارت قعدة الفشار» — 1080x1920 PNG)
 * - Uses custom luxury velvet-curtain & golden-spotlights artwork (assets/art/vip-card-bg.webp)
 * - Scalloped cinema ticket notches + golden perforated stub divider
 * - Displays all 5 Challenge posters (or top 5 rated) with individual ratings/status badges
 * - Includes 6-axis Taste Radar + friend's extra IMDb >= 7.0 nominations printed right on the ticket stub
 * - Supports live visual preview in-app + direct navigator.share({ files }) + PNG download fallback
 */

import { computeTasteRadar, RADAR_AXES } from "./compare-codec.js";
import { resolvePosterUrl } from "./effects.js";
import { clampRating, formatScoreAr, toArabicDigits } from "./utils.js";

function loadImageClean(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRadarOnCanvas(ctx, cx, cy, maxR, myRadar, friendRadar = null) {
  const n = RADAR_AXES.length;
  const pt = (idx, pct) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const r = (Math.max(14, Math.min(100, pct)) / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  for (const pct of [25, 50, 75, 100]) {
    ctx.beginPath();
    RADAR_AXES.forEach((_, i) => {
      const [x, y] = pt(i, pct);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = "rgba(216, 174, 94, 0.24)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.font = '700 22px "Cairo", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  RADAR_AXES.forEach((a, i) => {
    const [x, y] = pt(i, 100);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.strokeStyle = "rgba(244, 237, 225, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const [lx, ly] = pt(i, 128);
    ctx.fillStyle = "#d8cbb8";
    ctx.fillText(a.label, lx, ly);
  });

  const drawPoly = (radar, fill, stroke) => {
    ctx.beginPath();
    RADAR_AXES.forEach((a, i) => {
      const [x, y] = pt(i, radar[a.key] ?? 28);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  };

  if (friendRadar) {
    drawPoly(friendRadar, "rgba(76, 195, 138, 0.25)", "#4cc38a");
  }
  drawPoly(myRadar, "rgba(216, 174, 94, 0.3)", "#ecc97f");
}

/**
 * Generate a 1080x1920 VIP Cinema Ticket PNG Blob ("كارت قعدة الفشار").
 */
export async function generateStoryCardBlob({
  titleLabel = "تذكرة قعدة الفشار — ٥ في السهرة",
  subtitleLabel = "",
  nickname = "",
  rankLabel = "ذوّيق سهرة صاعد",
  compatibilityPct = null,
  friendName = "",
  seenCount = 0,
  totalCount = 5,
  catalog = [],
  showcaseTitles = null, // Optional exact 5 challenge titles to showcase!
  entries = {},
  nominations = [],
  friendRatings = null,
}) {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback gracefully
    }
  }

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Luxury Velvet Curtain & Golden Spotlights Background Art
  const [vipBgImg, logoImg] = await Promise.all([
    loadImageClean("./assets/art/vip-card-bg.webp"),
    loadImageClean("./assets/art/logo.webp"),
  ]);

  if (vipBgImg) {
    ctx.drawImage(vipBgImg, 0, 0, W, H);
    // Soft darkening veil in center for razor-sharp typography contrast
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, "rgba(10, 7, 12, 0.34)");
    veil.addColorStop(0.5, "rgba(10, 7, 12, 0.52)");
    veil.addColorStop(1, "rgba(10, 7, 12, 0.72)");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);
  } else {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#190a12");
    bg.addColorStop(0.5, "#0d0a0f");
    bg.addColorStop(1, "#1e0b14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // Outer VIP Gold Foil Ticket Frame with Scalloped Side Notches
  const stubY = 1396;
  ctx.save();
  drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 36);
  ctx.strokeStyle = "rgba(236, 201, 127, 0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Ticket stub side cutouts
  ctx.fillStyle = "#08060a";
  ctx.beginPath();
  ctx.arc(48, stubY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W - 48, stubY, 26, 0, Math.PI * 2);
  ctx.fill();

  // Perforated golden tear line across ticket stub
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(86, stubY);
  ctx.lineTo(W - 86, stubY);
  ctx.strokeStyle = "rgba(216, 174, 94, 0.48)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 2. Top Brand Crest & Ticket Ribbon
  ctx.direction = "rtl";
  ctx.textAlign = "center";

  // Small cinema badge pill at top
  drawRoundedRect(ctx, W / 2 - 220, 82, 440, 50, 25);
  ctx.fillStyle = "rgba(122, 30, 48, 0.65)";
  ctx.fill();
  ctx.strokeStyle = "rgba(236, 201, 127, 0.58)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ecc97f";
  ctx.font = '800 24px "Cairo", sans-serif';
  ctx.fillText("تذكرة VIP · تحدّي قعدة الفشار", W / 2, 116);

  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, W / 2 - 44, 148, 88, 88, 22);
    ctx.clip();
    ctx.drawImage(logoImg, W / 2 - 44, 148, 88, 88);
    ctx.restore();
  }

  ctx.fillStyle = "#ecc97f";
  ctx.font = '700 72px "Amiri", Georgia, serif';
  ctx.fillText(nickname ? `سهرة × ${nickname}` : "سهرة", W / 2, 306);

  ctx.fillStyle = "#dfd2c0";
  ctx.font = '700 28px "Cairo", sans-serif';
  ctx.fillText(subtitleLabel || titleLabel, W / 2, 354);

  // 3. Gold Medallion Score / Rank Banner
  drawRoundedRect(ctx, 92, 384, W - 184, 138, 26);
  const pillGrad = ctx.createLinearGradient(92, 384, W - 92, 522);
  pillGrad.addColorStop(0, "rgba(38, 24, 38, 0.92)");
  pillGrad.addColorStop(0.5, "rgba(24, 16, 26, 0.94)");
  pillGrad.addColorStop(1, "rgba(44, 20, 30, 0.92)");
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(236, 201, 127, 0.5)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (compatibilityPct !== null) {
    ctx.fillStyle = "#ecc97f";
    ctx.font = '800 62px "Cairo", sans-serif';
    ctx.fillText(`توافقكما ${toArabicDigits(compatibilityPct)}٪`, W / 2, 448);
    ctx.fillStyle = "#f4ede1";
    ctx.font = '700 26px "Cairo", sans-serif';
    ctx.fillText(`توأم الذوق السينمائي مع ${friendName || "صاحبك"}`, W / 2, 496);
  } else {
    ctx.fillStyle = "#ecc97f";
    ctx.font = '800 52px "Cairo", sans-serif';
    ctx.fillText(
      `شفت ${toArabicDigits(seenCount)} من ${toArabicDigits(totalCount)} في القعدة`,
      W / 2,
      446
    );
    ctx.fillStyle = "#f4ede1";
    ctx.font = '700 27px "Cairo", sans-serif';
    ctx.fillText(`اللقب: ${rankLabel}`, W / 2, 496);
  }

  // 4. Five Showcase Posters (Exact 5 Challenge Titles OR Top 5 Rated)
  let showcase = [];
  if (Array.isArray(showcaseTitles) && showcaseTitles.length > 0) {
    showcase = showcaseTitles.slice(0, 5).map((item) => {
      const e = entries[item.slug] || {};
      return {
        item,
        status: e.status || "unseen",
        rating: e.status === "seen" && e.rating != null ? clampRating(e.rating) : null,
      };
    });
  } else {
    const rated = catalog
      .filter((t) => entries[t.slug]?.status === "seen")
      .map((t) => ({
        item: t,
        status: "seen",
        rating: entries[t.slug].rating != null ? clampRating(entries[t.slug].rating) : null,
      }))
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
      .slice(0, 5);
    showcase = rated.length
      ? rated
      : [...catalog]
          .sort((a, b) => b.imdb_rating - a.imdb_rating)
          .slice(0, 5)
          .map((t) => ({ item: t, status: "imdb", rating: t.imdb_rating }));
  }

  const loadedImgs = await Promise.all(
    showcase.map((s) => loadImageClean(resolvePosterUrl(s.item, "w342")))
  );

  const drawPosterTile = (x, y, pw, ph, entry, img) => {
    ctx.save();
    const glowColor = entry.item?.palette?.vibrant || "#d8ae5e";
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 32;
    drawRoundedRect(ctx, x, y, pw, ph, 20);
    ctx.fillStyle = "#17111c";
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.clip();
    if (img) ctx.drawImage(img, x, y, pw, ph);

    const scrim = ctx.createLinearGradient(0, y + ph * 0.56, 0, y + ph);
    scrim.addColorStop(0, "rgba(13,10,15,0)");
    scrim.addColorStop(1, "rgba(13,10,15,0.95)");
    ctx.fillStyle = scrim;
    ctx.fillRect(x, y + ph * 0.52, pw, ph * 0.48);
    ctx.restore();

    drawRoundedRect(ctx, x, y, pw, ph, 20);
    ctx.strokeStyle =
      entry.status === "seen"
        ? "rgba(236, 201, 127, 0.85)"
        : entry.status === "interested"
          ? "rgba(83, 194, 145, 0.75)"
          : "rgba(244, 237, 225, 0.28)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Top-left status/score badge
    const badgeW = entry.rating != null ? 104 : 114;
    drawRoundedRect(ctx, x + 12, y + 12, badgeW, 40, 14);
    ctx.fillStyle =
      entry.status === "seen"
        ? "rgba(16, 12, 18, 0.9)"
        : entry.status === "interested"
          ? "rgba(24, 78, 54, 0.92)"
          : "rgba(20, 16, 24, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(236, 201, 127, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = '800 22px "Cairo", sans-serif';
    if (entry.rating != null) {
      ctx.fillStyle = "#ecc97f";
      ctx.fillText(`★ ${formatScoreAr(entry.rating)}`, x + 12 + badgeW / 2, y + 39);
    } else if (entry.status === "seen") {
      ctx.fillStyle = "#ecc97f";
      ctx.fillText("✓ شفته", x + 12 + badgeW / 2, y + 39);
    } else if (entry.status === "interested") {
      ctx.fillStyle = "#8cf0c0";
      ctx.fillText("يشدّني", x + 12 + badgeW / 2, y + 39);
    } else if (entry.status === "skip") {
      ctx.fillStyle = "#f2b7c3";
      ctx.fillText("مش جوّي", x + 12 + badgeW / 2, y + 39);
    } else {
      ctx.fillStyle = "#d8cbb8";
      ctx.fillText(`★ ${formatScoreAr(entry.item.imdb_rating)}`, x + 12 + badgeW / 2, y + 39);
    }

    // Arabic Title + Kind
    ctx.fillStyle = "#f4ede1";
    ctx.font = '800 22px "Cairo", sans-serif';
    const shortTitle =
      entry.item.title_ar.length > 17 ? `${entry.item.title_ar.slice(0, 16)}…` : entry.item.title_ar;
    ctx.fillText(shortTitle, x + pw / 2, y + ph - 38);

    ctx.fillStyle = "#c4b7a6";
    ctx.font = '600 17px "Cairo", sans-serif';
    ctx.fillText(
      entry.item.type === "limited_series" ? "ميني سيريز" : "فيلم",
      x + pw / 2,
      y + ph - 12
    );
  };

  // Row 1: 3 Posters (y = 562..952)
  const pw1 = 266;
  const ph1 = 398;
  const gap1 = 28;
  const row1Count = Math.min(3, showcase.length);
  const startX1 = (W - (row1Count * pw1 + (row1Count - 1) * gap1)) / 2;
  for (let i = 0; i < row1Count; i++) {
    drawPosterTile(startX1 + i * (pw1 + gap1), 558, pw1, ph1, showcase[i], loadedImgs[i]);
  }

  // Row 2: 2 Posters centered (y = 984..1362)
  const row2Count = Math.max(0, Math.min(2, showcase.length - 3));
  if (row2Count > 0) {
    const pw2 = 252;
    const ph2 = 376;
    const gap2 = 44;
    const startX2 = (W - (row2Count * pw2 + (row2Count - 1) * gap2)) / 2;
    for (let i = 0; i < row2Count; i++) {
      drawPosterTile(startX2 + i * (pw2 + gap2), 984, pw2, ph2, showcase[3 + i], loadedImgs[3 + i]);
    }
  }

  // 5. Ticket Stub Area (y = 1420..1840): Radar + Extra Nominations!
  const myRadar = computeTasteRadar(entries, catalog);
  const friendRadar = friendRatings ? computeTasteRadar(friendRatings, catalog) : null;
  const validNoms = (nominations || [])
    .filter((n) => n && (n.imdb_rating == null || Number(n.imdb_rating) >= 7.0))
    .slice(0, 3);

  if (validNoms.length > 0) {
    // Split Stub: Radar on Left, Extra Nominations on Right
    ctx.fillStyle = "#ecc97f";
    ctx.font = '700 24px "Cairo", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("رادار الذوق", 290, 1458);
    drawRadarOnCanvas(ctx, 290, 1622, 114, myRadar, friendRadar);

    ctx.textAlign = "right";
    ctx.fillStyle = "#ecc97f";
    ctx.font = '800 28px "Cairo", sans-serif';
    ctx.fillText("ترشيحات إضافية (IMDb ٧.٠+)", W - 96, 1468);

    validNoms.forEach((nom, i) => {
      const ny = 1510 + i * 86;
      drawRoundedRect(ctx, 520, ny, W - 616, 72, 16);
      ctx.fillStyle = "rgba(30, 22, 36, 0.88)";
      ctx.fill();
      ctx.strokeStyle = "rgba(216, 174, 94, 0.36)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#f4ede1";
      ctx.font = '800 23px "Cairo", sans-serif';
      const tShort = nom.title.length > 26 ? `${nom.title.slice(0, 25)}…` : nom.title;
      ctx.fillText(tShort, W - 116, ny + 32);

      ctx.fillStyle = "#ecc97f";
      ctx.font = '700 19px "Cairo", sans-serif';
      ctx.fillText(
        `★ ${formatScoreAr(clampRating(nom.rating))} / ١٠${nom.imdb_rating ? ` · IMDb ${formatScoreAr(nom.imdb_rating)}` : ""}`,
        W - 116,
        ny + 60
      );
    });
  } else {
    // Centered full-width Taste Radar
    ctx.fillStyle = "#ecc97f";
    ctx.font = '700 28px "Cairo", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("بصمة رادار الذوق السينمائي", W / 2, 1456);
    drawRadarOnCanvas(ctx, W / 2, 1624, 118, myRadar, friendRadar);
  }

  // 6. Signature Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#c4b7a6";
  ctx.font = '700 24px "Cairo", sans-serif';
  ctx.fillText("تطبيق سهرة · تحدّي قعدة الفشار · أفلام وميني سيريز بدون حرق", W / 2, 1834);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png", 0.94);
  });
}

/**
 * Share VIP Cinema Ticket PNG via native Web Share API (files) on iPhone/Android, or PNG download fallback.
 */
export async function shareOrDownloadStoryCard(options) {
  const blob = await generateStoryCardBlob(options);
  if (!blob) throw new Error("تعذّر توليد كارت قعدة الفشار");

  const filename = `sahra-popcorn-card-${new Date().toISOString().slice(0, 10)}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  if (
    !options?.forceDownload &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: "كارت تحدّي قعدة الفشار — سهرة",
        text: "ده كارت تحدّي قعدة الفشار بتاعي بالبوسترات والتقييمات من تطبيق «سهرة»!",
        files: [file],
      });
      return { method: "share", filename, blob };
    } catch (err) {
      if (err?.name === "AbortError") return { method: "cancelled", filename, blob };
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { method: "download", filename, blob };
}
