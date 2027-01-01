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
    const particleSwitch = document.getElementById('setParticles');
    if (particleSwitch) particleSwitch.checked = window.__particlesEnabled === true;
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
      if (p.bgMode) { bgMode = p.bgMode; window.__particlesEnabled = p.bgMode !== 'off'; const el = document.getElementById('setBgMode'); if (el) el.value = p.bgMode; }
      if (typeof p.particlesOn === 'boolean') {
        window.__particlesEnabled = p.particlesOn;
        if (!p.particlesOn) bgMode = 'off';
        else if (bgMode === 'off') {
          try { bgMode = localStorage.getItem('codeinw_pt_mode') || 'rain'; } catch (_) { bgMode = 'rain'; }
        }
      }
      syncParticleSettingsControl();
      if (p.ptSpeed) { window.__ptSpeed = Number(p.ptSpeed) || 0.5; const el = document.getElementById('setPtSpeed'); if (el) el.value = window.__ptSpeed; const lab = document.getElementById('setPtSpeedVal'); if (lab) lab.textContent = window.__ptSpeed.toFixed(1) + 'x'; }
      if (p.ptGlow) { window.__ptGlow = Number(p.ptGlow) || 0.65; const el = document.getElementById('setPtGlow'); if (el) el.value = window.__ptGlow; const lab = document.getElementById('setPtGlowVal'); if (lab) lab.textContent = Math.round(window.__ptGlow * 100) + '%'; }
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
    if (typeof window.__syncParticleLoop === 'function') window.__syncParticleLoop();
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

    
  window.__mouseX = -9999; window.__mouseY = -9999;
  window.__particleDensity = Number(localStorage.getItem('codeinw_rain_density') || '1') || 1;
  window.__ptSpeed = parseFloat(localStorage.getItem('codeinw_pt_speed') || '0.5') || 0.5;
  window.__ptGlow = parseFloat(localStorage.getItem('codeinw_pt_glow') || localStorage.getItem('codeinw_glow') || '0.65') || 0.65;
  window.__particlesEnabled = localStorage.getItem('codeinw_pt_enabled') === 'true' || localStorage.getItem('codeinw_particles_on') === '1';
  try {
    const _bm = localStorage.getItem('codeinw_pt_mode') || localStorage.getItem('codeinw_bg_mode');
    if (_bm) bgMode = _bm;
    if (!bgMode) bgMode = 'off';
    // Keep an explicitly enabled legacy setup working when its mode key is absent.
    if (window.__particlesEnabled && bgMode === 'off') {
      bgMode = localStorage.getItem('codeinw_pt_mode') || 'rain';
    }
  } catch(_) { if (window.__particlesEnabled && bgMode === 'off') bgMode = 'rain'; }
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
  const ctx = canvas.getContext('2d');
  const particles = [];
  const constellationGrid = new Map();
  const constellationBuckets = [];
  // Cache halo gradients as tiny sprites; intensity remains animated per particle.
  const particleHaloSprites = new Map();
  function getParticleHalo(radius) {
    const bucketRadius = Math.round(radius * 4) / 4;
    let sprite = particleHaloSprites.get(bucketRadius);
    if (sprite) return sprite;
    const extent = bucketRadius * 3.2;
    const size = Math.max(2, Math.ceil(extent * 2));
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = size;
    haloCanvas.height = size;
    const haloCtx = haloCanvas.getContext('2d');
    if (!haloCtx) return null;
    const gradient = haloCtx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, extent);
    gradient.addColorStop(0, 'rgba(255,255,255,0.28)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    haloCtx.fillStyle = gradient;
    haloCtx.fillRect(0, 0, size, size);
    sprite = { canvas: haloCanvas, extent };
    particleHaloSprites.set(bucketRadius, sprite);
    return sprite;
  }
  function seedParticles() {
    particles.length = 0;
    const count = Math.max(28, Math.round(85 * (window.__lowParticles ? 0.45 : 1) * Math.max(0.5, Math.min(2.2, Number(window.__particleDensity) || 1))));
    for (let i = 0; i < count; i++) {
      const depth = Math.random() * 0.75 + 0.25;
      particles.push({
        x: Math.random() * (canvas.width || innerWidth),
        y: Math.random() * (canvas.height || innerHeight),
        vx: (Math.random() - 0.5) * 0.26 * depth,
        vy: (Math.random() - 0.5) * 0.26 * depth,
        r: 1.0 + depth * 1.65,
        alpha: 0.35 + depth * 0.45,
        phase: Math.random() * Math.PI * 2,
        depth,
      });
    }
  }
  window.applyParticleDensity = function(v) {
    window.__particleDensity = Math.max(0.3, Math.min(2.5, Number(v) || 1));
    try { localStorage.setItem('codeinw_rain_density', String(window.__particleDensity)); } catch(_){}
    const el = document.getElementById('setRainDensity');
    if (el) el.value = window.__particleDensity;
    const lab = document.getElementById('setRainDensityVal');
    if (lab) lab.textContent = window.__particleDensity.toFixed(1) + 'x';
    seedParticles();
    savePrefs();
  };
  let canvasResizeFrame = null;
  function applyCanvasSize() {
    if (!canvas) return;
    const width = Math.max(1, Math.round(window.innerWidth));
    const height = Math.max(1, Math.round(window.innerHeight));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  function resizeCanvas() {
    if (!canvas || canvasResizeFrame !== null) return;
    canvasResizeFrame = requestAnimationFrame(() => {
      canvasResizeFrame = null;
      applyCanvasSize();
    });
  }
  applyCanvasSize();
  window.addEventListener('resize', resizeCanvas, { passive: true });
  seedParticles();

  let particleLoopId = null;
  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function particlesCanRun() {
    return !!ctx && !!canvas && !document.hidden && !reducedMotionQuery.matches &&
      window.__particlesEnabled === true && bgMode !== 'off';
  }
  function startParticleLoop() {
    if (particleLoopId === null && particlesCanRun()) {
      particleLoopId = requestAnimationFrame(drawBg);
    }
  }
  function stopParticleLoop() {
    if (particleLoopId !== null) {
      cancelAnimationFrame(particleLoopId);
      particleLoopId = null;
    }
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  window.__syncParticleLoop = function() {
    if (particlesCanRun()) startParticleLoop();
    else stopParticleLoop();
  };

  window.__restartParticles = function(mode) {
    if (mode) bgMode = mode;
    seedParticles();
    window.__syncParticleLoop();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopParticleLoop();
    else startParticleLoop();
  });
  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', () => {
      if (reducedMotionQuery.matches) stopParticleLoop();
      else startParticleLoop();
    });
  } else if (typeof reducedMotionQuery.addListener === 'function') {
    reducedMotionQuery.addListener((event) => {
      if (event.matches) stopParticleLoop();
      else startParticleLoop();
    });
  }

  function drawBg(now = performance.now()) {
    particleLoopId = null;
    if (!particlesCanRun()) {
      if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    particleLoopId = requestAnimationFrame(drawBg);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const t = now * 0.0013;
    const sp = window.__ptSpeed || 0.5;
    const g = Math.min(1.8, Math.max(0.25, window.__ptGlow || 0.65));
    const mouseX = window.__mouseX, mouseY = window.__mouseY;
    const hasPointer = mouseX >= 0 && mouseY >= 0;
    const mouseRadius = bgMode === 'rain' ? 95 : 120;
    const mouseRadiusSq = mouseRadius * mouseRadius;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = hasPointer ? p.x - mouseX : 0;
      const dy = hasPointer ? p.y - mouseY : 0;
      const distanceSq = hasPointer ? dx * dx + dy * dy : Infinity;
      const nearPointer = distanceSq > 0.0001 && distanceSq < mouseRadiusSq;
      const dist = nearPointer ? Math.sqrt(distanceSq) : 0;

      if (bgMode === 'rain') {
        p.y += (2.4 * p.depth + 1.1) * sp;
        p.x += (0.45 * p.depth) * sp;
        if (nearPointer) p.x += (dx / dist) * 1.4;
        if (p.y > canvas.height + 16) { p.y = -16; p.x = Math.random() * canvas.width; }
        if (p.x > canvas.width + 16) p.x = -16;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 2.2 * p.depth, p.y - 12 * p.depth);
        ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.75, p.alpha * 1.1 * g).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else {
        if (nearPointer) {
          const force = (1 - dist / mouseRadius) * 0.14 * p.depth;
          p.vx += (dx / dist) * force; p.vy += (dy / dist) * force;
        }
        p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx * sp; p.y += p.vy * sp;
        if (p.x < -10) p.x = canvas.width + 10; if (p.x > canvas.width + 10) p.x = -10;
        if (p.y < -10) p.y = canvas.height + 10; if (p.y > canvas.height + 10) p.y = -10;
      }
    }

    // Spatial hash: inspect only the current and adjacent 110px cells instead
    // of comparing every particle with every other particle.
    if (bgMode === 'constellation') {
      const cellSize = 110;
      // Reuse the hash map and bucket arrays to avoid per-frame allocations.
      const columns = Math.max(3, Math.ceil(canvas.width / cellSize) + 3);
      constellationGrid.clear();
      for (let i = 0; i < constellationBuckets.length; i++) constellationBuckets[i].length = 0;
      let bucketCursor = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const cellX = Math.floor(p.x / cellSize) + 1;
        const cellY = Math.floor(p.y / cellSize) + 1;
        const key = cellY * columns + cellX;
        let bucket = constellationGrid.get(key);
        if (!bucket) {
          bucket = constellationBuckets[bucketCursor];
          if (!bucket) bucket = constellationBuckets[bucketCursor] = [];
          bucket.length = 0;
          bucketCursor++;
          constellationGrid.set(key, bucket);
        }
        bucket.push(i);
      }

      const maxDistanceSq = cellSize * cellSize;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const cellX = Math.floor(p.x / cellSize) + 1;
        const cellY = Math.floor(p.y / cellSize) + 1;
        for (let offsetY = -1; offsetY <= 1; offsetY++) {
          for (let offsetX = -1; offsetX <= 1; offsetX++) {
            const bucket = constellationGrid.get((cellY + offsetY) * columns + cellX + offsetX);
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j <= i) continue;
              const q = particles[j];
              const dx = p.x - q.x;
              const dy = p.y - q.y;
              const distanceSq = dx * dx + dy * dy;
              if (distanceSq >= maxDistanceSq) continue;
              const distance = Math.sqrt(distanceSq);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.48, (1 - distance / cellSize) * 0.32 * g).toFixed(3)})`;
              ctx.lineWidth = 0.9;
              ctx.stroke();
            }
          }
        }
      }
    }

    // Draw particle cores after the links so their endpoints remain visually crisp,
    // matching the original constellation layering.
    if (bgMode !== 'rain') {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const a = Math.min(0.82, p.alpha * g * (0.78 + 0.22 * Math.sin(t + p.phase)));
        const halo = getParticleHalo(p.r);
        if (halo) {
          ctx.globalAlpha = a;
          ctx.drawImage(halo.canvas, p.x - halo.extent, p.y - halo.extent, halo.extent * 2, halo.extent * 2);
          ctx.globalAlpha = 1;
        }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.15, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; ctx.fill();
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
