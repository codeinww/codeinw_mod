async function scanTokens() {
  const box = document.getElementById('scList');
  const st = document.getElementById('scStatus');
  const count = document.getElementById('scCount');
  if (st) st.textContent = 'Escaneando…';
  let res = { items: [] };
  try { res = await pyApi('scan_local_tokens') || {}; } catch (e) { res = { items: [], message: String(e) }; }
  const items = res.items || [];
  if (count) count.textContent = items.length ? '(' + items.length + ')' : '';
  if (!items.length) {
    box.innerHTML = '<div style="color:#666;font-size:12.5px">' + (res.message || 'No se encontró nada') + '</div>';
    if (st) st.textContent = 'Listo';
    return;
  }
  box.innerHTML = items.map(function (t, i) {
    const name = (t.name || t.source || 'token').replace(/</g, '');
    return '<div class="token-card" style="margin-top:8px"><div class="token-card-name">' + name + '</div><button class="btn sm" onclick="useScanned(' + i + ')">Usar</button></div>';
  }).join('');
  window.__scanned = items;
  if (st) st.textContent = items.length + ' encontrados';
}
async function useScanned(i) {
  const t = (window.__scanned || [])[i];
  if (!t || !t.token) return;
  const el = document.getElementById('tokenInput');
  if (el) el.value = t.token;
  if (typeof loginFromInput === 'function') loginFromInput();
  else if (typeof pyApi === 'function') pyApi('iniciar_sesion', t.token, '');
}
window.scanTokens = scanTokens;
window.useScanned = useScanned;
