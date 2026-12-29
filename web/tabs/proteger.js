async function addProtect() {
  const uid = ((document.getElementById('prUid') || {}).value || '').trim();
  if (!uid) return;
  const st = document.getElementById('prStatus');
  const r = await runCmd('protect_add', uid);
  if (st) st.textContent = r || 'Protegido';
}
async function clearProtect() {
  const st = document.getElementById('prStatus');
  const r = await runCmd('protect_clear');
  if (st) st.textContent = r || 'Limpio';
}
window.addProtect = addProtect;
window.clearProtect = clearProtect;
