/* visualizer — ported from patcher, identical behavior */
(function () {
  const canvas = document.getElementById("musicCanvas") || document.getElementById("music-bg");
  if (!canvas) return;
  let ctx = null;
  let tctx = null;
  const trail = document.createElement("canvas");
  try { ctx = canvas.getContext("2d", { alpha: true, desynchronized: true }); } catch (_) {}
  if (!ctx) { try { ctx = canvas.getContext("2d"); } catch (_) {} }
  try { tctx = trail.getContext("2d", { alpha: true, desynchronized: true }); } catch (_) {}
  if (!tctx) { try { tctx = trail.getContext("2d"); } catch (_) {} }

  let active = false, levels = [0,0,0], stereo = 0, busy = false;
  let spotifyPlaying = false, statePollBusy = false, transitionId = 0, drawFrame = null;
  let phase = 0, last = 0, prevMode = null;

  function setStatus(message, error = false) {
    const el = document.getElementById("musicVizStatus");
    if (!el) return;
    el.textContent = message;
    el.style.color = error ? "#ff8585" : "#888";
  }

  function syncMusicUi() {
    const speed = document.getElementById("music-speed");
    const speedLabel = document.getElementById("music-speed-val");
    const react = document.getElementById("music-react");
    const reactLabel = document.getElementById("music-react-val");
    const color = document.getElementById("music-color");
    const colorLabel = document.getElementById("music-color-val");
    const enabled = document.getElementById("setMusicOn");
    const opacity = document.getElementById("music-opacity");
    const opacityLabel = document.getElementById("music-opacity-val");
    if (speed) speed.value = Math.round(cfg.speed * 100);
    if (speedLabel) speedLabel.textContent = Math.round(cfg.speed * 100) + "%";
    if (react) react.value = Math.round(cfg.react * 100);
    if (reactLabel) reactLabel.textContent = Math.round(cfg.react * 100) + "%";
    if (color) color.value = cfg.color;
    if (colorLabel) colorLabel.textContent = cfg.color.toUpperCase();
    if (enabled) enabled.checked = cfg.enabled;
    if (opacity) opacity.value = Math.round(cfg.opacity * 100);
    if (opacityLabel) opacityLabel.textContent = Math.round(cfg.opacity * 100) + "%";
    document.querySelectorAll("[data-music]").forEach((button) => {
      const selected = button.getAttribute("data-music") === cfg.mode;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    setStatus(!cfg.enabled ? "Visualizer desactivado" : spotifyPlaying ? "Spotify reproduciendo · esperando audio" : "Esperando reproducción de Spotify");
  }
  window.syncMusicUi = syncMusicUi;

  const cfg = {
    speed: Number(localStorage.getItem("codeinw_music_speed") || 100) / 100,
    react: Number(localStorage.getItem("codeinw_music_react") || 100) / 100,
    mode: localStorage.getItem("codeinw_music_mode") || "ink",
    color: localStorage.getItem("codeinw_music_color") || "#ffffff",
    opacity: Math.max(0, Math.min(.75, Number(localStorage.getItem("codeinw_music_opacity") ?? .22) || 0)),
    enabled: localStorage.getItem("codeinw_music_on") === "1"
  };
  window.__musicConfig = cfg;

  function hex(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(h || "");
    if (!m) return {r:255,g:255,b:255};
    const n = parseInt(m[1], 16);
    return {r:(n>>16)&255, g:(n>>8)&255, b:n&255};
  }

  const scrib = { angle: -0.62, loop: 0, seed: 1.7 };

  function resize() {
    if (!ctx || !tctx) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    canvas.width = w; canvas.height = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    trail.width = w; trail.height = h;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener("resize", resize);
  resize();

  function drawScribbles(w, h, dt, bass, mid, high, rgb) {
    const cx = w * 0.52, cy = h * 0.46;
    const base = Math.min(w, h) * 0.24;
    tctx.save();
    tctx.globalCompositeOperation = "destination-out";
    tctx.fillStyle = `rgba(0,0,0,${(0.11 + dt * 1.45).toFixed(3)})`;
    tctx.fillRect(0, 0, w, h);
    tctx.restore();
    const target = -0.62 + stereo * 0.24 + Math.sin(phase * 0.45) * 0.14;
    scrib.angle += (target - scrib.angle) * 0.12;
    const cos = Math.cos(scrib.angle), sin = Math.sin(scrib.angle);
    const tLoop = Math.max(0, Math.min(1, mid * 0.75 - high * 0.35 + 0.25));
    scrib.loop += (tLoop - scrib.loop) * 0.14;
    const energy = bass * 0.65 + mid * 0.55 + high * 0.45;
    const segs = 96;
    const sx = base * (0.95 + bass * 0.68);
    const sy = base * (0.28 + mid * 0.42 + scrib.loop * 0.38);
    tctx.save();
    tctx.lineCap = "round"; tctx.lineJoin = "round";
    tctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const t = phase * 3.2 + u * Math.PI * (2.6 + scrib.loop * 2.2);
      const scrawl = Math.sin(t * 3.7 + scrib.seed) * (0.45 - scrib.loop * 0.22) +
        Math.cos(t * 9.3 - phase * 2.1) * (0.24 + high * 0.25) +
        Math.sin(t * 17.1 + phase * 4.5) * (0.09 + high * 0.16);
      const lx = (Math.cos(t * (1.2 + scrib.loop)) * (0.55 + scrib.loop * 0.35) * 0.72 + scrawl) * sx;
      const ly = (Math.sin(t * (2.1 - scrib.loop * 0.4)) * (0.48 + scrib.loop * 0.42) * 0.78 - scrawl * 0.62) * sy;
      const px = cx + lx * cos - ly * sin;
      const py = cy + lx * sin + ly * cos;
      if (i === 0) tctx.moveTo(px, py); else tctx.lineTo(px, py);
    }
    tctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.52 + Math.min(0.42, energy * 0.32)).toFixed(3)})`;
    tctx.lineWidth = 1.25 + high * 0.9;
    tctx.shadowColor = `rgba(${rgb.r},${rgb.g},${rgb.b},0.65)`;
    tctx.shadowBlur = 7 + bass * 8;
    tctx.stroke();
    tctx.shadowBlur = 0;
    tctx.strokeStyle = `rgba(${Math.min(255,rgb.r*0.35+255*0.65)},${Math.min(255,rgb.g*0.35+255*0.65)},${Math.min(255,rgb.b*0.35+255*0.65)},${(0.35 + Math.min(0.45, high * 0.38)).toFixed(3)})`;
    tctx.lineWidth = 0.75;
    tctx.stroke();
    tctx.restore();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(trail, 0, 0, w, h);
  }

  function draw(now) {
    drawFrame = null;
    if (!active || !cfg.enabled) return;

    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const w = innerWidth, h = innerHeight;
    const [bass, mid, high] = levels.map(v => Math.min(2, Math.max(0, v * cfg.react)));
    const rgb = hex(cfg.color);
    phase += dt * cfg.speed * (0.55 + bass * 2.8 * cfg.react);
    if (prevMode !== cfg.mode) {
      ctx.clearRect(0, 0, w, h);
      tctx.clearRect(0, 0, w, h);
      prevMode = cfg.mode;
    }
    // Apply opacity to the rendered canvas, not the UI or its controls.
    ctx.globalAlpha = cfg.opacity;
    if (cfg.mode === "scribbles") {
      drawScribbles(w, h, dt, bass, mid, high, rgb);
    } else if (cfg.mode === "loops" || cfg.mode === "chaos") {
      ctx.clearRect(0, 0, w, h);
      const chaotic = cfg.mode === "chaos";
      for (let k = 0; k < 12; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 260; i++) {
          const t = i / 260 * Math.PI * 2;
          const x = w / 2 + Math.cos(t * (chaotic ? 3 : 1) + k * .27 + phase * .12) * w * (.27 + k * .018) + Math.sin(t * 7 + phase + k) * (15 + high * 30);
          const y = h / 2 + Math.sin(t * (chaotic ? 4 : 2) + k * .31 + phase * .18) * h * (.24 + k * .015) + Math.cos(t * 11 - phase + k) * (12 + bass * 35);
          if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 1.5 + mid;
        ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.72)`;
        ctx.stroke();
      }
    } else {
      ctx.clearRect(0, 0, w, h);
      for (let k = 0; k < 9; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 360; i++) {
          const u = i / 360, x = w * u;
          const y = h * (0.12 + k * 0.095) + Math.sin(u * (cfg.mode === "waves" ? 7 : 13) + phase * .65 + k * 1.8) * (22 + bass * 52) + Math.sin(u * 35 - phase * 1.3 + k * 2.1) * (12 + mid * 28) + Math.sin(u * 76 + phase * 1.9 + k) * (5 + high * 13);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.23 + bass * 0.20).toFixed(3)})`;
        ctx.lineWidth = 3.5 + bass * 3;
        ctx.shadowColor = `rgba(${rgb.r},${rgb.g},${rgb.b},0.55)`;
        ctx.shadowBlur = 12 + bass * 12;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.5 + high * 1.2;
        ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.65 + mid * 0.30).toFixed(3)})`;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    drawFrame = requestAnimationFrame(draw);
  }

  function startDrawLoop() {
    if (drawFrame === null && active && cfg.enabled) {
      drawFrame = requestAnimationFrame(draw);
    }
  }

  function stopDrawLoop() {
    if (drawFrame !== null) cancelAnimationFrame(drawFrame);
    drawFrame = null;
    if (ctx) {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
    }
    if (tctx) tctx.clearRect(0, 0, innerWidth, innerHeight);
  }

  if (!ctx || !tctx) {
    console.error("[visualizer] Canvas 2D context unavailable.");
    setTimeout(() => setStatus("No se pudo inicializar el canvas del visualizer", true), 0);
    return;
  }

  async function setActive(requested) {
    const on = !!requested && cfg.enabled && spotifyPlaying;
    if (on === active) return;
    active = on;
    const id = ++transitionId;
    document.body.classList.toggle("music-active", on);
    if (on) startDrawLoop();
    else stopDrawLoop();
    try {
      const api = window.pywebview && window.pywebview.api;
      if (api) {
        const result = on ? await api.visualizer_start() : await api.visualizer_stop();
        if (id === transitionId && on && result === false) setStatus("No se pudo iniciar la captura de audio", true);
      }
      if (!on) {
        levels = [0,0,0];
        if (cfg.enabled) setStatus(spotifyPlaying ? "Spotify reproduciendo" : "Esperando reproducción de Spotify");
      }
    } catch (error) {
      if (id === transitionId) setStatus("Error de visualizer: " + (error?.message || error), true);
    }
  }
  window.setMusicVisualizer = setActive;

  window.setMusicMode = function(m) {
    cfg.mode = m || "ink";
    localStorage.setItem("codeinw_music_mode", cfg.mode);
    syncMusicUi();
  };
  window.setMusicColor = function(c) {
    cfg.color = c || "#ffffff";
    localStorage.setItem("codeinw_music_color", cfg.color);
    syncMusicUi();
  };
  window.setMusicSpeed = function(v) {
    cfg.speed = Math.max(0, Number(v) || 0) / 100;
    localStorage.setItem("codeinw_music_speed", String(Math.round(cfg.speed * 100)));
    syncMusicUi();
  };
  window.setMusicReact = function(v) {
    cfg.react = Math.max(0, Number(v) || 0) / 100;
    localStorage.setItem("codeinw_music_react", String(Math.round(cfg.react * 100)));
    syncMusicUi();
  };
  window.setMusicOpacity = function(v) {
    const parsed = Number(v);
    cfg.opacity = Math.max(0, Math.min(.75, Number.isFinite(parsed) ? parsed / 100 : .22));
    localStorage.setItem("codeinw_music_opacity", String(Math.round(cfg.opacity * 100)));
    syncMusicUi();
  };
  window.toggleMusicViz = function(on) {
    cfg.enabled = !!on;
    localStorage.setItem("codeinw_music_on", on ? "1" : "0");
    setActive(spotifyPlaying && cfg.enabled);
    syncMusicUi();
  };

  setInterval(async () => {
    if (!active || busy) return;
    busy = true;
    try {
      const api = window.pywebview && window.pywebview.api;
      if (api && api.visualizer_state) {
        const st = await api.visualizer_state();
        if (st && Array.isArray(st.levels)) levels = st.levels;
        if (st && st.stereo != null) stereo = Number(st.stereo) || 0;
        if (st && st.error) setStatus("Captura de audio: " + st.error, true);
        else if (active) setStatus("Visualizer activo · audio de salida");
      }
    } catch (_) {}
    busy = false;
  }, 65);

  // The backend exposes listening/track/title; it does not expose a found flag.
  function applySpotifyState(s) {
    const source = String((s && s.source) || "").toLowerCase();
    const isSpotifySource = source.includes("spotify");
    const hasTrack = !!(s && (s.track || s.title || s.track_id || s.trackId || isSpotifySource));
    spotifyPlaying = !!(s && s.playing === true && hasTrack);
    setActive(spotifyPlaying && cfg.enabled);
    if (!active && cfg.enabled) setStatus(spotifyPlaying ? "Spotify reproduciendo · iniciando captura" : "Esperando reproducción de Spotify");
  }

  const previousSpotifyUi = window.actualizar_spotify_ui;
  window.actualizar_spotify_ui = function (s) {
    try {
      if (typeof previousSpotifyUi === "function") previousSpotifyUi(s);
    } catch (error) {
      console.warn("[visualizer] Spotify UI refresh failed:", error);
    }
    applySpotifyState(s);
  };

  async function pollSpotifyState() {
    if (statePollBusy) return;
    statePollBusy = true;
    try {
      const api = window.pywebview && window.pywebview.api;
      if (api && api.spotify_state) {
        const state = await api.spotify_state();
        // Keep the player UI alive even if the first Python event was sent
        // before the WebView finished loading. actualizar_spotify_ui is wrapped
        // below so it also updates the visualizer's playback state.
        if (state && typeof window.actualizar_spotify_ui === "function") {
          window.actualizar_spotify_ui(state);
        } else {
          applySpotifyState(state);
        }
      }
    } catch (error) {
      setStatus("No se pudo leer el estado de Spotify", true);
      console.warn("[visualizer] Spotify state poll failed:", error);
    } finally {
      statePollBusy = false;
    }
  }
  const settingsHost = document.getElementById("tab-settings");
  if (settingsHost && typeof MutationObserver === "function") {
    const settingsObserver = new MutationObserver(() => {
      if (settingsHost.querySelector("#setMusicOn")) syncMusicUi();
    });
    settingsObserver.observe(settingsHost, { childList: true, subtree: true });
  }
  setTimeout(() => { syncMusicUi(); pollSpotifyState(); }, 350);
  setInterval(pollSpotifyState, 1000);
})();
