const NITRO_LEVELS = [
  { days: 30, name: "Bronze" }, { days: 90, name: "Plata" }, { days: 180, name: "Oro" },
  { days: 365, name: "Platino" }, { days: 730, name: "Diamante" }, { days: 1095, name: "Esmeralda" },
  { days: 1825, name: "Rubí" }, { days: 2190, name: "Ópalo" }
];
const BOOST_LEVELS = [1,2,3,6,9,12,15,18,24];

function daysSince(iso) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (!t) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}
function monthsSince(iso) {
  return daysSince(iso) / 30.44;
}

function renderNitro(since) {
  const total = daysSince(since);
  let cur = -1;
  for (let i = 0; i < NITRO_LEVELS.length; i++) if (total >= NITRO_LEVELS[i].days) cur = i;
  const next = cur + 1 < NITRO_LEVELS.length ? NITRO_LEVELS[cur + 1] : null;
  const prevDays = cur >= 0 ? NITRO_LEVELS[cur].days : 0;
  const nextDays = next ? next.days : prevDays;
  const pct = next ? Math.min(100, ((total - prevDays) / (nextDays - prevDays)) * 100) : 100;
  const left = next ? Math.max(0, nextDays - total) : 0;
  const dots = NITRO_LEVELS.map((l, i) =>
    '<div style="text-align:center;font-size:10px;color:' + (i <= cur ? '#fff' : '#555') + '">' + l.name + '</div>'
  ).join('');
  return '<div class="card" style="margin-top:0"><h3 style="margin:0 0 8px">Nitro · ' + total + ' días</h3>' +
    '<div style="height:6px;background:#111;border-radius:99px;overflow:hidden"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:#fff"></div></div>' +
    '<div style="font-size:11px;color:#999;margin-top:6px">' + (next ? left + ' días para ' + next.name : 'Nivel máximo') + '</div>' +
    '<div style="display:flex;justify-content:space-between;margin-top:10px">' + dots + '</div></div>';
}

function renderBoost(since) {
  const months = monthsSince(since);
  let cur = 1;
  for (const m of BOOST_LEVELS) if (months >= m) cur = m;
  const next = BOOST_LEVELS.find(m => m > cur) || null;
  const pct = next ? Math.min(100, ((months - cur) / (next - cur)) * 100) : 100;
  const left = next ? Math.max(0, Math.ceil((next * 30.44) - (months * 30.44))) : 0;
  const dots = BOOST_LEVELS.map(m =>
    '<div style="text-align:center;font-size:10px;color:' + (m <= cur ? '#fff' : '#555') + '">' + m + 'm</div>'
  ).join('');
  return '<div class="card" style="margin-top:0"><h3 style="margin:0 0 8px">Boost · ' + Math.floor(months) + ' meses</h3>' +
    '<div style="height:6px;background:#111;border-radius:99px;overflow:hidden"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:#fff"></div></div>' +
    '<div style="font-size:11px;color:#999;margin-top:6px">' + (next ? left + ' días para ' + next + 'm' : 'Nivel máximo') + '</div>' +
    '<div style="display:flex;justify-content:space-between;margin-top:10px">' + dots + '</div></div>';
}

async function loadRichProfile() {
  const card = document.getElementById('pfCard');
  const extra = document.getElementById('pfExtra');
  const uid = ((document.getElementById('pfUid') || {}).value || '').trim();
  if (!uid || !card) return;
  card.innerHTML = '<div style="color:#666;font-size:12.5px;padding:16px">Cargando…</div>';
  if (extra) extra.innerHTML = '';
  let p = {};
  try { p = await pyApi('rich_profile', uid) || {}; } catch (e) { p = { ok: false, message: String(e) }; }
  if (!p.ok) { card.innerHTML = '<div style="color:#666;font-size:12.5px;padding:16px">' + (p.message || 'No encontrado') + '</div>'; return; }
  const banner = p.banner
    ? '<div style="height:88px;background:url(' + p.banner + ') center/cover no-repeat"></div>'
    : '<div style="height:56px;background:' + (p.accent || '#0c0c0c') + '"></div>';
  const av = p.avatar
    ? '<img src="' + p.avatar + '" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:3px solid #000;margin-top:-36px">'
    : '';
  const created = p.created ? new Date(Number(p.created) * 1000).toLocaleDateString() : '—';
  card.innerHTML = banner +
    '<div style="padding:0 16px 16px">' + av +
    '<div style="margin-top:8px"><div style="font-weight:700;font-size:15px">' + (p.name || '') + '</div>' +
    '<div style="color:#999;font-size:12px">@' + (p.username || '') + '</div></div>' +
    '<div style="margin-top:12px;font-size:12.5px;color:#ccc;line-height:1.7">' +
    'ID ' + (p.id || '') + '<br>Nitro ' + (p.nitro || 'None') + '<br>Badges ' + (p.badges || '—') +
    '<br>Creada ' + created + '</div></div>';
  let html = '';
  if (p.premium_since) html += renderNitro(p.premium_since);
  if (p.boost_since) html += renderBoost(p.boost_since);
  if (extra) extra.innerHTML = html;
}
window.loadRichProfile = loadRichProfile;
