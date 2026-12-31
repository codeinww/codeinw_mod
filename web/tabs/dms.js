(function () {
  window.__dmQueue = window.__dmQueue || [];
  function renderQueue() {
    const box = document.getElementById('dmQueueList');
    const cnt = document.getElementById('dmQueueCount');
    if (cnt) cnt.textContent = window.__dmQueue.length ? '(' + window.__dmQueue.length + ')' : '';
    if (!box) return;
    if (!window.__dmQueue.length) {
      box.innerHTML = '<div style="color:#666">Vacía</div>';
      return;
    }
    const delay = Number(document.getElementById('dmDelay')?.value || 800);
    box.innerHTML = window.__dmQueue
      .map((q, i) => {
        const eta = '~' + Math.max(1, Math.round((q.est || 50) * (delay / 1000))) + 's';
        return (
          '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #1a1a1a">' +
          '<span>#' +
          (i + 1) +
          ' · ' +
          q.id +
          (q.name ? ' · ' + q.name : '') +
          '</span><span style="color:#999">' +
          eta +
          ' <button class="btn sm" onclick="dmQueueRemove(' +
          i +
          ')">×</button></span></div>'
        );
      })
      .join('');
  }
  window.dmQueueAdd = function () {
    const id = (document.getElementById('dmTargetId')?.value || '').trim();
    if (!id) return;
    if (window.__dmQueue.some((q) => q.id === id)) return;
    let name = '';
    const pv = document.querySelector('#pv-dmTargetId .user-preview-name');
    if (pv) name = pv.textContent || '';
    window.__dmQueue.push({ id, name, est: 80 });
    renderQueue();
  };
  window.dmQueueRemove = function (i) {
    window.__dmQueue.splice(i, 1);
    renderQueue();
  };
  window.dmQueueClear = function () {
    window.__dmQueue = [];
    renderQueue();
  };
  window.dmQueueRun = async function () {
    if (!window.__dmQueue.length) return;
    const q = window.__dmQueue.slice();
    for (let i = 0; i < q.length; i++) {
      const item = q[i];
      const input = document.getElementById('dmTargetId');
      if (input) input.value = item.id;
      if (typeof startDmClean === 'function') await startDmClean();
      // wait until progress inactive (best effort)
      await new Promise((r) => setTimeout(r, 1500));
      window.__dmQueue = window.__dmQueue.filter((x) => x.id !== item.id);
      renderQueue();
    }
  };
  renderQueue();
})();

(function () {
  let offset = 0, selected = '', generation = 0;
  const size = 40;
  window.cleanDmPage = function (delta) {
    offset = Math.max(0, offset + delta * size);
    return window.loadCleanDmPicker();
  };
  window.loadCleanDmPicker = async function () {
    const box = document.getElementById('cleanDmPicker');
    if (!box) return;
    const token = ++generation;
    const page = document.getElementById('cleanDmPage');
    const prev = document.getElementById('cleanDmPrev');
    const next = document.getElementById('cleanDmNext');
    if (prev) prev.disabled = true;
    if (next) next.disabled = true;
    box.innerHTML = '<div class="remote-list-loading"><span class="loading-dot"></span> Cargando conversaciones…</div>';
    try {
      const result = await pyApi('list_open_dms', offset, size);
      if (token !== generation || !box.isConnected) return;
      if (!result || result.ok === false) throw new Error(result?.message || 'Sin sesión');
      const items = Array.isArray(result.items) ? result.items : [];
      const total = Number(result.total ?? result.count ?? items.length) || 0;
      if (!items.length && offset > 0) {
        offset = Math.max(0, Math.min(offset - size, Math.floor(Math.max(0, total - 1) / size) * size));
        return window.loadCleanDmPicker();
      }
      box.replaceChildren();
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'remote-list-loading';
        empty.textContent = 'No hay conversaciones abiertas.';
        box.appendChild(empty);
      }
      items.forEach(dm => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'token-card remote-list-card clean-dm-option' + (selected === String(dm.id) ? ' selected' : '');
        b.setAttribute('aria-pressed', String(selected === String(dm.id)));
        const avatar = document.createElement('span');
        avatar.className = 'remote-list-avatar';
        const fallback = document.createElement('span');
        fallback.className = 'remote-list-avatar-fallback';
        fallback.textContent = String(dm.name || 'D').trim().charAt(0).toUpperCase() || 'D';
        avatar.appendChild(fallback);
        if (dm.avatar) {
          const img = document.createElement('img');
          img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
          img.onload = () => { fallback.style.display = 'none'; };
          img.onerror = () => { img.remove(); fallback.style.display = 'grid'; };
          img.src = dm.avatar; avatar.appendChild(img);
        }
        const name = document.createElement('span');
        name.className = 'token-card-name';
        name.textContent = dm.name || 'DM';
        const kind = document.createElement('small');
        kind.className = 'clean-dm-kind';
        kind.textContent = dm.kind === 'group' ? 'Grupo' : 'DM';
        b.append(avatar, name, kind);
        b.addEventListener('click', () => {
          selected = String(dm.id);
          const input = document.getElementById('dmTargetId');
          if (input) { input.value = selected; input.dispatchEvent(new Event('input', {bubbles:true})); }
          box.querySelectorAll('.clean-dm-option').forEach(el => {
            const active = el === b;
            el.classList.toggle('selected', active);
            el.setAttribute('aria-pressed', String(active));
          });
        });
        box.appendChild(b);
      });
      if (page) page.textContent = total ? (offset + 1) + '–' + (offset + items.length) + ' de ' + total : 'Sin DMs abiertas';
      if (prev) prev.disabled = offset <= 0;
      if (next) next.disabled = result.has_more === true || (result.has_more == null && offset + items.length < total) ? false : true;
    } catch (e) {
      if (token !== generation || !box.isConnected) return;
      box.replaceChildren();
      const error = document.createElement('div');
      error.className = 'remote-list-error';
      error.textContent = 'No se pudo cargar: ' + (e.message || e);
      box.appendChild(error);
      if (page) page.textContent = 'Error al cargar';
      if (prev) prev.disabled = offset <= 0;
    }
  };
  const input = document.getElementById('dmTargetId');
  if (input) input.addEventListener('input', () => {
    if (input.value.trim() !== selected) {
      selected = '';
      document.querySelectorAll('#cleanDmPicker .clean-dm-option.selected').forEach(el => {
        el.classList.remove('selected'); el.setAttribute('aria-pressed', 'false');
      });
    }
  });
  window.loadCleanDmPicker();
})();
