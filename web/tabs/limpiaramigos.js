async function clearFriendDms() {
  const ok = typeof openConfirm === 'function' ? await openConfirm('Limpiar amigos', 'Se borrarán tus mensajes con amigos.') : true;
  if (!ok) return;
  const st = document.getElementById('lfStatus');
  const delay = (document.getElementById('lfDelay') || {}).value || '800';
  const backup = (document.getElementById('lfBackup') || {}).checked ? '1' : '0';
  if (st) st.textContent = 'Limpiando…';
  try {
    const r = await pyApi('clear_friend_dms', delay + '|' + backup);
    if (st) st.textContent = r || 'Listo';
  } catch (e) {
    if (st) st.textContent = 'Error';
  }
}
window.clearFriendDms = clearFriendDms;
