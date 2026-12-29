function pushAlert(text) {
  const box = document.getElementById('alertLive');
  if (!box) return;
  if (box.textContent === 'Sin alertas') box.innerHTML = '';
  const row = document.createElement('div');
  row.style.cssText = 'padding:6px 0;border-bottom:1px solid #1a1a1a';
  row.textContent = text;
  box.prepend(row);
}
async function addAlertUser() {
  const uid = ((document.getElementById('alUid') || {}).value || '').trim();
  if (!uid) return;
  const r = await runCmd('stalker_add', uid);
  pushAlert('Monitoreando ' + uid);
  if (typeof addLog === 'function') addLog(String(r || 'Alerta agregada'));
}
const _oldStalker = window.stalkerAlert;
window.stalkerAlert = function (info) {
  if (typeof _oldStalker === 'function') _oldStalker(info);
  if (info) pushAlert((info.user || '') + ' · ' + (info.event || ''));
};
window.addAlertUser = addAlertUser;
