    if (pop && pop.classList.contains('show')) {
      if (!(wrap && wrap.contains(e.target)) && !pop.contains(e.target)) pop.classList.remove('show');
    }
    const spPill = document.getElementById('spotifyDockPill');
    const spPop = document.getElementById('spotifyPopover');
    if (spPop && spPop.classList.contains('show')) {
      if (!(spPill && spPill.contains(e.target)) && !spPop.contains(e.target)) spPop.classList.remove('show');
    }
  });

  function globalGuildPreferenceKey() {
    const userId = String(window.__currentUserId || 'default');
    return 'codeinw_server_global_' + userId;
  }

  function updateGlobalGuildTrigger(guild) {
    const button = document.getElementById('globalGuildTrigger');
    const image = document.getElementById('globalGuildCurrentIcon');
    const fallback = document.getElementById('globalGuildFallback');
    const name = document.getElementById('globalGuildCurrentName');
    if (!button) return;
    const available = Array.isArray(window.__availableGuilds) && window.__availableGuilds.length > 0;
    button.disabled = !available;
    button.title = guild ? 'Servidor global: ' + guild.name : 'Seleccionar servidor global';
    button.setAttribute('aria-label', guild ? 'Servidor global: ' + guild.name : 'Seleccionar servidor global');
    if (name) name.textContent = guild ? (guild.name || 'Servidor sin nombre') : 'Selecciona un servidor';
    if (image) {
      if (guild && guild.icon_url) {
        image.onerror = () => {
          image.style.display = 'none';
          if (fallback) fallback.style.display = 'block';
        };
        image.src = guild.icon_url;
        image.style.display = 'block';
        if (fallback) fallback.style.display = 'none';
      } else {
        image.removeAttribute('src');
        image.style.display = 'none';
        if (fallback) fallback.style.display = 'block';
      }
    }
  }

  function renderGlobalGuildPicker(guilds, selectedId) {
    const list = document.getElementById('globalGuildList');
    const count = document.getElementById('globalGuildCount');
    if (!list) return;
    const items = Array.isArray(guilds) ? guilds : [];
    const selected = String(selectedId || window.__selectedGuildId || '');
    if (count) count.textContent = items.length + (items.length === 1 ? ' servidor disponible' : ' servidores disponibles');
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'global-guild-empty';
      empty.textContent = 'No hay servidores disponibles para esta cuenta.';
      list.appendChild(empty);
      updateGlobalGuildTrigger(null);
      return;
    }
    items.forEach((guild) => {
      const isActive = String(guild.id) === selected;
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'global-guild-option' + (isActive ? ' active' : '');
      option.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      option.addEventListener('click', () => window.selectGlobalGuild(guild.id));

      const iconWrap = document.createElement('span');
      iconWrap.className = 'global-guild-option-icon';
      if (guild.icon_url) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = guild.icon_url;
        image.onerror = () => {
          image.remove();
          const fallback = document.createElement('span');
          fallback.className = 'global-guild-option-fallback';
          fallback.textContent = String(guild.name || '?').slice(0, 2).toUpperCase();
          iconWrap.appendChild(fallback);
        };
        iconWrap.appendChild(image);
      } else {
        const fallback = document.createElement('span');
        fallback.className = 'global-guild-option-fallback';
        fallback.textContent = String(guild.name || '?').slice(0, 2).toUpperCase();
        iconWrap.appendChild(fallback);
      }

      const copy = document.createElement('span');
      copy.className = 'global-guild-option-copy';
      const name = document.createElement('strong');
      name.textContent = guild.name || 'Servidor sin nombre';
      const meta = document.createElement('small');
      meta.textContent = (Number(guild.member_count) ? Number(guild.member_count).toLocaleString() + ' miembros' : 'Servidor') + ' · ' + String(guild.id);
      copy.append(name, meta);

      const check = document.createElement('span');
      check.className = 'global-guild-option-check';
      check.textContent = isActive ? '✓' : '';
      option.append(iconWrap, copy, check);
      list.appendChild(option);
    });
    updateGlobalGuildTrigger(items.find(g => String(g.id) === selected) || items[0]);
  }

  function positionGlobalGuildPopover() {
    const button = document.getElementById('globalGuildTrigger');
    const popover = document.getElementById('globalGuildPopover');
    if (!button || !popover || !popover.classList.contains('show')) return;
    const rect = button.getBoundingClientRect();
    const width = Math.min(310, window.innerWidth - 24);
    popover.style.width = width + 'px';
    const popWidth = popover.offsetWidth || width;
    const popHeight = popover.offsetHeight || 300;
    let left = rect.right + 10;
    if (left + popWidth > window.innerWidth - 12) left = Math.max(12, rect.left - popWidth - 10);
    let top = rect.top;
    if (top + popHeight > window.innerHeight - 12) top = Math.max(12, window.innerHeight - popHeight - 12);
    popover.style.left = Math.round(left) + 'px';
    popover.style.top = Math.round(top) + 'px';
  }

  window.closeGlobalGuildPopover = function() {
    const popover = document.getElementById('globalGuildPopover');
    const trigger = document.getElementById('globalGuildTrigger');
    if (popover) {
      popover.classList.remove('show');
      popover.setAttribute('aria-hidden', 'true');
    }
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  };

  window.toggleGlobalGuildPopover = function(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const popover = document.getElementById('globalGuildPopover');
    const trigger = document.getElementById('globalGuildTrigger');
    if (!popover || !trigger || trigger.disabled) return;
    const open = !popover.classList.contains('show');
    document.getElementById('accountPopover')?.classList.remove('show');
    document.getElementById('spotifyPopover')?.classList.remove('show');
    popover.classList.toggle('show', open);
    popover.setAttribute('aria-hidden', open ? 'false' : 'true');
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      renderGlobalGuildPicker(window.__availableGuilds || [], window.__selectedGuildId);
      requestAnimationFrame(positionGlobalGuildPopover);
    }
  };

  window.selectGlobalGuild = async function(guildId) {
    const guilds = Array.isArray(window.__availableGuilds) ? window.__availableGuilds : [];
    const guild = guilds.find(g => String(g.id) === String(guildId));
    if (!guild) return;
    const button = document.getElementById('globalGuildTrigger');
    if (button) button.disabled = true;
    try {
      const result = await pyApi('seleccionar_servidor', String(guild.id));
      if (result && typeof result === 'object' && result.ok === false) {
        throw new Error(result.message || 'No se pudo cambiar el servidor');
      }
      if (typeof result === 'string' && result.toLowerCase() !== 'ok') {
        throw new Error(result);
      }
      window.__selectedGuildId = String(guild.id);
      try { localStorage.setItem(globalGuildPreferenceKey(), String(guild.id)); } catch (_) {}
      const selector = document.getElementById('guildSelect');
      if (selector) selector.value = String(guild.id);
      const hbGuild = document.getElementById('hbGuildId');
      if (hbGuild) hbGuild.value = String(guild.id);
      document.querySelectorAll('.guild-chip').forEach(chip => chip.classList.toggle('active', chip.dataset.guildId === String(guild.id)));
      renderGlobalGuildPicker(guilds, guild.id);
      window.closeGlobalGuildPopover();
      if (typeof showToast === 'function') showToast('Servidor global', guild.name + ' seleccionado', 'success');
      if (typeof addLog === 'function') addLog('Servidor global seleccionado: ' + guild.name);
    } catch (error) {
      if (typeof showToast === 'function') showToast('Servidor global', error.message || String(error), 'warn');
    } finally {
      if (button) button.disabled = !guilds.length;
    }
  };

  document.addEventListener('click', (event) => {
    const popover = document.getElementById('globalGuildPopover');
    const trigger = document.getElementById('globalGuildTrigger');
    if (popover && popover.classList.contains('show') &&
        !(trigger && trigger.contains(event.target)) && !popover.contains(event.target)) {
      window.closeGlobalGuildPopover();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') window.closeGlobalGuildPopover();
  });
  window.addEventListener('resize', () => window.closeGlobalGuildPopover());

  function actualizar_estado_ui(data) {
    try {
      if (data && data.nitro != null) {
        if (window.__lastNitro != null && window.__lastNitro !== data.nitro) {
          showToast('Nitro', data.nitro, 'info');
          addLog('nitro · ' + data.nitro);
        }
        window.__lastNitro = data.nitro;
      }
    } catch (_) {}

    try {
      data = data || {};
      const splash = document.getElementById('splashScreen');
      if (splash) { splash.classList.add('hidden'); splash.style.display = 'none'; }
      if (typeof setAccountSwitchingState === 'function') setAccountSwitchingState(false);
      const sb = document.getElementById('switchBanner');
      if (sb) { sb.classList.remove('show'); sb.classList.remove('is-visible'); sb.style.display = 'none'; }
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      const sp = document.getElementById('statusPill');
      if (sp) { sp.textContent = data.status || 'ONLINE'; sp.classList.add('ok'); }
      var _dn = (data.display_name || data.username || '—').replace(/#0$/, ''); var _un = (data.username || '—').replace(/#0$/, ''); setTxt('heroName', _dn);
      const av = document.getElementById('heroAvatar');
      if (av && data.avatar_url) { av.src = data.avatar_url; av.style.visibility = 'visible'; }
      const bn = document.getElementById('heroBanner');
      if (bn) {
        if (data.banner_url) bn.style.backgroundImage = `url("${data.banner_url}")`;
        else if (data.avatar_url) bn.style.backgroundImage = `url("${data.avatar_url}")`;
      }
      // Bottom-left account dock: use real presence only when the backend provides it.
      // Otherwise the dot means the app session is connected, never a guessed DND state.
      const dockUsername = (data.username || 'Sin cuenta').replace(/#0$/, '');
      setTxt('dockName', dockUsername);
      setTxt('dockSub', '');
      const profileUid = String(data.user_id || data.id || '');
      window.__currentUserId = profileUid;
      if (typeof window.updateAccountPresence === 'function') {
        window.updateAccountPresence(data.discord_status || data.presence_status || 'unknown');
      }
      const dockDot = document.getElementById('dockDot');
      if (dockDot) {
        const st = (data.discord_status || data.presence_status || 'online').toLowerCase();
        const cls = st === 'idle' ? 'idle' : st === 'dnd' ? 'dnd' : (st === 'offline' || st === 'invisible') ? 'offline' : 'online';
        const icons = {
          online: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/></svg>',
          idle: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z" transform="rotate(-15 12 12)"/></svg>',
          dnd: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><rect x="6" y="11" width="12" height="2" rx="1" fill="#000"/></svg>',
          offline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/></svg>'
        };
        dockDot.className = 'dock-status-dot ' + cls;
        dockDot.innerHTML = icons[cls] || icons.online;
        dockDot.title = st.charAt(0).toUpperCase() + st.slice(1);
      }
      const profileSequence = (window.__richProfileSequence || 0) + 1;
      window.__richProfileSequence = profileSequence;
      window.__currentRichProfile = null;
      const dockBadges = document.getElementById('dockBadges');
      if (dockBadges) dockBadges.innerHTML = '';
      const profileApi = window.pywebview && window.pywebview.api;
      if (profileUid && profileApi && typeof profileApi.rich_profile === 'function') {
        const profilePromise = Promise.resolve(profileApi.rich_profile(profileUid));
        window.__currentProfilePromise = profilePromise;
        profilePromise.then(profile => {
          if (profileSequence !== window.__richProfileSequence ||
              String(window.__currentUserId || '') !== profileUid) return;
          if (!profile || !profile.ok) return;
          window.__currentRichProfile = profile;
          if (dockBadges && dockBadges.isConnected) {
            if (typeof window.renderAccountBadgeHtml === 'function') {
              dockBadges.innerHTML = window.renderAccountBadgeHtml(profile, 'dock-mini-badge');
            } else {
              dockBadges.innerHTML = '';
            }
          }
          window.dispatchEvent(new CustomEvent('codeinw:rich-profile', { detail: profile }));
        }).catch(error => {
          console.warn('[profile] No se pudo cargar el perfil de la cuenta activa:', error);
        }).finally(() => {
          if (window.__currentProfilePromise === profilePromise) window.__currentProfilePromise = null;
        });
      }
      const dav = document.getElementById('dockAvatar');
      if (dav && data.avatar_url) { dav.src = data.avatar_url; dav.style.display = 'block'; dav.style.opacity = '1'; }
      if (typeof setNitroVisuals === 'function') setNitroVisuals(data);
      setTxt('statFriends', data.friends_count ?? 0);
      setTxt('statDms', data.dms_count ?? 0);
      setTxt('statTasks', window.__activeTaskCount || 0);
      setTxt('dashEmail', data.email || '—');
      setTxt('dashPhone', data.phone || data.phone_number || '—');
      document.getElementById('dashEmail')?.classList.add('streamer-blur', 'always-blur');
      document.getElementById('dashPhone')?.classList.add('streamer-blur', 'always-blur');
      setTxt('dashMfa', data.mfa_enabled === true ? 'Activada' : (data.mfa_enabled === false ? 'Desactivada' : 'Desconocida'));
      setTxt('dashVerified', data.verified === true ? 'Sí' : (data.verified === false ? 'No' : '—'));
      setTxt('dashId', data.user_id || '—');
      const heroMeta = document.getElementById('heroMeta');
      if (heroMeta) {
        const safeEmail = escapeHtml(data.email || 'Oculto');
        heroMeta.innerHTML = `ID: ${escapeHtml(data.user_id || '—')} • Creada: ${escapeHtml(data.created_at || '—')} • Usuario: @${escapeHtml(_un)} · 2FA: ${data.mfa_enabled === true ? 'Activada' : data.mfa_enabled === false ? 'Desactivada' : 'Desconocida'} · Email: <span class="streamer-blur account-email-reveal" tabindex="0">${safeEmail}</span>`;
      }
      window.__currentUserId = String(data.user_id || '');
      window.__availableGuilds = Array.isArray(data.guilds) ? data.guilds.slice() : [];
      window.dispatchEvent(new CustomEvent('codeinw:guilds', {detail: window.__availableGuilds}));
      let selectedGuild = String(data.selected_guild || '');
      try {
        const savedGuild = localStorage.getItem(globalGuildPreferenceKey()) || '';
        if (savedGuild && window.__availableGuilds.some(g => String(g.id) === savedGuild)) {
          selectedGuild = savedGuild;
          if (savedGuild !== String(data.selected_guild || '')) {
            Promise.resolve(pyApi('seleccionar_servidor', savedGuild)).catch(() => {});
          }
        }
      } catch (_) {}
      window.__selectedGuildId = selectedGuild;
      renderGlobalGuildPicker(window.__availableGuilds, selectedGuild);
      const sel = document.getElementById('guildSelect');
      const strip = document.getElementById('guildStrip');
      if (sel) sel.innerHTML = '';
      if (strip) strip.innerHTML = '';
      (data.guilds || []).forEach(g => {
        if (sel) {
          const opt = document.createElement('option');
          opt.value = g.id;
          opt.textContent = `${g.name} (${g.member_count})`;
          if (String(g.id) === selectedGuild) opt.selected = true;
          sel.appendChild(opt);
        }
        if (strip) {
          const chip = document.createElement('div');
          chip.className = 'guild-chip' + (String(g.id) === selectedGuild ? ' active' : '');
          chip.dataset.guildId = String(g.id);
          chip.onclick = () => {
            if (sel) sel.value = g.id;
            if (typeof onGuildChange === 'function') onGuildChange();
            document.querySelectorAll('.guild-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
          };
          const iconHtml = g.icon_url
            ? `<img src="${escapeHtml(g.icon_url)}" alt="">`
            : `<div class="guild-fallback">${escapeHtml((g.name || '?').slice(0, 2).toUpperCase())}</div>`;
          chip.innerHTML = `${iconHtml}<span style="font-size:12px;font-weight:500">${escapeHtml(g.name)}</span>`;
          strip.appendChild(chip);
        }
      });
      const hbG = document.getElementById('hbGuildId');
      if (hbG) hbG.value = selectedGuild || '';
      if (typeof addLog === 'function') addLog(`Conectado como ${data.username || data.user_id || 'user'}`);
      if (typeof showToast === 'function') showToast('Conectado', data.username || '', 'success');
    } catch (err) {
      console.error('actualizar_estado_ui', err);
      try { addLog('UI update error: ' + (err && err.message ? err.message : err)); } catch (_) {}
    }
  }
  window.actualizar_estado_ui = actualizar_estado_ui;

  function onLoginFailed(data) {
    data = data || {};
    if (typeof setAccountSwitchingState === 'function') setAccountSwitchingState(false);
    const msg = data.error || data.message || 'Error de conexión';
    if (typeof addLog === 'function') addLog('[Auth] Fallo: ' + msg);
    if (typeof showToast === 'function') showToast('Login fallido', msg, 'warn');
    // Keep splash visible for first login so user can retry
    const splash = document.getElementById('splashScreen');
    if (splash && !document.getElementById('statusPill')?.classList.contains('ok')) {
      splash.classList.remove('hidden');
      splash.style.display = '';
    }
  }
  window.onLoginFailed = onLoginFailed;


  async function disconnectSession(showSplash = false) {
    await pyApi('desconectar_sesion');
    resetSessionUiState();
    document.getElementById('accountPopover').classList.remove('show');
    const sp = document.getElementById('statusPill'); sp.textContent = 'OFFLINE'; sp.className = 'pill-mini';
    const dockDot = document.getElementById('dockDot');
    if (dockDot) {
      dockDot.className = 'dock-status-dot offline';
      dockDot.title = 'Sin sesión';
      dockDot.setAttribute('aria-label', 'Sin sesión');
    }
    document.getElementById('dockSub').textContent = '';
    window.__currentUserId = null;
    if (typeof window.updateAccountPresence === 'function') window.updateAccountPresence('unknown');
    window.__richProfileSequence = (window.__richProfileSequence || 0) + 1;
    window.__currentRichProfile = null;
    window.__currentProfilePromise = null;
    const dockBadges = document.getElementById('dockBadges'); if (dockBadges) dockBadges.innerHTML = '';
    window.dispatchEvent(new CustomEvent('codeinw:account-offline'));
    if (showSplash) document.getElementById('splashScreen').classList.remove('hidden');
    addLog('Sesión desconectada');
  }

  async function addCagaPalosUser() {
    const uid = val('cpAddUid');
    if (!uid || !/^\d+$/.test(uid)) return showToast('Error', 'Ingresa un ID numérico válido', 'warn');
    if (cpUsers.some(u => u.id === uid)) return showToast('Aviso', 'Ese usuario ya está en la lista', 'warn');
    let info = userCache[uid] || await pyApi('obtener_info_usuario', uid);
    if (!info || !info.found) info = { id: uid, display_name: `ID ${uid}`, username: uid, avatar_url: '' };
    else userCache[uid] = info;
    cpUsers.push(info);
    document.getElementById('cpAddUid').value = '';
    document.getElementById('pv-cpAddUid').classList.remove('show');
    renderCagaPalosUsers();
    addLog(`[CagaPalos] Agregado: ${info.display_name} (${info.id})`);
  }

  function removeCagaPalosUser(uid) { cpUsers = cpUsers.filter(u => u.id !== uid); renderCagaPalosUsers(); }
  function clearCagaPalosUsers() { cpUsers = []; renderCagaPalosUsers(); }

  function renderCagaPalosUsers() {
    const box = document.getElementById('cpUserList');
    if (!cpUsers.length) { box.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:6px 2px">No hay usuarios agregados.</div>'; return; }
    box.innerHTML = cpUsers.map(u => `
      <div class="cp-user-card">
        <div class="cp-user-left">
          ${u.avatar_url ? `<img class="cp-av" src="${escapeHtml(u.avatar_url)}" alt="">` : `<div class="cp-av"></div>`}
          <div style="min-width:0">
            <div style="font-weight:600;color:#fff;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(u.display_name || u.username)}</div>
            <div style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono)">${escapeHtml(u.id)}</div>
          </div>
        </div>
        <button class="pm-btn" onclick="removeCagaPalosUser('${escapeHtml(u.id)}')" title="Quitar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
      </div>`).join('');
  }

  function syncCagaPalos(active) {
    const nicks = val('cpNickList').split(',').map(s => s.trim()).filter(Boolean);
    runCmd('cagapalos_sync', JSON.stringify({
      active, targets: cpUsers.map(u => u.id),
      mute: document.getElementById('cpMute').checked, deaf: document.getElementById('cpDeaf').checked,
      kick: document.getElementById('cpKick').checked, nick: document.getElementById('cpNick').checked,
      nick_text: nicks[0] || 'caga palos', nick_list: nicks,
      nick_rotate_sec: parseFloat(val('cpRotateSec')) || 5,
      chat_blacklist: document.getElementById('cpChat').checked,
    }));
  }

  async function addStalkerUser() {
    const uid = val('stalkerUid');
    if (!uid || !/^\d+$/.test(uid)) return showToast('Error', 'Ingresa un ID numérico válido', 'warn');
    await runCmd('stalker_add', uid);
    let info = userCache[uid] || await pyApi('obtener_info_usuario', uid);
    if (!info || !info.found) info = { id: uid, display_name: `ID ${uid}`, username: uid, avatar_url: '' };
    if (!stalkerUsers.some(u => u.id === uid)) { stalkerUsers.push(info); renderStalkerUsers(); }
    document.getElementById('stalkerUid').value = ''; document.getElementById('pv-stalkerUid').classList.remove('show');
  }

  function clearStalkerUsers() { stalkerUsers = []; renderStalkerUsers(); runCmd('stalker_clear'); }
  function renderStalkerUsers() {
    const box = document.getElementById('stalkerUsersList');
    if (!stalkerUsers.length) { box.innerHTML = ''; return; }
    box.innerHTML = stalkerUsers.map(u => `
      <div class="cp-user-card">
        <div class="cp-user-left">
          ${u.avatar_url ? `<img class="cp-av" src="${escapeHtml(u.avatar_url)}" alt="">` : `<div class="cp-av"></div>`}
          <div style="min-width:0"><div style="font-weight:600;color:#fff;font-size:12.5px">${escapeHtml(u.display_name || u.username)}</div><div style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono)">${escapeHtml(u.id)}</div></div>
        </div>
        <span class="btn primary sm">ON</span>
      </div>`).join('');
  }

  /* setRateLimitStatus: single definition below */

  function setDmProgress(p) {
    const wrap = document.getElementById('dmProgWrap'), fill = document.getElementById('dmProgFill'), lbl = document.getElementById('dmProgLabel'), cnt = document.getElementById('dmProgCounts'), eta = document.getElementById('dmProgEta');
    if (!p) return;
    if (p.active || p.total > 0) wrap.classList.add('show');
    if (typeof p.deleted === 'number' && p.deleted > (window.__lastDelSeen || 0)) {
      bumpDeleted(p.deleted - (window.__lastDelSeen || 0));
      window.__lastDelSeen = p.deleted;
    }
    if (p.active === false) window.__lastDelSeen = 0;
    if (p.scanning) { lbl.textContent = 'Escaneando historial del DM...'; fill.style.width = '15%'; cnt.textContent = 'Calculando total...'; eta.textContent = 'ETA: --'; return; }
    const pct = p.total > 0 ? Math.min(100, Math.round((p.deleted / p.total) * 100)) : 0;
    lbl.textContent = p.active ? `Borrando mensajes (${pct}%)` : `Completado (${pct}%)`;
    fill.style.width = `${pct}%`; cnt.textContent = `Borrados: ${p.deleted} / ${p.total} • Falta: ${p.remaining}`; eta.textContent = `ETA: ${p.eta || '0s'}`;
  }

  function actualizar_tasks_ui(tasks) {
    window.__activeTaskCount = (tasks || []).length;
    const st = document.getElementById('statTasks'); if (st) st.textContent = window.__activeTaskCount;
    const badge = document.getElementById('tasksBadge');
    if (badge) {
      badge.textContent = window.__activeTaskCount;
      badge.style.display = window.__activeTaskCount ? 'inline-flex' : 'none';
      badge.classList.toggle('pulse', window.__activeTaskCount > 0);
      badge.classList.toggle('show', window.__activeTaskCount > 0);
    }
    const list = document.getElementById('tasksList');
    if (!list) return;
    if (!tasks.length) { list.innerHTML = '<div class="card" style="color:var(--text-dim)">No hay tareas activas.</div>'; return; }
    list.innerHTML = tasks.map(t => `<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-weight:600">${escapeHtml(t.name)}</div><div style="font-size:11.5px;color:var(--text-dim)">${escapeHtml(t.detail)}</div></div><button class="btn danger sm" onclick="runCmd('stop_task', '${escapeHtml(t.id)}')">Detener</button></div>`).join('');
  }

  function agregar_ghost_log(entry) {
    ghostCount++; const box = document.getElementById('ghostLogList'); const div = document.createElement('div');
    div.style.cssText = 'border-bottom:1px solid rgba(255,255,255,0.06);padding:7px 0';
    div.innerHTML = `<strong>[${escapeHtml(entry.type)}]</strong> ${escapeHtml(entry.author)} <span style="color:#666">${escapeHtml(entry.time)}</span><br><span style="color:#e4e4e7">${escapeHtml(entry.content)}</span>`;
    box.prepend(div);
  }
  function clearGhostLogs() { ghostCount = 0; document.getElementById('ghostLogList').innerHTML = ''; }

  function stalkerAlert(info) {
    const box = document.getElementById('stalkerAlertsBox'); const div = document.createElement('div');
    div.style.cssText = 'padding:7px 10px;border-left:2px solid #f43f5e;background:rgba(244,63,94,0.1);margin-top:6px;border-radius:6px';
    div.textContent = `[${new Date().toLocaleTimeString()}] ${info.user}: ${info.event}`; box.prepend(div);
  }

  function onGuildChange() { const selector = document.getElementById('guildSelect'); if (selector && window.selectGlobalGuild) window.selectGlobalGuild(selector.value); }
  function openBackupsFolder() { pyApi('abrir_carpeta_backups'); }
  function stopAllTasks() { runCmd('stop'); }
  function startElevator() { runCmd('elevator_start', JSON.stringify({ targets: val('vcLoopTargets').split(',').map(s => s.trim()).filter(Boolean), channels: val('vcLoopChannels').split(',').map(s => s.trim()).filter(Boolean) })); }
  function startPingPong() { const chs = val('vcLoopChannels').split(',').map(s => s.trim()).filter(Boolean); runCmd('pingpong_start', JSON.stringify({ targets: val('vcLoopTargets').split(',').map(s => s.trim()).filter(Boolean), ch_a: chs[0] || 0, ch_b: chs[1] || 0 })); }
  async function refreshVoiceSpy() {
    const list = await pyApi('listar_canales_voz', '') || []; const box = document.getElementById('voiceSpyBox');
    if (!list.length) { box.innerHTML = '<span>No hay canales de voz disponibles.</span>'; return; }
    box.innerHTML = list.map(vc => `<div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:rgba(255,255,255,0.02)"><div style="font-weight:600;color:#fff;margin-bottom:6px"># ${escapeHtml(vc.name)} (${vc.members.length})</div>${vc.members.map(m => `<div style="font-size:11.5px;color:var(--text-dim);margin-top:3px">• ${escapeHtml(m.name)} ${m.mute?'[M]':''}${m.deaf?'[D]':''}${m.stream?'[LIVE]':''}</div>`).join('') || '<div style="font-size:11px;color:var(--text-muted)">Vacío</div>'}</div>`).join('');
  }
  function startDmClean() { runCmd('clear_dm', `${val('dmTargetId')}|${val('dmDelay')||'800'}|${document.getElementById('dmBackupTxt').checked?'1':'0'}|${val('dmKeyword')}|${document.getElementById('dmBackupHtml').checked?'1':'0'}`); }
  async function inspectUser() {
    const r = await pyApi('inspeccionar_usuario', val('inspUid')); const box = document.getElementById('inspResult');
    if (!r || !r.found) { box.textContent = r?.error || 'No encontrado'; return; }
    box.innerHTML = `<div style="display:flex;gap:12px;align-items:center;padding:10px;border:1px solid var(--border);border-radius:12px;background:rgba(255,255,255,0.025)"><img src="${escapeHtml(r.avatar_url)}" style="width:52px;height:52px;border-radius:50%;border:1.5px solid var(--accent)"><div><strong style="color:#fff">${escapeHtml(r.global_name)} (@${escapeHtml(r.username)})</strong><br>ID: ${escapeHtml(r.id)} • Creada: ${escapeHtml(r.created_at)}<br>En común: ${(r.mutual_guilds||[]).join(', ') || 'Ninguno'}</div></div>`;
  }
  async function checkTokensBatch() {
    const res = await pyApi('verificar_tokens_lote', val('checkerInput')) || []; const box = document.getElementById('checkerResult');
    box.innerHTML = res.map(x => x.valid ? `<div style="color:#4ade80">[OK] ${escapeHtml(x.username)} • Nitro:${escapeHtml(x.nitro)} • ${escapeHtml(x.token_preview)}</div>` : `<div style="color:#f87171">[DEAD] ${escapeHtml(x.token_preview)}</div>`).join('');
  }

  function toggleStreamerMode() { document.body.classList.toggle('streamer-mode'); document.getElementById('streamerBtn')?.classList.toggle('active'); }
  function toggleSidebarIcons(forceSvg) { const cur = document.documentElement.getAttribute('data-icons'); const next = typeof forceSvg === 'boolean' ? (forceSvg ? 'svg' : 'dot') : (cur === 'svg' ? 'dot' : 'svg'); document.documentElement.setAttribute('data-icons', next); const chk = document.getElementById('setIconsSvg'); if (chk) chk.checked = (next === 'svg'); savePrefs(); }
  function toggleSidebarIconsOnly(on) { document.documentElement.setAttribute('data-sidebar-mode', on ? 'icons' : 'full'); savePrefs(); }
