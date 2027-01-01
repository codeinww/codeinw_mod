    } catch (e) { console.error('savePrefs', e); showToast('Configuración', 'No se pudieron guardar los ajustes en este navegador.', 'warn'); }
  }
  let __diskPrefTimer = null;
  function scheduleDiskPrefs(payload) {
    clearTimeout(__diskPrefTimer);
    __diskPrefTimer = setTimeout(() => {
      try { pyApi('save_preferences', payload); } catch (_) {}
    }, 180);
  }
  function applyDiskPrefs(p) {
    if (!p || typeof p !== 'object') return;
    try { localStorage.setItem('codeinw_prefs', JSON.stringify({ ...(JSON.parse(localStorage.getItem('codeinw_prefs') || '{}')), ...p })); } catch (_) {}
    loadPrefs();
  }
  function syncParticleSettingsControl() {
    const enabled = window.__particlesEnabled === true;
    const set = (id, value) => { const el = document.getElementById(id); if (el && value !== undefined) el.value = String(value); };
    const label = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
    const toggle = document.getElementById('setParticles');
    if (toggle) toggle.checked = enabled;
    set('setRainDensity', window.__particleDensity || 1);
    set('setPtSpeed', window.__ptSpeed || .65);
    set('setPtGlow', window.__ptGlow || .65);
    const densityLabel = document.getElementById('setRainDensityVal');
    if (densityLabel) densityLabel.textContent = Number(window.__particleDensity || 1).toFixed(1) + 'x';
    const speedLabel = document.getElementById('setPtSpeedVal');
    if (speedLabel) speedLabel.textContent = Number(window.__ptSpeed || .65).toFixed(2) + 'x';
    const glowLabel = document.getElementById('setPtGlowVal');
    if (glowLabel) glowLabel.textContent = Math.round(Number(window.__ptGlow || .65) * 100) + '%';
    const low = document.getElementById('setLowParticles');
    if (low) low.checked = !!window.__lowParticles;
    const style = window.__particleStyle || 'rain';
    document.querySelectorAll('[data-particle-style]').forEach((button) => {
      const active = button.getAttribute('data-particle-style') === style;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const status = document.getElementById('particleStatus');
    if (status) status.textContent = !enabled ? 'Desactivadas · en pausa'
      : !window.__particleEngineReady ? 'Canvas no disponible en este entorno'
      : document.hidden ? 'Pausadas en segundo plano'
      : !window.__particleLoopRunning ? 'Preparando el canvas…'
      : 'Activas · frecuencia limitada para ahorrar recursos';
  }
  window.__syncParticleSettingsControl = syncParticleSettingsControl;

  function loadPrefs() {
    loadingPrefs = true;
    try {
      const p = JSON.parse(localStorage.getItem('codeinw_prefs') || localStorage.getItem('codeine_prefs') || '{}');
      const savedCardTransparency = p.cardTransparency
        ?? localStorage.getItem('codeinw_card_transparency_real')
        ?? localStorage.getItem('codeinw_card_alpha')
        ?? 52;
      if (typeof window.setCardTransparency === 'function') {
        window.setCardTransparency(savedCardTransparency, false);
      }
      const validThemes = ['oled', 'obsidian', 'matte', 'graphite', 'rose', 'red', 'blue', 'purple', 'green', 'amber', 'liquid-glass', 'neon-cyber', 'titanium', 'crimson'];
      let explicitTheme = '';
      try { explicitTheme = localStorage.getItem('codeinw_theme') || ''; } catch (_) {}
      if (validThemes.includes(explicitTheme)) {
        p.theme = explicitTheme;
        try { localStorage.setItem('codeinw_prefs', JSON.stringify(p)); } catch (_) {}
      }
      if (p.theme && validThemes.includes(p.theme)) {
        if (typeof window.applyThemePalette === 'function') window.applyThemePalette(p.theme);
        else document.documentElement.setAttribute('data-theme', p.theme);
        const el = document.getElementById('setTheme');
        if (el) el.value = p.theme;
      }
      if (p.cardStyle) { document.documentElement.setAttribute('data-card-style', p.cardStyle); const el = document.getElementById('setCardStyle'); if (el) el.value = p.cardStyle; }
      if (p.sidebarMode) { document.documentElement.setAttribute('data-sidebar-mode', p.sidebarMode); const el = document.getElementById('setSidebarIconsOnly'); if (el) el.checked = p.sidebarMode === 'icons'; }
      if (p.font) { document.documentElement.setAttribute('data-font', p.font); const el = document.getElementById('setFont'); if (el) el.value = p.font; }
      if (p.icons) { document.documentElement.setAttribute('data-icons', p.icons); const el = document.getElementById('setIconsSvg'); if (el) el.checked = p.icons === 'svg'; }
      if (p.density) { applyDensity(p.density); const el = document.getElementById('setDensity'); if (el) el.value = p.density; }
      if (p.shadows) { applyShadows(p.shadows); const el = document.getElementById('setShadows'); if (el) el.value = p.shadows; }
      if (p.logPos) { applyLogPos(p.logPos); const el = document.getElementById('setLogPos'); if (el) el.value = p.logPos; }
      if (p.bgColor) { const el = document.getElementById('setBgColor'); if (el) el.value = p.bgColor; applyBgColor(p.bgColor); }
      // Named themes own their accent color. Keep legacy custom accents only
      // when no recognized theme has been selected.
      if (p.accent && !validThemes.includes(p.theme)) { const el = document.getElementById('setAccent'); if (el) el.value = p.accent; applyAccent(p.accent); }
      if (typeof p.glow !== 'undefined') { const el = document.getElementById('setGlow'); if (el) el.value = p.glow; applyGlow(p.glow); }
      if (p.radius) { const el = document.getElementById('setRadius'); if (el) el.value = p.radius; applyRadius(p.radius); }
      if (p.sidebarW) { const el = document.getElementById('setSidebarW'); if (el) el.value = p.sidebarW; applySidebarW(p.sidebarW); }
      if (p.logH) { const el = document.getElementById('setLogH'); if (el) el.value = p.logH; applyLogH(p.logH); }
      if (p.avatarSize) { const el = document.getElementById('setAvatarSize'); if (el) el.value = p.avatarSize; applyAvatarSize(p.avatarSize); }
      if (p.wallpaper) { const el = document.getElementById('setWallpaper'); if (el) el.value = p.wallpaper; applyWallpaper(p.wallpaper); }
      if (typeof p.wallpaperBlur !== 'undefined') { const el = document.getElementById('setWallpaperBlur'); if (el) el.value = p.wallpaperBlur; applyWallpaperBlur(p.wallpaperBlur); }
      if (typeof p.wallpaperOpacity !== 'undefined') { const el = document.getElementById('setWallpaperOpacity'); if (el) el.value = p.wallpaperOpacity; applyWallpaperOpacity(p.wallpaperOpacity); }
      if (p.particleStyle || (p.bgMode && p.bgMode !== 'off')) {
        const style = String(p.particleStyle || p.bgMode).toLowerCase();
        window.__particleStyle = PARTICLE_STYLE_OPTIONS.includes(style) ? style : 'rain';
        try { localStorage.setItem('codeinw_pt_mode', window.__particleStyle); } catch (_) {}
      }
      if (p.bgMode) {
        bgMode = p.bgMode === 'off' ? 'off' : (PARTICLE_STYLE_OPTIONS.includes(p.bgMode) ? p.bgMode : window.__particleStyle);
        const modeControl = document.getElementById('setBgMode');
        if (modeControl) modeControl.value = bgMode;
      }
      if (typeof p.particlesOn === 'boolean') {
        window.__particlesEnabled = p.particlesOn;
        if (!p.particlesOn) bgMode = 'off';
        else if (bgMode === 'off') bgMode = window.__particleStyle || 'rain';
      } else {
        window.__particlesEnabled = bgMode !== 'off';
      }
      if (p.ptSpeed) { window.__ptSpeed = Math.max(.25, Math.min(1.5, Number(p.ptSpeed) || .65)); const el = document.getElementById('setPtSpeed'); if (el) el.value = window.__ptSpeed; const lab = document.getElementById('setPtSpeedVal'); if (lab) lab.textContent = window.__ptSpeed.toFixed(2) + 'x'; }
      if (p.ptGlow) { window.__ptGlow = Math.max(.25, Math.min(1.2, Number(p.ptGlow) || .65)); const el = document.getElementById('setPtGlow'); if (el) el.value = window.__ptGlow; const lab = document.getElementById('setPtGlowVal'); if (lab) lab.textContent = Math.round(window.__ptGlow * 100) + '%'; }
      if (typeof p.sounds === 'boolean') { const el = document.getElementById('setSounds'); if (el) el.checked = p.sounds; }
      if (typeof p.toasts === 'boolean') { const el = document.getElementById('setToasts'); if (el) el.checked = p.toasts; }
      if (typeof p.focusGlow === 'boolean') { const el = document.getElementById('setFocusGlow'); if (el) el.checked = p.focusGlow; toggleFocusGlow(p.focusGlow); }
      if (typeof p.tabAnim === 'boolean') { const el = document.getElementById('setTabAnim'); if (el) el.checked = p.tabAnim; toggleTabAnim(p.tabAnim); }
      if (typeof p.microAnim === 'boolean') { const el = document.getElementById('setMicroAnim'); if (el) el.checked = p.microAnim; toggleMicroAnim(p.microAnim); }
      if (typeof p.lowParticles === 'boolean') { const el = document.getElementById('setLowParticles'); if (el) el.checked = p.lowParticles; window.__lowParticles = p.lowParticles; }
      if (p.particleDensity) { window.applyParticleDensity && window.applyParticleDensity(p.particleDensity); }
      if (p.layoutMode && window.applyLayoutMode) window.applyLayoutMode(p.layoutMode);
      if (p.glowStrength && window.applyGlowStrength) window.applyGlowStrength(p.glowStrength);
      if (p.streamer) { document.body.classList.add('streamer-mode'); document.getElementById('streamerBtn')?.classList.add('active'); }
      // tokens always hidden
      toggleHideToken(true);
    } catch (e) { console.error('loadPrefs', e); } finally { loadingPrefs = false; }
    if (typeof window.__restartParticles === 'function') window.__restartParticles(bgMode);
    else if (typeof window.__syncParticleLoop === 'function') window.__syncParticleLoop();
    syncParticleSettingsControl();
  }

  (function initLogResizer() {
    const resizer = document.getElementById('logResizer');
    if (!resizer) return;
    let dragging = false;
    const root = document.documentElement;
    resizer.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      dragging = true;
      document.body.classList.add('log-resizing');
      event.preventDefault();
    });
    window.addEventListener('mousemove', (event) => {
      if (!dragging) return;
      const isFloatingCard = root.getAttribute('data-layout') === 'upbar';
      const bottomGap = isFloatingCard ? 17 : 0;
      const next = Math.max(96, Math.min(window.innerHeight - 190, window.innerHeight - event.clientY - bottomGap));
      root.style.setProperty('--log-h', Math.round(next) + 'px');
    });
    const stop = () => {
      if (!dragging) return;
      dragging = false;
      document.body.classList.remove('log-resizing');
      if (typeof savePrefs === 'function') savePrefs();
    };
    window.addEventListener('mouseup', stop);
    window.addEventListener('blur', stop);
  })();

  const tip = document.getElementById('floatingTip');
  document.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-tip]'); if (!el) return; tip.textContent = el.getAttribute('data-tip'); tip.classList.add('show'); });
  document.addEventListener('mousemove', (e) => { if (!tip.classList.contains('show')) return; tip.style.left = (e.clientX + 12) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; });
  document.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip]')) tip.classList.remove('show'); });

  const CMD_ITEMS = [
    { label: 'Ir a Dashboard', fn: () => switchTab('dashboard'), tag: 'Tab' },
    { label: 'Ir a Patcher', fn: () => switchTab('patcher'), tag: 'Tab' },
    { label: 'Ir a Presence & AFK', fn: () => switchTab('presence'), tag: 'Tab' },
    { label: 'Ir a Voice / Robar VC', fn: () => switchTab('voice'), tag: 'Tab' },
    { label: 'Ir a Caga Palos', fn: () => switchTab('cagapalos'), tag: 'Tab' },
    { label: 'Ir a HardBan', fn: () => switchTab('hardban'), tag: 'Tab' },
    { label: 'Ir a DMs & Backups', fn: () => switchTab('dms'), tag: 'Tab' },
    { label: 'Ir a Servidores & Execute', fn: () => switchTab('servers'), tag: 'Tab' },
    { label: 'Ir a Inspector & Checker', fn: () => switchTab('inspector'), tag: 'Tab' },
    { label: 'Ir a Stalker & Ghost', fn: () => switchTab('stalker'), tag: 'Tab' },
    { label: 'Ir a Analytics', fn: () => switchTab('analytics'), tag: 'Tab' },
    { label: 'Ir a Tasks Activas', fn: () => switchTab('tasks'), tag: 'Tab' },
    { label: 'Ir a Configuraciones', fn: () => switchTab('settings'), tag: 'Tab' },
    { label: 'Toggle Modo Streamer', fn: () => toggleStreamerMode(), tag: 'Acción' },
    { label: 'Toggle Spotify Controles', fn: () => toggleSpotifyPopover(), tag: 'Acción' },
    { label: 'Abrir carpeta ./backups', fn: () => openBackupsFolder(), tag: 'Acción' },
    { label: 'Activar Ghost Logger', fn: () => runCmd('ghost_toggle', '1'), tag: 'Acción' },
    { label: 'Stop All Tasks', fn: () => stopAllTasks(), tag: 'Acción' },
  ];
  function openCmdPalette() { document.getElementById('cmdModal').classList.add('show'); const inp = document.getElementById('cmdInput'); inp.value = ''; renderCmdList(''); inp.focus(); }
  function closeCmdPalette() { document.getElementById('cmdModal').classList.remove('show'); }
  function renderCmdList(q) { const list = document.getElementById('cmdList'); list.innerHTML = ''; CMD_ITEMS.filter(i => i.label.toLowerCase().includes((q || '').toLowerCase())).forEach(item => { const div = document.createElement('div'); div.className = 'cmd-item'; div.innerHTML = `<span>${item.label}</span><span class="btn sm">${item.tag}</span>`; div.onclick = () => { closeCmdPalette(); item.fn(); }; list.appendChild(div); }); }
  document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); } if (e.key === 'Escape') closeCmdPalette(); });

    
  window.__mouseX = -9999;
  window.__mouseY = -9999;
  window.__particleDensity = Math.max(.4, Math.min(1.4, Number(localStorage.getItem('codeinw_rain_density') || '1') || 1));
  window.__ptSpeed = Math.max(.25, Math.min(1.5, Number(localStorage.getItem('codeinw_pt_speed') || '.65') || .65));
  window.__ptGlow = Math.max(.25, Math.min(1.2, Number(localStorage.getItem('codeinw_pt_glow') || '.65') || .65));
  const PARTICLE_STYLE_OPTIONS = ['rain', 'snow', 'drift', 'constellation', 'embers'];
  let savedParticleStyle = 'rain';
  try { savedParticleStyle = localStorage.getItem('codeinw_pt_mode') || 'rain'; } catch (_) {}
  window.__particleStyle = PARTICLE_STYLE_OPTIONS.includes(savedParticleStyle) ? savedParticleStyle : 'rain';
  try {
    const explicitEnabled = localStorage.getItem('codeinw_pt_enabled');
    window.__particlesEnabled = explicitEnabled !== null
      ? explicitEnabled === 'true'
      : localStorage.getItem('codeinw_particles_on') === '1';
  } catch (_) { window.__particlesEnabled = false; }
  bgMode = window.__particlesEnabled ? window.__particleStyle : 'off';
  // Update only the card currently under the pointer. Other cards use the
  // CSS fallback position and do not receive redundant per-frame DOM writes.
  const reactiveCardSelector = '.card, .hero-card, .patcher-row, .cp-user-card, .hb-row';
  let activeReactiveCard = null;
  let pointerFrameId = null;
  let lastPointerRender = 0;
  let pendingPointerX = -9999;
  let pendingPointerY = -9999;

  function clearReactiveCard() {
    if (!activeReactiveCard) return;
    activeReactiveCard.style.removeProperty('--mx');
    activeReactiveCard.style.removeProperty('--my');
    activeReactiveCard = null;
  }

  function flushPointerLighting() {
    pointerFrameId = null;
    const now = performance.now();
    if (now - lastPointerRender < 32) {
      pointerFrameId = requestAnimationFrame(flushPointerLighting);
      return;
    }
    lastPointerRender = now;
    window.__mouseX = pendingPointerX;
    window.__mouseY = pendingPointerY;

    if (pendingPointerX < 0 || pendingPointerY < 0) {
      clearReactiveCard();
      return;
    }

    const hit = document.elementFromPoint(pendingPointerX, pendingPointerY);
    const card = hit && hit.closest ? hit.closest(reactiveCardSelector) : null;
    if (card !== activeReactiveCard) {
      clearReactiveCard();
      activeReactiveCard = card;
    }
    if (!activeReactiveCard) return;

    const rect = activeReactiveCard.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      clearReactiveCard();
      return;
    }
    activeReactiveCard.style.setProperty('--mx', ((pendingPointerX - rect.left) / rect.width) * 100 + '%');
    activeReactiveCard.style.setProperty('--my', ((pendingPointerY - rect.top) / rect.height) * 100 + '%');
  }

  function queuePointerLighting(x, y) {
    pendingPointerX = x;
    pendingPointerY = y;
    if (pointerFrameId === null) pointerFrameId = requestAnimationFrame(flushPointerLighting);
  }

  window.addEventListener('mousemove', (e) => queuePointerLighting(e.clientX, e.clientY), { passive: true });
  window.addEventListener('mouseleave', () => queuePointerLighting(-9999, -9999), { passive: true });
  window.addEventListener('blur', () => queuePointerLighting(-9999, -9999));
  window.addEventListener('scroll', () => {
    if (pendingPointerX >= 0 && pendingPointerY >= 0) queuePointerLighting(pendingPointerX, pendingPointerY);
  }, { passive: true, capture: true });
  window.addEventListener('resize', () => {
    if (pendingPointerX >= 0 && pendingPointerY >= 0) queuePointerLighting(pendingPointerX, pendingPointerY);
  }, { passive: true });

  const canvas = document.getElementById('bgCanvas');
  let ctx = null;
  if (canvas && typeof canvas.getContext === 'function') {
    try { ctx = canvas.getContext('2d', { alpha: true, desynchronized: true }); } catch (_) {}
    if (!ctx) { try { ctx = canvas.getContext('2d'); } catch (_) {} }
  }
  window.__particleEngineReady = !!ctx && !!canvas;
  window.__particleLoopRunning = false;
  window.__particleDrawFrames = 0;
  const particles = [];
  const constellationGrid = new Map();
  const constellationBuckets = [];
  const particleStyles = ['rain', 'snow', 'drift', 'constellation', 'embers'];
  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let particleLoopId = null, resizeFrame = 0, lastParticleFrame = 0, frameInterval = 1000 / 30;

  function validParticleStyle(value) {
    const style = String(value || 'rain').toLowerCase();
    return particleStyles.includes(style) ? style : 'rain';
  }

  function seedParticles() {
    if (!canvas) return;
    particles.length = 0;
    const cores = Number(navigator.hardwareConcurrency || 8);
    const lowPower = cores <= 4 || Number(navigator.deviceMemory || 8) <= 4 || window.__lowParticles === true;
    const areaFactor = Math.max(.68, Math.min(1.12, Math.sqrt((canvas.width * canvas.height) / (1920 * 1080))));
    const density = Math.max(.4, Math.min(1.4, Number(window.__particleDensity) || 1));
    const style = validParticleStyle(window.__particleStyle || (bgMode !== 'off' ? bgMode : 'rain'));
    const base = style === 'constellation' ? 54 : style === 'rain' ? 62 : 68;
    const count = Math.max(18, Math.min(lowPower ? 68 : 96, Math.round(base * density * areaFactor * (lowPower ? .72 : 1))));
    window.__particleCount = count;
    for (let index = 0; index < count; index++) {
      const depth = Math.random() * .72 + .28;
      particles.push({
        x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        vx: (Math.random() - .5) * (.18 + depth * .16),
        vy: (Math.random() - .5) * (.18 + depth * .16),
        radius: .65 + depth * 1.15,
        alpha: .26 + depth * .42,
        depth, phase: Math.random() * Math.PI * 2
      });
    }
  }

  window.applyParticleDensity = function(value) {
    const parsed = Number(value);
    window.__particleDensity = Math.max(.4, Math.min(1.4, Number.isFinite(parsed) ? parsed : 1));
    try { localStorage.setItem('codeinw_rain_density', String(window.__particleDensity)); } catch (_) {}
    seedParticles();
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
    if (typeof savePrefs === 'function') savePrefs();
  };

  function resizeCanvas() {
    if (!canvas || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      const width = Math.max(1, Math.round(window.innerWidth));
      const height = Math.max(1, Math.round(window.innerHeight));
      const changed = canvas.width !== width || canvas.height !== height;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (changed) seedParticles();
      if (particlesCanRun()) window.__syncParticleLoop();
    });
  }
  if (canvas) {
    canvas.width = Math.max(1, Math.round(window.innerWidth));
    canvas.height = Math.max(1, Math.round(window.innerHeight));
  }
  seedParticles();
  window.addEventListener('resize', resizeCanvas, { passive: true });

  function particlesCanRun() {
    // The in-app switch is an explicit opt-in. Respect reduced motion for
    // automatic effects, but do not silently cancel an effect the user enabled.
    return !!ctx && !!canvas && !document.hidden &&
      window.__particlesEnabled === true && bgMode !== 'off';
  }

  function startParticleLoop() {
    if (particleLoopId !== null || !particlesCanRun()) return;
    const lowPower = Number(navigator.hardwareConcurrency || 8) <= 4 ||
      Number(navigator.deviceMemory || 8) <= 4 || window.__lowParticles === true;
    frameInterval = 1000 / (lowPower ? 24 : 30);
    particleLoopId = requestAnimationFrame(drawBg);
    window.__particleLoopRunning = true;
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
  }

  function stopParticleLoop() {
    if (particleLoopId !== null) cancelAnimationFrame(particleLoopId);
    particleLoopId = null;
    window.__particleLoopRunning = false;
    lastParticleFrame = 0;
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
  }

  window.__syncParticleLoop = function() {
    if (particlesCanRun()) startParticleLoop();
    else stopParticleLoop();
  };

  window.__restartParticles = function(mode) {
    if (mode === 'off') bgMode = 'off';
    else if (mode) {
      bgMode = validParticleStyle(mode);
      window.__particleStyle = bgMode;
    }
    seedParticles();
    window.__syncParticleLoop();
  };

  window.__particleReducedMotion = !!reducedMotionQuery.matches;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopParticleLoop();
    else window.__syncParticleLoop();
  });
  window.addEventListener('focus', () => window.__syncParticleLoop());
  const onReducedMotion = (event) => {
    window.__particleReducedMotion = !!event.matches;
    window.__syncParticleLoop();
  };
  if (typeof reducedMotionQuery.addEventListener === 'function') reducedMotionQuery.addEventListener('change', onReducedMotion);
  else if (typeof reducedMotionQuery.addListener === 'function') reducedMotionQuery.addListener(onReducedMotion);

  function wrapParticle(particle) {
    if (particle.x < -12) particle.x = canvas.width + 12;
    else if (particle.x > canvas.width + 12) particle.x = -12;
    if (particle.y < -12) particle.y = canvas.height + 12;
    else if (particle.y > canvas.height + 12) particle.y = -12;
  }

  function dot(particle, alpha, color = '245,247,250') {
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + color + ',' + Math.max(0, Math.min(.8, alpha)).toFixed(3) + ')';
    ctx.fill();
  }

  function drawConstellation(speed, glow, dt) {
    const cell = 105, columns = Math.max(2, Math.ceil(canvas.width / cell) + 2);
    constellationGrid.clear();
    for (let index = 0; index < constellationBuckets.length; index++) constellationBuckets[index].length = 0;
    let cursor = 0;
    particles.forEach((particle, index) => {
      particle.x += particle.vx * speed * dt;
      particle.y += particle.vy * speed * dt;
      wrapParticle(particle);
      const cx = Math.floor(particle.x / cell) + 1;
      const cy = Math.floor(particle.y / cell) + 1;
      const key = cy * columns + cx;
      let bucket = constellationGrid.get(key);
      if (!bucket) {
        bucket = constellationBuckets[cursor] || (constellationBuckets[cursor] = []);
        bucket.length = 0;
        cursor++;
        constellationGrid.set(key, bucket);
      }
      bucket.push(index);
    });
    const maxDistance = cell * cell;
    for (let index = 0; index < particles.length; index++) {
      const point = particles[index];
      const cx = Math.floor(point.x / cell) + 1, cy = Math.floor(point.y / cell) + 1;
      let links = 0;
      for (let oy = -1; oy <= 1 && links < 2; oy++) for (let ox = -1; ox <= 1 && links < 2; ox++) {
        const bucket = constellationGrid.get((cy + oy) * columns + cx + ox);
        if (!bucket) continue;
        for (const otherIndex of bucket) {
          if (otherIndex <= index) continue;
          const other = particles[otherIndex];
          const dx = point.x - other.x, dy = point.y - other.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared >= maxDistance) continue;
          const alpha = (1 - Math.sqrt(distanceSquared) / cell) * .18 * glow;
          if (alpha <= .008) continue;
          ctx.beginPath();
          ctx.moveTo(point.x, point.y);
          ctx.lineTo(other.x, other.y);
          ctx.strokeStyle = 'rgba(238,242,248,' + alpha.toFixed(3) + ')';
          ctx.lineWidth = .8;
          ctx.stroke();
          if (++links >= 2) break;
        }
      }
    }
    const pulse = performance.now() * .00035;
    particles.forEach((particle) => dot(particle, particle.alpha * glow * (.82 + .18 * Math.sin(pulse + particle.phase))));
  }

  function drawBg(now = performance.now()) {
    particleLoopId = null;
    if (!particlesCanRun()) {
      window.__particleLoopRunning = false;
      if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    particleLoopId = requestAnimationFrame(drawBg);
    window.__particleLoopRunning = true;
    if (now - lastParticleFrame < frameInterval) return;
    const dt = lastParticleFrame ? Math.min(2.4, Math.max(.35, (now - lastParticleFrame) / 16.67)) : 1;
    lastParticleFrame = now;
    window.__particleDrawFrames = (window.__particleDrawFrames || 0) + 1;
    const style = validParticleStyle(bgMode);
    const speed = Math.max(.25, Math.min(1.5, Number(window.__ptSpeed) || .65));
    const glow = Math.max(.25, Math.min(1.2, Number(window.__ptGlow) || .65));
    const time = now * .001;
    const mouseX = Number(window.__mouseX), mouseY = Number(window.__mouseY);
    const hasPointer = mouseX >= 0 && mouseY >= 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    if (style === 'constellation') {
      drawConstellation(speed, glow, dt);
      return;
    }
    for (const particle of particles) {
      const alpha = particle.alpha * glow * (.82 + .18 * Math.sin(time * .8 + particle.phase));
      if (style === 'rain') {
        particle.y += (1.45 + particle.depth * 2.2) * speed * dt;
        particle.x += (.12 + particle.depth * .22) * speed * dt;
        if (particle.y > canvas.height + 16) { particle.y = -16; particle.x = Math.random() * canvas.width; }
        if (particle.x > canvas.width + 16) particle.x = -16;
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - 1.8 * particle.depth, particle.y - (7 + 7 * particle.depth));
        ctx.strokeStyle = 'rgba(245,247,250,' + Math.min(.62, alpha).toFixed(3) + ')';
        ctx.lineWidth = .7 + particle.depth * .65;
        ctx.stroke();
      } else if (style === 'snow') {
        particle.phase += .012 * dt;
        particle.x += (particle.vx * .55 + Math.sin(particle.phase) * .34) * speed * dt;
        particle.y += (.28 + particle.depth * .72) * speed * dt;
        if (particle.y > canvas.height + 8) { particle.y = -8; particle.x = Math.random() * canvas.width; }
        wrapParticle(particle);
        dot(particle, alpha * .82);
      } else if (style === 'embers') {
        particle.phase += .018 * dt;
        particle.x += (particle.vx * .45 + Math.sin(time * .7 + particle.phase) * .2) * speed * dt;
        particle.y -= (.38 + particle.depth * .82) * speed * dt;
        if (particle.y < -12) { particle.y = canvas.height + 12; particle.x = Math.random() * canvas.width; }
        wrapParticle(particle);
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y + 4 * particle.depth);
        ctx.lineTo(particle.x - Math.sin(particle.phase) * 1.5, particle.y - 2.5 * particle.depth);
        ctx.strokeStyle = 'rgba(226,190,146,' + Math.min(.42, alpha * .7).toFixed(3) + ')';
        ctx.lineWidth = .7 + particle.depth * .6;
        ctx.stroke();
        dot(particle, alpha * .82, '238,204,164');
      } else {
        particle.phase += .008 * dt;
        particle.x += (particle.vx * .32 + Math.sin(time * .38 + particle.phase) * .12) * speed * dt;
        particle.y += (particle.vy * .28 + Math.cos(time * .31 + particle.phase) * .1) * speed * dt;
        if (hasPointer) {
          const dx = particle.x - mouseX, dy = particle.y - mouseY;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < 8100 && distanceSquared > 1) {
            const distance = Math.sqrt(distanceSquared);
            const push = (1 - distance / 90) * .035 * particle.depth * dt;
            particle.x += dx / distance * push;
            particle.y += dy / distance * push;
          }
        }
        wrapParticle(particle);
        dot(particle, alpha * .68);
      }
    }
  }

  try {
    if (typeof hbAddRow === 'function') hbAddRow('');
    if (typeof syncCpChipVisuals === 'function') syncCpChipVisuals();
    loadPrefs();
    const initialWallpaperRevision = wallpaperRevision;
    wallpaperStore('get').then(value => {
      if (value && wallpaperRevision === initialWallpaperRevision && !document.getElementById('setWallpaper')?.value) {
        applyWallpaper(value);
      }
    }).catch(() => {});
    // Privacy defaults: never show tokens / always blur mail-phone
    document.body.classList.add('hide-tokens-mode');
    document.querySelectorAll('#dashEmail, #dashPhone, .streamer-blur').forEach(el => el.classList.add('always-blur', 'streamer-blur'));
    const ht = document.getElementById('setHideToken'); if (ht) { ht.checked = true; }
    if (typeof toggleHideToken === 'function') toggleHideToken(true);
    if (typeof startParticleLoop === 'function') startParticleLoop();
    pyApi('load_preferences').then((disk) => {
      if (disk && typeof disk === 'object' && Object.keys(disk).length) applyDiskPrefs(disk);
    }).catch(() => {});
    if (typeof renderAnalytics === 'function') renderAnalytics();
    if (typeof renderRecentActivity === 'function') renderRecentActivity();
    if (typeof drawDashMiniChart === 'function') drawDashMiniChart();
    if (typeof renderHeatmapAndCal === 'function') renderHeatmapAndCal();
    if (typeof refreshUsageStats === 'function') refreshUsageStats();
    if (typeof tickUptime === 'function') tickUptime();
    
  // Force True Black OLED palette on first boot / migrate old red accent
  (function forceOledPalette() {
    try {
      const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      const isOldRed = !acc || acc === '#ef4444' || acc === '#f43f5e' || acc.toLowerCase() === '#ef4444';
      if (isOldRed || !localStorage.getItem('codeinw_oled_v2')) {
        document.documentElement.style.setProperty('--bg', '#000000');
        document.documentElement.style.setProperty('--card', '#030303');
        document.documentElement.style.setProperty('--accent', '#F5F5F5');
        document.documentElement.style.setProperty('--accent-soft', 'rgba(255,255,255,0.08)');
        document.documentElement.style.setProperty('--glow-opacity', '0.18');
        document.documentElement.style.setProperty('--radius', '18px');
        document.documentElement.style.setProperty('--border', '#252525');
        document.documentElement.style.setProperty('--border-strong', '#505050');
        document.documentElement.style.setProperty('--text', '#F5F5F5');
        document.documentElement.style.setProperty('--text-dim', '#999999');
        const a = document.getElementById('setAccent'); if (a) a.value = '#F5F5F5';
        const g = document.getElementById('setGlow'); if (g) g.value = '0.18';
        const r = document.getElementById('setRadius'); if (r) r.value = '18';
        const bm = document.getElementById('setBgMode');
