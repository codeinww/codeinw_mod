(function () {
  var files = ["core-1.js", "core-2.js", "core-3.js", "core-4.js", "core-5.js", "core-6.js"];
  var i = 0;
  function next() {
    if (i >= files.length) return;
    var name = files[i++];
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "js/" + name, false);
    xhr.send(null);
    if (xhr.status && xhr.status !== 200) { console.error("core part", name, xhr.status); return; }
    (0, eval)(xhr.responseText + "\n//# sourceURL=" + name);
    next();
  }
  next();
})();
