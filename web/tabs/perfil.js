async function loadRichProfile() {
  const card = document.getElementById('pfCard');
  const uid = ((document.getElementById('pfUid') || {}).value || '').trim();
  if (!uid) return;
  card.innerHTML = '<div style="color:#666;font-size:12.5px">Cargando…</div>';
  let p = {};
  try { p = await pyApi('rich_profile', uid) || {}; } catch (e) { p = { ok: false, message: String(e) }; }
  if (!p.ok) { card.innerHTML = '<div style="color:#666;font-size:12.5px">' + (p.message || 'No encontrado') + '</div>'; return; }
  const av = p.avatar ? '<img src="' + p.avatar + '" style="width:56px;height:56px;border-radius:50%;object-fit:cover">' : '';
  card.innerHTML = '<div style="display:flex;gap:12px;align-items:center">' + av +
    '<div><div style="font-weight:700">' + (p.name || '') + '</div><div style="color:#999;font-size:12px">@' + (p.username || '') + '</div></div></div>' +
    '<div style="margin-top:12px;font-size:12.5px;color:#ccc;line-height:1.7">' +
    'ID ' + (p.id || '') + '<br>Nitro ' + (p.nitro || 'None') + '<br>Badges ' + (p.badges || '—') +
    '<br>Creada ' + (p.created || '—') + '</div>';
}
window.loadRichProfile = loadRichProfile;
