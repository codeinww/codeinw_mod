async function refreshOpenDms() {
  const box = document.getElementById('cdmList');
  const count = document.getElementById('cdmCount');
  if (!box) return;
  box.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let res = { items: [] };
  try { res = await pyApi('list_open_dms') || {}; } catch (e) { res = { items: [], message: String(e) }; }
  const items = res.items || [];
  if (count) count.textContent = items.length ? '(' + items.length + ')' : '';
  if (!items.length) {
    box.innerHTML = '<div style="color:#666;font-size:12.5px">' + (res.message || 'No hay DMs abiertas') + '</div>';
    return;
  }
  box.innerHTML = items.map(function (d) {
    const name = (d.name || 'DM').replace(/</g, '');
    const av = d.avatar
      ? '<img src="' + d.avatar + '" alt="" loading="eager" decoding="sync" style="width:28px;height:28px;border-radius:50%;object-fit:cover;background:#0c0c0c" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">' +
        '<div style="width:28px;height:28px;border-radius:50%;background:#0c0c0c;border:1px solid #252525;display:none;align-items:center;justify-content:center;font-size:11px;color:#666">' + name.charAt(0).toUpperCase() + '</div>'
      : '<div style="width:28px;height:28px;border-radius:50%;background:#0c0c0c;border:1px solid #252525"></div>';
    return '<div class="token-card" style="margin-top:8px">' +
      av +
      '<div class="token-card-name">' + name + '</div>' +
      '<button class="btn sm" onclick="closeOneDm(\'' + d.id + '\')">Cerrar</button>' +
      '</div>';
  }).join('');
}

async function closeOneDm(id) {
  const st = document.getElementById('cdmStatus');
  if (st) st.textContent = 'Cerrando…';
  try {
    const r = await pyApi('close_one_dm', id);
    if (typeof addLog === 'function') addLog(String(r || 'DM cerrada'));
    if (st) st.textContent = r || 'Cerrada';
  } catch (e) {
    if (st) st.textContent = 'Error';
  }
  refreshOpenDms();
}

async function closeAllOpenDms() {
  const ok = typeof openConfirm === 'function'
    ? await openConfirm('Cerrar DMs', 'Se cerrarán todas las conversaciones abiertas.')
    : true;
  if (!ok) return;
  const st = document.getElementById('cdmStatus');
  const delay = (document.getElementById('cdmDelay') || {}).value || '300';
  if (st) st.textContent = 'Cerrando todas…';
  const r = await pyApi('close_all_dms', String(delay));
  if (st) st.textContent = r || 'Listo';
  setTimeout(refreshOpenDms, 600);
}

window.refreshOpenDms = refreshOpenDms;
window.closeOneDm = closeOneDm;
window.closeAllOpenDms = closeAllOpenDms;
refreshOpenDms();
