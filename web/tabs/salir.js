async function loadGuilds() {
  const box = document.getElementById('lvList');
  const count = document.getElementById('lvCount');
  if (!box) return;
  box.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let res = { items: [] };
  try { res = await pyApi('list_guilds') || {}; } catch (e) { res = { items: [], message: String(e) }; }
  const items = res.items || [];
  if (count) count.textContent = items.length ? '(' + items.length + ')' : '';
  if (!items.length) {
    box.innerHTML = '<div style="color:#666;font-size:12.5px">' + (res.message || 'Sin servidores') + '</div>';
    return;
  }
  box.innerHTML = items.map(function (g) {
    const name = (g.name || g.id || '').replace(/</g, '');
    const icon = g.icon
      ? '<img src="' + g.icon + '" style="width:28px;height:28px;border-radius:8px;object-fit:cover;flex:0 0 auto">'
      : '<div style="width:28px;height:28px;border-radius:8px;background:#0c0c0c;border:1px solid #252525;flex:0 0 auto"></div>';
    return '<label style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#080808;border:1px solid #252525;cursor:pointer">' +
      '<input class="lv-keep" type="checkbox" value="' + g.id + '" style="accent-color:#fff;width:16px;height:16px;flex:0 0 auto">' +
      icon +
      '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px">' + name + '</span>' +
      '</label>';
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
  setTimeout(loadGuilds, 900);
}
window.loadGuilds = loadGuilds;
window.leaveMarked = leaveMarked;
loadGuilds();
