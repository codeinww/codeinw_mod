/* loader.js — race-safe lazy tab loader */
const _loadedTabs = new Set();
const _tabLoads = new Map();

async function loadTab(name) {
  if (_loadedTabs.has(name)) return true;
  if (_tabLoads.has(name)) return _tabLoads.get(name);

  const host = document.getElementById('tab-' + name);
  if (!host) return false;

  const task = (async () => {
    try {
      const res = await fetch('tabs/' + encodeURIComponent(name) + '.html', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const markup = await res.text();
      // Do not overwrite a tab that was removed while its request was in flight.
      if (!host.isConnected) return false;
      host.innerHTML = markup;
      host.dataset.loaded = '1';

      let script = document.querySelector('script[data-tab-js="' + name + '"]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'tabs/' + encodeURIComponent(name) + '.js';
        script.async = false;
        script.dataset.tabJs = name;
        await new Promise((resolve, reject) => {
          script.onload = resolve;
          script.onerror = () => reject(new Error('No se pudo cargar el script de ' + name));
          document.body.appendChild(script);
        });
      }
      _loadedTabs.add(name);
      return true;
    } catch (e) {
      console.warn('[loader] loadTab failed:', name, e);
      if (host.isConnected) {
        host.dataset.loaded = '0';
        host.innerHTML = '<div class="page-title">Error cargando ' + String(name).replace(/[&<>"]/g, '') + '</div>';
      }
      return false;
    } finally {
      _tabLoads.delete(name);
    }
  })();

  _tabLoads.set(name, task);
  return task;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => loadTab('dashboard'), { once: true });
} else {
  loadTab('dashboard');
}
