async function loadGuilds() {
  const box = document.getElementById('lvList');
  box.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let res = { items: [] };
  try { res = await pyApi('list_guilds') || {}; } catch (e) { res = { items: [], message: String(e) }; }
  const items = res.items || [];
  if (!items.length) { box.innerHTML = '<div style="color:#666;font-size:12.5px">' + (res.message || 'Sin servidores') + '</div>'; return; }
  box.innerHTML = items.map(function (g) {
    return '<label class="switch-row" style="margin-top:8px"><input class="lv-keep" type="checkbox" value="' + g.id + '"><span>' + (g.name || g.id) + '</span></label>';
  }).join('');
}
async function leaveMarked() {
  const ok = typeof openConfirm === 'function' ? await openConfirm('Salir', 'Saldrás de los servidores no marcados.') : true;
  if (!ok) return;
  const keep = Array.from(document.querySelectorAll('.lv-keep:checked')).map(function (el) { return el.value; }).join(',');
  const st = document.getElementById('lvStatus');
  if (st) st.textContent = 'Saliendo…';
  const r = await runCmd('leave_guilds', keep);
  if (st) st.textContent = r || 'Listo';
  setTimeout(loadGuilds, 800);
}
window.loadGuilds = loadGuilds;
window.leaveMarked = leaveMarked;
loadGuilds();
