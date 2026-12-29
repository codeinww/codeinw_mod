
  const val = (id) => (document.getElementById(id)?.value || '').trim();
  let ghostCount = 0, cpUsers = [], stalkerUsers = [], cachedSavedAccounts = [], hbMode = 'api', hbActiveLive = false;
  let lastSpotifyText = '';
  let bgMode = localStorage.getItem('codeinw_pt_mode') || localStorage.getItem('codeinw_bg_mode') || 'rain';
  const previewTimers = {}, userCache = {};

  const hbDotsEl = document.getElementById('hbDots');
  const cpHbDotsEl = document.getElementById('cpHbDots');
  if (hbDotsEl) { for (let i = 0; i < 14; i++) hbDotsEl.appendChild(document.createElement('i')); }
  if (cpHbDotsEl) { for (let i = 0; i < 14; i++) cpHbDotsEl.appendChild(document.createElement('i')); }

  const __artCache = {}; // track_id -> url
  let __playbackClock = null; // {key, position, duration, playing, at}
  let __artLoadToken = 0;

  function __fmtMs(ms) {
    ms = Math.max(0, ms|0); const s = Math.floor(ms/1000);
    return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
  }

  function __paintSpotifyProgress() {
    const bar = document.getElementById('spProgress');
    const t0 = document.getElementById('spTimeCur');
    if (__playbackClock && bar) {
      const p = __playbackClock;
      const ms = p.position + (p.playing ? (performance.now() - p.at) : 0);
      const pct = p.duration > 0 ? Math.max(0, Math.min(100, ms / p.duration * 100)) : 0;
      bar.style.width = pct + '%';
      if (t0) t0.textContent = __fmtMs(ms);
    }
    requestAnimationFrame(__paintSpotifyProgress);
  }
  requestAnimationFrame(__paintSpotifyProgress);

  function actualizar_spotify_ui(sp) {
    const pill = document.getElementById('spotifyDockPill');
    const txt = document.getElementById('spotifyDockText');
    const dockArtist = document.getElementById('spotifyDockArtist');
    const dockArt = document.getElementById('spotifyDockArt');
    const dockArtPlaceholder = document.getElementById('spotifyDockArtPlaceholder');
    const dot = document.getElementById('spotifyDot');
    const popTrack = document.getElementById('spPopTrack');
    const popArtist = document.getElementById('spPopArtist');
    const popStatus = document.getElementById('spPopStatus');
    const popSource = document.getElementById('spPopSource');
    const playBtn = document.getElementById('spPlayBtn');
    if (!pill || !txt) return;
    if (sp && (sp.listening || sp.playing || sp.track) && (sp.track || sp.artist || sp.title)) {
      const track = sp.track || sp.title || 'Spotify';
      const artist = sp.artist || '';
      const label = artist ? `${track} — ${artist}` : track;
      lastSpotifyText = label;
      txt.textContent = track;
      if (dockArtist) dockArtist.textContent = artist || sp.album || (sp.playing ? 'Reproduciendo ahora' : 'En pausa');
      if (popTrack) popTrack.textContent = track;
      if (popArtist) popArtist.textContent = artist || sp.album || 'Spotify';
      if (popStatus) popStatus.style.display = 'none';
      if (popSource) popSource.style.display = 'none';

      const pos = (typeof sp.position === 'number' ? sp.position : sp.progressMs) || 0;
      const dur = (typeof sp.duration === 'number' ? sp.duration : sp.durationMs) || 0;
      const key = sp.track_id || (track + '|' + artist);
      const now = performance.now();
      let smoothPos = pos;
      if (__playbackClock && __playbackClock.key === key && __playbackClock.playing && sp.playing) {
        const predicted = __playbackClock.position + (now - __playbackClock.at);
        if (Math.abs(predicted - pos) < 1800) smoothPos = predicted + (pos - predicted) * 0.12;
      }
      __playbackClock = { key, position: smoothPos, duration: dur, playing: !!sp.playing, at: now };
      const t1 = document.getElementById('spTimeTotal');
      if (t1 && dur) t1.textContent = __fmtMs(dur);

      if (dot) dot.classList.toggle('paused', !sp.playing);
      if (playBtn) {
        playBtn.innerHTML = sp.playing
          ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
          : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      }
      pill.classList.add('show');

      const art = document.getElementById('spAlbumArt');
      if (art) {
        const url = sp.album_art || sp.thumbnail || sp.art_url || '';
        const dockImage = document.getElementById('spotifyDockArt');
        const dockPlaceholder = document.getElementById('spotifyDockArtPlaceholder');
        if (dockImage) {
          if (url) { dockImage.src = url; dockImage.style.display = 'block'; }
          else { dockImage.removeAttribute('src'); dockImage.style.display = 'none'; }
        }
        if (dockPlaceholder) dockPlaceholder.style.display = url ? 'none' : 'grid';
        const tid = sp.track_id || key;
        if (url) {
          if (__artCache[tid] && art.getAttribute('src') === __artCache[tid]) {
            art.style.display = 'block';
          } else {
            const token = ++__artLoadToken;
            __artCache[tid] = url;
            art.dataset.track = tid;
            art.style.display = 'block';
            art.style.opacity = '0.35';
            const img = new Image();
            img.onload = () => {
              if (token !== __artLoadToken) return; // stale
              art.src = url;
              art.style.opacity = '1';
            };
            img.onerror = () => {
              if (token !== __artLoadToken) return;
              if (art.dataset.track === tid) { art.style.opacity = '0.25'; }
            };
            img.src = url;
            // optimistic
            if (art.getAttribute('src') !== url) art.src = url;
          }
        }
      }
    } else {
      lastSpotifyText = '';
      __playbackClock = null;
      if (dockArtist) dockArtist.textContent = 'Sin reproducción';
      if (dockArt) { dockArt.removeAttribute('src'); dockArt.style.display = 'none'; }
      if (dockArtPlaceholder) dockArtPlaceholder.style.display = 'grid';
      pill.classList.remove('show');
      document.getElementById('spotifyPopover')?.classList.remove('show');
    }
  }
  window.actualizar_spotify_ui = actualizar_spotify_ui;

  
  function positionFloating(popEl, anchorEl, preferAboveLog) {
    if (!popEl || !anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    const logH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--log-h')) || 158;
    const margin = 10;
    const popW = popEl.offsetWidth || 320;
    const popH = popEl.offsetHeight || 220;
    let left = r.right + margin;
    if (left + popW > window.innerWidth - 12) left = Math.max(12, r.left - popW - margin);
    // Prefer align bottom of popover with bottom of anchor, but keep above activity log
    const logTop = window.innerHeight - logH - 24;
    let top = r.bottom - popH;
    if (top < 56) top = 56;
    if (top + popH > logTop) top = Math.max(56, logTop - popH);
    // If still overlapping log area, clamp
    if (top + popH > window.innerHeight - 12) top = window.innerHeight - popH - 12;
    popEl.style.left = Math.round(left) + 'px';
    popEl.style.top = Math.round(top) + 'px';
    popEl.style.bottom = 'auto';
  }

  function toggleSpotifyPopover(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const pop = document.getElementById('spotifyPopover');
    const pill = document.getElementById('spotifyDockPill');
    const acc = document.getElementById('accountPopover');
    if (acc) acc.classList.remove('show');
    if (!pop) return;
    const willShow = !pop.classList.contains('show');
    pop.classList.toggle('show', willShow);
    if (willShow) requestAnimationFrame(() => positionFloating(pop, pill || document.getElementById('spotifyWrap'), true));
  }

  async function spotifyLike() {
    try {
      const res = await pyApi('spotify_like');
      showToast('Spotify', (res && res.message) || 'Like', res && res.ok ? 'success' : 'warn');
    } catch (e) { showToast('Spotify', String(e.message || e), 'warn'); }
  }
  async function spotifyCmd(action) {
    const res = await pyApi('spotify_control', action);
    if (res && res.state) actualizar_spotify_ui(res.state);
  }

  function copySpotifyTrack() {
    if (!lastSpotifyText) return;
    navigator.clipboard?.writeText(lastSpotifyText);
    showToast('Spotify', 'Canción copiada: ' + lastSpotifyText, 'success');
  }

  function setDelayPreset(ms) {
    const el = document.getElementById('setGlobalDelay');
    if (el) el.value = ms;
    pyApi('configurar_delay', ms);
    showToast('Delay', `Preset aplicado: ${ms}ms`, 'info');
  }

  function actualizar_task_stats(st) {
    if (!st) return;
    const t = document.getElementById('tsTotal'); if (t) t.textContent = st.total ?? 0;
    const a = document.getElementById('tsActive'); if (a) a.textContent = st.active ?? 0;
    const d = document.getElementById('tsDone'); if (d) d.textContent = st.completed ?? 0;
    const e = document.getElementById('tsErr'); if (e) e.textContent = st.errors ?? 0;
  }

  function syncCpChipVisuals() {
    ['cpMute', 'cpDeaf', 'cpKick', 'cpNick', 'cpChat'].forEach((id) => {
      const chk = document.getElementById(id);
      const chip = document.getElementById('chip-' + id);
      const st = document.getElementById('st-' + id);
      const on = !!chk?.checked;
      chip?.classList.toggle('is-on', on);
      if (st) st.textContent = on ? 'ON' : 'OFF';
    });
    const hbChip = document.getElementById('chip-cpHardban');
    const hbSt = document.getElementById('st-cpHardban');
    hbChip?.classList.toggle('is-on', !!hbActiveLive);
    if (hbSt) hbSt.textContent = hbActiveLive ? 'LIVE' : 'OFF';
  }

  function toggleCpChip(id) {
    const chk = document.getElementById(id);
    if (!chk) return;
    chk.checked = !chk.checked;
    syncCpChipVisuals();
  }

  async function toggleCpHardbanLink() {
    const nextState = !hbActiveLive;
    const targets = cpUsers.map(u => u.id).filter(v => /^\d+$/.test(v));
    if (nextState && targets.length) {
      const existing = hbGetTargets();
      const merged = [...new Set([...existing, ...targets])];
      const rows = document.getElementById('hbRows');
      if (rows) {
        rows.innerHTML = '';
        merged.forEach(id => hbAddRow(id));
      }
    }
    await pyApi('hardban_save_list', hbGetTargets());
    const st = await pyApi('hardban_sync', JSON.stringify({
      active: nextState,
      guild_id: val('hbGuildId') || document.getElementById('guildSelect')?.value || '',
      targets: hbGetTargets(),
      mode: hbMode,
      prefix: val('hbPrefixCmd') || '.ban',
      interval_sec: 4.0
    }));
    if (st) hardbanSyncState(st);
  }

  function hbSetMode(m) {
    hbMode = m;
    document.getElementById('hbModeApi')?.classList.toggle('active', m === 'api');
    document.getElementById('hbModePrefix')?.classList.toggle('active', m === 'prefix');
    const pw = document.getElementById('hbPrefixWrap');
    if (pw) pw.style.display = m === 'prefix' ? 'block' : 'none';
  }
  function hbAddRow(v = '') {
    const d = document.createElement('div');
    d.className = 'hb-row cp-user-card';
    const id = String(v || '').trim();
    d.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0">
        <div class="hb-av-wrap"><div class="cp-av hb-av-ph">?</div></div>
        <div style="flex:1;min-width:0">
          <input class="hb-uid sensitive" placeholder="User ID" value="${id.replace(/"/g,'"')}" style="margin:0">
          <div class="hb-uname" style="font-size:11px;color:#999;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
        </div>
      </div>
      <button class="btn sm danger" type="button" title="Quitar">×</button>`;
    const input = d.querySelector('.hb-uid');
    const nameEl = d.querySelector('.hb-uname');
    const avWrap = d.querySelector('.hb-av-wrap');
    const rm = d.querySelector('button');
    rm.onclick = () => d.remove();
    const resolve = async () => {
      const uid = (input.value || '').trim();
      if (!/^\d{15,22}$/.test(uid)) {
        avWrap.innerHTML = '<div class="cp-av hb-av-ph">?</div>';
        if (nameEl) nameEl.textContent = '';
        return;
      }
      let info = userCache[uid];
      if (!info) {
        try { info = await pyApi('obtener_info_usuario', uid); } catch (_) { info = null; }
        if (info && info.found) userCache[uid] = info;
      }
      if (info && info.found) {
        if (nameEl) nameEl.textContent = info.display_name || info.username || uid;
        if (info.avatar_url) avWrap.innerHTML = `<img class="cp-av" src="${escapeHtml(info.avatar_url)}" alt="">`;
        else avWrap.innerHTML = `<div class="cp-av hb-av-ph">${escapeHtml(((info.display_name||'?')[0]||'?').toUpperCase())}</div>`;
      }
    };
    input.addEventListener('change', resolve);
    input.addEventListener('blur', resolve);
    let tmr;
    input.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(resolve, 400); });
    document.getElementById('hbRows')?.appendChild(d);
    if (id) resolve();
  }
  function hbPopRow() {
    const rows = document.getElementById('hbRows');
    if (rows && rows.lastElementChild) rows.removeChild(rows.lastElementChild);
  }
  function hbGetTargets() {
    return [...document.querySelectorAll('#hbRows .hb-uid')].map(i => i.value.trim()).filter(v => /^\d+$/.test(v));
  }
  async function hbSync(active) {
    const targets = hbGetTargets();
    await pyApi('hardban_save_list', targets);
    const st = await pyApi('hardban_sync', JSON.stringify({
      active,
      guild_id: val('hbGuildId'),
      targets,
      mode: hbMode,
      prefix: val('hbPrefixCmd') || '.ban',
      interval_sec: 4.0
    }));
    if (st) hardbanSyncState(st);
  }
  function hardbanSyncState(st) {
    hbActiveLive = !!st.active;
    const pill = document.getElementById('hbStatusPill');
    const live = document.getElementById('hbLiveBox');
    const cpLive = document.getElementById('cpHbLiveBox');
    if (pill) { pill.textContent = st.active ? '● LIVE' : '● IDLE'; pill.classList.toggle('on', !!st.active); }
    if (live) live.classList.toggle('on', !!st.active);
    if (cpLive) cpLive.classList.toggle('on', !!st.active);
    const c = st.ban_count || 0;
    const lc = document.getElementById('hbLiveCount'); if (lc) lc.textContent = c;
    const cplc = document.getElementById('cpHbLiveCount'); if (cplc) cplc.textContent = c;
    const sc = document.getElementById('hbStatBanned'); if (sc) sc.textContent = c;
    if (hbDotsEl) [...hbDotsEl.children].forEach((el, idx) => el.classList.toggle('hot', st.active && idx <= (c % 14)));
    if (cpHbDotsEl) [...cpHbDotsEl.children].forEach((el, idx) => el.classList.toggle('hot', st.active && idx <= (c % 14)));
    syncCpChipVisuals();
  }

  function switchCountdown(data) {
    const s = (data && data.seconds) || 0;
    if (s > 0) setAccountSwitchingState(true, `Cambiando de cuenta... ${s}s`);
    else setAccountSwitchingState(false);
  }
  window.switchCountdown = switchCountdown;

  function resetSessionUiState() {
    cpUsers = [];
    stalkerUsers = [];
    renderCagaPalosUsers();
    renderStalkerUsers();
    ['cpMute', 'cpDeaf', 'cpKick', 'cpNick', 'cpChat'].forEach((id) => {
      const chk = document.getElementById(id);
      if (chk) chk.checked = false;
    });
    hbActiveLive = false;
    syncCpChipVisuals();
    actualizar_tasks_ui([]);
  }

  async function pyApi(method, ...args) {
    try {
      if (window.pywebview && window.pywebview.api && typeof window.pywebview.api[method] === 'function') {
        return await window.pywebview.api[method](...args);
      }
      console.warn('pyApi missing method', method);
      return null;
    } catch (err) {
      console.error('pyApi', method, err);
      throw err;
    }
  }
  function openInstagram() { window.open('https://www.instagram.com/codeinww/', '_blank'); }
  function openDiscordProfile() { window.open('https://discord.com/users/626431963904999424', '_blank'); }
  window.openInstagram = openInstagram;
  window.openDiscordProfile = openDiscordProfile;

  function previewUser(rawId, targetBoxId) {
    const box = document.getElementById(targetBoxId);
    if (!box) return;
    const uid = String(rawId || '').trim();
    clearTimeout(previewTimers[targetBoxId]);
    if (!/^\d{15,22}$/.test(uid)) { box.classList.remove('show'); box.innerHTML = ''; return; }
    if (userCache[uid]) { renderUserPreviewBox(box, userCache[uid]); return; }
    previewTimers[targetBoxId] = setTimeout(async () => {
      const info = await pyApi('obtener_info_usuario', uid);
      if (info && info.found) { userCache[uid] = info; renderUserPreviewBox(box, info); }
      else box.classList.remove('show');
    }, 320);
  }

  function renderUserPreviewBox(box, u) {
    const initial = escapeHtml(((u.display_name || u.username || 'U')[0] || 'U').toUpperCase());
    const avHtml = u.avatar_url ? `<img class="user-preview-av" src="${escapeHtml(u.avatar_url)}" alt="">` : `<div class="user-preview-av">${initial}</div>`;
    box.innerHTML = `${avHtml}<div class="user-preview-info"><div class="user-preview-name">${escapeHtml(u.display_name || u.username)}</div><div class="user-preview-sub">@${escapeHtml(u.username)} • ${escapeHtml(u.id)}</div></div>`;
    box.classList.add('show');
  }

  const DANGER_OPS = {
    remove_friends: { title: 'Remover amigos', msg: 'Se eliminarán TODOS tus amigos. Esta acción no se puede deshacer.' },
    leave_guilds: { title: 'Salir de servidores', msg: 'Saldrás de todos los servidores (excepto whitelist y los que posees).' },
    nuke: { title: 'Nuke de canales', msg: 'Se borrarán todos los canales del servidor seleccionado. Irreversible.' },
    ban_all: { title: 'Ban All', msg: 'Se intentará banear a todos los miembros del servidor. Acción masiva e irreversible.' },
    clear_open_dms: { title: 'Limpiar DMs masivas', msg: 'Se borrarán mensajes en múltiples DMs. Puede tardar y no se puede deshacer.' },
    close_dms: { title: 'Cerrar todas las DMs', msg: 'Se cerrarán todas las conversaciones de DM abiertas.' },
  };

  let _confirmResolve = null;
  function openConfirm(title, msg) {
    return new Promise((resolve) => {
      _confirmResolve = resolve;
      document.getElementById('confirmTitle').textContent = title;
      document.getElementById('confirmMsg').textContent = msg;
      document.getElementById('confirmModal').classList.add('show');
    });
  }
  function closeConfirm(ok) {
    document.getElementById('confirmModal').classList.remove('show');
    if (_confirmResolve) { _confirmResolve(!!ok); _confirmResolve = null; }
  }

  async function runCmd(op, extra = null) {
    const danger = DANGER_OPS[op];
    if (danger) {
      const ok = await openConfirm(danger.title, danger.msg);
      if (!ok) { showToast('Cancelado', 'Acción cancelada', 'info'); return; }
    }
    playTone(520, 0.04);
    const res = await pyApi('ejecutar_comando_gui', op, extra);
