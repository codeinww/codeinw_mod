/* in-app updater — injected at startup */
(function () {
  if (window.__codeinwUpdater) return;
  window.__codeinwUpdater = true;

  function banner(html) {
    var b = document.getElementById("updateBanner");
    if (!b) {
      b = document.createElement("div");
      b.id = "updateBanner";
      b.style.cssText = [
        "position:fixed", "top:16px", "left:50%", "transform:translateX(-50%)",
        "z-index:20000", "display:flex", "align-items:center", "gap:10px",
        "background:#000", "color:#f5f5f5", "border:1px solid #505050",
        "border-radius:999px", "padding:8px 14px", "font-size:13px",
        "box-shadow:0 10px 30px rgba(0,0,0,.7)", "-webkit-app-region:no-drag"
      ].join(";");
      document.body.appendChild(b);
    }
    b.innerHTML = html;
    return b;
  }

  window.applyCodeinwUpdate = async function () {
    banner("Actualizando…");
    try {
      var r = await pyApi("apply_update");
      if (r && r.ok === false) banner("No se pudo actualizar");
    } catch (e) {
      banner("Error al actualizar");
    }
  };

  async function check() {
    try {
      if (typeof pyApi !== "function") return;
      var r = await pyApi("check_update");
      if (r && r.update) {
        banner('Hay actualización <button onclick="applyCodeinwUpdate()" style="background:#0c0c0c;color:#fff;border:1px solid #505050;border-radius:999px;padding:5px 12px;cursor:pointer">Actualizar</button>');
      }
    } catch (e) {}
  }

  function boot() {
    setTimeout(check, 2500);
    setInterval(check, 30 * 60 * 1000);
  }

  if (window.pywebview && window.pywebview.api) boot();
  else window.addEventListener("pywebviewready", boot);
})();
