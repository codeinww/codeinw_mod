let colPreviewTimer = null;

async function previewColUser(uid) {
  clearTimeout(colPreviewTimer);
  const av = document.getElementById("colAvatar");
  const name = document.getElementById("colUserName");
  if (!uid || !/^\d{15,}$/.test(uid)) {
    av.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#444" stroke-width="1.5"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
    name.textContent = "";
    return;
  }
  colPreviewTimer = setTimeout(async () => {
    try {
      const info = await pyApi("obtener_info_usuario", uid);
      if (info && info.found) {
        if (info.avatar_url) {
          av.innerHTML = '<img src="' + info.avatar_url + '" style="width:100%;height:100%;border-radius:50%;object-fit:cover">';
        }
        name.textContent = info.display_name || info.username || uid;
      } else {
        name.textContent = "No encontrado";
      }
    } catch (e) {
      name.textContent = "";
    }
  }, 400);
}

async function startColeira() {
  const uid = (document.getElementById("colUserId") || {}).value || "";
  const channel = (document.getElementById("colChannelId") || {}).value || "";
  const st = document.getElementById("colStatus");
  if (!uid || !/^\d+$/.test(uid)) {
    if (st) st.textContent = "ID de usuario inválido";
    return;
  }
  if (!channel || !/^\d+$/.test(channel)) {
    if (st) st.textContent = "ID de canal inválido";
    return;
  }
  if (st) st.textContent = "Activando…";
  const r = await runCmd("autopull_start", JSON.stringify({ targets: [uid], channel: channel }));
  if (st) st.textContent = r || "Activa";
}

async function stopColeira() {
  const st = document.getElementById("colStatus");
  const r = await runCmd("autopull_stop");
  if (st) st.textContent = r || "Parada";
}

window.previewColUser = previewColUser;
window.startColeira = startColeira;
window.stopColeira = stopColeira;
