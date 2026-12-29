/* in-app updater — injected at startup */
(function () {
  if (window.__codeinwUpdater) return;
  window.__codeinwUpdater = true;

  function banner(state) {
    var b = document.getElementById("updateBanner");
    if (!b) {
      b = document.createElement("div");
      b.id = "updateBanner";
      b.style.cssText = [
        "position:fixed", "top:18px", "left:50%", "transform:translateX(-50%)",
        "z-index:20000", "display:flex", "align-items:center", "gap:14px",
        "min-width:280px", "background:#000", "color:#f5f5f5",
        "border:1px solid #505050", "border-radius:16px", "padding:12px 14px",
        "box-shadow:0 16px 40px rgba(0,0,0,.75), inset 0 1px 0 rgba(255,255,255,.08)",
        "-webkit-app-region:no-drag", "font-family:Inter,sans-serif"
      ].join(";");
      document.body.appendChild(b);
    }
    if (state === "loading") {
      b.innerHTML = '<div style="flex:1"><div style="font-size:13px;font-weight:700">Actualizando</div><div style="font-size:11px;color:#999;margin-top:2px">Bajando cambios…</div></div>';
      return b;
    }
    if (state === "error") {
      b.innerHTML = '<div style="flex:1"><div style="font-size:13px;font-weight:700">No se pudo actualizar</div><div style="font-size:11px;color:#999;margin-top:2px">Inténtalo de nuevo</div></div>';
      return b;
    }
    b.innerHTML =
      '<div style="width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.7);flex-shrink:0"></div>' +
      '<div style="flex:1;min-width:0">' +
        '<div style="font-size:13px;font-weight:700;letter-spacing:.01em">Actualización disponible</div>' +
        '<div style="font-size:11px;color:#999;margin-top:2px">Hay una versión nueva</div>' +
      '</div>' +
      '<button onclick="applyCodeinwUpdate()" style="background:#0c0c0c;color:#fff;border:1px solid #505050;border-radius:999px;padding:7px 14px;cursor:pointer;font-weight:700;font-size:12px">Actualizar</button>' +
      '<button onclick="document.getElementById(\'updateBanner\').remove()" style="background:transparent;color:#777;border:0;cursor:pointer;font-size:14px;padding:0 2px">✕</button>';
    return b;
  }

  window.applyCodeinwUpdate = async function () {
    banner("loading");
    try {
      var r = await pyApi("apply_update");
      if (r && r.ok === false) banner("error");
    } catch (e) {
      banner("error");
    }
  };

  async function check() {
    try {
      if (typeof pyApi !== "function") return;
      var r = await pyApi("check_update");
      if (r && r.update) banner("ready");
    } catch (e) {}
  }

  function boot() {
    setTimeout(check, 1800);
    setInterval(check, 20 * 60 * 1000);
  }

  if (window.pywebview && window.pywebview.api) boot();
  else window.addEventListener("pywebviewready", boot);
})();
