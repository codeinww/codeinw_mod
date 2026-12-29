// settings.js — logic lives in core.js; extend here if needed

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
      if (st) st.textContent = "Hay update: " + (r.remote || "");
      if (typeof toast === "function") toast(r);
      else if (confirm("Hay actualización " + (r.remote || "") + ". ¿Actualizar ahora?")) {
        await pyApi("apply_update");
      }
    } else if (r.error) {
      if (st) st.textContent = "Error: " + r.error;
    } else {
      if (st) st.textContent = "Estás al día (" + (r.local || r.remote || "") + ")";
    }
  } catch (e) {
    if (st) st.textContent = "Error";
  }
  if (btn) btn.disabled = false;
}
window.manualCheckUpdate = manualCheckUpdate;

function setTheme(name) {
  document.documentElement.setAttribute("data-theme", name || "obsidian");
  try { localStorage.setItem("codeinw_theme", name); } catch(e) {}
}
window.setTheme = setTheme;
// load saved
try {
  var t = localStorage.getItem("codeinw_theme");
  if (t) setTheme(t);
} catch(e) {}
