  function applyCardStyle(st) { document.documentElement.setAttribute('data-card-style', st); savePrefs(); }
  function applyShadows(v) { document.documentElement.setAttribute('data-shadows', v || 'soft'); savePrefs(); }

  function setCardTransparency(value, persist = true) {
    const parsed = Number(value);
    const amount = Math.max(0, Math.min(150, Math.round(Number.isFinite(parsed) ? parsed : 52)));
    const alpha = Math.max(0, 1 - Math.min(amount, 100) / 100);
    const overlayFade = Math.max(0, Math.min(1, (amount - 100) / 50));
    const root = document.documentElement;

    root.style.setProperty('--card-alpha', alpha.toFixed(3));
    root.style.setProperty('--card-bg-alpha', alpha.toFixed(3));
    root.style.setProperty('--overlay-fade', overlayFade.toFixed(3));

    try {
      localStorage.setItem('codeinw_card_alpha', String(amount));
      localStorage.setItem('codeinw_card_transparency_real', String(amount));
    } catch (_) {}

    const slider = document.getElementById('cardTransparency');
    if (slider && slider.value !== String(amount)) slider.value = String(amount);
    const label = document.getElementById('cardTransparencyValue');
    if (label) label.textContent = amount + '%';

    if (persist) savePrefs();
    return amount;
  }
  window.setCardTransparency = setCardTransparency;
  function wallpaperStore(mode, value) {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB no disponible')); return; }
      const req = indexedDB.open('codeinw_visual', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('settings');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('settings', mode === 'get' ? 'readonly' : 'readwrite');
        const store = tx.objectStore('settings');
        const op = mode === 'get' ? store.get('wallpaper') : mode === 'delete' ? store.delete('wallpaper') : store.put(value, 'wallpaper');
        tx.oncomplete = () => { db.close(); resolve(op.result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }
  let wallpaperRevision = 0;
  function loadWallpaperFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const el = document.getElementById('setWallpaper');
      if (el) el.value = String(reader.result || '');
      applyWallpaper(String(reader.result || ''));
      wallpaperStore('put', String(reader.result || '')).catch(() => showToast('Wallpaper', 'No se pudo guardar la imagen local.', 'warn'));
    };
    reader.onerror = () => showToast('Wallpaper', 'No se pudo leer la imagen', 'warn');
    reader.readAsDataURL(file);
  }
  function applyWallpaper(url) {
    wallpaperRevision++;
    const u = (url || '').trim();
    const el = document.getElementById('setWallpaper');
    if (el && el.value !== u) el.value = u;
    if (u) {
      const safe = u.replace(/"/g, '%22');
      document.documentElement.style.setProperty('--wallpaper', 'url("' + safe + '")');
    } else {
      document.documentElement.style.setProperty('--wallpaper', 'none');
    }
    if (!u || !u.startsWith('data:')) wallpaperStore('delete').catch(() => {});
    savePrefs();
  }
  function applyWallpaperBlur(v) { document.documentElement.style.setProperty('--wallpaper-blur', (v || 0) + 'px'); savePrefs(); }
  function applyWallpaperOpacity(v) { document.documentElement.style.setProperty('--wallpaper-opacity', v || 0); savePrefs(); }
  function applyLogPos(v) { document.documentElement.setAttribute('data-log-pos', v || 'bottom'); savePrefs(); }
  function applyAvatarSize(v) { document.documentElement.style.setProperty('--avatar-size', (v || 34) + 'px'); savePrefs(); }
  function toggleMicroAnim(on) { document.documentElement.classList.toggle('micro-anim-off', !on); savePrefs(); }
  function toggleHideToken(on) {
    on = true; // never show tokens
    document.body.classList.add('hide-tokens-mode');
    document.querySelectorAll('input.sensitive, textarea.sensitive, #checkerInput, #popoverManualToken, #splashManualToken').forEach(el => {
      const credential = el.type === 'password' || /token|checkerInput/i.test(el.id);
      if (credential) {
        el.classList.add('hide-token');
        if (el.tagName === 'INPUT') el.type = 'password';
      } else {
        el.classList.remove('hide-token', 'token-blur');
        if (el.tagName === 'INPUT') el.type = 'text';
      }
    });
    const el = document.getElementById('setHideToken');
    if (el) el.checked = true;
    savePrefs();
  }
  function renderHeatmapAndCal() {
    const ev = (loadAnalytics().events || []);
    const heat = document.getElementById('dashHeatmap');
    const cal = document.getElementById('dashMiniCal');
    if (heat) {
      const days = [];
      for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(dayKey(d.getTime())); }
      heat.innerHTML = days.map(k => {
        const c = ev.filter(e => dayKey(e.t) === k).length;
        const lv = c === 0 ? '' : c < 3 ? 'lv1' : c < 6 ? 'lv2' : c < 12 ? 'lv3' : 'lv4';
        return `<div class="${lv}" title="${k}: ${c}"></div>`;
      }).join('');
    }
    if (cal) {
      const now = new Date();
      const y = now.getFullYear(), m = now.getMonth();
      const first = new Date(y, m, 1).getDay();
      const dim = new Date(y, m + 1, 0).getDate();
      const today = dayKey(now.getTime());
      let html = ['D','L','M','X','J','V','S'].map(x => `<div class="d" style="font-weight:700;background:transparent;border:none">${x}</div>`).join('');
      for (let i = 0; i < first; i++) html += '<div class="d" style="opacity:0.2"></div>';
      for (let d = 1; d <= dim; d++) {
        const k = y + '-' + String(m+1).padStart(2,'0') + '-' + String(d).padStart(2,'0');
        const c = ev.filter(e => dayKey(e.t) === k).length;
        html += `<div class="d${c ? ' has' : ''}${k===today ? ' today' : ''}" title="${c} eventos">${d}</div>`;
      }
      cal.innerHTML = html;
    }
  }
  // Session local stats
  const USAGE_KEY = 'codeinw_usage';
  function loadUsage() {
    try { return JSON.parse(localStorage.getItem(USAGE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveUsage(u) { localStorage.setItem(USAGE_KEY, JSON.stringify(u)); }
  function bumpDeleted(n) {
    const u = loadUsage();
    const today = dayKey(Date.now());
    u.session = (u.session || 0) + n;
    u.total = (u.total || 0) + n;
    if (u.day !== today) { u.day = today; u.today = 0; }
    u.today = (u.today || 0) + n;
    saveUsage(u); refreshUsageStats();
  }
  function bumpRateLimit() {
    const u = loadUsage();
    const today = dayKey(Date.now());
    if (u.rlDay !== today) { u.rlDay = today; u.rlToday = 0; }
    u.rlToday = (u.rlToday || 0) + 1;
    saveUsage(u); refreshUsageStats();
  }
  function refreshUsageStats() {
    const u = loadUsage();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('statDelSession', u.session || 0);
    set('statDelToday', u.today || 0);
    set('statDelTotal', u.total || 0);
    set('statRlToday', u.rlToday || 0);
  }
  window.__sessionStart = window.__sessionStart || Date.now();
  function tickUptime() {
    const el = document.getElementById('statUptime');
    if (!el) return;
    let s = Math.floor((Date.now() - window.__sessionStart) / 1000);
    const h = String(Math.floor(s / 3600)).padStart(2,'0');
    s %= 3600; const m = String(Math.floor(s / 60)).padStart(2,'0');
    const sec = String(s % 60).padStart(2,'0');
    el.textContent = h + ':' + m + ':' + sec;
  }
  setInterval(tickUptime, 1000);
  function actualizar_delete_stats(st) {
    if (!st) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (typeof st.session !== 'undefined') set('statDelSession', st.session);
    if (typeof st.today !== 'undefined') set('statDelToday', st.today);
  }
  function setRateLimitStatus(p) {
    const pill = document.getElementById('rlPill');
    if (!pill) return;
    if (p && p.limited) {
      pill.textContent = 'RL ' + (p.seconds || '') + 's';
      pill.className = 'pill-mini warn';
      bumpRateLimit();
      if (p.today != null) { const el = document.getElementById("statRlToday"); if (el) el.textContent = p.today; }
      setTimeout(() => { pill.textContent = 'RL OK'; pill.className = 'pill-mini ok'; }, Math.max(1500, (p.seconds || 3) * 1000));
    }
  }
  // Caga Palos templates
  const CP_TPL_KEY = 'codeinw_cp_templates';
  function loadCpTemplates() { try { return JSON.parse(localStorage.getItem(CP_TPL_KEY) || '[]'); } catch (e) { return []; } }
  function saveCpTemplate() {
    const name = (document.getElementById('cpTemplateName')?.value || '').trim() || ('Plantilla ' + (loadCpTemplates().length + 1));
    const tpl = {
      name,
      nickList: document.getElementById('cpNickList')?.value || '',
      rotateSec: document.getElementById('cpRotateSec')?.value || '5',
      mute: !!document.getElementById('cpMute')?.checked,
      deaf: !!document.getElementById('cpDeaf')?.checked,
      kick: !!document.getElementById('cpKick')?.checked,
      nick: !!document.getElementById('cpNick')?.checked,
      chat: !!document.getElementById('cpChat')?.checked,
      users: (window.cpUsers || []).map(u => ({ id: u.id, name: u.name, avatar: u.avatar })),
    };
    const all = loadCpTemplates().filter(t => t.name !== name);
    all.push(tpl);
    localStorage.setItem(CP_TPL_KEY, JSON.stringify(all));
    renderCpTemplates();
    showToast('Plantilla', 'Guardada: ' + name, 'success');
  }
  function applyCpTemplate(idx) {
    const t = loadCpTemplates()[idx]; if (!t) return;
    if (document.getElementById('cpNickList')) document.getElementById('cpNickList').value = t.nickList || '';
    if (document.getElementById('cpRotateSec')) document.getElementById('cpRotateSec').value = t.rotateSec || '5';
    ['Mute','Deaf','Kick','Nick','Chat'].forEach(x => {
      const id = 'cp' + x;
      const el = document.getElementById(id);
      if (el) el.checked = !!t[x.toLowerCase()];
    });
    if (Array.isArray(t.users)) { window.cpUsers = t.users.slice(); if (typeof renderCagaPalosUsers === 'function') renderCagaPalosUsers(); }
    if (typeof syncCpChipVisuals === 'function') syncCpChipVisuals();
    showToast('Plantilla', 'Cargada: ' + t.name, 'success');
  }
  function deleteCpTemplate(idx) {
    const all = loadCpTemplates(); all.splice(idx, 1);
    localStorage.setItem(CP_TPL_KEY, JSON.stringify(all));
    renderCpTemplates();
  }
  function renderCpTemplates() {
    const box = document.getElementById('cpTemplatesList'); if (!box) return;
    const all = loadCpTemplates();
    if (!all.length) { box.innerHTML = '<span style="color:var(--text-muted);font-size:12px">No hay plantillas guardadas.</span>'; return; }
    box.innerHTML = all.map((t, i) => `<button class="btn sm" onclick="applyCpTemplate(${i})">${escapeHtml(t.name)}</button>
      <button class="btn sm danger" onclick="deleteCpTemplate(${i})">✕</button>`).join('');
  }

  const CODEINW_THEME_NAMES = new Set(['oled', 'obsidian', 'matte', 'graphite', 'rose', 'red', 'blue', 'purple', 'green', 'amber', 'liquid-glass', 'neon-cyber', 'titanium', 'crimson']);
  function applyThemePalette(name) {
    const theme = CODEINW_THEME_NAMES.has(name) ? name : 'oled';
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    // These properties were once hard-set inline by the OLED migration.
    // Inline values outrank theme CSS variables, so clear only palette-owned
    // properties when changing themes. Layout and user-controlled settings remain.
    [
      '--bg', '--bg-elev', '--card', '--card-hover',
      '--accent', '--accent-soft', '--text', '--text-dim',
      '--border', '--border-strong', '--input-bg', '--input-border'
    ].forEach(property => root.style.removeProperty(property));
    window.__codeinwTheme = theme;
    return theme;
  }
  window.applyThemePalette = applyThemePalette;
  function applyTheme(t) { applyThemePalette(t); savePrefs(); }
  function applyFont(f) { document.documentElement.setAttribute('data-font', f); savePrefs(); }
  function applyBgColor(c) { document.documentElement.style.setProperty('--bg', c); savePrefs(); }
  function applyGlow(v) { document.documentElement.style.setProperty('--glow-opacity', v); savePrefs(); }
  function applyAccent(c) { document.documentElement.style.setProperty('--accent', c); document.documentElement.style.setProperty('--accent-soft', c + '24'); savePrefs(); }
  function applyDensity(d) { document.documentElement.setAttribute('data-density', d === 'normal' ? '' : d); savePrefs(); }
  function applyRadius(v) { document.documentElement.style.setProperty('--radius', v + 'px'); savePrefs(); }
  function applySidebarW(v) { document.documentElement.style.setProperty('--sidebar-w', v + 'px'); savePrefs(); }
  function applyLogH(v) { document.documentElement.style.setProperty('--log-h', v + 'px'); savePrefs(); }
  function toggleFocusGlow(on) { document.documentElement.style.setProperty('--focus-glow', on ? '1' : '0'); savePrefs(); }
  function toggleTabAnim(on) { document.documentElement.classList.toggle('no-tab-anim', !on); savePrefs(); }
  function toggleLowParticles(on) {
    window.__lowParticles = !!on;
    if (typeof window.__restartParticles === 'function') window.__restartParticles(bgMode);
    savePrefs();
  }
  window.toggleLowParticles = toggleLowParticles;
  function resetPrefs() {
    if (typeof window.resetRailAppearance === 'function') window.resetRailAppearance();
    localStorage.removeItem('codeine_prefs'); localStorage.removeItem('codeinw_prefs');
    try { localStorage.setItem('codeinw_theme', 'oled'); } catch (_) {}
    applyThemePalette('oled'); document.documentElement.setAttribute('data-font', 'inter'); document.documentElement.setAttribute('data-icons', 'svg'); document.documentElement.setAttribute('data-sidebar-mode', 'full'); document.documentElement.setAttribute('data-card-style', 'bordered'); document.documentElement.setAttribute('data-shadows', 'soft'); document.documentElement.setAttribute('data-log-pos', 'bottom'); document.documentElement.classList.remove('micro-anim-off'); applyWallpaper(''); document.documentElement.removeAttribute('data-density');
    document.documentElement.style.setProperty('--bg', '#000000'); document.documentElement.style.setProperty('--accent', '#F5F5F5'); document.documentElement.style.setProperty('--accent-soft', 'rgba(255,255,255,0.08)'); document.documentElement.style.setProperty('--glow-opacity', '0.18'); document.documentElement.style.setProperty('--radius', '18px'); document.documentElement.style.setProperty('--sidebar-w', '64px'); document.documentElement.style.setProperty('--log-h', '158px');
    bgMode = 'off';
    window.__particlesEnabled = false;
    window.__particleStyle = 'rain';
    window.__particleDensity = 1;
    window.__ptSpeed = .65;
    window.__ptGlow = .65;
    window.__lowParticles = false;
    try {
      // Keep Rain selected for the next activation, but start with effects off.
      localStorage.setItem('codeinw_pt_mode', 'rain');
      localStorage.setItem('codeinw_bg_mode', 'off');
      localStorage.setItem('codeinw_particles_on', '0');
      localStorage.setItem('codeinw_pt_enabled', 'false');
      localStorage.setItem('codeinw_rain_density', '1');
      localStorage.setItem('codeinw_pt_speed', '.65');
      localStorage.setItem('codeinw_pt_glow', '.65');
    } catch (_) {}
    if (window.__restartParticles) window.__restartParticles('off');
    setCardTransparency(52, false);
    const particleSwitch = document.getElementById('setParticles');
    if (particleSwitch) particleSwitch.checked = false;
    const ids = { setTheme: 'oled', setCardStyle: 'bordered', setFont: 'inter', setBgColor: '#000000', setAccent: '#F5F5F5', setGlow: '0.18', setBgMode: 'off', setDensity: 'normal', setRadius: '18', setSidebarW: '64', setLogH: '158', setAvatarSize: '34', setWallpaperBlur: '0', setWallpaperOpacity: '0.35', setShadows: 'soft', setLogPos: 'bottom' };
    Object.entries(ids).forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.value = v; });
    ['setSounds','setToasts','setIconsSvg','setSidebarIconsOnly','setFocusGlow','setTabAnim'].forEach(id => { const el = document.getElementById(id); if (el) el.checked = true; });
    const lp = document.getElementById('setLowParticles'); if (lp) lp.checked = false;
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
    applyAvatarSize('34'); applyWallpaperBlur('0'); applyWallpaperOpacity('0.35'); applyShadows('soft'); applyLogPos('bottom');
    showToast('Diseño', 'Preferencias restablecidas a OLED True Black', 'success'); savePrefs();
  }
  // bgMode declared above
  // Particle visibility is independent of the selected effect.
  const PARTICLE_STYLES = ['rain', 'snow', 'drift', 'constellation', 'embers'];
  function normalizeParticleStyle(value) {
    const style = String(value || 'rain').toLowerCase();
    return PARTICLE_STYLES.includes(style) ? style : 'rain';
  }

  window.toggleParticles = function(on) {
    const enabled = !!on;
    if (enabled) {
      let style = window.__particleStyle || 'rain';
      try { style = normalizeParticleStyle(localStorage.getItem('codeinw_pt_mode') || style); } catch (_) {}
      window.__particleStyle = style;
      applyBgMode(style);
    } else {
      applyBgMode('off');
    }
    const control = document.getElementById('setParticles');
    if (control) control.checked = enabled;
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
  };

  window.setParticleStyle = function(value, persist = true) {
    const style = normalizeParticleStyle(value);
    window.__particleStyle = style;
    try { localStorage.setItem('codeinw_pt_mode', style); } catch (_) {}
    if (window.__particlesEnabled === true) applyBgMode(style);
    else {
      bgMode = 'off';
      if (typeof window.__restartParticles === 'function') window.__restartParticles('off');
      if (persist) savePrefs();
    }
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
    return style;
  };

  function applyBgMode(value) {
    const requested = String(value || 'rain').toLowerCase();
    bgMode = requested === 'off' ? 'off' : normalizeParticleStyle(requested);
    window.__particlesEnabled = bgMode !== 'off';
    if (window.__particlesEnabled) window.__particleStyle = bgMode;
    try {
      localStorage.setItem('codeinw_bg_mode', bgMode);
      localStorage.setItem('codeinw_particles_on', window.__particlesEnabled ? '1' : '0');
      localStorage.setItem('codeinw_pt_mode', normalizeParticleStyle(window.__particleStyle));
      localStorage.setItem('codeinw_pt_enabled', String(window.__particlesEnabled));
    } catch (_) {}
    const el = document.getElementById('setBgMode');
    if (el) el.value = bgMode;
    if (typeof window.__restartParticles === 'function') window.__restartParticles(bgMode);
    else if (typeof window.__syncParticleLoop === 'function') window.__syncParticleLoop();
    if (typeof window.__syncParticleSettingsControl === 'function') window.__syncParticleSettingsControl();
    savePrefs();
  }

  window.applyPtSpeed = function(value) {
    const parsed = Number(value);
    window.__ptSpeed = Math.max(0.25, Math.min(1.5, Number.isFinite(parsed) ? parsed : 0.65));
    try { localStorage.setItem('codeinw_pt_speed', String(window.__ptSpeed)); } catch (_) {}
    const control = document.getElementById('setPtSpeed');
    if (control) control.value = window.__ptSpeed;
    const lab = document.getElementById('setPtSpeedVal');
    if (lab) lab.textContent = window.__ptSpeed.toFixed(2) + 'x';
    savePrefs();
  };

  window.applyPtGlow = function(value) {
    const parsed = Number(value);
    window.__ptGlow = Math.max(0.25, Math.min(1.2, Number.isFinite(parsed) ? parsed : 0.65));
    try { localStorage.setItem('codeinw_pt_glow', String(window.__ptGlow)); } catch (_) {}
    const control = document.getElementById('setPtGlow');
    if (control) control.value = window.__ptGlow;
    const lab = document.getElementById('setPtGlowVal');
    if (lab) lab.textContent = Math.round(window.__ptGlow * 100) + '%';
    savePrefs();
  };
  let loadingPrefs = false;
  function savePrefs() {
    if (loadingPrefs) return;
    try {
      const payload = {
        theme: document.documentElement.getAttribute('data-theme') || 'oled',
        cardStyle: document.documentElement.getAttribute('data-card-style') || 'bordered',
        cardTransparency: Number(localStorage.getItem('codeinw_card_transparency_real') ?? 52),
        sidebarMode: document.documentElement.getAttribute('data-sidebar-mode') || 'full',
        font: document.documentElement.getAttribute('data-font') || 'inter',
        icons: document.documentElement.getAttribute('data-icons') || 'svg',
        density: document.getElementById('setDensity')?.value || 'normal',
        shadows: document.getElementById('setShadows')?.value || document.documentElement.getAttribute('data-shadows') || 'soft',
        logPos: document.getElementById('setLogPos')?.value || document.documentElement.getAttribute('data-log-pos') || 'bottom',
        bgColor: document.getElementById('setBgColor')?.value || '#000000',
        accent: document.getElementById('setAccent')?.value || '#F5F5F5',
        glow: document.getElementById('setGlow')?.value || '0.18',
        radius: document.getElementById('setRadius')?.value || '18',
        sidebarW: document.getElementById('setSidebarW')?.value || '64',
        logH: document.getElementById('setLogH')?.value || (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--log-h'), 10) || 158),
        avatarSize: document.getElementById('setAvatarSize')?.value || '34',
        wallpaper: (document.getElementById('setWallpaper')?.value || '').startsWith('data:') ? '' : (document.getElementById('setWallpaper')?.value || ''),
        wallpaperBlur: document.getElementById('setWallpaperBlur')?.value || '0',
        wallpaperOpacity: document.getElementById('setWallpaperOpacity')?.value || '0.35',
        bgMode: (typeof bgMode !== 'undefined' ? bgMode : 'off'),
        particleStyle: normalizeParticleStyle(window.__particleStyle || 'rain'),
        ptSpeed: window.__ptSpeed || 0.5,
        ptGlow: window.__ptGlow || 0.65,
        particlesOn: window.__particlesEnabled === true,
        sounds: document.getElementById('setSounds')?.checked,
        toasts: document.getElementById('setToasts')?.checked,
        focusGlow: document.getElementById('setFocusGlow')?.checked,
        tabAnim: document.getElementById('setTabAnim')?.checked,
        microAnim: document.getElementById('setMicroAnim')?.checked,
        hideToken: true,
        lowParticles: document.getElementById('setLowParticles')?.checked || !!window.__lowParticles,
        particleDensity: window.__particleDensity || 1,
        layoutMode: document.documentElement.getAttribute('data-layout') || 'upbar',
        glowStrength: getComputedStyle(document.documentElement).getPropertyValue('--glow-strength').trim() || '0.65',
        streamer: document.body.classList.contains('streamer-mode'),
      };
      localStorage.setItem('codeinw_prefs', JSON.stringify(payload));
      scheduleDiskPrefs(payload);
