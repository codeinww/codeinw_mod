async function loadColGuilds() {
  const box = document.getElementById("colGuildPick");
  if (!box) return;
  try {
    const list = await pyApi("list_guilds") || [];
    if (!list.length) { box.innerHTML = '<span style="color:#666;font-size:12px">Sin servidores</span>'; return; }
    box.innerHTML = "";
    for (const g of list) {
      const chip = document.createElement("div");
      chip.className = "guild-chip";
      chip.style.cssText = "display:flex;align-items:center;gap:6px;padding:6px 10px;background:#0c0c0c;border:1px solid #252525;border-radius:999px;cursor:pointer;font-size:12px";
      const icon = g.icon
        ? '<img src="' + g.icon + '" style="width:18px;height:18px;border-radius:50%;object-fit:cover">'
        : '<div style="width:18px;height:18px;border-radius:50%;background:#222;display:flex;align-items:center;justify-content:center;font-size:9px;color:#666">' + (g.name||"?").charAt(0) + '</div>';
      chip.innerHTML = icon + '<span>' + (g.name || g.id) + '</span>';
      chip.onclick = () => {
        document.querySelectorAll(".guild-chip").forEach(c => c.style.borderColor = "#252525");
        chip.style.borderColor = "#fff";
        document.getElementById("colGuild").value = g.id;
      };
      box.appendChild(chip);
    }
  } catch (e) {
    box.innerHTML = '<span style="color:#666;font-size:12px">Error</span>';
  }
}
async function startColeira() {
  const ids = ((document.getElementById("colIds") || {}).value || "").split(/[\s,]+/).filter(Boolean);
  const guild = (document.getElementById("colGuild") || {}).value || "";
  const st = document.getElementById("colStatus");
  if (st) st.textContent = "Activando…";
  const r = await runCmd("autopull_start", JSON.stringify({ targets: ids, guild: guild }));
  if (st) st.textContent = r || "Activa";
}
async function stopColeira() {
  const st = document.getElementById("colStatus");
  const r = await runCmd("autopull_stop");
  if (st) st.textContent = r || "Parada";
}
window.startColeira = startColeira;
window.stopColeira = stopColeira;
window.loadColGuilds = loadColGuilds;
setTimeout(loadColGuilds, 400);
