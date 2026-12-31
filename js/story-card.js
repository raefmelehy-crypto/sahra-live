/**
 * Sahra (سهرة) — 1080x1920 Shareable Cinema Story / WhatsApp Image Card (P1 #9)
 * - Waits for document.fonts.ready so Arabic Cairo/Amiri renders crisp
 * - Loads real 2:3 posters with crossOrigin="anonymous" (zero Canvas taint)
 * - Draws top 5 rated posters + rank/compatibility + 6-axis Taste Radar
 * - Shares directly via navigator.share({ files }) with PNG download fallback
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
    const r = (Math.max(12, Math.min(100, pct)) / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  // Concentric rings
  for (const pct of [25, 50, 75, 100]) {
    ctx.beginPath();
    RADAR_AXES.forEach((_, i) => {
      const [x, y] = pt(i, pct);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = "rgba(216, 174, 94, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Spokes + Arabic labels
  ctx.font = '700 26px "Cairo", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  RADAR_AXES.forEach((a, i) => {
    const [x, y] = pt(i, 100);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.strokeStyle = "rgba(244, 237, 225, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const [lx, ly] = pt(i, 126);
    ctx.fillStyle = "#c4b7a6";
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
    ctx.lineWidth = 4;
    ctx.stroke();
  };

  if (friendRadar) {
    drawPoly(friendRadar, "rgba(76, 195, 138, 0.24)", "#4cc38a");
  }
  drawPoly(myRadar, "rgba(216, 174, 94, 0.28)", "#ecc97f");
}

/**
 * Generate a 1080x1920 PNG Blob of the user's Sahra Story Card.
 */
export async function generateStoryCardBlob({
  titleLabel = "تحدّي سهرة السينمائي",
  subtitleLabel = "",
  rankLabel = "ذوّيق سينما عالمية",
  compatibilityPct = null,
  friendName = "",
  seenCount = 0,
  totalCount = 34,
  catalog = [],
  entries = {},
  friendRatings = null,
}) {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue with fallback fonts
    }
  }

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Deep Obsidian + Velvet Burgundy + Gold Radial Backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#140b16");
  bg.addColorStop(0.5, "#0d0a0f");
  bg.addColorStop(1, "#1c0d14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(W * 0.2, H * 0.14, 20, W * 0.2, H * 0.14, 520);
  glow1.addColorStop(0, "rgba(158, 42, 64, 0.38)");
  glow1.addColorStop(1, "rgba(13, 10, 15, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W * 0.85, H * 0.3, 20, W * 0.85, H * 0.3, 500);
  glow2.addColorStop(0, "rgba(216, 174, 94, 0.22)");
  glow2.addColorStop(1, "rgba(13, 10, 15, 0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold cinema frame border
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 34);
  ctx.strokeStyle = "rgba(216, 174, 94, 0.32)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top film-strip perforations decorative bar
  ctx.fillStyle = "rgba(216, 174, 94, 0.18)";
  for (let x = 76; x < W - 80; x += 48) {
    drawRoundedRect(ctx, x, 58, 22, 12, 4);
    ctx.fill();
  }

  // 2. Brand Header
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ecc97f";
  ctx.font = '700 84px "Amiri", Georgia, serif';
  ctx.fillText("سهرة", W / 2, 168);

  ctx.fillStyle = "#c4b7a6";
  ctx.font = '700 32px "Cairo", sans-serif';
  ctx.fillText(titleLabel, W / 2, 228);

  if (subtitleLabel) {
    ctx.fillStyle = "#9b8e7e";
    ctx.font = '600 26px "Cairo", sans-serif';
    ctx.fillText(subtitleLabel, W / 2, 274);
  }

  // 3. Hero Metric Pill (Compatibility % OR Seen Count + Rank)
  drawRoundedRect(ctx, 96, 314, W - 192, 164, 28);
  ctx.fillStyle = "rgba(30, 23, 35, 0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(216, 174, 94, 0.42)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (compatibilityPct !== null) {
    ctx.fillStyle = "#ecc97f";
    ctx.font = '800 72px "Cairo", sans-serif';
    ctx.fillText(`توافقكما ${toArabicDigits(compatibilityPct)}٪`, W / 2, 392);
    ctx.fillStyle = "#f4ede1";
    ctx.font = '600 28px "Cairo", sans-serif';
    ctx.fillText(`توأم الذوق السينمائي مع ${friendName || "صاحبك"}`, W / 2, 448);
  } else {
    ctx.fillStyle = "#ecc97f";
    ctx.font = '800 62px "Cairo", sans-serif';
    ctx.fillText(
      `شفت ${toArabicDigits(seenCount)} من ${toArabicDigits(totalCount)} جوهرة`,
      W / 2,
      388
    );
    ctx.fillStyle = "#f4ede1";
    ctx.font = '700 30px "Cairo", sans-serif';
    ctx.fillText(rankLabel, W / 2, 446);
  }

  // 4. Top 5 Rated Posters Strip
  const rated = catalog
    .filter((t) => entries[t.slug]?.status === "seen")
    .map((t) => ({ item: t, rating: clampRating(entries[t.slug].rating ?? 7.5) }))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 5);

  const showcase = rated.length
    ? rated
    : [...catalog]
        .sort((a, b) => b.imdb_rating - a.imdb_rating)
        .slice(0, 5)
        .map((t) => ({ item: t, rating: t.imdb_rating, isImdbFallback: true }));

  ctx.fillStyle = "#f4ede1";
  ctx.font = '700 34px "Cairo", sans-serif';
  ctx.fillText(
    rated.length ? "أعلى ٥ أعمال في تقييمك" : "أقوى ٥ اختيارات في سهرة",
    W / 2,
    546
  );

  // Load 5 posters concurrently
  const loadedImgs = await Promise.all(
    showcase.map((s) => loadImageClean(resolvePosterUrl(s.item, "w342")))
  );

  // Row 1: Top 3 larger posters; Row 2: Next 2 centered posters
  const drawPosterTile = (x, y, pw, ph, entry, img) => {
    ctx.save();
    // Ambient glow behind poster
    const dom = entry.item?.palette?.vibrant || "#d8ae5e";
    ctx.shadowColor = dom;
    ctx.shadowBlur = 28;
    drawRoundedRect(ctx, x, y, pw, ph, 18);
    ctx.fillStyle = "#1a131f";
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.clip();
    if (img) {
      ctx.drawImage(img, x, y, pw, ph);
    }
    // Bottom scrim for score + Arabic title
    const scrim = ctx.createLinearGradient(0, y + ph * 0.58, 0, y + ph);
    scrim.addColorStop(0, "rgba(13,10,15,0)");
    scrim.addColorStop(1, "rgba(13,10,15,0.92)");
    ctx.fillStyle = scrim;
    ctx.fillRect(x, y + ph * 0.55, pw, ph * 0.45);
    ctx.restore();

    // Gold border
    drawRoundedRect(ctx, x, y, pw, ph, 18);
    ctx.strokeStyle = "rgba(216, 174, 94, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Score pill top-left
    drawRoundedRect(ctx, x + 12, y + 12, 92, 40, 12);
    ctx.fillStyle = "rgba(13, 10, 15, 0.86)";
    ctx.fill();
    ctx.fillStyle = "#ecc97f";
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(`★ ${formatScoreAr(entry.rating)}`, x + 58, y + 34);

    // Title bottom
    ctx.fillStyle = "#f4ede1";
    ctx.font = '700 22px "Cairo", sans-serif';
    const shortTitle =
      entry.item.title_ar.length > 18 ? `${entry.item.title_ar.slice(0, 17)}…` : entry.item.title_ar;
    ctx.fillText(shortTitle, x + pw / 2, y + ph - 20);
  };

  // Top 3 posters
  const pw1 = 276;
  const ph1 = 414;
  const gap1 = 30;
  const row1Count = Math.min(3, showcase.length);
  const startX1 = (W - (row1Count * pw1 + (row1Count - 1) * gap1)) / 2;
  for (let i = 0; i < row1Count; i++) {
    drawPosterTile(startX1 + i * (pw1 + gap1), 584, pw1, ph1, showcase[i], loadedImgs[i]);
  }

  // Row 2: 2 posters beside 6-axis Taste Radar!
  if (showcase.length > 3) {
    const pw2 = 220;
    const ph2 = 330;
    if (showcase[3]) drawPosterTile(86, 1054, pw2, ph2, showcase[3], loadedImgs[3]);
    if (showcase[4]) drawPosterTile(W - 86 - pw2, 1054, pw2, ph2, showcase[4], loadedImgs[4]);
  }

  // 5. 6-Axis Taste Radar in the center-bottom cinema medallion
  const myRadar = computeTasteRadar(entries, catalog);
  const friendRadar = friendRatings ? computeTasteRadar(friendRatings, catalog) : null;
  ctx.fillStyle = "#ecc97f";
  ctx.font = '700 30px "Cairo", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("رادار الذوق السينمائي", W / 2, 1446);
  drawRadarOnCanvas(ctx, W / 2, 1618, 128, myRadar, friendRadar);

  // 6. Footer Signature
  ctx.fillStyle = "rgba(216, 174, 94, 0.25)";
  ctx.fillRect(140, 1796, W - 280, 2);
  ctx.fillStyle = "#c4b7a6";
  ctx.font = '600 26px "Cairo", sans-serif';
  ctx.fillText("تطبيق سهرة · أفلام وميني سيريز بدون حرق · حد IMDb ٧.٠+", W / 2, 1844);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png", 0.94);
  });
}

/**
 * Share PNG card via native Web Share API (files) on iPhone/Android, or download PNG fallback.
 */
export async function shareOrDownloadStoryCard(options) {
  const blob = await generateStoryCardBlob(options);
  if (!blob) throw new Error("تعذّر توليد بطاقة الصورة");

  const filename = `sahra-story-${new Date().toISOString().slice(0, 10)}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: "نتيجة سهرة السينمائية",
        text: "دي بطاقة ذوقي وتقييماتي من تطبيق «سهرة»!",
        files: [file],
      });
      return { method: "share", filename };
    } catch (err) {
      if (err?.name === "AbortError") return { method: "cancelled", filename };
    }
  }

  // Graceful PNG download fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { method: "download", filename };
}
