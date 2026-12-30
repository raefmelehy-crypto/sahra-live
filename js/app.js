/**
 * Sahra (سهرة) — Main App Controller, Router, Theme Manager, and Offline SW Registration
 */

import { loadCatalog } from "./catalog.js";
import { getTheme, setTheme } from "./storage.js";
import { parseHashRoute } from "./utils.js";
import { renderChallengeView } from "./views/challenge.js";
import { renderDetailView } from "./views/detail.js";
import { renderLibraryView } from "./views/library.js";
import { renderMySpaceView } from "./views/myspace.js";
import { renderTonightView } from "./views/tonight.js";

let catalogTitles = [];

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const metaTheme = document.getElementById("meta-theme-color");
  if (metaTheme) {
    metaTheme.setAttribute("content", theme === "light" ? "#F5EEE2" : "#0D0A0F");
  }
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    const icon = btn.querySelector(".theme-icon");
    if (icon) icon.textContent = theme === "light" ? "🌙" : "☀️";
    btn.setAttribute("aria-label", theme === "light" ? "التبديل للوضع الليلي" : "التبديل للوضع النهاري");
  }
}

function syncNavActive(route) {
  const navRoute = route === "title" ? "library" : route;
  document.querySelectorAll("[data-route]").forEach((el) => {
    const isMatch = el.dataset.route === navRoute;
    el.classList.toggle("is-active", isMatch);
    if (isMatch) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}

async function renderCurrentRoute() {
  const main = document.getElementById("app-main");
  if (!main) return;

  const { route, param, params } = parseHashRoute(window.location.hash);
  syncNavActive(route);

  try {
    if (route === "library") {
      renderLibraryView(main, catalogTitles);
    } else if (route === "challenge") {
      renderChallengeView(main, catalogTitles, params);
    } else if (route === "myspace") {
      renderMySpaceView(main, catalogTitles, async () => {
        catalogTitles = await loadCatalog();
      });
    } else if (route === "title" && param) {
      await renderDetailView(main, param);
    } else {
      syncNavActive("tonight");
      renderTonightView(main, catalogTitles);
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
    catalogTitles = await loadCatalog();
  } catch {
    catalogTitles = [];
  }

  await renderCurrentRoute();
  window.addEventListener("hashchange", renderCurrentRoute);

  // Dismiss 3D splash smoothly
  const splash = document.getElementById("splash-screen");
  if (splash) {
    requestAnimationFrame(() => {
      setTimeout(() => splash.classList.add("is-hidden"), 220);
    });
  }

  registerServiceWorker();
}

boot();
