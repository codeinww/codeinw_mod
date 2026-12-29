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
