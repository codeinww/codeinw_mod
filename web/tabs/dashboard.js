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
