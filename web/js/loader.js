/* loader.js — race-safe lazy tab loader with retry support */
const _loadedTabs = new Set();
const _tabLoads = new Map();

function createTabLoadingPanel() {
  const panel = document.createElement("div");
  panel.className = "tab-loading-state";
  panel.setAttribute("role", "status");
  panel.setAttribute("aria-live", "polite");

  const spinner = document.createElement("span");
  spinner.className = "tab-loading-spinner";
  spinner.setAttribute("aria-hidden", "true");

  const title = document.createElement("strong");
  title.textContent = "Preparando sección";
  const detail = document.createElement("span");
  detail.textContent = "Cargando contenido y componentes…";

  const copy = document.createElement("div");
  copy.className = "tab-loading-copy";
  copy.append(title, detail);

  const skeleton = document.createElement("div");
  skeleton.className = "tab-loading-skeleton";
  skeleton.setAttribute("aria-hidden", "true");
  skeleton.innerHTML = '<i></i><i></i><i></i>';

  panel.append(spinner, copy, skeleton);
  return panel;
}

async function loadTab(rawName) {
  const name = String(rawName || "");
  if (!/^[a-z0-9_-]+$/i.test(name)) return false;
  if (_loadedTabs.has(name)) return true;
  if (_tabLoads.has(name)) return _tabLoads.get(name);

  const host = document.getElementById("tab-" + name);
  if (!host) return false;

  const task = (async () => {
    let script = null;
    host.classList.add("tab-is-loading");
    host.setAttribute("aria-busy", "true");
    host.replaceChildren(createTabLoadingPanel());
    try {
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const fetchTimer = setTimeout(() => {
        if (controller) controller.abort();
      }, 12000);
      let markup;
      try {
        const response = await fetch("tabs/" + encodeURIComponent(name) + ".html", {
          cache: "no-store",
          ...(controller ? { signal: controller.signal } : {})
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        markup = await response.text();
      } finally {
        clearTimeout(fetchTimer);
      }
      if (!host.isConnected) return false;
      host.innerHTML = markup;
      host.dataset.loaded = "1";
      if (name === "settings" && typeof window.__syncParticleSettingsControl === "function") {
        window.__syncParticleSettingsControl();
      }

      script = document.querySelector('script[data-tab-js="' + name + '"]');
      // Only a script that completed loading is reusable. Remove stale nodes left
      // by older builds or failed requests so a retry can actually execute the JS.
      if (script && script.dataset.tabState !== "loaded") {
        script.remove();
        script = null;
      }

      if (!script) {
        script = document.createElement("script");
        script.src = "tabs/" + encodeURIComponent(name) + ".js";
        script.async = false;
        script.dataset.tabJs = name;
        script.dataset.tabState = "loading";

        await new Promise((resolve, reject) => {
          const loadTimer = setTimeout(() => {
            script.dataset.tabState = "error";
            script.remove();
            reject(new Error("Tiempo de espera agotado al cargar el script de " + name));
          }, 10000);
          script.addEventListener("load", () => {
            clearTimeout(loadTimer);
            script.dataset.tabState = "loaded";
            resolve();
          }, { once: true });
          script.addEventListener("error", () => {
            clearTimeout(loadTimer);
            script.dataset.tabState = "error";
            script.remove();
            reject(new Error("No se pudo cargar el script de " + name));
          }, { once: true });
          document.body.appendChild(script);
        });
      }

      if (!host.isConnected) return false;
      _loadedTabs.add(name);
      return true;
    } catch (error) {
      console.warn("[loader] loadTab failed:", name, error);
      if (script && script.isConnected && script.dataset.tabState !== "loaded") {
        script.remove();
      }
      if (host.isConnected) {
        host.dataset.loaded = "0";
        const panel = document.createElement("div");
        panel.className = "page-load-error";
        panel.setAttribute("role", "alert");

        const message = document.createElement("div");
        message.textContent = "No se pudo cargar esta sección. Comprueba la conexión e inténtalo de nuevo.";
        panel.appendChild(message);

        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "btn sm";
        retry.textContent = "Reintentar";
        retry.addEventListener("click", () => {
          panel.remove();
          loadTab(name);
        });
        panel.appendChild(retry);
        host.replaceChildren(panel);
      }
      return false;
    } finally {
      host.classList.remove("tab-is-loading");
      host.removeAttribute("aria-busy");
      _tabLoads.delete(name);
    }
  })();

  _tabLoads.set(name, task);
  return task;
}

window.loadTab = loadTab;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => loadTab("dashboard"), { once: true });
} else {
  loadTab("dashboard");
}
