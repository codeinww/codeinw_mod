/* in-app updater — premium toast */
(function () {
  if (window.__codeinwUpdater) return;
  window.__codeinwUpdater = true;

  var style = document.createElement("style");
  style.textContent = `
    #updateToast {
      position: fixed; bottom: 20px; right: 20px; z-index: 20000;
      display: flex; align-items: center; gap: 12px;
      background: #030303; color: #f5f5f5;
      border: 1px solid #2a2a2a; border-radius: 14px;
      padding: 12px 14px 12px 16px;
      box-shadow: 0 12px 32px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.05);
      font-family: Inter, system-ui, sans-serif; font-size: 13px;
      -webkit-app-region: no-drag;
      opacity: 0; transform: translateY(10px);
      transition: opacity .3s ease, transform .3s ease;
      max-width: 320px;
    }
    #updateToast.show { opacity: 1; transform: translateY(0); }
    #updateToast .dot {
      width: 8px; height: 8px; border-radius: 50%; background: #fff;
      box-shadow: 0 0 10px rgba(255,255,255,.4); flex-shrink: 0;
    }
    #updateToast .txt { flex: 1; line-height: 1.3; }
    #updateToast .txt small { display: block; color: #777; font-size: 11px; margin-top: 2px; }
    #updateToast button {
      background: #0c0c0c; color: #fff; border: 1px solid #404040;
      border-radius: 10px; padding: 6px 14px; cursor: pointer;
      font-weight: 600; font-size: 12px;
    }
    #updateToast button:hover { border-color: #888; background: #141414; }
    #updateToast .x {
      background: transparent; border: 0; color: #555; cursor: pointer;
      font-size: 16px; padding: 0 4px; margin-left: 2px;
    }
    #updateToast .x:hover { color: #aaa; }
  `;
  document.head.appendChild(style);

  function escapeHtml(value) { return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function toast(state, info) {
    var t = document.getElementById("updateToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "updateToast";
      document.body.appendChild(t);
    }
    if (state === "loading") {
      t.innerHTML = '<span class="dot"></span><span class="txt">Actualizando…</span>';
    } else if (state === "error") {
      var detail = info && info.message ? escapeHtml(info.message) : "Revisa la conexión e inténtalo de nuevo";
      t.innerHTML = '<span class="dot" style="background:#666"></span><span class="txt">No se pudo actualizar<small>' + detail + '</small></span><button class="x" onclick="this.parentElement.remove()">✕</button>';
    } else {
      var ver = (info && info.remote) ? escapeHtml(info.remote) : "";
      t.innerHTML =
        '<span class="dot"></span>' +
        '<span class="txt">Nueva versión<small>' + ver + '</small></span>' +
        '<button onclick="applyCodeinwUpdate()">Actualizar</button>' +
        '<button class="x" onclick="this.parentElement.classList.remove(\'show\')">✕</button>';
    }
    requestAnimationFrame(function () { t.classList.add("show"); });
    return t;
  }

  window.applyCodeinwUpdate = async function () {
    toast("loading");
    try {
      var r = await pyApi("apply_update");
      if (r && r.ok === false) toast("error", r);
      return r;
    } catch (e) {
      var message = e && e.message ? e.message : String(e);
      toast("error", { message: message });
      return { ok: false, message: message };
    }
  };

  async function check() {
    try {
      if (typeof pyApi !== "function") return;
      var r = await pyApi("check_update");
      if (r && r.update) toast("ready", r);
    } catch (e) {}
  }

  function boot() {
    setTimeout(check, 2500);
    setInterval(check, 15 * 60 * 1000);
  }

  if (window.pywebview && window.pywebview.api) boot();
  else window.addEventListener("pywebviewready", boot);
})();
