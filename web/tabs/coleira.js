async function startColeira() {
  const ids = ((document.getElementById('colIds') || {}).value || '').split(/[\s,]+/).filter(Boolean);
  const st = document.getElementById('colStatus');
  if (st) st.textContent = 'Activando…';
  const r = await runCmd('autopull_start', JSON.stringify({ targets: ids }));
  if (st) st.textContent = r || 'Activa';
}
async function stopColeira() {
  const st = document.getElementById('colStatus');
  const r = await runCmd('autopull_stop');
  if (st) st.textContent = r || 'Parada';
}
window.startColeira = startColeira;
window.stopColeira = stopColeira;
