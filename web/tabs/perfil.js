async function loadRichProfile() {
  const card = document.getElementById('pfCard');
  const uid = ((document.getElementById('pfUid') || {}).value || '').trim();
  if (!uid || !card) return;
  card.innerHTML = '<div style="color:#666;font-size:12.5px;padding:16px">Cargando…</div>';
  let p = {};
  try { p = await pyApi('rich_profile', uid) || {}; } catch (e) { p = { ok: false, message: String(e) }; }
  if (!p.ok) { card.innerHTML = '<div style="color:#666;font-size:12.5px;padding:16px">' + (p.message || 'No encontrado') + '</div>'; return; }
  const banner = p.banner
    ? '<div style="height:88px;background:url(' + p.banner + ') center/cover no-repeat"></div>'
    : '<div style="height:56px;background:' + (p.accent || '#0c0c0c') + '"></div>';
  const av = p.avatar
    ? '<img src="' + p.avatar + '" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:3px solid #000;margin-top:-36px">'
    : '';
  card.innerHTML = banner +
    '<div style="padding:0 16px 16px">' + av +
    '<div style="margin-top:8px"><div style="font-weight:700;font-size:15px">' + (p.name || '') + '</div>' +
    '<div style="color:#999;font-size:12px">@' + (p.username || '') + '</div></div>' +
    '<div style="margin-top:12px;font-size:12.5px;color:#ccc;line-height:1.7">' +
    'ID ' + (p.id || '') + '<br>Nitro ' + (p.nitro || 'None') + '<br>Badges ' + (p.badges || '—') +
    '</div></div>';
}
window.loadRichProfile = loadRichProfile;
