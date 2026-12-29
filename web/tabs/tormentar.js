function tormentPayload(on) {
  const ids = ((document.getElementById('tmIds') || {}).value || '').split(/[\s,]+/).filter(Boolean);
  return JSON.stringify({
    guild_id: ((document.getElementById('tmGuild') || {}).value || '').trim(),
    targets: ids,
    mute: !!(document.getElementById('tmMute') || {}).checked,
    deaf: !!(document.getElementById('tmDeaf') || {}).checked,
    kick: !!(document.getElementById('tmKick') || {}).checked,
    nick: !!(document.getElementById('tmNick') || {}).checked,
    nick_text: ((document.getElementById('tmNickText') || {}).value || '').trim(),
    active: !!on,
  });
}
async function startTormentar() {
  const st = document.getElementById('tmStatus');
  if (st) st.textContent = 'Activando…';
  const r = await runCmd('cagapalos_sync', tormentPayload(true));
  if (st) st.textContent = r || 'Activo';
}
async function stopTormentar() {
  const st = document.getElementById('tmStatus');
  const r = await runCmd('cagapalos_sync', tormentPayload(false));
  if (st) st.textContent = r || 'Parado';
}
window.startTormentar = startTormentar;
window.stopTormentar = stopTormentar;
