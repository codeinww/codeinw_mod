const NITRO_LEVELS = [
  { days: 0, name: "Ninguno", img: "" },
  { days: 30, name: "Bronze", img: "https://ik.imagekit.io/xys3wb0qo/badges/bronze.png" },
  { days: 90, name: "Plata", img: "https://ik.imagekit.io/xys3wb0qo/badges/silver.png" },
  { days: 180, name: "Oro", img: "https://ik.imagekit.io/xys3wb0qo/badges/gold.png" },
  { days: 365, name: "Platino", img: "https://ik.imagekit.io/xys3wb0qo/badges/platinum.png" },
  { days: 730, name: "Diamante", img: "https://ik.imagekit.io/xys3wb0qo/badges/diamond.png" },
  { days: 1095, name: "Esmeralda", img: "https://ik.imagekit.io/xys3wb0qo/badges/emerald.png" },
  { days: 1825, name: "Rubí", img: "https://ik.imagekit.io/xys3wb0qo/badges/ruby.png" },
  { days: 2190, name: "Ópalo", img: "https://ik.imagekit.io/xys3wb0qo/badges/opal.png" }
];
const BOOST_LEVELS = [
  { m: 0, name: "0", img: "" },
  { m: 1, name: "1m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost1.svg" },
  { m: 2, name: "2m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost2.svg" },
  { m: 3, name: "3m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost3.svg" },
  { m: 6, name: "6m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost4.svg" },
  { m: 9, name: "9m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost5.svg" },
  { m: 12, name: "12m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost6.svg" },
  { m: 15, name: "15m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost7.svg" },
  { m: 18, name: "18m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost8.svg" },
  { m: 24, name: "24m", img: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost9.svg" }
];

function daysSince(iso) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (!t || isNaN(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}
function monthsSince(iso) {
  return daysSince(iso) / 30.44;
}
function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleDateString();
}

function renderNitro(since, type) {
  const total = daysSince(since);
  let cur = 0;
  for (let i = 0; i < NITRO_LEVELS.length; i++) if (total >= NITRO_LEVELS[i].days) cur = i;
  const next = cur + 1 < NITRO_LEVELS.length ? NITRO_LEVELS[cur + 1] : null;
  const prev = NITRO_LEVELS[cur].days;
  const nextD = next ? next.days : prev;
  const pct = next ? Math.min(100, ((total - prev) / (nextD - prev)) * 100) : 100;
  const left = next ? Math.max(0, nextD - total) : 0;
  const curImg = NITRO_LEVELS[cur].img ? '<img src="' + NITRO_LEVELS[cur].img + '" style="width:48px;height:48px;object-fit:contain">' : '';
  const nextImg = next && next.img ? '<img src="' + next.img + '" style="width:36px;height:36px;object-fit:contain;opacity:.6">' : '';
  const started = fmtDate(since);
  return '<div class="card"><div style="display:flex;align-items:center;gap:12px"><div style="text-align:center">' + curImg + '<div style="font-size:10px;color:#999;margin-top:2px">' + NITRO_LEVELS[cur].name + '</div></div>' +
    '<div style="flex:1"><div style="font-size:12px;color:#ccc">' + total + ' días · Desde ' + started + '</div>' +
    '<div style="height:6px;background:#0c0c0c;border-radius:99px;overflow:hidden;margin-top:6px;border:1px solid #252525"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:#fff"></div></div>' +
    '<div style="font-size:11px;color:#777;margin-top:4px">' + (next ? left + ' días para ' + next.name : 'Nivel máximo') + '</div></div>' +
    (nextImg ? '<div style="text-align:center">' + nextImg + '<div style="font-size:9px;color:#555">' + next.name + '</div></div>' : '') +
    '</div></div>';
}

function renderBoost(since) {
  const months = monthsSince(since);
  const days = daysSince(since);
  let cur = 0;
  for (let i = 0; i < BOOST_LEVELS.length; i++) if (months >= BOOST_LEVELS[i].m) cur = i;
  const next = cur + 1 < BOOST_LEVELS.length ? BOOST_LEVELS[cur + 1] : null;
  const prev = BOOST_LEVELS[cur].m;
  const nextM = next ? next.m : prev;
  const pct = next ? Math.min(100, ((months - prev) / (nextM - prev)) * 100) : 100;
  const leftDays = next ? Math.max(0, Math.ceil((nextM - months) * 30.44)) : 0;
  const dots = BOOST_LEVELS.slice(1).map((l, i) =>
    '<div style="text-align:center;font-size:9px;color:' + (i + 1 <= cur ? '#fff' : '#444') + '">' + l.name + '</div>'
  ).join('');
  const started = fmtDate(since);
  return '<div class="card"><h3 style="margin:0 0 6px">Boost · ' + BOOST_LEVELS[cur].name + '</h3>' +
    '<div style="font-size:11px;color:#777;margin-bottom:8px">Desde ' + started + ' · ' + Math.floor(months) + ' meses (' + days + 'd)</div>' +
    '<div style="height:8px;background:#0c0c0c;border-radius:99px;overflow:hidden;border:1px solid #252525"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:#fff"></div></div>' +
    '<div style="font-size:11px;color:#999;margin-top:6px">' + (next ? leftDays + ' días para ' + next.name : 'Nivel máximo') + '</div>' +
    '<div style="display:flex;justify-content:space-between;margin-top:10px;gap:2px">' + dots + '</div></div>';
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
  if (p.premium_since) html += renderNitro(p.premium_since, p.nitro_type);
  else html += '<div class="card" style="color:#666;font-size:12.5px">Sin Nitro</div>';
  if (p.boost_since) html += renderBoost(p.boost_since);
  else html += '<div class="card" style="color:#666;font-size:12.5px">Sin Boost</div>';
  if (extra) extra.innerHTML = html;
}
window.loadRichProfile = loadRichProfile;
