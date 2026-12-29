async function doBackup() {
  const st = document.getElementById('bkStatus');
  const target = ((document.getElementById('bkTarget') || {}).value || '').trim();
  if (!target) { if (st) st.textContent = 'Pon un ID'; return; }
  const media = (document.getElementById('bkMedia') || {}).checked ? '1' : '0';
  if (st) st.textContent = 'Guardando…';
  let r = {};
  try { r = await pyApi('backup_dm', target, media) || {}; } catch (e) { r = { ok: false, message: String(e) }; }
  if (st) st.textContent = r.message || (r.ok ? 'Listo' : 'Error');
  setTimeout(loadBackups, 400);
}
async function loadBackups() {
  const box = document.getElementById('bkList');
  if (!box) return;
  box.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let res = { items: [] };
  try { res = await pyApi('list_backups') || {}; } catch (e) { res = { items: [] }; }
  const items = res.items || [];
  if (!items.length) { box.innerHTML = '<div style="color:#666;font-size:12.5px">Sin backups</div>'; return; }
  box.innerHTML = items.map(function (b) {
    return '<div style="padding:8px 10px;border-radius:10px;background:#080808;border:1px solid #252525;font-size:12.5px">' +
      '<div style="font-weight:600">' + (b.name || b.folder) + '</div>' +
      '<div style="color:#999;font-size:11px">' + (b.count || 0) + ' mensajes</div></div>';
  }).join('');
}
window.doBackup = doBackup;
window.loadBackups = loadBackups;
loadBackups();
