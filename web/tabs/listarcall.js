async function listCall() {
  const box = document.getElementById('lcList');
  const count = document.getElementById('lcCount');
  const ch = ((document.getElementById('lcCh') || {}).value || '').trim();
  box.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let res = { items: [] };
  try { res = await pyApi('list_voice', ch) || {}; } catch (e) { res = { items: [], message: String(e) }; }
  const items = res.items || [];
  if (count) count.textContent = items.length ? '(' + items.length + ')' : '';
  if (!items.length) { box.innerHTML = '<div style="color:#666;font-size:12.5px">' + (res.message || 'Vacío') + '</div>'; return; }
  box.innerHTML = items.map(function (m) {
    const av = m.avatar ? '<img src="' + m.avatar + '" style="width:28px;height:28px;border-radius:50%;object-fit:cover">' : '<div style="width:28px;height:28px;border-radius:50%;background:#0c0c0c"></div>';
    return '<div class="token-card" style="margin-top:8px">' + av + '<div class="token-card-name">' + (m.name || '') + '</div></div>';
  }).join('');
}
window.listCall = listCall;
