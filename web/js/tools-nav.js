/* extra tools nav */
(function () {
  const ITEMS = [
    { tab: 'backup', section: 'social', tip: 'Backup', label: 'Backup', icon: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>' },
    { tab: 'scanner', section: 'home', tip: 'Scanner', label: 'Scanner', icon: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>' },
    { tab: 'abrirdms', section: 'social', tip: 'Abrir DMs', label: 'Abrir DMs', icon: '<path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/><path d="M12 8v6M9 11h6"/>' },
    { tab: 'limpiaramigos', section: 'social', tip: 'Limpiar amigos', label: 'Limpiar amigos', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>' },
    { tab: 'perfil', section: 'social', tip: 'Perfil', label: 'Perfil', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>' },
    { tab: 'alertas', section: 'social', tip: 'Alertas', label: 'Alertas', icon: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>' },
    { tab: 'farmcall', section: 'voice', tip: 'Farm call', label: 'Farm call', icon: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/>' },
    { tab: 'listarcall', section: 'voice', tip: 'Listar call', label: 'Listar call', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/>' },
    { tab: 'coleira', section: 'voice', tip: 'Coleira', label: 'Coleira', icon: '<path d="M10 13a5 5 0 0 0 7.5.5l1.5-1.5a5 5 0 0 0-7-7L10 6"/><path d="M14 11a5 5 0 0 0-7.5-.5L5 12a5 5 0 0 0 7 7l1.5-1.5"/>' },
    { tab: 'proteger', section: 'voice', tip: 'Proteger', label: 'Proteger', icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' },
    { tab: 'salir', section: 'tools', tip: 'Salir servidores', label: 'Salir servidores', icon: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>' },
    { tab: 'tormentar', section: 'tools', tip: 'Tormentar', label: 'Tormentar', icon: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>' },
  ];

  function install() {
    if (!window.SECTION_MAP || !document.getElementById('railNav')) return setTimeout(install, 40);
    const map = window.SECTION_MAP;
    const mergeTabs = (section, additions) => {
      if (!map[section]) return;
      map[section].tabs = [...new Set([...(additions || []), ...(map[section].tabs || [])])];
    };
    mergeTabs('social', ['dms', 'closedms', 'amigos', 'abrirdms', 'limpiaramigos', 'perfil', 'backup', 'alertas', 'stalker', 'inspector']);
    mergeTabs('voice', ['patcher', 'voice', 'coleira', 'presence', 'farmcall', 'listarcall', 'proteger']);
    mergeTabs('tools', ['cagapalos', 'tormentar', 'hardban', 'servers', 'salir']);
    mergeTabs('home', ['dashboard', 'analytics', 'tasks', 'scanner', 'settings']);

    const rail = document.getElementById('railNav');
    const main = document.querySelector('main.content');
    ITEMS.forEach(function (it) {
      if (!rail.querySelector('[data-tab="' + it.tab + '"]')) {
        const node = document.createElement('div');
        node.className = 'nav-item';
        node.setAttribute('data-tab', it.tab);
        node.setAttribute('data-section', it.section);
        node.setAttribute('data-tip', it.tip);
        node.onclick = function () { if (window.switchTab) window.switchTab(it.tab); };
        node.innerHTML = '<div class="nav-left"><svg class="nav-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">' + it.icon + '</svg><span class="nav-label">' + it.label + '</span></div>';
        rail.appendChild(node);
      }
      if (main && !document.getElementById('tab-' + it.tab)) {
        const s = document.createElement('section');
        s.id = 'tab-' + it.tab;
        s.className = 'tab';
        s.dataset.loaded = '0';
        main.appendChild(s);
      }
    });

    // nav.js may have applied Home before this script extended SECTION_MAP.
    // Recalculate item visibility now so Scanner and Settings never need a tab switch.
    if (typeof window.selectSection === 'function') {
      const refreshSection = () => window.selectSection(window.__currentSection || 'home', true);
      refreshSection();
      requestAnimationFrame(refreshSection);
      window.addEventListener('pageshow', refreshSection, { once: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
