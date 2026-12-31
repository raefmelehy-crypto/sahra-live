/**
 * Sahra (سهرة) — Cinema Visual & Motion Helpers
 * - Pointer-based 3D Tilt + Specular Glint (max 6 deg, NO gyroscope, respects prefers-reduced-motion)
 * - View Transitions API poster morph wrapper with graceful fallback
 * - Poster & Backdrop URL resolver (local offline WebP + TMDB CDN support for weekly sahra-engine updates)
 */

export function prefersReducedMotion() {
  return Boolean(
    globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Resolve poster image URL (supports local assets/posters/*.webp and TMDB /xxx.jpg paths).
 */
export function resolvePosterUrl(item, size = "w342") {
  if (!item) return "./assets/art/drama.webp";
  const p = item.poster || "";
  if (p.startsWith("http://") || p.startsWith("https://")) return p;
  if (p.startsWith("assets/")) return `./${p}`;
  if (p.startsWith("/")) return `https://image.tmdb.org/t/p/${size}${p}`;
  if (item.artwork) return `./${item.artwork}`;
  return "./assets/art/drama.webp";
}

/**
 * Resolve backdrop image URL (supports local assets/backdrops/*.webp and TMDB /xxx.jpg paths).
 */
export function resolveBackdropUrl(item, size = "w1280") {
  if (!item) return "./assets/art/hero-cinema.webp";
  const b = item.backdrop || "";
  if (b.startsWith("http://") || b.startsWith("https://")) return b;
  if (b.startsWith("assets/")) return `./${b}`;
  if (b.startsWith("/")) return `https://image.tmdb.org/t/p/${size}${b}`;
  return resolvePosterUrl(item, "w780");
}

/**
 * Build inline CSS custom properties for pre-extracted poster palette ambient glow.
 */
export function paletteStyleAttr(item) {
  const dom = item?.palette?.dominant || "#38212e";
  const vib = item?.palette?.vibrant || "#d8ae5e";
  const mut = item?.palette?.muted || "#4c3e45";
  return `--glow-dom:${dom};--glow-vib:${vib};--glow-mut:${mut};`;
}

/**
 * Attach 60fps pointer-only 3D tilt + specular glint (max 6 deg) to .tilt-card elements.
 * Never uses gyroscope or deviceorientation.
 */
export function attachPointerTilt(root) {
  if (!root || prefersReducedMotion()) return;
  const MAX_DEG = 6;
  const cards = root.querySelectorAll(".tilt-card");
  cards.forEach((card) => {
    if (card.dataset.tiltBound === "1") return;
    card.dataset.tiltBound = "1";

    let rafId = 0;
    const onMove = (e) => {
      if (e.pointerType === "touch" && !e.isPrimary) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const ry = (px - 0.5) * 2 * MAX_DEG;
      const rx = (0.5 - py) * 2 * MAX_DEG;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
        card.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
        card.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
        card.classList.add("is-tilting");
      });
    };

    const reset = () => {
      if (rafId) cancelAnimationFrame(rafId);
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
      card.classList.remove("is-tilting");
    };

    card.addEventListener("pointermove", onMove, { passive: true });
    card.addEventListener("pointerleave", reset, { passive: true });
    card.addEventListener("pointercancel", reset, { passive: true });
    card.addEventListener("click", () => {
      const frame = card.querySelector("[data-vt-slug]");
      if (frame && !prefersReducedMotion()) {
        document.querySelectorAll("[data-vt-active]").forEach((el) => {
          el.style.viewTransitionName = "";
          el.removeAttribute("data-vt-active");
        });
        frame.style.viewTransitionName = `poster-${frame.dataset.vtSlug}`;
        frame.setAttribute("data-vt-active", "1");
      }
    });
  });
}

/**
 * Wrap DOM view updates in Document View Transitions API (Safari 18+, Chrome 111+)
 * with instant graceful fallback on older browsers or reduced-motion.
 */
export function runWithViewTransition(updateFn) {
  if (
    !prefersReducedMotion() &&
    typeof document !== "undefined" &&
    typeof document.startViewTransition === "function"
  ) {
    try {
      const vt = document.startViewTransition(async () => {
        await updateFn();
      });
      return vt.finished.catch(() => {});
    } catch {
      return Promise.resolve(updateFn());
    }
  }
  return Promise.resolve(updateFn());
}
