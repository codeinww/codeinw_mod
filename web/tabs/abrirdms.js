async function openDmList() {
  const st = document.getElementById('openDmStatus');
  const ids = (document.getElementById('openDmIds') || {}).value || '';
  if (st) st.textContent = 'Abriendo…';
  try {
    const r = await pyApi('open_dms', ids);
    if (st) st.textContent = r || 'Listo';
    if (typeof addLog === 'function') addLog(String(r || 'DMs abiertas'));
  } catch (e) {
    if (st) st.textContent = 'Error';
  }
}
window.openDmList = openDmList;
