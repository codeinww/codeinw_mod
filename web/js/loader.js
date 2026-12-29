/* loader.js — lazy-load tab HTML + JS */
const _loadedTabs = new Set();

async function loadTab(name) {
  if (_loadedTabs.has(name)) return;
  const host = document.getElementById('tab-' + name);
  if (!host) return;
  try {
    const res = await fetch('tabs/' + name + '.html', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    host.innerHTML = await res.text();
    host.dataset.loaded = '1';
    _loadedTabs.add(name);
    // load tab JS once
    if (!document.querySelector('script[data-tab-js="'+name+'"]')) {
      const s = document.createElement('script');
      s.src = 'tabs/' + name + '.js';
      s.async = false;
      s.dataset.tabJs = name;
      document.body.appendChild(s);
    }
  } catch (e) {
    console.warn('[loader] loadTab failed:', name, e);
    host.innerHTML = '<div class="page-title">Error cargando ' + name + '</div>';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => loadTab('dashboard'));
} else {
  loadTab('dashboard');
}
