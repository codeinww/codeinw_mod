// settings.js — settings tab logic
const CODEINW_THEMES = new Set(['oled', 'obsidian', 'matte', 'graphite', 'rose', 'red', 'blue', 'purple', 'green', 'amber', 'liquid-glass', 'neon-cyber', 'titanium', 'crimson']);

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

(function syncCardTransparencyControl() {
  const slider = document.getElementById("cardTransparency");
  if (!slider || typeof window.setCardTransparency !== "function") return;
  let saved = "52";
  try {
    saved = localStorage.getItem("codeinw_card_transparency_real")
      || localStorage.getItem("codeinw_card_alpha")
      || "52";
  } catch (_) {}
  window.setCardTransparency(saved, false);
})();

let updatePromptResolver = null;

function openUpdatePrompt(info) {
  const modal = document.getElementById("updateConfirmModal");
  if (!modal) return Promise.resolve(false);
  const local = document.getElementById("updateLocalVersion");
  const remote = document.getElementById("updateRemoteVersion");
  if (local) local.textContent = info.local || "Desconocida";
  if (remote) remote.textContent = info.remote || "Nueva versión";
  if (!modal.dataset.bound) {
    modal.dataset.bound = "1";
    modal.addEventListener("click", (event) => {
      if (event.target.closest("[data-update-accept]")) closeUpdatePrompt(true);
      else if (event.target.closest("[data-update-cancel]")) closeUpdatePrompt(false);
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && modal.classList.contains("show")) closeUpdatePrompt(false);
    });
  }
  if (updatePromptResolver) closeUpdatePrompt(false);
  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
  return new Promise((resolve) => {
    updatePromptResolver = resolve;
    modal.querySelector("[data-update-accept]")?.focus();
  });
}

function closeUpdatePrompt(accepted) {
  const modal = document.getElementById("updateConfirmModal");
  if (modal) {
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
  }
  if (updatePromptResolver) {
    const resolve = updatePromptResolver;
    updatePromptResolver = null;
    resolve(!!accepted);
  }
}

async function manualCheckUpdate() {
  const status = document.getElementById("updateCheckStatus");
  const button = document.getElementById("checkUpdateBtn");
  if (status) status.textContent = "Buscando actualizaciones…";
  if (button) button.disabled = true;
  try {
    const result = await pyApi("check_update") || {};
    if (result.update) {
      const accepted = await openUpdatePrompt(result);
      if (accepted) {
        if (status) status.textContent = "Preparando actualización…";
        if (typeof window.applyCodeinwUpdate === "function") {
          const applied = await window.applyCodeinwUpdate();
          if (applied && applied.ok === false && status) status.textContent = applied.message || "No se pudo iniciar la actualización.";
        } else {
          const applied = await pyApi("apply_update");
          if (applied && applied.ok === false && status) status.textContent = applied.message || "No se pudo iniciar la actualización.";
        }
      } else if (status) {
        status.textContent = "Actualización disponible: " + (result.remote || "");
      }
    } else if (result.error) {
      if (status) status.textContent = "No se pudo comprobar: " + result.error;
    } else {
      if (status) status.textContent = "Estás al día · " + (result.local || result.remote || "");
    }
  } catch (error) {
    if (status) status.textContent = "Error: " + (error?.message || error);
  } finally {
    if (button) button.disabled = false;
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


/* === Ambient lighting + motion customization === */
(function initVisualMotionSettings() {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const key = 'codeinw_motion_settings_v1';
  const defaults = {
    profile: 'premium', intensity: 85, speed: 100,
    pages: true, popups: true, interactions: true, caret: true
  };
  const profiles = {
    premium: { intensity: 85, speed: 100 },
    balanced: { intensity: 65, speed: 90 },
    performance: { intensity: 30, speed: 75 }
  };
  const ids = ['motionProfile','motionIntensity','motionSpeed','motionPages','motionPopups','motionInteractions','motionCaret','motionReset'];
  if (!ids.every((id) => $(id))) return;

  const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  };
  const status = (message, error = false) => {
    const node = $('motionSettingsStatus');
    if (node) { node.textContent = message; node.dataset.state = error ? 'error' : 'ok'; }
  };
  const read = () => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (_) { return {}; }
  };
  const collect = () => ({
    profile: $('motionProfile').value,
    intensity: clamp($('motionIntensity').value, 0, 100, defaults.intensity),
    speed: clamp($('motionSpeed').value, 60, 150, defaults.speed),
    pages: $('motionPages').checked,
    popups: $('motionPopups').checked,
    interactions: $('motionInteractions').checked,
    caret: $('motionCaret').checked
  });
  function apply(value) {
    const settings = { ...defaults, ...value };
    settings.profile = ['premium','balanced','performance','custom'].includes(settings.profile) ? settings.profile : defaults.profile;
    settings.intensity = clamp(settings.intensity, 0, 100, defaults.intensity);
    settings.speed = clamp(settings.speed, 60, 150, defaults.speed);
    $('motionProfile').value = settings.profile;
    $('motionIntensity').value = String(settings.intensity);
    $('motionSpeed').value = String(settings.speed);
    $('motionPages').checked = settings.pages !== false;
    $('motionPopups').checked = settings.popups !== false;
    $('motionInteractions').checked = settings.interactions !== false;
    $('motionCaret').checked = settings.caret !== false;

    root.style.setProperty('--cw-motion-intensity', String(settings.intensity / 100));
    root.style.setProperty('--cw-motion-speed', String(settings.speed / 100));
    root.style.setProperty('--motion-fast', (130 * settings.speed / 100) + 'ms');
    root.style.setProperty('--motion-normal', (210 * settings.speed / 100) + 'ms');
    root.style.setProperty('--motion-page', (260 * settings.speed / 100) + 'ms');
    root.style.setProperty('--cw-motion-shift', (5 * settings.intensity / 100).toFixed(2) + 'px');
    root.style.setProperty('--cw-motion-start-opacity', String(1 - (0.65 * settings.intensity / 100)));
    root.style.setProperty('--cw-motion-popover-shift', (5 * settings.intensity / 100).toFixed(2) + 'px');
    root.style.setProperty('--cw-motion-popover-scale', String(1 - (0.01 * settings.intensity / 100)));
    root.classList.toggle('cw-motion-pages-off', !settings.pages);
    root.classList.toggle('cw-motion-popups-off', !settings.popups);
    root.classList.toggle('cw-motion-interactions-off', !settings.interactions);
    root.classList.toggle('cw-motion-caret-off', !settings.caret);
    $('motionIntensityVal').textContent = settings.intensity + '%';
    $('motionSpeedVal').textContent = settings.speed + '%';
  }
  function save() {
    const settings = collect();
    apply(settings);
    try {
      localStorage.setItem(key, JSON.stringify(settings));
      status('Preferencias guardadas automáticamente');
    } catch (_) {
      status('No se pudo guardar en este dispositivo', true);
    }
  }
  const saved = read();
  apply({ ...defaults, ...saved });
  status('Preferencias cargadas');
  $('motionProfile').addEventListener('change', () => {
    const profile = $('motionProfile').value;
    if (profiles[profile]) {
      $('motionIntensity').value = String(profiles[profile].intensity);
      $('motionSpeed').value = String(profiles[profile].speed);
    }
    save();
  });
  ['motionIntensity','motionSpeed'].forEach((id) => $(id).addEventListener('input', () => {
    if ($('motionProfile').value !== 'custom') $('motionProfile').value = 'custom';
    save();
  }));
  ['motionPages','motionPopups','motionInteractions','motionCaret'].forEach((id) => $(id).addEventListener('change', save));
  $('motionReset').addEventListener('click', () => {
    apply(defaults);
    save();
  });

  // The settings tab is lazy-loaded; synchronize its controls with the
  // ambient controller that may already have initialized during app boot.
  if (typeof window.loadAmbientSettings === 'function') window.loadAmbientSettings();
})();
