(function () {
  var files = ["core-1.js", "core-2.js", "core-3.js", "core-4.js", "core-5.js", "core-6.js"];
  var src = "";
  for (var i = 0; i < files.length; i++) {
    var name = files[i];
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "js/" + name, false);
    xhr.send(null);
    var ok = xhr.status === 200 || xhr.status === 0;
    if (!ok || !xhr.responseText) {
      console.error("core part failed", name, xhr.status);
      return;
    }
    src += xhr.responseText + "\n";
  }
  try {
    (0, eval)(src + "\n//# sourceURL=core.js");
  } catch (e) {
    console.error("core eval failed", e);
  }
})();

window.actualizar_estado_ui = function(data) {
  if (!data) return;
  var name = (data.display_name || data.username || "").replace(/#0$/, "");
  var el = document.getElementById("dockName");
  if (el) el.textContent = name || "Cuenta";
  var sub = document.getElementById("dockSub");
  if (sub) sub.textContent = data.status || "ONLINE";
  var av = document.getElementById("dockAvatar");
  if (av && data.avatar_url) {
    av.src = data.avatar_url;
    av.style.display = "block";
  }
};
