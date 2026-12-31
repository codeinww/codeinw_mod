/* social tabs: cerrar DMs + eliminar amigos */
(function () {
  function install() {
    if (!window.SECTION_MAP || !document.getElementById('railNav')) {
      return setTimeout(install, 40);
    }
    const socialSection = window.SECTION_MAP.social;
    if (socialSection) {
      socialSection.tabs = [...new Set([
        ...(socialSection.tabs || []),
        'dms', 'closedms', 'amigos', 'stalker', 'inspector'
      ])];
    }

    const rail = document.getElementById('railNav');
    const main = document.querySelector('main.content');
    if (!rail.querySelector('[data-tab="closedms"]')) {
      const dms = rail.querySelector('[data-tab="dms"]');
      const node = document.createElement('div');
      node.className = 'nav-item';
      node.setAttribute('data-tab', 'closedms');
      node.setAttribute('data-section', 'social');
      node.setAttribute('data-tip', 'Cerrar DMs');
      node.onclick = function () { if (window.switchTab) window.switchTab('closedms'); };
      node.innerHTML = '<div class="nav-left"><svg class="nav-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/><path d="m9 9 6 6M15 9l-6 6"/></svg><span class="nav-label">Cerrar DMs</span></div>';
      if (dms && dms.nextSibling) rail.insertBefore(node, dms.nextSibling);
      else rail.appendChild(node);
    }
    if (!rail.querySelector('[data-tab="amigos"]')) {
      const after = rail.querySelector('[data-tab="closedms"]') || rail.querySelector('[data-tab="dms"]');
      const node = document.createElement('div');
      node.className = 'nav-item';
      node.setAttribute('data-tab', 'amigos');
      node.setAttribute('data-section', 'social');
      node.setAttribute('data-tip', 'Eliminar amigos');
      node.onclick = function () { if (window.switchTab) window.switchTab('amigos'); };
      node.innerHTML = '<div class="nav-left"><svg class="nav-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11h-6"/></svg><span class="nav-label">Eliminar amigos</span></div>';
      if (after && after.nextSibling) rail.insertBefore(node, after.nextSibling);
      else rail.appendChild(node);
    }
    if (main && !document.getElementById('tab-closedms')) {
      const s = document.createElement('section');
      s.id = 'tab-closedms';
      s.className = 'tab';
      s.dataset.loaded = '0';
      main.appendChild(s);
    }
    if (main && !document.getElementById('tab-amigos')) {
      const s = document.createElement('section');
      s.id = 'tab-amigos';
      s.className = 'tab';
      s.dataset.loaded = '0';
      main.appendChild(s);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
