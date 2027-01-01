    if (res) {
      addLog(res);
      const isErr = String(res).toLowerCase().includes('error');
      showToast(op, String(res), isErr ? 'warn' : 'info');
      trackAnalytics(op, isErr ? 'error' : 'ok', String(res).slice(0, 120));
    }
  }

  /* ---- Nitro badge assets: place PNGs in web/assets/ ----
     nitro_none.png | nitro_bronze.png | nitro_silver.png | nitro_gold.png | nitro_platinum.png
     Mapping: 0=none, 3=basic→bronze, 1=classic→silver, 2=nitro→gold
  */
  // Custom tenure artwork; subscription type is separate from tenure.
  function nitroAsset(premiumType, label, days = 0) {
    const t = Number(premiumType);
    if (![1, 2, 3].includes(t)) return 'assets/nitro_none.png';
    const thresholds = [0, 30, 90, 180, 365, 730, 1095, 1825, 2190];
    const files = ['normal', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'emerald', 'ruby', 'opal'];
    let level = 0;
    thresholds.forEach((n, i) => { if (Number(days) >= n) level = i; });
    return 'assets/nitro_' + files[level] + '.png';
  }
  function nitroProgress(premiumType, days) {
    const t = Number(premiumType) || 0;
    if (!t) return 0;
    const base = t === 3 ? 25 : t === 1 ? 55 : 85;
    const bonus = Math.min(15, Math.floor((Number(days) || 0) / 30));
    return Math.min(100, base + bonus);
  }
  function setNitroVisuals(data) {
    const label = data.nitro || 'None';
    const pt = data.premium_type ?? data.premiumType ?? 0;
    const days = data.nitro_days ?? data.nitroDays ?? 0;
    const src = nitroAsset(pt, label, days);
    ['statNitroImg', 'heroNitroBadge'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.style.display = '';
      el.src = src;
      el.onerror = () => { el.style.display = 'none'; };
    });
    const sn = document.getElementById('statNitro'); if (sn) sn.textContent = label;
    const sd = document.getElementById('statNitroDays'); if (sd) sd.textContent = (days > 0 ? days + ' días' : (label === 'None' ? 'Sin Nitro' : '—'));
    const pct = nitroProgress(pt, days);
    const bar = document.getElementById('heroNitroBar'); if (bar) bar.style.width = pct + '%';
    const bar2 = document.getElementById('dashNitroBar'); if (bar2) bar2.style.width = pct + '%';
    const hm = document.getElementById('heroNitroMeta'); if (hm) hm.textContent = label === 'None' ? 'Sin Nitro' : (label + (days > 0 ? ' · ' + days + ' días' : ''));
    const tip = document.getElementById('nitroTip');
    if (tip) {
      if (label === 'None' || !pt) tip.textContent = 'Sin Nitro activo. Las insignias se cargan desde assets/nitro_*.png';
      else if (days > 0) tip.textContent = `Nitro activo hace ${days} días · badge: ${nitroAsset(pt, label, days).split('/').pop()}`;
      else tip.textContent = `Nitro ${label} detectado · coloca tus PNG en web/assets/`;
    }
    const boost = document.getElementById('boostBadge');
    if (boost) {
      const hasBoost = !!(data.boost || data.premium_guild_since || data.boost_count);
      boost.style.display = hasBoost ? 'inline-block' : 'none';
      if (hasBoost) boost.src = 'assets/boost.png';
    }
  }

  /* ---- Analytics (localStorage) ---- */
  const ANALYTICS_KEY = 'codeinw_analytics';
  function loadAnalytics() {
    try { return JSON.parse(localStorage.getItem(ANALYTICS_KEY) || '{"events":[]}'); } catch (e) { return { events: [] }; }
  }
  function saveAnalytics(data) { localStorage.setItem(ANALYTICS_KEY, JSON.stringify(data)); }
  function trackAnalytics(op, status, detail) {
    const data = loadAnalytics();
    data.events = data.events || [];
    data.events.push({ t: Date.now(), op: String(op || 'event'), status: status || 'ok', detail: detail || '' });
    if (data.events.length > 500) data.events = data.events.slice(-500);
    saveAnalytics(data);
    renderAnalytics();
    renderRecentActivity();
    drawDashMiniChart();
  }
  function clearAnalytics() {
    localStorage.removeItem(ANALYTICS_KEY);
    renderAnalytics();
    renderRecentActivity();
    drawDashMiniChart();
    showToast('Analytics', 'Historial limpiado', 'success');
  }
  function renderRecentActivity() {
    const box = document.getElementById('recentActivity');
    if (!box) return;
    const ev = (loadAnalytics().events || []).slice(-8).reverse();
    if (!ev.length) { box.innerHTML = '<div style="color:var(--text-muted);font-size:12px">Sin actividad aún.</div>'; return; }
    box.innerHTML = ev.map(e => `<div class="recent-item"><span>${escapeHtml(e.op)}${e.detail ? ' · ' + escapeHtml(String(e.detail).slice(0, 40)) : ''}</span><span class="ts">${new Date(e.t).toLocaleTimeString()}</span></div>`).join('');
  }
  function dayKey(ts) { const d = new Date(ts); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function renderAnalytics() {
    const data = loadAnalytics();
    const ev = data.events || [];
    const today = dayKey(Date.now());
    const done = ev.filter(e => e.status === 'ok').length;
    const err = ev.filter(e => e.status === 'error').length;
    const tod = ev.filter(e => dayKey(e.t) === today).length;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('anTotal', ev.length); set('anDone', done); set('anErr', err); set('anToday', tod);
    const hist = document.getElementById('anHistory');
    if (hist) {
      const last = ev.slice(-40).reverse();
      hist.innerHTML = last.length ? last.map(e => `<div class="recent-item"><span style="color:${e.status==='error'?'var(--warn)':'#e4e4e7'}">${escapeHtml(e.op)}</span><span class="ts">${new Date(e.t).toLocaleString()}</span></div>`).join('') : '<div style="color:var(--text-muted)">Sin eventos</div>';
    }
    drawAnalyticsCharts(ev);
    renderHeatmapAndCal();
  }
  function drawLineChart(canvas, points, color) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 180;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!points.length) return;
    const max = Math.max(1, ...points);
    const pad = 12;
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { const y = pad + (h - pad * 2) * i / 3; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke(); }
    ctx.beginPath();
    points.forEach((v, i) => {
      const x = pad + (w - pad * 2) * (points.length === 1 ? 0.5 : i / (points.length - 1));
      const y = h - pad - (h - pad * 2) * (v / max);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, /^#[0-9a-f]{6}$/i.test(color) ? color + '40' : 'rgba(239,68,68,0.25)');
    // simple fill under line
    ctx.lineTo(w - pad, h - pad); ctx.lineTo(pad, h - pad); ctx.closePath();
    ctx.fillStyle = color.length === 7 ? color + '22' : 'rgba(239,68,68,0.12)';
    ctx.fill();
  }
  function drawBarChart(canvas, labels, values, colors) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 180;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!values.length) return;
    const max = Math.max(1, ...values);
    const gap = 8, barW = (w - 24 - gap * (values.length - 1)) / values.length;
    values.forEach((v, i) => {
      const bh = (h - 28) * (v / max);
      const x = 12 + i * (barW + gap);
      const y = h - 16 - bh;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, barW, bh, 6) : ctx.rect(x, y, barW, bh);
      ctx.fill();
    });
  }
  function drawAnalyticsCharts(ev) {
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push(dayKey(d.getTime()));
    }
    const counts = days.map(k => ev.filter(e => dayKey(e.t) === k).length);
    drawLineChart(document.getElementById('anLineChart'), counts, getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#F5F5F5');
    const byOp = {};
    ev.forEach(e => { byOp[e.op] = (byOp[e.op] || 0) + 1; });
    const entries = Object.entries(byOp).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const colors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
    drawBarChart(document.getElementById('anBarChart'), entries.map(e => e[0]), entries.map(e => e[1]), colors);
    const leg = document.getElementById('anLegend');
    if (leg) leg.innerHTML = entries.map((e, i) => `<span><i style="background:${colors[i]}"></i>${escapeHtml(e[0])} (${e[1]})</span>`).join('');
  }
  function drawDashMiniChart() {
    const ev = loadAnalytics().events || [];
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(dayKey(d.getTime())); }
    const counts = days.map(k => ev.filter(e => dayKey(e.t) === k).length);
    drawLineChart(document.getElementById('dashMiniChart'), counts, getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#F5F5F5');
  }

  function addLog(msg) {
    if (typeof msg === "string") { msg = msg.replace(/[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,}/g, "[TOKEN]").replace(/mfa\.[A-Za-z0-9_-]{80,}/g, "[TOKEN]"); }

    const body = document.getElementById('logBody');
    const div = document.createElement('div');
    div.className = 'log-line';
    div.innerHTML = `<span class="log-ts">[${new Date().toLocaleTimeString()}]</span>${escapeHtml(String(msg))}`;
    body.appendChild(div); body.scrollTop = body.scrollHeight;
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'\u0026amp;','<':'\u0026lt;','>':'\u0026gt;','"':'\u0026quot;',"'":'\u0026#39;'}[c])); }

  function switchTab(name) {
    playTone(440, 0.03);
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('tab-' + name)?.classList.add('active');
    document.querySelector('.nav-item[data-tab="' + name + '"]')?.classList.add('active');
    if (name === 'analytics' || name === 'dashboard') {
      setTimeout(() => { renderAnalytics(); drawDashMiniChart(); }, 40);
    }
  }
  window.switchTab = switchTab;

  function playTone(freq = 500, dur = 0.05) {
    if (!document.getElementById('setSounds')?.checked) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq; gain.gain.value = 0.03;
      osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + dur);
    } catch (e) {}
  }

  function showToast(objOrTitle, message = '', level = 'info') {
    if (!document.getElementById('setToasts')?.checked) return;
    let title = objOrTitle;
    if (typeof objOrTitle === 'object' && objOrTitle !== null) {
      title = objOrTitle.title || 'Info'; message = objOrTitle.message || ''; level = objOrTitle.level || 'info';
    }
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const kind = ['success', 'warn', 'stalker', 'info', 'error'].includes(level) ? level : 'info';
    const icons = {
      success: '<path d="m5 12 4 4L19 6"/>',
      warn: '<path d="M12 8v5m0 4h.01"/><path d="M10.3 4.8 2.8 18a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L13.7 4.8a2 2 0 0 0-3.4 0Z"/>',
      error: '<path d="m7 7 10 10M17 7 7 17"/>',
      stalker: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
      info: '<path d="M12 11v5m0-9h.01"/><circle cx="12" cy="12" r="9"/>'
    };
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.setAttribute('role', kind === 'warn' || kind === 'error' ? 'alert' : 'status');
    el.innerHTML = '<span class="toast-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[kind] + '</svg></span>' +
      '<div class="toast-content"><div class="toast-t"></div><div class="toast-m"></div></div>' +
      '<button type="button" class="toast-close" aria-label="Cerrar notificación"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m7 7 10 10M17 7 7 17"/></svg></button><span class="toast-progress" aria-hidden="true"></span>';
    el.querySelector('.toast-t').textContent = String(title || 'Info');
    const msg = el.querySelector('.toast-m');
    msg.textContent = String(message || '');
    if (!message) msg.hidden = true;
    const duration = kind === 'warn' || kind === 'error' ? 6000 : 4200;
    el.style.setProperty('--toast-duration', duration + 'ms');
    let timer, closing = false;
    function dismiss() {
      if (closing) return;
      closing = true;
      clearTimeout(timer);
      el.classList.add('toast-leaving');
      setTimeout(() => el.remove(), 220);
    }
    el.querySelector('.toast-close').addEventListener('click', dismiss);
    stack.appendChild(el);
    if (kind === 'stalker') playTone(880, 0.11);
    timer = setTimeout(dismiss, duration);
  }

  let selectedSavedIdx = null;
  let expandedSplashSavedIdx = null;

  function splashLoginAction() {
    const input = document.getElementById('splashManualToken');
    if (!input) return;
    const tok = String(input.value || '').trim();
    if (!tok) {
      input.focus();
      return;
    }
    loginFromManual('splashManualToken');
  }
  window.splashLoginAction = splashLoginAction;

  function openSplashLogin() {
    document.getElementById('splashPicker').classList.add('show');
    refreshSavedAccounts('splashTokenList');
  }

  const accountProfileCache = window.__accountProfileCache || (window.__accountProfileCache = {});
  const accountProfilePending = window.__accountProfilePending || (window.__accountProfilePending = {});
  let accountProfileQueue = Promise.resolve();

  const ACCOUNT_PRESENCE_LABELS = {
    online: "En línea",
    idle: "Ausente",
    dnd: "No molestar",
    invisible: "Invisible",
    offline: "Desconectado",
    unknown: "Estado no disponible"
  };

  // Compact status glyphs for the bottom-left dock. The shell badge stays black;
  // only the inner glyph changes shape and color with Discord presence.
  const presenceSvg = path => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="' + path + '"/></svg>';
  const ACCOUNT_PRESENCE_ICONS = {
    online: presenceSvg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'),
    idle: presenceSvg('M13.7 2.1A10 10 0 1 0 21.9 15 8.7 8.7 0 0 1 13.7 2.1z'),
    dnd: presenceSvg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M6 10.5h12v3H6z'),
    invisible: presenceSvg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10z'),
    offline: '', unknown: ''
  };

  function normalizeAccountPresence(value) {
    const status = String(value || "unknown").toLowerCase().trim();
    if (status === "do_not_disturb") return "dnd";
    return Object.prototype.hasOwnProperty.call(ACCOUNT_PRESENCE_LABELS, status) ? status : "unknown";
  }

  function updateAccountPresence(payload) {
    const rawStatus = typeof payload === "string" ? payload : (payload && payload.status);
    const state = normalizeAccountPresence(rawStatus);
    const label = ACCOUNT_PRESENCE_LABELS[state];
    window.__accountPresenceState = state;
    window.__accountPresenceLabel = label;

    const dockDot = document.getElementById("dockDot");
    if (dockDot) {
      const glyph = ACCOUNT_PRESENCE_ICONS[state] || "";
      dockDot.className = "dock-status-dot " + state;
      dockDot.innerHTML = glyph;
      dockDot.title = label;
      dockDot.setAttribute("aria-label", label);
      dockDot.setAttribute("aria-hidden", glyph ? "false" : "true");
    }

    document.querySelectorAll(".saved-account-card.current-account").forEach(card => {
      const avatar = card.querySelector(".saved-account-avatar");
      if (!avatar) return;
      let dot = avatar.querySelector(".saved-account-status-dot");
      const visible = ["online", "idle", "dnd", "invisible"].includes(state);
      if (!visible) {
        if (dot) dot.remove();
        return;
      }
      if (!dot) {
        dot = document.createElement("span");
        dot.className = "saved-account-status-dot";
        dot.setAttribute("role", "img");
        avatar.appendChild(dot);
      }
      dot.className = "saved-account-status-dot " + state;
      dot.innerHTML = ACCOUNT_PRESENCE_ICONS[state] || "";
      dot.title = label;
      dot.setAttribute("aria-label", label);
    });
  }
  window.updateAccountPresence = updateAccountPresence;
  updateAccountPresence(window.__accountPresenceState || "unknown");

  function accountMonthDate(start, months) {
    const monthIndex = start.getUTCMonth() + months;
    const year = start.getUTCFullYear() + Math.floor(monthIndex / 12);
    const month = ((monthIndex % 12) + 12) % 12;
    const day = start.getUTCDate();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay),
      start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds()));
  }

  function accountMilestoneBadges(profile) {
    const out = [];
    const nitro = profile && profile.premium_since ? new Date(profile.premium_since) : null;
    if (nitro && Number.isFinite(nitro.getTime())) {
      const days = Math.max(0, Math.floor((Date.now() - nitro.getTime()) / 86400000));
      const levels = [
        [30, "Bronce", "bronze"], [90, "Plata", "silver"], [180, "Oro", "gold"],
        [365, "Platino", "platinum"], [730, "Diamante", "diamond"],
        [1095, "Esmeralda", "emerald"], [1825, "Rubí", "ruby"], [2190, "Ópalo", "opal"]
      ];
      let current = null;
      levels.forEach(level => { if (days >= level[0]) current = level; });
      if (current) out.push({
        kind: "nitro",
        name: "Nitro " + current[1],
        url: "https://ik.imagekit.io/xys3wb0qo/badges/" + current[2] + ".png",
        tooltip: "Nivel Nitro: " + current[1] + " · " + days + " días"
      });
    }

    const boost = profile && profile.boost_since ? new Date(profile.boost_since) : null;
    if (boost && Number.isFinite(boost.getTime())) {
      const milestones = [
        [1, 1], [2, 2], [3, 3], [6, 4], [9, 5],
        [12, 6], [15, 7], [18, 8], [24, 9]
      ];
      let current = null;
      milestones.forEach(level => {
        if (accountMonthDate(boost, level[0]).getTime() <= Date.now()) current = level;
      });
      if (current) out.push({
        kind: "boost",
        name: "Server Boost " + current[0] + (current[0] === 1 ? " mes" : " meses"),
        url: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost" + current[1] + ".svg",
        tooltip: "Nivel Server Boost: " + current[0] + (current[0] === 1 ? " mes" : " meses")
      });
    }
    return out;
  }

  function isNitroBadge(badge) {
    const name = String(badge && badge.name || "").toLowerCase().trim();
    const url = String(badge && badge.url || "").toLowerCase();
    const kind = String(badge && badge.kind || "").toLowerCase();
    const tooltip = String(badge && badge.tooltip || "").toLowerCase().trim();
    // Early Supporter is a separate legacy badge, not a second Nitro plan badge.
    if (name.includes("early_supporter") || name.includes("early supporter")) return false;
    if (kind === "nitro" || url.includes("discordnitro.svg")) return true;
    if (/^(nitro|premium)(?:$|[\s_-])/.test(name)) return true;
    return /^(?:discord\s+)?nitro(?:\b|$)/.test(tooltip) && !tooltip.includes("supporter");
  }

  function accountBadgeItems(profile, options = {}) {
    if (!profile || !profile.ok) return [];
    const raw = Array.isArray(profile.badge_icons) ? profile.badge_icons : [];
    const ordinary = raw.filter(badge => !isNitroBadge(badge));
    const milestones = accountMilestoneBadges(profile);
    const evolvedNitro = milestones.find(badge => badge.kind === "nitro") || null;
    const boostMilestones = options && options.includeBoostMilestone === true
      ? milestones.filter(badge => badge.kind === "boost")
      : [];
    let nitroBadge = evolvedNitro;
    if (!nitroBadge && (Number(profile.nitro_type || 0) > 0 || profile.premium_since)) {
      nitroBadge = {
        kind: "nitro",
        name: "Nitro",
        url: "https://ik.imagekit.io/xys3wb0qo/discordnitro.svg",
        tooltip: "Discord Nitro"
      };
    }

    const unique = [];
    const seen = new Set();
    ordinary.forEach(badge => {
      const key = String(badge && (badge.name || badge.url) || "").toLowerCase();
      if (!key || seen.has(key) || isNitroBadge(badge)) return;
      seen.add(key);
      unique.push(badge);
    });
    if (nitroBadge) unique.push(nitroBadge);
    boostMilestones.forEach(badge => unique.push(badge));
    return unique;
  }

  function accountBadgeHtml(profile, className) {
    const badgeClass = className === "dock-mini-badge"
      ? "dock-mini-badge"
      : className === "splash-account-badge"
        ? "splash-account-badge"
        : "account-mini-badge";
    return accountBadgeItems(profile).map(badge => {
      const url = String(badge && badge.url || "");
      if (!/^https:\/\//i.test(url)) return "";
      const name = escapeHtml(badge.name || badge.tooltip || "Insignia");
      const tip = escapeHtml(badge.tooltip || badge.name || "Insignia de Discord");
      const kind = escapeHtml(badge.kind || "standard");
      return '<img class="' + badgeClass + '" data-badge-kind="' + kind + '" src="' + escapeHtml(url) + '" alt="' + name +
        '" title="' + tip + '" data-tip="' + tip + '" loading="lazy" decoding="async" onerror="this.hidden=true">';
    }).join("");
  }
  window.getAccountBadgeItems = accountBadgeItems;
  window.renderAccountBadgeHtml = accountBadgeHtml;

  function resolveAccountProfile(account) {
    const id = String(account && account.id || "");
    const token = String(account && account.token || "");
    if (!id || !token) return Promise.resolve(null);
    if (accountProfileCache[id]) return Promise.resolve(accountProfileCache[id]);
    if (accountProfilePending[id]) return accountProfilePending[id];

    const request = accountProfileQueue.then(() => pyApi("rich_profile", id, token));
    accountProfileQueue = request.then(() => undefined, () => undefined);
    const tracked = request.then(profile => {
      if (profile && profile.ok) accountProfileCache[id] = profile;
      return profile || null;
    }).catch(() => null);
    accountProfilePending[id] = tracked;
    tracked.then(() => {
      if (accountProfilePending[id] === tracked) delete accountProfilePending[id];
    });
    return tracked;
  }

  function formatSavedAccountLastSeen(value) {
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    const elapsed = Math.max(0, Date.now() - date.getTime());
    const days = Math.floor(elapsed / 86400000);
    const hours = Math.floor(elapsed / 3600000);
    if (days === 0 && hours === 0) return "Última sesión · hace un momento";
    if (days === 0) return "Última sesión · hace " + hours + " h";
    if (days === 1) return "Última sesión · ayer";
    if (days < 30) return "Última sesión · hace " + days + " días";
    return "Última sesión · " + date.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
  }
  function splashAddAccountMarkup() {
    return '<div class="splash-add-account-wrap" id="splashAddAccountWrap">' +
      '<button type="button" class="splash-add-account-trigger" onclick="toggleSplashAddAccount(event)" aria-label="Añadir cuenta" aria-expanded="false" title="Añadir cuenta">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' +
      '<input id="splashManualToken" class="sensitive" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="token" aria-label="Token de acceso" onkeydown="if(event.key===\'Enter\'&&!event.isComposing){event.preventDefault();splashLoginAction();}">' +
      '</div>';
  }
  function closeSplashAddAccount() {
    const box = document.getElementById("splashTokenList");
    const wrap = document.getElementById("splashAddAccountWrap");
    const trigger = wrap && wrap.querySelector(".splash-add-account-trigger");
    const input = document.getElementById("splashManualToken");
    if (wrap) wrap.classList.remove("is-open");
    if (box) box.classList.remove("has-add-open");
    if (trigger) {
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-label", "Añadir cuenta");
      trigger.title = "Añadir cuenta";
    }
    if (input) input.value = "";
  }
  window.closeSplashAddAccount = closeSplashAddAccount;
  function toggleSplashAddAccount(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const box = document.getElementById("splashTokenList");
    const wrap = document.getElementById("splashAddAccountWrap");
    if (!box || !wrap) return;
    if (wrap.classList.contains("is-open")) { closeSplashAddAccount(); return; }
    closeSplashSavedAccount();
    wrap.classList.add("is-open");
    box.classList.add("has-add-open");
    const trigger = wrap.querySelector(".splash-add-account-trigger");
    if (trigger) {
      trigger.setAttribute("aria-expanded", "true");
      trigger.setAttribute("aria-label", "Cerrar añadir cuenta");
      trigger.title = "Cerrar";
    }
    requestAnimationFrame(() => document.getElementById("splashManualToken")?.focus());
  }
  window.toggleSplashAddAccount = toggleSplashAddAccount;

  const splashAccountFlipAnimations = new WeakMap();

  function captureSplashSavedAccountLayout(box) {
    const snapshot = new Map();
    if (!box) return snapshot;
    box.querySelectorAll(".splash-saved-account, .splash-add-account-wrap").forEach(element => {
      const rect = element.getBoundingClientRect();
      const avatar = element.querySelector(".saved-account-avatar");
      const avatarRect = avatar ? avatar.getBoundingClientRect() : null;
      snapshot.set(element, {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        avatarRect: avatarRect ? {
          left: avatarRect.left, top: avatarRect.top,
          width: avatarRect.width, height: avatarRect.height
        } : null
      });
    });
    return snapshot;
  }

  function clearSplashFlipAnimation(element) {
    const entry = splashAccountFlipAnimations.get(element);
    if (!entry) return;
    splashAccountFlipAnimations.delete(element);
    try { entry.animation.cancel(); } catch (_) {}
    element.style.willChange = entry.previousWillChange;
    element.style.transformOrigin = entry.previousTransformOrigin;
  }

  function cancelSplashSavedAccountAnimations(box) {
    if (!box) return;
    box.querySelectorAll(".splash-saved-account, .splash-saved-account .saved-account-avatar, .splash-add-account-wrap")
      .forEach(clearSplashFlipAnimation);
  }

  function animateSplashFlipElement(element, fromTransform, toTransform, duration) {
    if (!element || typeof element.animate !== "function") return;
    clearSplashFlipAnimation(element);
    const previousWillChange = element.style.willChange;
    const previousTransformOrigin = element.style.transformOrigin;
    element.style.willChange = "transform";
    element.style.transformOrigin = "0 0";
    try {
      const animation = element.animate(
        [{ transform: fromTransform }, { transform: toTransform }],
        { duration, easing: "cubic-bezier(.22,1,.36,1)", fill: "both" }
      );
      const entry = { animation, previousWillChange, previousTransformOrigin };
      splashAccountFlipAnimations.set(element, entry);
      const cleanup = () => {
        if (splashAccountFlipAnimations.get(element) !== entry) return;
        splashAccountFlipAnimations.delete(element);
        element.style.willChange = previousWillChange;
        element.style.transformOrigin = previousTransformOrigin;
      };
      animation.addEventListener("finish", () => {
        cleanup();
        try { animation.cancel(); } catch (_) {}
      }, { once: true });
      animation.addEventListener("cancel", cleanup, { once: true });
    } catch (_) {
      element.style.willChange = previousWillChange;
      element.style.transformOrigin = previousTransformOrigin;
    }
  }

  function playSplashSavedAccountLayout(snapshot, box) {
    if (!snapshot || !snapshot.size || !box || !box.isConnected) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const Matrix = window.DOMMatrix || window.WebKitCSSMatrix;
    if (typeof Matrix !== "function" || typeof Element.prototype.animate !== "function") return;

    requestAnimationFrame(() => {
      if (!box.isConnected) return;
      const elements = [...box.querySelectorAll(".splash-saved-account, .splash-add-account-wrap")];
      const current = new Map();

      // Read every final rect first, before starting an animation or causing another layout.
      elements.forEach(element => {
        const rect = element.getBoundingClientRect();
        const avatar = element.querySelector(".saved-account-avatar");
        const avatarRect = avatar ? avatar.getBoundingClientRect() : null;
        current.set(element, {
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          avatarRect: avatarRect ? {
            left: avatarRect.left, top: avatarRect.top,
            width: avatarRect.width, height: avatarRect.height
          } : null
        });
      });

      elements.forEach(element => {
        const before = snapshot.get(element);
        const after = current.get(element);
        if (!before || !after || before.rect.width < 1 || before.rect.height < 1 ||
            after.rect.width < 1 || after.rect.height < 1) return;

        const dx = before.rect.left - after.rect.left;
        const dy = before.rect.top - after.rect.top;
        // The plus control has its own width transition; FLIP only moves it.
        const isAddControl = element.classList.contains("splash-add-account-wrap");
        const sx = isAddControl ? 1 : before.rect.width / after.rect.width;
        const sy = isAddControl ? 1 : before.rect.height / after.rect.height;
        if (![dx, dy, sx, sy].every(Number.isFinite)) return;
        if (Math.abs(dx) < .5 && Math.abs(dy) < .5 &&
            Math.abs(sx - 1) < .005 && Math.abs(sy - 1) < .005) return;

        const transformValue = getComputedStyle(element).transform;
        const endMatrix = transformValue === "none" ? new Matrix() : new Matrix(transformValue);
        const inverseMatrix = new Matrix().translate(dx, dy).scale(sx, sy).multiply(endMatrix);
        animateSplashFlipElement(element, inverseMatrix.toString(), endMatrix.toString(), 520);

        // Counter-scale the avatar so it retains its natural circle size while its card morphs.
        const avatar = element.querySelector(".saved-account-avatar");
        const oldAvatar = before.avatarRect;
        const newAvatar = after.avatarRect;
        if (!avatar || !oldAvatar || !newAvatar || oldAvatar.width < 1 || oldAvatar.height < 1 ||
            newAvatar.width < 1 || newAvatar.height < 1 || sx < .01 || sy < .01) return;

        const parentScreenLeft = before.rect.left + sx * (newAvatar.left - after.rect.left);
        const parentScreenTop = before.rect.top + sy * (newAvatar.top - after.rect.top);
        const localX = (oldAvatar.left - parentScreenLeft) / sx;
        const localY = (oldAvatar.top - parentScreenTop) / sy;
        const localScaleX = oldAvatar.width / (newAvatar.width * sx);
        const localScaleY = oldAvatar.height / (newAvatar.height * sy);
        if (![localX, localY, localScaleX, localScaleY].every(Number.isFinite)) return;
        const avatarInverse = new Matrix().translate(localX, localY).scale(localScaleX, localScaleY);
        animateSplashFlipElement(avatar, avatarInverse.toString(), new Matrix().toString(), 520);
      });
    });
  }

  function closeSplashSavedAccount(animate = true) {
    const picker = document.getElementById("splashPicker");
    const box = document.getElementById("splashTokenList");
    const snapshot = animate && expandedSplashSavedIdx !== null
      ? captureSplashSavedAccountLayout(box) : null;
    if (box) cancelSplashSavedAccountAnimations(box);
    expandedSplashSavedIdx = null;
    if (picker) picker.classList.remove("has-expanded");
    if (box) {
      box.classList.remove("has-expanded");
      box.querySelectorAll(".splash-saved-account").forEach(card => {
        card.classList.remove("expanded", "dimmed");
        card.setAttribute("aria-expanded", "false");
        const details = card.querySelector(".splash-account-expanded");
        if (details) details.setAttribute("aria-hidden", "true");
      });
      if (snapshot) playSplashSavedAccountLayout(snapshot, box);
    }
  }
  window.closeSplashSavedAccount = closeSplashSavedAccount;

  function syncSplashSavedAccountProfile(account, profile) {
    if (!account || !profile || !profile.ok) return;
    const id = String(account.id || profile.id || "");
    if (!id) return;
    const avatarUrl = String(profile.avatar || "").trim();
    account.avatar_url = /^https:\/\//i.test(avatarUrl) ? avatarUrl : "";
    const box = document.getElementById("splashTokenList");
    if (!box) return;
    box.querySelectorAll(".splash-saved-account").forEach(card => {
      if (String(card.dataset.accountId || "") !== id) return;
      const photo = card.querySelector(".saved-account-photo");
      if (photo && !/^https:\/\//i.test(avatarUrl)) {
        const oldImage = photo.querySelector("img.token-av");
        if (oldImage) oldImage.remove();
        const placeholder = photo.querySelector(".token-av-placeholder");
        if (placeholder) placeholder.hidden = false;
      }
      if (photo && /^https:\/\//i.test(avatarUrl)) {
        let image = photo.querySelector("img.token-av");
        let fallback = photo.querySelector(".token-av-placeholder");
        if (!image) {
          image = document.createElement("img");
          image.className = "token-av"; image.alt = "";
          image.loading = "lazy"; image.decoding = "async";
          photo.prepend(image);
        }
        if (!fallback) {
          fallback = document.createElement("span");
          fallback.className = "token-av-placeholder";
          fallback.setAttribute("aria-hidden", "true");
          fallback.textContent = String(account.username || account.global_name || "·").trim().charAt(0).toUpperCase() || "·";
          photo.appendChild(fallback);
        }
        fallback.hidden = true;
        image.hidden = false;
        image.onerror = () => { image.hidden = true; fallback.hidden = false; };
        if (image.getAttribute("src") !== avatarUrl) image.src = avatarUrl;
      }
      if (expandedSplashSavedIdx !== Number(card.dataset.idx)) return;
      const displayName = card.querySelector(".splash-account-display");
      const handle = card.querySelector(".splash-account-handle");
      const badgeRow = card.querySelector(".splash-account-badges");
      if (displayName && (profile.name || profile.global_name)) displayName.textContent = profile.name || profile.global_name;
      if (handle && profile.username) handle.textContent = "@" + profile.username;
      if (badgeRow) {
        badgeRow.innerHTML = accountBadgeHtml(profile, "splash-account-badge");
        badgeRow.classList.toggle("has-badges", !!badgeRow.innerHTML);
      }
    });
  }
  function toggleSplashSavedAccount(idx) {
    const index = Number(idx);
    const account = cachedSavedAccounts[index];
    if (!account) return;
    if (expandedSplashSavedIdx === index) { closeSplashSavedAccount(); return; }

    closeSplashAddAccount();
    const picker = document.getElementById("splashPicker");
    const box = document.getElementById("splashTokenList");
    const snapshot = captureSplashSavedAccountLayout(box);
    if (box) cancelSplashSavedAccountAnimations(box);

    expandedSplashSavedIdx = index;
    if (picker) picker.classList.add("has-expanded");
    if (box) {
      box.classList.add("has-expanded");
      box.querySelectorAll(".splash-saved-account").forEach(card => {
        const active = Number(card.dataset.idx) === index;
        card.classList.toggle("expanded", active);
        card.classList.toggle("dimmed", !active);
        card.setAttribute("aria-expanded", active ? "true" : "false");
        const details = card.querySelector(".splash-account-expanded");
        if (details) details.setAttribute("aria-hidden", active ? "false" : "true");
      });
      playSplashSavedAccountLayout(snapshot, box);
    }

    const id = String(account.id || "");
    const cached = accountProfileCache[id];
    if (cached) syncSplashSavedAccountProfile(account, cached);
    resolveAccountProfile(account).then(profile => syncSplashSavedAccountProfile(account, profile));
  }
  window.toggleSplashSavedAccount = toggleSplashSavedAccount;
  document.addEventListener("click", event => {
    const box = document.getElementById("splashTokenList");
    if (box && box.contains(event.target)) return;
    if (expandedSplashSavedIdx !== null) closeSplashSavedAccount();
    closeSplashAddAccount();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (expandedSplashSavedIdx !== null) closeSplashSavedAccount();
    closeSplashAddAccount();
  });

  function renderTokenCards(containerId, list) {
    const box = document.getElementById(containerId);
    if (!box) return;
    if (containerId === "splashTokenList") {
      closeSplashSavedAccount(false);
      closeSplashAddAccount();
    }
    if (!list || !list.length) {
      box.innerHTML = containerId === "splashTokenList" ? splashAddAccountMarkup() :
        '<div class="saved-accounts-empty">No hay cuentas guardadas</div>';
      if (containerId !== "splashTokenList") selectedSavedIdx = null;
      return;
    }
    const cards = list.map((account, idx) => {
      const username = String(account.username || account.global_name || account.name || "account").trim();
      const displayName = String(account.global_name || account.display_name || username).trim();
      const id = String(account.id || "");
      const isCurrent = !!id && id === String(window.__currentUserId || "");
      const cached = accountProfileCache[id];
      const avatarUrl = String((cached && cached.avatar) || account.avatar_url || "").trim();
      const initial = escapeHtml((displayName || username || "·").charAt(0).toUpperCase());
      const imageMarkup = /^https:\/\//i.test(avatarUrl) ?
        '<img class="token-av" src="' + escapeHtml(avatarUrl) + '" alt="" loading="lazy" decoding="async" onerror="this.hidden=true;var f=this.parentElement.querySelector(\'.token-av-placeholder\');if(f)f.hidden=false;">' : "";
      const avatar = '<span class="saved-account-photo">' + imageMarkup +
        '<span class="token-av-placeholder"' + (imageMarkup ? ' hidden' : '') + ' aria-hidden="true">' + initial + '</span></span>';
      const presenceState = normalizeAccountPresence(window.__accountPresenceState || "unknown");
      const presenceLabel = ACCOUNT_PRESENCE_LABELS[presenceState];
      const hasPresence = isCurrent && ["online", "idle", "dnd", "invisible"].includes(presenceState);
      const avatarMarkup = '<span class="saved-account-avatar">' + avatar +
        (hasPresence ? '<span class="saved-account-status-dot ' + presenceState + '" role="img" aria-label="' +
          escapeHtml(presenceLabel) + '" title="' + escapeHtml(presenceLabel) + '">' + (ACCOUNT_PRESENCE_ICONS[presenceState] || '') + '</span>' : '') +
        '</span>';
      if (containerId === "splashTokenList") {
        const lastSeen = formatSavedAccountLastSeen(account.last_login);
        const badges = cached ? accountBadgeHtml(cached, "splash-account-badge") : "";
        return '<div class="token-card saved-account-card splash-saved-account' + (isCurrent ? " current-account" : "") +
          '" data-idx="' + idx + '" data-account-id="' + escapeHtml(id) + '"' +
          ' role="button" tabindex="0" aria-expanded="false" aria-label="Mostrar cuenta ' + escapeHtml(username) + '"' +
          ' onclick="toggleSplashSavedAccount(' + idx + ')"' +
          ' onkeydown="if(event.key===&quot;Enter&quot;||event.key===&quot; &quot;){event.preventDefault();toggleSplashSavedAccount(' + idx + ')}"' +
          ' title="' + escapeHtml(username) + '">' + avatarMarkup +
          '<div class="splash-account-expanded" aria-hidden="true">' +
            '<button type="button" class="splash-account-close" onclick="event.stopPropagation();closeSplashSavedAccount()" onkeydown="event.stopPropagation()" aria-label="Cerrar">×</button>' +
            '<div class="splash-account-info">' +
              '<div class="splash-account-display">' + escapeHtml(displayName) + '</div>' +
              '<div class="splash-account-handle">@' + escapeHtml(username) + '</div>' +
              '<div class="splash-account-badges' + (badges ? ' has-badges' : '') + '">' + badges + '</div>' +
              (lastSeen ? '<div class="splash-account-last-seen">' + escapeHtml(lastSeen) + '</div>' : '') +
              '<div class="splash-account-actions">' +
                '<button type="button" class="splash-account-login" onclick="event.stopPropagation();useSavedAccount(' + idx + ')" onkeydown="event.stopPropagation()">entrar<span>_</span></button>' +
                '<button type="button" class="splash-account-remove" onclick="event.stopPropagation();deleteSavedAccount(' + idx + ')" onkeydown="event.stopPropagation()" title="Eliminar cuenta guardada" aria-label="Eliminar cuenta guardada">' +
                  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="m6 7 1 14h10l1-14M9 7V4h6v3"/></svg>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div></div>';
      }
      return '<div class="token-card saved-account-card' + (selectedSavedIdx === idx ? " selected" : "") +
        (isCurrent ? " current-account" : "") +
        '" data-idx="' + idx + '" data-account-id="' + escapeHtml(id) +
        (isCurrent ? '" aria-current="true"' : '"') +
        ' onclick="selectSavedAccount(' + idx + ')" ondblclick="useSavedAccount(' + idx + ')">' +
        avatarMarkup + '<span class="token-account-meta"><span class="token-account-name-row">' +
        '<span class="token-card-name">' + escapeHtml(username) + '</span>' +
        '<span class="token-account-badges">' + accountBadgeHtml(cached) + '</span>' +
        '</span></span><button type="button" class="token-card-x" onclick="event.stopPropagation(); deleteSavedAccount(' +
        idx + ')" title="Quitar cuenta" aria-label="Quitar cuenta">×</button></div>';
    }).join("");
    box.innerHTML = containerId === "splashTokenList" ? cards + splashAddAccountMarkup() : cards;
    if (containerId === "splashTokenList") {
      list.forEach(account => {
        if (!account || !account.id || !account.token) return;
        resolveAccountProfile(account).then(profile => syncSplashSavedAccountProfile(account, profile));
      });
    } else {
      list.forEach(account => {
        const id = String(account && account.id || "");
        if (!id || accountProfileCache[id]) return;
        resolveAccountProfile(account).then(profile => {
          if (!profile || !profile.ok) return;
          document.querySelectorAll('.saved-account-card[data-account-id="' + id + '"] .token-account-badges')
            .forEach(row => { row.innerHTML = accountBadgeHtml(profile); });
        });
      });
    }
  }
  function selectSavedAccount(idx) {
    selectedSavedIdx = idx;
    document.querySelectorAll('.token-card').forEach((el) => {
      el.classList.toggle('selected', Number(el.dataset.idx) === idx);
    });
  }
  window.selectSavedAccount = selectSavedAccount;

  async function refreshSavedAccounts(containerId) {
    const box = document.getElementById(containerId);
    if (box) box.innerHTML = containerId === 'splashTokenList' ? splashAddAccountMarkup() : 'Cargando cuentas guardadas...';
    cachedSavedAccounts = await pyApi('listar_cuentas_guardadas') || [];
    renderTokenCards(containerId, cachedSavedAccounts);
  }

  async function deleteSavedAccount(idx) {
    const acc = cachedSavedAccounts[idx];
    if (!acc || !acc.token) return;
    await pyApi('eliminar_cuenta_guardada', acc.token);
    cachedSavedAccounts = await pyApi('listar_cuentas_guardadas') || [];
    renderTokenCards('splashTokenList', cachedSavedAccounts);
    renderTokenCards('popoverTokenList', cachedSavedAccounts);
    addLog(`[KnownTokens] Cuenta eliminada: ${acc.username || acc.id}`);
  }


  let __accountSwitchSeq = 0;
  let __lastAccountSwitchAt = 0;
  let __accountSwitchTimer = null;

  function setAccountSwitchingState(active, label = "Cambiando cuenta...") {
    const banner = document.getElementById("switchBanner");
    const txt = document.getElementById("switchBannerText");
    const dockSub = document.getElementById("dockSub") || document.querySelector(".dock-sub");

    if (__accountSwitchTimer) {
      clearTimeout(__accountSwitchTimer);
      __accountSwitchTimer = null;
    }

    if (banner) {
      if (txt) txt.textContent = active ? label : "";
      else banner.textContent = active ? label : "";
      banner.classList.toggle("show", Boolean(active));
      banner.classList.toggle("is-visible", Boolean(active));
      banner.style.display = active ? "flex" : "none";
    }

    if (dockSub && active) {
      dockSub.dataset.prevText = dockSub.dataset.prevText || dockSub.textContent;
      dockSub.textContent = label;
    } else if (dockSub && dockSub.dataset.prevText) {
      dockSub.textContent = dockSub.dataset.prevText;
      delete dockSub.dataset.prevText;
    }

    if (active) {
      __accountSwitchTimer = setTimeout(() => setAccountSwitchingState(false), 12000);
    }
  }

  async function switchAccountSafe(token) {
    const now = Date.now();
    const remaining = Math.ceil((10000 - (now - __lastAccountSwitchAt)) / 1000);
    if (__lastAccountSwitchAt && remaining > 0) {
      if (typeof showToast === "function") showToast("Cuenta", "Podrás volver a cambiar en " + remaining + " s", "warn");
      return;
    }
    __lastAccountSwitchAt = now;
    const seq = ++__accountSwitchSeq;
    setAccountSwitchingState(true, "Cambiando cuenta...");
    try {
      const pop = document.getElementById("accountPopover");
      if (pop) pop.classList.remove("show");
      const res = await pyApi("iniciar_sesion", token, "");
      if (typeof res === "string" && res && res !== "ok") {
        addLog("Login: " + res);
        if (typeof showToast === "function") showToast("Login", res, "warn");
        if (seq === __accountSwitchSeq) setAccountSwitchingState(false);
        return res;
      }
    } catch (err) {
      addLog("Error cambiando cuenta: " + (err?.message || err));
      if (seq === __accountSwitchSeq) setAccountSwitchingState(false);
      if (typeof showToast === "function") showToast("Login", String(err?.message || err), "warn");
      return;
    }
  }

  async function useSavedAccount(idx) {
    const acc = cachedSavedAccounts[idx];
    if (!acc || !acc.token) return;
    addLog(`Iniciando sesión con ${acc.username || acc.id}...`);
    await switchAccountSafe(acc.token);
  }

  async function loginFromManual(inputId) {
    const tk = val(inputId);
    if (!tk) return showToast('Error', 'Pega un token manual', 'warn');
    addLog('Conectando gateway con token manual...');
    await switchAccountSafe(tk);
  }

  function toggleAccountPopover(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const pop = document.getElementById('accountPopover');
    const dock = document.querySelector('.account-dock');
    const spPop = document.getElementById('spotifyPopover');
    if (spPop) spPop.classList.remove('show');
    const willShow = !pop.classList.contains('show');
    pop.classList.toggle('show', willShow);
    if (willShow) {
      refreshSavedAccounts('popoverTokenList');
      requestAnimationFrame(() => positionFloating(pop, dock, true));
    }
  }
  document.addEventListener('click', (e) => {
    const wrap = document.querySelector('.account-dock-wrap');
    const pop = document.getElementById('accountPopover');
