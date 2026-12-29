async function refreshFriends() {
  const box = document.getElementById('amgList');
  const count = document.getElementById('amgCount');
  if (!box) return;
  box.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let res = { items: [] };
  try { res = await pyApi('list_friends') || {}; } catch (e) { res = { items: [], message: String(e) }; }
  const items = res.items || [];
  if (count) count.textContent = items.length ? '(' + items.length + ')' : '';
  if (!items.length) {
    box.innerHTML = '<div style="color:#666;font-size:12.5px">' + (res.message || 'No hay amigos') + '</div>';
    return;
  }
  box.innerHTML = items.map(function (f) {
    const name = (f.name || 'amigo').replace(/</g, '');
    const av = f.avatar
      ? '<img src="' + f.avatar + '" alt="" loading="eager" decoding="sync" style="width:28px;height:28px;border-radius:50%;object-fit:cover;background:#0c0c0c" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">' +
        '<div style="width:28px;height:28px;border-radius:50%;background:#0c0c0c;border:1px solid #252525;display:none;align-items:center;justify-content:center;font-size:11px;color:#666">' + name.charAt(0).toUpperCase() + '</div>'
      : '<div style="width:28px;height:28px;border-radius:50%;background:#0c0c0c;border:1px solid #252525"></div>';
    return '<div class="token-card" style="margin-top:8px">' +
      av +
      '<div class="token-card-name">' + name + '</div>' +
      '<button class="btn sm danger" onclick="removeOneFriend(\'' + f.id + '\')">Quitar</button>' +
      '</div>';
  }).join('');
}

async function removeOneFriend(id) {
  const st = document.getElementById('amgStatus');
  if (st) st.textContent = 'Eliminando…';
  try {
    const r = await pyApi('remove_one_friend', id);
    if (typeof addLog === 'function') addLog(String(r || 'Amigo eliminado'));
    if (st) st.textContent = r || 'Eliminado';
  } catch (e) {
    if (st) st.textContent = 'Error';
  }
  refreshFriends();
}

async function removeAllFriends() {
  const ok = typeof openConfirm === 'function'
    ? await openConfirm('Eliminar amigos', 'Se eliminarán todos los amigos de la cuenta.')
    : true;
  if (!ok) return;
  const st = document.getElementById('amgStatus');
  const delay = (document.getElementById('amgDelay') || {}).value || '800';
  if (st) st.textContent = 'Eliminando…';
  const r = await runCmd('remove_friends', String(delay));
  if (st) st.textContent = r || 'Listo';
  setTimeout(refreshFriends, 800);
}

window.refreshFriends = refreshFriends;
window.removeOneFriend = removeOneFriend;
window.removeAllFriends = removeAllFriends;
refreshFriends();
