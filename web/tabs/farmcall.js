async function startFarm() {
  const ch = ((document.getElementById('farmCh') || {}).value || '').trim();
  const mute = (document.getElementById('farmMute') || {}).checked ? '1' : '0';
  const deaf = (document.getElementById('farmDeaf') || {}).checked ? '1' : '0';
  const st = document.getElementById('farmStatus');
  if (st) st.textContent = 'Entrando…';
  const r = await runCmd('farm_vc_start', ch + '|' + mute + '|' + deaf);
  if (st) st.textContent = r || 'En call';
}
async function stopFarm() {
  const st = document.getElementById('farmStatus');
  const r = await runCmd('farm_vc_stop');
  if (st) st.textContent = r || 'Fuera';
}
window.startFarm = startFarm;
window.stopFarm = stopFarm;
