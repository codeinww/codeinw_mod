// Dashboard Discord profile — badges + Nitro / Server Boost milestones.
(function () {
  "use strict";

  const NITRO_LEVELS = [
    { days: 30, name: "Bronce", image: "https://ik.imagekit.io/xys3wb0qo/badges/bronze.png" },
    { days: 90, name: "Plata", image: "https://ik.imagekit.io/xys3wb0qo/badges/silver.png" },
    { days: 180, name: "Oro", image: "https://ik.imagekit.io/xys3wb0qo/badges/gold.png" },
    { days: 365, name: "Platino", image: "https://ik.imagekit.io/xys3wb0qo/badges/platinum.png" },
    { days: 730, name: "Diamante", image: "https://ik.imagekit.io/xys3wb0qo/badges/diamond.png" },
    { days: 1095, name: "Esmeralda", image: "https://ik.imagekit.io/xys3wb0qo/badges/emerald.png" },
    { days: 1825, name: "Rubí", image: "https://ik.imagekit.io/xys3wb0qo/badges/ruby.png" },
    { days: 2190, name: "Ópalo", image: "https://ik.imagekit.io/xys3wb0qo/badges/opal.png" }
  ];
  const BOOST_LEVELS = [
    { m: 1, name: "1 mes", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost1.svg" },
    { m: 2, name: "2 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost2.svg" },
    { m: 3, name: "3 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost3.svg" },
    { m: 6, name: "6 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost4.svg" },
    { m: 9, name: "9 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost5.svg" },
    { m: 12, name: "12 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost6.svg" },
    { m: 15, name: "15 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost7.svg" },
    { m: 18, name: "18 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost8.svg" },
    { m: 24, name: "24 meses", image: "https://ik.imagekit.io/xys3wb0qo/boosts/discordboost9.svg" }
  ];

  let requestSequence = 0;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function safeDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatDate(value, withTime) {
    const date = value instanceof Date ? value : safeDate(value);
    if (!date) return "—";
    return date.toLocaleString("es-MX", withTime
      ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }
      : { day: "2-digit", month: "short", year: "numeric" });
  }

  function addCalendarMonths(start, months) {
    const monthIndex = start.getUTCMonth() + months;
    const year = start.getUTCFullYear() + Math.floor(monthIndex / 12);
    const month = ((monthIndex % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(start.getUTCDate(), lastDay),
      start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds()));
  }

  function clampPercent(value) {
    return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  }

  function calculateNitro(since) {
    const start = safeDate(since);
    if (!start) return null;
    const now = new Date();
    const totalDays = Math.max(0, Math.floor((now.getTime() - start.getTime()) / 86400000));
    let currentIndex = -1;
    for (let i = 0; i < NITRO_LEVELS.length; i++) {
      if (totalDays >= NITRO_LEVELS[i].days) currentIndex = i;
      else break;
    }
    const current = currentIndex >= 0 ? NITRO_LEVELS[currentIndex] : null;
    const next = NITRO_LEVELS[currentIndex + 1] || null;
    const previousAt = new Date(start.getTime() + (current ? current.days : 0) * 86400000);
    const nextAt = next ? new Date(start.getTime() + next.days * 86400000) : null;
    const progress = next && nextAt > previousAt
      ? clampPercent((now.getTime() - previousAt.getTime()) / (nextAt.getTime() - previousAt.getTime()) * 100)
      : 100;
    return {
      total: totalDays, current: current, next: next, currentIndex: currentIndex, progress: progress,
      daysRemaining: next ? Math.max(0, Math.ceil((nextAt.getTime() - now.getTime()) / 86400000)) : 0,
      nextAt: nextAt
    };
  }

  function calculateBoost(since) {
    const start = safeDate(since);
    if (!start) return null;
    const now = new Date();
    let completedMonths = 0;
    for (let month = 1; month <= 24; month++) {
      if (addCalendarMonths(start, month).getTime() <= now.getTime()) completedMonths = month;
      else break;
    }
    let currentIndex = -1;
    for (let i = 0; i < BOOST_LEVELS.length; i++) {
      if (completedMonths >= BOOST_LEVELS[i].m) currentIndex = i;
      else break;
    }
    const current = currentIndex >= 0 ? BOOST_LEVELS[currentIndex] : null;
    const next = BOOST_LEVELS[currentIndex + 1] || null;
    const previousAt = current ? addCalendarMonths(start, current.m) : start;
    const nextAt = next ? addCalendarMonths(start, next.m) : null;
    const progress = next && nextAt > previousAt
      ? clampPercent((now.getTime() - previousAt.getTime()) / (nextAt.getTime() - previousAt.getTime()) * 100)
      : 100;
    return {
      completedMonths: completedMonths, current: current, next: next, currentIndex: currentIndex, progress: progress,
      daysRemaining: next ? Math.max(0, Math.ceil((nextAt.getTime() - now.getTime()) / 86400000)) : 0,
      nextAt: nextAt
    };
  }

  function levelsMarkup(levels, currentIndex, isUnlocked, kind) {
    return '<div class="milestone-levels-panel">' +
      '<div class="milestone-levels-title">Todos los niveles</div>' +
      '<div class="milestone-levels ' + (kind === "nitro" ? "milestone-levels-nitro" : "milestone-levels-boost") + '">' +
      levels.map(function (level, index) {
        const unlocked = !!isUnlocked(level, index);
        const current = index === currentIndex;
        const label = kind === "nitro"
          ? level.name + " — " + level.days + " días" + (unlocked ? " ✓" : "")
          : level.name + (unlocked ? " ✓" : "");
        return '<div class="milestone-level-item' + (unlocked ? " is-unlocked" : " is-locked") +
          (current ? " is-current" : "") + '" title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' +
          '<img src="' + escapeHtml(level.image) + '" alt="' + escapeHtml(level.name) +
          '" loading="lazy" decoding="async" onerror="this.hidden=true">' +
          '<span class="milestone-level-indicator"></span></div>';
      }).join("") + '</div></div>';
  }

  function progressCard(kind, data, since) {
    if (!data) return '<section class="card profile-empty-state"><span class="profile-empty-title">' +
      (kind === "nitro" ? "Nitro" : "Server Boost") + '</span><span>No se pudo calcular el progreso.</span></section>';
    const levels = kind === "nitro" ? NITRO_LEVELS : BOOST_LEVELS;
    const currentMarkup = data.current
      ? '<div class="milestone-endpoint milestone-endpoint-current"><img class="milestone-current" src="' +
        escapeHtml(data.current.image) + '" alt="' + escapeHtml(data.current.name) +
        '"><span class="milestone-endpoint-name">' + escapeHtml(data.current.name) +
        '</span><span class="milestone-endpoint-caption">Actual</span></div>'
      : '<div class="milestone-endpoint milestone-endpoint-current"><div class="milestone-current milestone-placeholder"></div>' +
        '<span class="milestone-endpoint-name">En progreso</span><span class="milestone-endpoint-caption">Actual</span></div>';
    const nextMarkup = data.next
      ? '<div class="milestone-endpoint milestone-endpoint-next"><img class="milestone-next" src="' +
        escapeHtml(data.next.image) + '" alt="' + escapeHtml(data.next.name) +
        '"><span class="milestone-endpoint-name">' + escapeHtml(data.next.name) +
        '</span><span class="milestone-endpoint-caption">Próximo</span></div>'
      : '<div class="milestone-endpoint milestone-endpoint-next"><div class="milestone-next milestone-next-max">MAX</div>' +
        '<span class="milestone-endpoint-name">Completo</span><span class="milestone-endpoint-caption">Máximo</span></div>';
    const totalLabel = kind === "nitro" ? data.total + " días de Nitro" : data.completedMonths + " meses de Boost";
    const nextLabel = !data.next ? "" : kind === "nitro"
      ? data.next.days + " días de Nitro"
      : data.next.name + " de Boost";
    const remaining = data.next ? data.daysRemaining + " días restantes" : "Nivel máximo alcanzado";
    const dateMarkup = data.next && data.nextAt
      ? '<div class="milestone-next-date">Próximo nivel el ' + escapeHtml(formatDate(data.nextAt, true)) +
        ' (' + escapeHtml(nextLabel) + ')</div>'
      : "";
    const isUnlocked = kind === "nitro"
      ? function (level) { return data.total >= level.days; }
      : function (level) { return data.completedMonths >= level.m; };
    return '<section class="card milestone-card milestone-card-' + kind + '">' +
      '<div class="milestone-heading"><div class="milestone-heading-copy"><h3>Progreso ' +
      (kind === "nitro" ? "Nitro" : "Server Boost") + '</h3><p>Desde ' + escapeHtml(formatDate(since, false)) +
      '</p></div><span class="milestone-heading-total">' + escapeHtml(totalLabel) + '</span></div>' +
      '<div class="milestone-track-row">' + currentMarkup +
      '<div class="milestone-track-wrap"><div class="milestone-track"><div class="milestone-track-fill" style="width:' +
      clampPercent(data.progress).toFixed(2) + '%"></div></div><div class="milestone-remaining">' +
      escapeHtml(remaining) + '</div></div>' + nextMarkup + '</div>' + dateMarkup +
      levelsMarkup(levels, data.currentIndex, isUnlocked, kind) + '</section>';
  }

  function renderBadges(profile) {
    const badges = typeof window.getAccountBadgeItems === "function"
      ? window.getAccountBadgeItems(profile, { includeBoostMilestone: true })
      : (Array.isArray(profile && profile.badge_icons) ? profile.badge_icons : []);
    if (!badges.length) return "";
    return badges.map(function (badge) {
      const url = String(badge && badge.url || "");
      if (!/^https:\/\//i.test(url)) return "";
      const label = escapeHtml(badge.name || badge.tooltip || "Insignia de Discord");
      const tip = escapeHtml(badge.tooltip || badge.name || "Insignia de Discord");
      return '<img class="pf-header-badge" src="' + escapeHtml(url) + '" alt="' + label +
        '" title="' + tip + '" loading="lazy" decoding="async" onerror="this.hidden=true">';
    }).join("");
  }

  function renderProfile(profile) {
    if (!profile || !profile.ok) return;
    const badgeHost = document.getElementById("dashProfileBadges");
    if (badgeHost) {
      badgeHost.innerHTML = renderBadges(profile);
      badgeHost.hidden = !badgeHost.children.length;
    }

    const factsCard = document.getElementById("dashDiscordFacts");
    const factsHost = document.getElementById("dashProfileFacts");
    const plan = document.getElementById("dashProfilePlan");
    if (factsCard) factsCard.style.display = "block";
    if (plan) plan.textContent = profile.nitro || "Sin Nitro";
    if (factsHost) {
      const created = profile.created ? formatDate(new Date(Number(profile.created) * 1000), false) : "—";
      const facts = [
        ["ID de Discord", profile.id || "—"],
        ["Nitro", profile.nitro || "None"],
        ["Cuenta creada", created],
        ["Nitro desde", profile.premium_since ? formatDate(profile.premium_since, false) : "—"],
        ["Boost desde", profile.boost_since ? formatDate(profile.boost_since, false) : "—"],
        ["Insignias", Array.isArray(profile.badge_icons) ? String(profile.badge_icons.length) : "0"]
      ];
      factsHost.innerHTML = facts.map(function (item) {
        return '<div><span>' + escapeHtml(item[0]) + '</span><strong>' + escapeHtml(item[1]) + '</strong></div>';
      }).join("");
    }

    const progressHost = document.getElementById("dashProfileProgress");
    if (progressHost) {
      const nitro = profile.premium_since
        ? progressCard("nitro", calculateNitro(profile.premium_since), profile.premium_since)
        : '<section class="card profile-empty-state"><span class="profile-empty-title">Nitro</span><span>Esta cuenta no tiene una fecha de inicio de Nitro disponible.</span></section>';
      const boost = profile.boost_since
        ? progressCard("boost", calculateBoost(profile.boost_since), profile.boost_since)
        : '<section class="card profile-empty-state"><span class="profile-empty-title">Server Boost</span><span>Esta cuenta no tiene una fecha de inicio de Boost disponible.</span></section>';
      progressHost.innerHTML = nitro + boost;
      progressHost.style.display = "flex";
    }
  }

  function clearProfile() {
    const badgeHost = document.getElementById("dashProfileBadges");
    const factsCard = document.getElementById("dashDiscordFacts");
    const progressHost = document.getElementById("dashProfileProgress");
    if (badgeHost) { badgeHost.innerHTML = ""; badgeHost.hidden = true; }
    if (factsCard) factsCard.style.display = "none";
    if (progressHost) { progressHost.innerHTML = ""; progressHost.style.display = "none"; }
  }

  async function loadDashProfile(userId) {
    const uid = String(userId || window.__currentUserId || "").trim();
    if (!uid) return;
    if (window.__currentRichProfile && String(window.__currentRichProfile.id) === uid) {
      renderProfile(window.__currentRichProfile);
      return;
    }
    const api = window.pywebview && window.pywebview.api;
    if (!api || typeof api.rich_profile !== "function") return;
    const sequence = ++requestSequence;
    try {
      const pending = window.__currentProfilePromise;
      const profile = pending ? await pending : await api.rich_profile(uid);
      if (sequence !== requestSequence || String(window.__currentUserId || uid) !== uid) return;
      if (profile && profile.ok) {
        window.__currentRichProfile = profile;
        renderProfile(profile);
      }
    } catch (error) {
      console.warn("[dashboard] No se pudo cargar el perfil de Discord:", error);
    }
  }

  window.loadDashProfile = loadDashProfile;
  window.loadDashNitro = loadDashProfile;
  window.addEventListener("codeinw:rich-profile", function (event) {
    const profile = event && event.detail;
    if (profile && profile.ok) renderProfile(profile);
  });
  window.addEventListener("codeinw:account-offline", function () {
    requestSequence++;
    window.__currentRichProfile = null;
    clearProfile();
  });

  // Backward-compatible helper for any dashboard action that asks for account age.
  window.showAccountAge = function (uid) {
    if (!uid) return;
    try {
      const timestamp = Number((BigInt(uid) >> 22n) + 1420070400000n);
      const date = new Date(timestamp);
      const days = Math.floor((Date.now() - timestamp) / 86400000);
      const element = document.getElementById("heroNitroMeta");
      if (element && element.textContent.indexOf("Creada") === -1) {
        element.textContent += " · Creada " + date.toLocaleDateString() + " (" + days + "d)";
      }
    } catch (_) {}
  };

  if (window.__currentRichProfile && window.__currentRichProfile.ok) {
    renderProfile(window.__currentRichProfile);
  } else if (window.__currentUserId) {
    setTimeout(function () { loadDashProfile(window.__currentUserId); }, 250);
  }
})();
