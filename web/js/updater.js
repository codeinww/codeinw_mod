/* in-app updater — clean bottom toast */
(function () {
  if (window.__codeinwUpdater) return;
  window.__codeinwUpdater = true;

  var style = document.createElement('style');
  style.textContent = `
    #updateToast {
      position: fixed; bottom: 18px; right: 18px; z-index: 20000;
      display: flex; align-items: center; gap: 10px;
      background: #030303; color: #f5f5f5;
      border: 1px solid #252525; border-radius: 999px;
      padding: 8px 12px 8px 14px;
      box-shadow: 0 8px 24px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.06);
      font-family: Inter, system-ui, sans-serif; font-size: 12.5px;
      -webkit-app-region: no-drag;
      opacity: 0; transform: translateY(8px);
      transition: opacity .25s ease, transform .25s ease;
    }
    #updateToast.show { opacity: 1; transform: translateY(0); }
    #updateToast .dot {
      width: 6px; height: 6px; border-radius: 50%; background: #fff;
      box-shadow: 0 0 8px rgba(255,255,255,.5); flex-shrink: 0;
    }
    #updateToast button {
      background: #0c0c0c; color: #fff; border: 1px solid #505050;
      border-radius: 999px; padding: 5px 12px; cursor: pointer;
      font-weight: 600; font-size: 12px; margin-left: 4px;
    }
    #updateToast button:hover { border-color: #888; }
    #updateToast .x {
      background: transparent; border: 0; color: #666; cursor: pointer;
      font-size: 14px; padding: 0 2px; margin-left: 2px;
    }
    #updateToast .x:hover { color: #aaa; }
  `;
  document.head.appendChild(style);

  function toast(state, detail) {
    var t = document.getElementById('updateToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'updateToast';
      document.body.appendChild(t);
    }
    if (state === 'loading') {
      t.innerHTML = '<span class="dot"></span><span>Actualizando…</span>';
    } else if (state === 'error') {
      t.innerHTML = '<span class="dot" style="background:#666"></span><span class="message">No se pudo aplicar la actualización</span><button class="x" onclick="this.parentElement.remove()">✕</button>';
      var message = t.querySelector('.message');
      if (message && detail) message.textContent = String(detail);
    } else {
      t.innerHTML =
        '<span class="dot"></span>' +
        '<span>Actualización lista</span>' +
        '<button onclick="applyCodeinwUpdate()">Actualizar</button>' +
        '<button class="x" onclick="this.parentElement.classList.remove(\'show\')">✕</button>';
    }
    requestAnimationFrame(function () { t.classList.add('show'); });
    return t;
  }

  window.applyCodeinwUpdate = async function () {
    toast('loading');
    try {
      var r = await pyApi('apply_update');
      if (r && r.ok === false) toast('error', r.message || 'El actualizador rechazó la operación');
    } catch (e) {
      toast('error', e && e.message ? e.message : String(e));
    }
  };

  async function check() {
    try {
      if (typeof pyApi !== 'function') return;
      var r = await pyApi('check_update');
      if (r && r.update) {
        if (r.exe_url) toast('ready');
        else toast('error', 'El último Release no contiene codeinw.exe');
      }
    } catch (e) {}
  }

  function boot() {
    setTimeout(check, 2200);
    setInterval(check, 20 * 60 * 1000);
  }

  if (window.pywebview && window.pywebview.api) boot();
  else window.addEventListener('pywebviewready', boot);
})();
