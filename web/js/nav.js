/* nav.js — upbar + rail (last script wins) */
(function () {
  const SECTION_MAP = {
    home: { title: 'Home', tabs: ['dashboard', 'analytics', 'tasks'] },
    voice: { title: 'Voice', tabs: ['patcher', 'voice', 'coleira', 'presence'] },
    tools: { title: 'Tools', tabs: ['cagapalos', 'hardban', 'servers'] },
    social: { title: 'Social', tabs: ['dms', 'perfil', 'closedms', 'amigos', 'stalker', 'inspector'] },
    system: { title: 'System', tabs: ['settings'] },
  };
  window.SECTION_MAP = SECTION_MAP;
  let current = 'home';
  let railIndicator = null;
  let railIndicatorFrame = 0;
  let railIndicatorLastTab = '';
  let railIndicatorLastSection = '';
  let railIndicatorResizeObserver = null;
  const railReduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function ensureRailIndicator(rail) {
    if (!rail) return null;
    if (!railIndicator || railIndicator.ownerDocument !== document) {
      railIndicator = rail.querySelector(':scope > .rail-selection-indicator');
    }
    if (!railIndicator) {
      railIndicator = document.createElement('div');
      railIndicator.className = 'rail-selection-indicator';
      railIndicator.setAttribute('aria-hidden', 'true');
    }
    return railIndicator;
  }

  function observeRailGeometry(rail) {
    if (!rail) return;
    if (!railIndicatorResizeObserver && typeof ResizeObserver !== 'undefined') {
      railIndicatorResizeObserver = new ResizeObserver(() => scheduleRailIndicator(false));
      railIndicatorResizeObserver.observe(rail);
    }
    if (!rail.dataset.indicatorScrollBound) {
      rail.addEventListener('scroll', () => scheduleRailIndicator(false), { passive: true });
      rail.dataset.indicatorScrollBound = '1';
    }
    if (!rail.dataset.indicatorResizeBound) {
      window.addEventListener('resize', () => scheduleRailIndicator(false), { passive: true });
      rail.dataset.indicatorResizeBound = '1';
    }
  }

  function updateRailIndicator(animate) {
    const rail = document.getElementById('railNav');
    if (!rail) return;
    const indicator = ensureRailIndicator(rail);
    if (!indicator) return;
    if (indicator.parentNode !== rail) rail.appendChild(indicator);

    const active = rail.querySelector('.nav-item.active[data-tab]');
    const rect = active && active.getBoundingClientRect();
    const activeGroup = active && active.closest('.rail-nav-group');
    const hiddenGroup = activeGroup && getComputedStyle(activeGroup).display === 'none';
    if (!active || !rect || !rect.width || !rect.height ||
        !active.getClientRects().length || getComputedStyle(active).display === 'none' || hiddenGroup) {
      indicator.classList.remove('is-visible', 'is-moving');
      railIndicatorLastTab = '';
      railIndicatorLastSection = '';
      rail.classList.add('has-rail-indicator');
      return;
    }

    const railRect = rail.getBoundingClientRect();
    const tab = active.getAttribute('data-tab') || '';
    const section = current || 'home';
    const changedSelection = !!railIndicatorLastTab &&
      (railIndicatorLastTab !== tab || railIndicatorLastSection !== section);
    const motionDisabled = (railReduceMotion && railReduceMotion.matches) ||
      document.documentElement.classList.contains('micro-anim-off') ||
      document.documentElement.classList.contains('cw-motion-interactions-off') ||
      document.documentElement.classList.contains('no-tab-anim');
    const shouldAnimate = !!(animate && changedSelection && !motionDisabled);

    indicator.classList.toggle('is-moving', shouldAnimate);
    indicator.style.width = Math.round(rect.width * 100) / 100 + 'px';
    indicator.style.height = Math.round(rect.height * 100) / 100 + 'px';
    indicator.style.transform =
      'translate3d(' +
      (rect.left - railRect.left - rail.clientLeft + rail.scrollLeft) + 'px,' +
      (rect.top - railRect.top - rail.clientTop + rail.scrollTop) + 'px,0)';
    indicator.classList.add('is-visible');
    rail.classList.add('has-rail-indicator');
    railIndicatorLastTab = tab;
    railIndicatorLastSection = section;
  }

  function scheduleRailIndicator(animate = true) {
    if (railIndicatorFrame) cancelAnimationFrame(railIndicatorFrame);
    railIndicatorFrame = requestAnimationFrame(() => {
      railIndicatorFrame = 0;
      updateRailIndicator(animate);
    });
  }
  const NAV_GROUPS = {
    home: [
      { label: 'OVERVIEW', tabs: ['dashboard', 'analytics'] },
      { label: 'ACTIVITY', tabs: ['tasks'] },
      { label: 'SYSTEM', tabs: ['scanner', 'settings'] },
    ],
    voice: [
      { label: 'VOICE TOOLS', tabs: ['patcher', 'voice', 'farmcall', 'listarcall'] },
      { label: 'PRESENCE', tabs: ['coleira', 'presence', 'proteger'] },
    ],
    tools: [
      { label: 'AUTOMATION', tabs: ['cagapalos', 'tormentar', 'hardban'] },
      { label: 'SERVER TOOLS', tabs: ['servers', 'salir'] },
    ],
    social: [
      { label: 'MESSAGES', tabs: ['dms', 'closedms', 'abrirdms'] },
      { label: 'PEOPLE', tabs: ['perfil', 'amigos', 'limpiaramigos', 'stalker'] },
      { label: 'ACCOUNT TOOLS', tabs: ['backup', 'alertas', 'inspector'] },
    ],
    system: [
      { label: 'SYSTEM', tabs: ['settings'] },
    ],
  };
  function sectionForTab(tab, node) {
    const ownSection = node && node.getAttribute('data-section');
    if (ownSection) return ownSection;
    for (const [section, info] of Object.entries(SECTION_MAP)) {
      if ((info.tabs || []).includes(tab)) return section;
    }
    return 'home';
  }
  function renderRailGroups(section) {
    const rail = document.getElementById('railNav');
    if (!rail) return;
    const items = Array.from(rail.querySelectorAll('.nav-item'));
    if (!items.length) return;

    let maxOrder = items.reduce((max, item) => Math.max(max, Number(item.dataset.railOrder) || 0), 0);
    items.forEach((item) => {
      if (!item.dataset.railOrder) item.dataset.railOrder = String(++maxOrder);
    });
    items.sort((a, b) => Number(a.dataset.railOrder) - Number(b.dataset.railOrder));

    const buckets = new Map();
    items.forEach((item) => {
      const tab = item.getAttribute('data-tab');
      const itemSection = sectionForTab(tab, item);
      const definitions = NAV_GROUPS[itemSection] || [];
      const definition = definitions.find((group) => group.tabs.includes(tab));
      const label = definition ? definition.label : 'MORE';
      const key = itemSection + '::' + label;
      if (!buckets.has(key)) buckets.set(key, { section: itemSection, label, items: [] });
      buckets.get(key).items.push(item);
    });

    const indicator = ensureRailIndicator(rail);
    rail.replaceChildren();
    const sections = [...Object.keys(NAV_GROUPS), ...new Set(Array.from(buckets.values()).map((group) => group.section))];
    const rendered = new Set();
    sections.forEach((itemSection) => {
      const definitions = NAV_GROUPS[itemSection] || [];
      const orderedLabels = [...definitions.map((group) => group.label)];
      for (const group of buckets.values()) {
        if (group.section === itemSection && !orderedLabels.includes(group.label)) orderedLabels.push(group.label);
      }
      orderedLabels.forEach((label) => {
        const key = itemSection + '::' + label;
        const groupData = buckets.get(key);
        if (!groupData || rendered.has(key)) return;
        rendered.add(key);
        const wrapper = document.createElement('section');
        wrapper.className = 'rail-nav-group' + (itemSection === section ? ' is-in-section' : '');
        wrapper.dataset.section = itemSection;
        wrapper.dataset.group = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const heading = document.createElement('div');
        heading.className = 'rail-nav-group-label';
        heading.textContent = label;
        wrapper.appendChild(heading);
        groupData.items.forEach((item) => wrapper.appendChild(item));
        rail.appendChild(wrapper);
      });
    });
    if (indicator) rail.appendChild(indicator);
    observeRailGeometry(rail);
    scheduleRailIndicator(false);
  }

  let tabSwitchSequence = 0;
  let pendingTabExitAnimation = null;
  let pendingTabExitElement = null;

  function pageMotionEnabled() {
    const root = document.documentElement;
    if (root.classList.contains('micro-anim-off') ||
        root.classList.contains('no-tab-anim') ||
        root.classList.contains('cw-motion-pages-off')) return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function cancelPendingTabExit() {
    if (pendingTabExitAnimation) {
      try { pendingTabExitAnimation.cancel(); } catch (_) {}
      pendingTabExitAnimation = null;
    }
    if (pendingTabExitElement) {
      pendingTabExitElement.classList.remove('is-leaving');
      pendingTabExitElement = null;
    }
  }

  async function doSwitchTab(name) {
    const sequence = ++tabSwitchSequence;
    const host = document.getElementById('tab-' + name);

    // A newer choice takes ownership of any outgoing-page animation.
    cancelPendingTabExit();

    const previous = document.querySelector('.content > .tab.active') ||
      document.querySelector('.tab.active');
    const nav = document.querySelector('.nav-item[data-tab="' + name + '"]');
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item === nav);
    });
    scheduleRailIndicator(previous === host ? false : true);

    // Re-selecting the current page should not replay its entrance animation.
    if (previous && previous === host) {
      try {
        if (typeof loadTab === 'function') await loadTab(name);
      } catch (error) {
        console.warn('[navigation] tab load failed:', name, error);
      }
      return sequence === tabSwitchSequence;
    }

    // Fade the outgoing view very briefly before handing the content area over.
    // The sidebar selection updates immediately and never joins this animation.
    if (previous && host && pageMotionEnabled() && typeof previous.animate === 'function') {
      let exit = null;
      try {
        const computed = window.getComputedStyle(previous);
        const opacity = Number.parseFloat(computed.opacity);
        const transform = computed.transform === 'none'
          ? 'translate3d(0, 0, 0)'
          : computed.transform;
        previous.classList.add('is-leaving');
        exit = previous.animate([
          { opacity: Number.isFinite(opacity) ? opacity : 1, transform },
          { opacity: .78, transform: 'translate3d(0, -2px, 0)' }
        ], {
          duration: 92,
          easing: 'cubic-bezier(.42, 0, .78, .28)',
          fill: 'forwards'
        });
      } catch (error) {
        previous.classList.remove('is-leaving');
        console.warn('[navigation] outgoing transition skipped:', error);
      }
      if (exit) {
        pendingTabExitAnimation = exit;
        pendingTabExitElement = previous;
        try { await exit.finished; } catch (_) {}
        if (sequence !== tabSwitchSequence) return false;
        if (pendingTabExitAnimation === exit) {
          pendingTabExitAnimation = null;
          pendingTabExitElement = null;
        }
        previous.classList.remove('is-leaving', 'active');
        try { exit.cancel(); } catch (_) {}
      } else {
        previous.classList.remove('is-leaving', 'active');
      }
    } else if (previous) {
      previous.classList.remove('is-leaving', 'active');
    }

    // A slow exit from an earlier click must never replace a newer selection.
    if (sequence !== tabSwitchSequence) return false;
    document.querySelectorAll('.tab').forEach((tab) => {
      if (tab !== host) tab.classList.remove('active', 'is-leaving');
    });
    if (host) host.classList.add('active');

    try {
      if (typeof loadTab === 'function') await loadTab(name);
    } catch (error) {
      console.warn('[navigation] tab load failed:', name, error);
    }
    // A slower previous load must never steal focus from the tab chosen later.
    if (sequence !== tabSwitchSequence) return false;
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.classList.toggle('active', tab.id === 'tab-' + name);
      if (tab.id !== 'tab-' + name) tab.classList.remove('is-leaving');
    });
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.getAttribute('data-tab') === name);
    });
    scheduleRailIndicator(false);
    return true;
  }
  window.switchTab = doSwitchTab;

  window.selectSection = function (section, keepTab) {
    if (!SECTION_MAP[section]) section = 'home';
    current = section;
    window.__currentSection = section;
    document.querySelectorAll('.upbar-item').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-section') === section);
    });
    const title = document.getElementById('railSectionTitle');
    if (title) title.textContent = SECTION_MAP[section].title;
    const tabs = SECTION_MAP[section].tabs;
    document.querySelectorAll('#railNav .nav-item').forEach((n) => {
      const tab = n.getAttribute('data-tab');
      n.classList.toggle('is-in-section', tabs.indexOf(tab) >= 0);
    });
    renderRailGroups(section);
    const rail = document.getElementById('leftRail');
    if (rail) rail.classList.remove('is-collapsed');
    if (!keepTab) {
      doSwitchTab(tabs[0]);
    }
  };

  window.applyLayoutMode = function (mode) {
    mode = mode === 'classic' ? 'classic' : 'upbar';
    document.documentElement.setAttribute('data-layout', mode);
    try {
      localStorage.setItem('codeinw_layout', mode);
    } catch (_) {}
    const el = document.getElementById('setLayoutMode');
    if (el) el.value = mode;
    if (mode === 'upbar') window.selectSection(current || 'home', true);
    else {
      document.querySelectorAll('#railNav .nav-item').forEach((n) => n.classList.add('is-in-section'));
      renderRailGroups(current || 'home');
    }
    scheduleRailIndicator(false);
  };

  function bindUpbar() {
    const bar = document.getElementById('upbar');
    if (!bar) return;
    bar.style.webkitAppRegion = 'no-drag';
    bar.querySelectorAll('.upbar-item').forEach((btn) => {
      btn.style.webkitAppRegion = 'no-drag';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const sec = btn.getAttribute('data-section');
        window.selectSection(sec, false);
      });
    });
  }

  function boot() {
    try {
      localStorage.removeItem('codeinw_nav_pins_v1');
      localStorage.removeItem('codeinw_nav_recent_v1');
    } catch (_) {}
    let mode = 'upbar';
    try {
      mode = localStorage.getItem('codeinw_layout') || 'upbar';
    } catch (_) {}
    document.documentElement.setAttribute('data-layout', mode);
    if (typeof ensureSocialTabs === 'function') ensureSocialTabs();
    bindUpbar();
    if (mode === 'upbar') window.selectSection('home', true);
    else window.applyLayoutMode('classic');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* DISABLED_OLD_VIZ - old visualizer removed */
if (false) {
(function () {
  const canvas = document.getElementById('musicCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let levels = [0, 0, 0], phase = 0, last = 0, active = false, busy = false;
  let spotifyPlaying = false;

  function loadCfg() {
    return {
      speed: Number(localStorage.getItem('codeinw_music_speed') || 100) / 100,
      react: Number(localStorage.getItem('codeinw_music_react') || 100) / 100,
      mode: localStorage.getItem('codeinw_music_mode') || 'ink',
      enabled: localStorage.getItem('codeinw_music_on') !== '0',
    };
  }
  window.__musicConfig = loadCfg();

  function syncMusicUi() {
    const c = window.__musicConfig;
    const sp = document.getElementById('music-speed');
    const spv = document.getElementById('music-speed-val');
    const rc = document.getElementById('music-react');
    const rcv = document.getElementById('music-react-val');
    const on = document.getElementById('setMusicOn');
    if (sp) sp.value = Math.round(c.speed * 100);
    if (spv) spv.textContent = Math.round(c.speed * 100) + '%';
    if (rc) rc.value = Math.round(c.react * 100);
    if (rcv) rcv.textContent = Math.round(c.react * 100) + '%';
    if (on) on.checked = !!c.enabled;
    document.querySelectorAll('.music-mode').forEach((b) => {
      const sel = b.getAttribute('data-music') === c.mode;
      b.style.background = sel ? '#fff' : '#111';
      b.style.color = sel ? '#000' : '#fff';
    });
  }
  window.syncMusicUi = syncMusicUi;

  window.setMusicSpeed = function (v) {
    window.__musicConfig.speed = Math.max(0, Number(v) || 0) / 100;
    localStorage.setItem('codeinw_music_speed', String(Math.round(window.__musicConfig.speed * 100)));
    syncMusicUi();
  };
  window.setMusicReact = function (v) {
    window.__musicConfig.react = Math.max(0, Number(v) || 0) / 100;
    localStorage.setItem('codeinw_music_react', String(Math.round(window.__musicConfig.react * 100)));
    syncMusicUi();
  };
  window.setMusicMode = function (m) {
    window.__musicConfig.mode = m || 'ink';
    localStorage.setItem('codeinw_music_mode', window.__musicConfig.mode);
    syncMusicUi();
  };

  window.setCardTransparency = function (v) {
    const n = Math.max(0, Math.min(150, Number(v) || 0));
    // reference: 0 solid, 100 fully transparent bg, >100 softens overlays
    const alpha = Math.max(0, 1 - Math.min(n, 100) / 100);
    document.documentElement.style.setProperty('--card-alpha', String(alpha));
    document.documentElement.style.setProperty('--card-bg-alpha', String(alpha));
    const extra = Math.max(0, (n - 100) / 50);
    document.documentElement.style.setProperty('--overlay-fade', String(extra));
    document.documentElement.setAttribute('data-card-t', String(n));
    try {
      localStorage.setItem('codeinw_card_alpha', String(n));
      localStorage.setItem('codeinw_card_transparency_real', String(n));
    } catch (_) {}
    const el = document.getElementById('card-transparency');
    const lab = document.getElementById('card-val');
    if (el) el.value = n;
    if (lab) lab.textContent = n + '%';
  };
  try {
    const ca = localStorage.getItem('codeinw_card_transparency_real') || localStorage.getItem('codeinw_card_alpha');
    // default 52 ≈ --card-alpha .48 like reference CSS baseline (readable + particles visible)
    window.setCardTransparency(ca != null ? ca : 52);
  } catch (_) { window.setCardTransparency(52); }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  async function setActive(on) {
    // Hard rule: only when switch enabled AND Spotify playing
    on = !!on && !!window.__musicConfig.enabled && !!spotifyPlaying;
    if (on === active) {
      document.body.classList.toggle('music-active', on);
      return;
    }
    active = on;
    document.body.classList.toggle('music-active', on);
    try {
      const api = window.pywebview && window.pywebview.api;
      if (api) {
        if (on) await api.visualizer_start();
        else await api.visualizer_stop();
      } else if (typeof pyApi === 'function') {
        if (on) await pyApi('visualizer_start');
        else await pyApi('visualizer_stop');
      }
      if (!on) levels = [0, 0, 0];
    } catch (_) {}
  }
  window.setMusicVisualizer = setActive;

  window.toggleMusicViz = function (on) {
    window.__musicConfig.enabled = !!on;
    localStorage.setItem('codeinw_music_on', on ? '1' : '0');
    setActive(on && spotifyPlaying);
    syncMusicUi();
  };

  async function pollLevels() {
    if (!active || busy) return;
    busy = true;
    try {
      let st = null;
      if (window.pywebview && window.pywebview.api && window.pywebview.api.visualizer_state)
        st = await window.pywebview.api.visualizer_state();
      else if (typeof pyApi === 'function') st = await pyApi('visualizer_state');
      if (st && Array.isArray(st.levels)) levels = st.levels;
    } catch (_) {
    } finally { busy = false; }
  }
  setInterval(pollLevels, 65);

  function draw(now) {
    requestAnimationFrame(draw);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (!active) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      return;
    }
    const cfg = window.__musicConfig;
    // Real levels only — no synthetic demo
    let L = levels.slice();
    phase += dt * cfg.speed * (0.55 + (L[0] || 0) * 2.8 * cfg.react);
    const w = innerWidth, h = innerHeight;
    ctx.clearRect(0, 0, w, h);
    const [bass, mid, high] = L.map((v) => Math.min(2, Math.max(0, (v || 0) * cfg.react)));
    if (cfg.mode === 'loops' || cfg.mode === 'chaos') {
      const chaotic = cfg.mode === 'chaos';
      for (let k = 0; k < 7; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 220; i++) {
          const t = (i / 220) * Math.PI * 2;
          const x = w / 2 + Math.cos(t * (chaotic ? 3 : 1) + k * 0.27 + phase * 0.12) * w * (0.16 + k * 0.012)
            + Math.sin(t * 7 + phase + k) * (8 + high * 16);
          const y = h / 2 + Math.sin(t * (chaotic ? 4 : 2) + k * 0.31 + phase * 0.18) * h * (0.12 + k * 0.01)
            + Math.cos(t * 11 - phase + k) * (6 + bass * 18);
          if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 1.5 + mid;
        ctx.strokeStyle = 'rgba(245,245,245,0.72)';
        ctx.stroke();
      }
    } else {
      // ink/waves: same stroke weight as original, tighter vertical band
      const bandTop = 0.28; // start lower
      const bandStep = 0.055; // tighter spacing
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 300; i++) {
          const u = i / 300;
          const x = w * (0.06 + u * 0.88); // slight side margins
          const y = h * (bandTop + k * bandStep)
            + Math.sin(u * (cfg.mode === 'waves' ? 7 : 13) + phase * 0.65 + k * 1.8) * (12 + bass * 28)
            + Math.sin(u * 35 - phase * 1.3 + k * 2.1) * (7 + mid * 16)
            + Math.sin(u * 76 + phase * 1.9 + k) * (3 + high * 8)
            + Math.sin(u * 127 + k * 3 + phase) * 2;
          if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(245,245,245,' + (0.23 + bass * 0.20) + ')';
        ctx.lineWidth = 3.5 + bass * 3;
        ctx.stroke();
        ctx.lineWidth = 1.5 + high * 1.2;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.65 + mid * 0.30) + ')';
        ctx.stroke();
      }
    }
  }
  requestAnimationFrame(draw);

  // Drive visualizer from Spotify state only
  const prevSp = window.actualizar_spotify_ui;
  window.actualizar_spotify_ui = function (sp) {
    if (typeof prevSp === 'function') prevSp(sp);
    spotifyPlaying = !!(sp && sp.playing && (sp.track || sp.title || sp.listening));
    setActive(spotifyPlaying);
  };

  setTimeout(syncMusicUi, 300);
  // Re-sync when settings tab is shown
  const _st = window.switchTab;
  if (typeof _st === 'function') {
    window.switchTab = function (name) {
      _st(name);
      if (name === 'settings') setTimeout(syncMusicUi, 80);
    };
  }
})();
}


/* Spotify state poll */
(function () {
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      let st = null;
      if (window.pywebview && window.pywebview.api && window.pywebview.api.spotify_state)
        st = await window.pywebview.api.spotify_state();
      else if (typeof pyApi === 'function') st = await pyApi('spotify_state');
      if (st && typeof window.actualizar_spotify_ui === 'function') window.actualizar_spotify_ui(st);
    } catch (_) {
    } finally { busy = false; }
  }
  setInterval(tick, 1200);
  setTimeout(tick, 1500);
})();
