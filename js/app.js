/**
 * Sahra (سهرة) v2.0 — Main App Controller, View Transitions Router, Theme Manager, & Offline SW
 */

import { getCatalogMeta, loadCatalog, loadReservePool } from "./catalog.js";
import { runWithViewTransition } from "./effects.js";
import { ICONS } from "./icons.js";
import {
  getTheme,
  hasUnseenCatalogUpdate,
  markCatalogVersionSeen,
  setTheme,
} from "./storage.js";
import { parseHashRoute } from "./utils.js";
import { renderChallengeView } from "./views/challenge.js";
import { renderCompareView } from "./views/compare.js";
import { renderDetailView } from "./views/detail.js";
import { renderLibraryView } from "./views/library.js";
import { renderMySpaceView } from "./views/myspace.js";
import { renderSwipeView } from "./views/swipe.js";
import { renderTonightView } from "./views/tonight.js";

let catalogTitles = [];
let reservePool = [];

async function refreshCatalog() {
  catalogTitles = await loadCatalog();
  return catalogTitles;
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const metaTheme = document.getElementById("meta-theme-color");
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "light" ? "#F5EEE2" : "#0D0A0F");
  }
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    const iconSlot = btn.querySelector(".theme-icon");
    if (iconSlot) {
      iconSlot.innerHTML = theme === "light" ? ICONS.moon : ICONS.sun;
    }
    btn.setAttribute(
      "aria-label",
      theme === "light" ? "التبديل للوضع الليلي" : "التبديل للوضع النهاري"
    );
  }
}

const ROUTE_TO_BOTTOM_INDEX = {
  tonight: 0,
  swipe: 0,
  library: 1,
  title: 1,
  challenge: 2,
  compare: 2,
  myspace: 3,
};

function syncNavActive(route) {
  const bottomKey =
    route === "title"
      ? "library"
      : route === "compare"
        ? "challenge"
        : route === "swipe"
          ? "tonight"
          : route;

  document.querySelectorAll(".desktop-nav [data-route]").forEach((el) => {
    const isMatch = el.dataset.route === route || (route === "title" && el.dataset.route === "library");
    el.classList.toggle("is-active", isMatch);
    if (isMatch) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });

  document.querySelectorAll(".bottom-nav [data-route]").forEach((el) => {
    const isMatch = el.dataset.route === bottomKey;
    el.classList.toggle("is-active", isMatch);
    if (isMatch) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });

  // Slide golden bottom indicator smoothly (RTL: tab 0 is rightmost)
  const indicator = document.getElementById("bottom-nav-indicator");
  if (indicator) {
    const idx = ROUTE_TO_BOTTOM_INDEX[route] ?? 0;
    indicator.style.setProperty("--tab-index", String(idx));
  }
}

function syncUpdateDot() {
  const dot = document.getElementById("nav-update-dot");
  if (!dot) return;
  const meta = getCatalogMeta();
  const unseen = hasUnseenCatalogUpdate(meta.version);
  dot.hidden = !unseen;
}

async function renderCurrentRoute(useTransition = true) {
  const main = document.getElementById("app-main");
  if (!main) return;

  // Always sync active stock with any newly unlocked 1-for-1 replacements
  try {
    catalogTitles = await loadCatalog();
  } catch {
    // Keep last loaded catalog
  }

  // Clean up any leftover Lights-Out overlay when navigating
  document.querySelector(".lights-out-overlay")?.remove();
  document.body.classList.remove("no-scroll");

  const { route, param, params } = parseHashRoute(window.location.hash);
  syncNavActive(route);

  const performRender = async () => {
    try {
      if (route === "library") {
        renderLibraryView(main, catalogTitles, { reservePool });
      } else if (route === "challenge") {
        await renderChallengeView(main, catalogTitles, params, {
          reservePool,
          onCatalogMutated: refreshCatalog,
        });
      } else if (route === "compare") {
        await renderCompareView(main, catalogTitles, params);
      } else if (route === "swipe") {
        renderSwipeView(main, catalogTitles, params, {
          reservePool,
          onCatalogMutated: refreshCatalog,
        });
      } else if (route === "myspace") {
        renderMySpaceView(main, catalogTitles, refreshCatalog, { reservePool });
      } else if (route === "title" && param) {
        await renderDetailView(main, param, {
          reservePool,
          onCatalogMutated: refreshCatalog,
        });
      } else {
        syncNavActive("tonight");
        const meta = getCatalogMeta();
        const isFreshUpdate = hasUnseenCatalogUpdate(meta.version);
        renderTonightView(main, catalogTitles, {
          meta,
          isFreshUpdate,
          reservePool,
          onCatalogMutated: refreshCatalog,
        });
        if (isFreshUpdate) {
          markCatalogVersionSeen(meta.version);
          setTimeout(syncUpdateDot, 4000);
        }
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (err) {
      main.innerHTML = `
        <div class="empty-state">
          <h1>حصل خطأ بسيط</h1>
          <p>${err?.message || "تعذّر تحميل الصفحة"}</p>
          <a href="#/tonight" class="btn btn-primary">العودة لسهرة الليلة</a>
        </div>
      `;
    }
  };

  if (useTransition) {
    await runWithViewTransition(performRender);
  } else {
    await performRender();
  }
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    const doRegister = () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Non-blocking if SW unavailable in local preview
      });
    };
    if (document.readyState === "complete") {
      doRegister();
    } else {
      window.addEventListener("load", doRegister, { once: true });
    }
  }
}

async function boot() {
  applyTheme(getTheme());

  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const next = getTheme() === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
  });

  try {
    reservePool = await loadReservePool();
    catalogTitles = await loadCatalog();
  } catch {
    catalogTitles = [];
  }

  syncUpdateDot();
  await renderCurrentRoute(false);
  window.addEventListener("hashchange", () => renderCurrentRoute(true));

  // Dismiss film-strip splash smoothly
  const splash = document.getElementById("splash-screen");
  if (splash) {
    requestAnimationFrame(() => {
      setTimeout(() => splash.classList.add("is-hidden"), 260);
    });
  }

  registerServiceWorker();
}

boot();
