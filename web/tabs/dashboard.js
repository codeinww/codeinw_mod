// dashboard.js — tab helpers (patcher moved to sidebar tab)

// Quick account age from snowflake
function showAccountAge(uid) {
  if (!uid) return;
  try {
    var ts = Number((BigInt(uid) >> 22n) + 1420070400000n);
    var d = new Date(ts);
    var days = Math.floor((Date.now() - ts) / 86400000);
    var el = document.getElementById("heroNitroMeta");
    if (el && el.textContent.indexOf("Creada") === -1) {
      el.textContent += " · Creada " + d.toLocaleDateString() + " (" + days + "d)";
    }
  } catch (e) {}
}
window.showAccountAge = showAccountAge;

async function loadDashNitro() {
  const card = document.getElementById("dashNitroCard");
  const info = document.getElementById("dashNitroInfo");
  const fill = document.getElementById("dashNitroFill");
  if (!card) return;
  try {
    const me = await pyApi("get_me") || {};
    if (!me.id) return;
    const p = await pyApi("rich_profile", me.id) || {};
    if (!p.ok || !p.premium_since) { card.style.display = "none"; return; }
    const days = Math.floor((Date.now() - new Date(p.premium_since).getTime()) / 86400000);
    const levels = [0,30,90,180,365,730,1095,1825,2190];
    const names = ["Normal","Bronce","Plata","Oro","Platino","Diamante","Esmeralda","Rubí","Ópalo"];
    let cur = 0;
    for (let i = 0; i < levels.length; i++) if (days >= levels[i]) cur = i;
    const badge = document.getElementById("dashNitroBadge");
    const files = ["normal","bronze","silver","gold","platinum","diamond","emerald","ruby","opal"];
    if (badge) {
      badge.style.display = "block";
      badge.onerror = () => { badge.style.display = "none"; };
      badge.src = "assets/nitro_" + files[cur] + ".png";
    }
    const next = cur + 1 < levels.length ? levels[cur + 1] : null;
    const pct = next ? Math.min(100, ((days - levels[cur]) / (next - levels[cur])) * 100) : 100;
    const left = next ? next - days : 0;
    card.style.display = "block";
    info.textContent = names[cur] + " · " + days + " días" + (next ? " · " + left + " para " + names[cur+1] : " · máximo");
    if (fill) fill.style.width = pct.toFixed(1) + "%";
  } catch (e) {}
}
window.loadDashNitro = loadDashNitro;
setTimeout(loadDashNitro, 1200);
