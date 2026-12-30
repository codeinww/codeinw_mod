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
  const size = 30;
  window.cleanDmPage = function (delta) { offset = Math.max(0, offset + delta * size); return loadCleanDmPicker(); };
  window.loadCleanDmPicker = async function () {
    const box = document.getElementById('cleanDmPicker');
    if (!box) return;
    const token = ++generation;
    box.textContent = 'Cargando conversaciones…';
    try {
      const result = await pyApi('list_open_dms', offset, size);
      if (token !== generation || !box.isConnected) return;
      if (!result || result.ok === false) throw new Error(result?.message || 'Sin sesión');
      const items = result.items || [], total = Number(result.total || 0);
      if (!items.length && offset > 0) { offset = Math.max(0, Math.floor((total - 1) / size) * size); return loadCleanDmPicker(); }
      box.replaceChildren();
      if (!items.length) box.textContent = 'No hay conversaciones abiertas.';
      items.forEach(dm => {
        const b = document.createElement('button'); b.type = 'button';
        b.className = 'clean-dm-option' + (selected === String(dm.id) ? ' selected' : '');
        const avatar = document.createElement('span'); avatar.className = 'clean-dm-avatar';
        avatar.textContent = String(dm.name || 'D').charAt(0).toUpperCase();
        if (dm.avatar) { const img = document.createElement('img'); img.src = dm.avatar; img.alt = ''; img.loading = 'lazy'; img.onerror = () => img.remove(); avatar.appendChild(img); }
        const name = document.createElement('span'); name.className = 'clean-dm-name'; name.textContent = dm.name || 'DM';
        const kind = document.createElement('small'); kind.textContent = dm.kind === 'group' ? 'Grupo' : 'DM';
        b.append(avatar, name, kind);
        b.addEventListener('click', () => {
          selected = String(dm.id);
          const input = document.getElementById('dmTargetId'); if (input) { input.value = selected; input.dispatchEvent(new Event('input', {bubbles:true})); }
          box.querySelectorAll('.clean-dm-option').forEach(el => el.classList.toggle('selected', el === b));
        });
        box.appendChild(b);
      });
      const page = document.getElementById('cleanDmPage');
      if (page) page.textContent = total ? (offset + 1) + '–' + (offset + items.length) + ' de ' + total : 'Sin DMs';
    } catch (e) { if (token === generation) box.textContent = 'No se pudo cargar: ' + (e.message || e); }
  };
  const input = document.getElementById('dmTargetId');
  if (input) input.addEventListener('input', () => {
    if (input.value.trim() !== selected) { selected = ''; document.querySelectorAll('.clean-dm-option.selected').forEach(el => el.classList.remove('selected')); }
  });
  loadCleanDmPicker();
})();
