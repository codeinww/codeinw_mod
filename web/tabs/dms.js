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
