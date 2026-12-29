// settings.js — settings tab logic
const CODEINW_THEMES = new Set(['oled', 'obsidian', 'matte', 'graphite', 'rose', 'red', 'blue', 'purple', 'green', 'amber']);

async function loadVersion() {
  const el = document.getElementById("appVersion");
  if (!el) return;
  try {
    const v = await pyApi("get_version") || {};
    el.textContent = (v.version || "dev") + (v.frozen ? " (EXE)" : " (dev)");
  } catch (e) {
    el.textContent = "dev";
  }
}
loadVersion();

async function manualCheckUpdate() {
  const st = document.getElementById("updateCheckStatus");
  const btn = document.getElementById("checkUpdateBtn");
  if (st) st.textContent = "Buscando…";
  if (btn) btn.disabled = true;
  try {
    const r = await pyApi("check_update") || {};
    if (r.update) {
      if (st) st.textContent = "Actualización disponible: " + (r.remote || "");
      if (confirm("Hay una actualización " + (r.remote || "") + ". ¿Descargarla e instalarla ahora?")) {
        if (typeof window.applyCodeinwUpdate === "function") {
          await window.applyCodeinwUpdate();
        } else {
          const result = await pyApi("apply_update");
          if (result && result.ok === false && st) st.textContent = result.message || "No se pudo iniciar la actualización";
        }
      }
    } else if (r.error) {
      if (st) st.textContent = "Error: " + r.error;
    } else {
      if (st) st.textContent = "Estás al día (" + (r.local || r.remote || "") + ")";
    }
  } catch (e) {
    if (st) st.textContent = "Error: " + (e?.message || e);
  } finally {
    if (btn) btn.disabled = false;
  }
}
window.manualCheckUpdate = manualCheckUpdate;

function syncThemeButtons(theme) {
  document.querySelectorAll('[data-theme-choice]').forEach((button) => {
    const selected = button.getAttribute('data-theme-choice') === theme;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
}
function setTheme(name, persist = true) {
  const theme = CODEINW_THEMES.has(name) ? name : 'oled';
  if (typeof window.applyThemePalette === "function") window.applyThemePalette(theme);
  else document.documentElement.setAttribute("data-theme", theme);
  syncThemeButtons(theme);
  try {
    localStorage.setItem("codeinw_theme", theme);
    const prefs = JSON.parse(localStorage.getItem("codeinw_prefs") || localStorage.getItem("codeine_prefs") || "{}");
    prefs.theme = theme;
    localStorage.setItem("codeinw_prefs", JSON.stringify(prefs));
  } catch (e) {
    console.warn("No se pudo guardar el tema localmente", e);
  }
  if (persist) {
    try {
      const result = typeof pyApi === "function" ? pyApi("save_preferences", { theme }) : null;
      if (result && typeof result.catch === "function") {
        result.catch((e) => console.warn("No se pudo guardar el tema en disco", e));
      }
    } catch (e) {
      console.warn("No se pudo guardar el tema en disco", e);
    }
  }
  return theme;
}
window.setTheme = setTheme;

try {
  const prefs = JSON.parse(localStorage.getItem("codeinw_prefs") || localStorage.getItem("codeine_prefs") || "{}");
  const savedTheme = localStorage.getItem("codeinw_theme") || prefs.theme || document.documentElement.getAttribute("data-theme") || "oled";
  setTheme(savedTheme, false);
} catch (e) {
  setTheme("oled", false);
}
if (typeof window.syncMusicUi === "function") window.syncMusicUi();
syncThemeButtons(document.documentElement.getAttribute("data-theme") || "oled");

// The settings tab is lazy-loaded after preferences may already be restored.
const particleSwitch = document.getElementById('setParticles');
if (particleSwitch) particleSwitch.checked = window.__particlesEnabled !== false;
