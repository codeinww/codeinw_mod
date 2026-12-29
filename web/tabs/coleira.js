// Correa: keep form values locally; activation always requires an explicit click.
(function () {
  const el = id => document.getElementById(id);
  const key = 'codeinw_correa_form';
  let initialized = false;
  function read() {
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) { return {}; }
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({
        guild: el('colGuild')?.value || '', user: el('colUser')?.value || '',
        channel: el('colChannel')?.value || ''
      }));
    } catch (_) {}
  }
  function renderGuilds() {
    const select = el('colGuild');
    if (!select) return;
    const saved = read();
    const selected = select.value || saved.guild || '';
    const guilds = Array.isArray(window.__availableGuilds) ? window.__availableGuilds : [];
    select.replaceChildren(new Option('Selecciona un servidor', ''));
    guilds.slice().sort((a,b) => String(a.name).localeCompare(String(b.name))).forEach(g => {
      select.add(new Option(g.name + ' · ' + g.id, String(g.id)));
    });
    if (guilds.some(g => String(g.id) === selected)) select.value = selected;
  }
  function init() {
    if (!el('colGuild') || initialized) return;
    initialized = true;
    const saved = read();
    el('colUser').value = saved.user || '';
    el('colChannel').value = saved.channel || '';
    ['colGuild','colUser','colChannel'].forEach(id => el(id).addEventListener('change', save));
    renderGuilds();
  }
  function status(message) { const n = el('colStatus'); if (n) n.textContent = message; }
  window.startColeira = async function () {
    init();
    const guild = el('colGuild')?.value || '', user = el('colUser')?.value.trim() || '', channel = el('colChannel')?.value.trim() || '';
    if (!guild || !/^\d+$/.test(user) || !/^\d+$/.test(channel)) { status('Selecciona un servidor y escribe IDs válidos.'); return; }
    save(); status('Activando…');
    try { status(await runCmd('anchor_start', user + '|' + channel + '|' + guild) || 'Sin respuesta'); }
    catch (_) { status('No se pudo activar.'); }
  };
  window.stopColeira = async function () {
    try { status(await runCmd('anchor_stop') || 'Sin respuesta'); } catch (_) { status('No se pudo detener.'); }
  };
  window.addEventListener('codeinw:guilds', renderGuilds);
  init();
})();