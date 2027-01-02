(function () {
  const $ = (id) => document.getElementById(id);
  function esc(s) {
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function log(msg) {
    const el = $('patchLog');
    if (!el) return;
    const ts = new Date().toTimeString().slice(0, 8);
    el.textContent += `[${ts}] ${msg}\n`;
    el.scrollTop = el.scrollHeight;
  }
  async function api(name, ...args) {
    if (typeof pyApi === 'function') return pyApi(name, ...args);
    if (window.pywebview?.api?.[name]) return window.pywebview.api[name](...args);
    throw new Error('API offline');
  }
  function confirmPatch(name) {
    return new Promise((resolve) => {
      const overlay = $('patchConfirm');
      const text = $('patchConfirmText');
      const ok = $('patchConfirmOk');
      const cancel = $('patchConfirmCancel');
      if (!overlay || !ok || !cancel) {
        resolve(window.confirm ? confirm('¿Patchear ' + name + '?') : true);
        return;
      }
      text.textContent = name;
      overlay.hidden = false;
      overlay.classList.add('open');
      const finish = (v) => {
        overlay.classList.remove('open');
        overlay.hidden = true;
        ok.onclick = null;
        cancel.onclick = null;
        resolve(v);
      };
      ok.onclick = () => finish(true);
      cancel.onclick = () => finish(false);
    });
  }
  function badgeClass(c) {
    const tone = String(c.statusTone || '').toLowerCase();
    const status = String(c.status || '').toLowerCase();
    if (tone === 'patched' || status.includes('patcheado')) return 'patched';
    if (tone === 'unpatched' || status.includes('no patcheado')) return 'unpatched';
    if (tone === 'ready' || status === 'listo') return 'ready';
    if (tone === 'warn') return 'warn';
    return 'muted';
  }
  function rowStateClass(c) {
    const b = badgeClass(c);
    if (b === 'patched') return 'is-patched';
    if (b === 'unpatched') return 'is-unpatched';
    if (b === 'ready') return 'is-ready';
    return '';
  }
  function renderHashPanel(clients) {
    const box = $('patchHashBox');
    if (!box) return;
    const c = (clients || []).find((x) => x.patch && x.patch.files && x.patch.files.length);
    if (!c) {
      box.innerHTML = '<div style="color:#666;font-size:12px">Detecta un cliente para ver hashes.</div>';
      return;
    }
    const files = c.patch.files || [];
    box.innerHTML =
      '<div style="font-size:11px;color:#999;margin-bottom:8px">' +
      esc(c.clientName) +
      ' · ' +
      esc(c.version) +
      '</div>' +
      files
        .map((f) => {
          const ok = !!f.match;
          return (
            '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #1a1a1a;font-size:11.5px">' +
            '<span style="color:#ccc">' +
            esc(f.name) +
            '</span>' +
            '<span class="hash-chip ' +
            (ok ? 'ok' : 'bad') +
            '">' +
            (ok ? 'match' : 'diff') +
            '</span></div>'
          );
        })
        .join('');
  }
  function renderClients(clients) {
    const box = $('patchClients');
    if (!box) return;
    if (!clients || !clients.length) {
      box.innerHTML = '<div style="color:#666;font-size:12px">Sin clientes.</div>';
      return;
    }
    box.innerHTML = clients
      .map((c) => {
        const action = c.isRunning ? 'Cerrar' : 'Patchear';
        const disabled = !c.installed || (!c.isRunning && !c.canReplace) ? 'disabled' : '';
        const match =
          c.patch && typeof c.patch.matched === 'number' ? c.patch.matched + '/' + c.patch.total : '—';
        const badge = badgeClass(c);
        const rowState = rowStateClass(c);
        const btnCls = c.isRunning ? 'btn sm danger' : 'btn sm primary';
        const statusText = c.status || '—';
        const isPatched = badge === 'patched';
        const isUnpatched = badge === 'unpatched';
        return (
          '<div class="patcher-row ' +
          rowState +
          '">' +
          '<div class="patcher-row-left">' +
          '<div class="patcher-name">' +
          esc(c.clientName) +
          '</div>' +
          '<div class="patcher-meta">' +
          '<span class="patch-badge ' + badge + '">' + esc(statusText) + '</span>' +
          ' · ' + esc(c.version || '—') +
          (match !== '—' ? ' · ' + esc(match) : '') +
          '</div></div>' +
          '<button class="' +
          btnCls +
          '" ' +
          disabled +
          ' data-name="' +
          esc(c.clientName) +
          '" data-running="' +
          (c.isRunning ? '1' : '0') +
          '">' +
          action +
          '</button></div>'
        );
      })
      .join('');

    box.querySelectorAll('button[data-name]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.getAttribute('data-name');
        const running = btn.getAttribute('data-running') === '1';
        btn.disabled = true;
        try {
          if (!running && !(await confirmPatch(name))) {
            btn.disabled = false;
            return;
          }
          const res = running
            ? await api('patcher_close_client', name)
            : await api('patcher_replace_client', name);
          log((res && res.message) || (res && res.success ? 'OK' : 'Error'));
        } catch (e) {
          log(String(e.message || e));
        }
        await window.patchRefresh(false);
      });
    });
    renderHashPanel(clients);
  }

  window.patchRefresh = async function patchRefresh(verbose) {
    try {
      const state = await api('patcher_get_state');
      const pill = $('patchHellyPill');
      const meta = $('patchHellyMeta');
      if (state.helly && state.helly.valid) {
        if (pill) {
          pill.textContent = 'OK';
          pill.className = 'pill-mini ok';
        }
        if (meta) meta.textContent = '';
      } else {
        if (pill) {
          pill.textContent = '—';
          pill.className = 'pill-mini';
        }
        if (meta) meta.textContent = 'No instalados';
      }
      // post-update detect
      try {
        const versions = (state.clients || [])
          .filter((c) => c.installed)
          .map((c) => c.clientName + ':' + c.version)
          .join('|');
        const prev = localStorage.getItem('codeinw_discord_versions') || '';
        if (prev && versions && prev !== versions) {
          const hadPatch = (state.clients || []).some(
            (c) => c.patch && c.patch.matched < c.patch.total
          );
          if (hadPatch && typeof showToast === 'function') {
            showToast('Discord', 'Update detectado · re-patch', 'warn');
            log('update detectado');
          }
        }
        if (versions) localStorage.setItem('codeinw_discord_versions', versions);
      } catch (_) {}
      renderClients(state.clients || []);
      if (verbose) {
        (state.clients || []).forEach((c) => log(c.clientName + ' · ' + c.status));
      }
    } catch (e) {
      log(String(e.message || e));
    }
  };

  window.patchOpenBackups = async function patchOpenBackups() {
    try {
      await api('patcher_open_backups');
    } catch (e) {
      log(String(e.message || e));
    }
  };

  setTimeout(() => {
    if ($('patchClients')) window.patchRefresh(false);
  }, 200);
  // light auto-poll for updates every 3 min when tab exists
  setInterval(() => {
    if (document.getElementById('tab-patcher')?.classList.contains('active')) {
      window.patchRefresh(false);
    }
  }, 180000);
})();

  window.patchDownload = async function() {
    const btn = $('patchDownloadBtn');
    const meta = $('patchHellyMeta');
    if (btn) btn.disabled = true;
    if (meta) meta.textContent = 'Descargando…';
    log('Descargando módulos…');
    try {
      const res = await api('patcher_download');
      if (res && res.valid) {
        if (meta) meta.textContent = res.files + ' archivos';
        log('Módulos descargados');
        await window.patchRefresh(false);
      } else {
        if (meta) meta.textContent = res.error || 'Error';
        log('Error: ' + (res.error || 'desconocido'));
      }
    } catch (e) {
      if (meta) meta.textContent = 'Error';
      log('Error: ' + e);
    }
    if (btn) btn.disabled = false;
  };
