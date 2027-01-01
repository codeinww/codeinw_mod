/* Analytics dashboard — reads the canonical { events: [] } store written by core-2.js.
   Canvas rendering is local, dependency-free and responsive. */
(function () {
  'use strict';

  const STORAGE_KEY = 'codeinw_analytics';
  const page = () => document.getElementById('analyticsPage');
  const state = { type: 'line', range: 14, events: [], series: [], resizeObserver: null, resizeFrame: 0, boundCanvas: null };

  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function normalizeEvents(raw) {
    const source = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.events) ? raw.events : []);
    const events = [];
    source.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const stamp = Number(entry.t ?? entry.ts ?? entry.timestamp ?? entry.time);
      if (!Number.isFinite(stamp) || stamp <= 0) return;
      const timestamp = stamp < 1000000000000 ? stamp * 1000 : stamp;
      const op = String(entry.op ?? entry.type ?? entry.action ?? 'Acción').trim().slice(0, 72) || 'Acción';
      const rawStatus = String(entry.status ?? entry.result ?? 'ok').toLowerCase();
      const status = /error|fail|exception|fall/.test(rawStatus) ? 'error' : 'ok';
      const detail = String(entry.detail ?? entry.message ?? '').slice(0, 180);
      events.push({ t: timestamp, op, status, detail });
    });
    return events.sort((a, b) => a.t - b.t).slice(-500);
  }

  function readEvents() {
    let raw = null;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      raw = stored ? JSON.parse(stored) : { events: [] };
    } catch (_) {
      raw = { events: [] };
    }
    const events = normalizeEvents(raw);
    // Migrate the old array-based format once, without discarding its useful records.
    if (Array.isArray(raw) || (raw && !Array.isArray(raw.events))) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ events })); } catch (_) {}
    }
    return events;
  }

  function startOfDay(value) {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  function buildSeries(events, count) {
    const today = startOfDay(Date.now());
    const start = new Date(today);
    start.setDate(start.getDate() - (count - 1));
    const buckets = Array.from({ length: count }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { date, count: 0 };
    });
    const startTime = start.getTime();
    events.forEach((event) => {
      if (event.t < startTime) return;
      const index = Math.floor((startOfDay(event.t).getTime() - startTime) / 86400000);
      if (index >= 0 && index < buckets.length) buckets[index].count++;
    });
    return buckets;
  }

  function formatDay(date, compact = false) {
    return date.toLocaleDateString('es-MX', compact
      ? { day: '2-digit', month: 'short' }
      : { weekday: 'short', day: '2-digit' });
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('es-MX');
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function accentColor() {
    const value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    return value || '#f5f5f5';
  }

  function drawRoundedRect(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, r);
    } else {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height);
      ctx.lineTo(x, y + height);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  function getChartGeometry(width, height, series) {
    const left = 38, right = 12, top = 15, bottom = 34;
    const plotWidth = Math.max(1, width - left - right);
    const plotHeight = Math.max(1, height - top - bottom);
    const peak = Math.max(0, ...series.map((point) => point.count));
    const step = Math.max(1, Math.ceil(Math.max(1, peak) / 4));
    const max = step * 4;
    return { left, right, top, bottom, plotWidth, plotHeight, peak, max, step };
  }

  function drawChart() {
    const canvas = document.getElementById('anChart');
    const stage = document.getElementById('anChartStage');
    if (!canvas || !stage || !page()) return;

    const rect = stage.getBoundingClientRect();
    const width = Math.max(180, Math.round(rect.width));
    const height = Math.max(200, Math.round(rect.height));
    const dpr = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const series = state.series;
    const geometry = getChartGeometry(width, height, series);
    const { left, top, plotWidth, plotHeight, max, step } = geometry;
    const baseY = top + plotHeight;
    const accent = accentColor();

    // Quiet grid and legible y-axis labels.
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let tick = 0; tick <= 4; tick++) {
      const value = max - tick * step;
      const y = top + (plotHeight * tick) / 4;
      ctx.beginPath();
      ctx.moveTo(left, Math.round(y) + .5);
      ctx.lineTo(width - 10, Math.round(y) + .5);
      ctx.strokeStyle = tick === 4 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.055)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.34)';
      ctx.fillText(String(value), left - 10, y);
    }

    if (series.length) {
      const xAt = (index) => left + (series.length <= 1 ? plotWidth / 2 : (index / (series.length - 1)) * plotWidth);
      const yAt = (value) => top + plotHeight - (value / max) * plotHeight;

      if (state.type === 'bar') {
        const slot = plotWidth / series.length;
        const barWidth = Math.max(4, Math.min(22, slot * .58));
        series.forEach((point, index) => {
          const barHeight = (point.count / max) * plotHeight;
          if (barHeight <= 0) return;
          const x = xAt(index) - barWidth / 2;
          const y = baseY - barHeight;
          const gradient = ctx.createLinearGradient(0, y, 0, baseY);
          gradient.addColorStop(0, 'rgba(255,255,255,.94)');
          gradient.addColorStop(1, 'rgba(255,255,255,.20)');
          drawRoundedRect(ctx, x, y, barWidth, barHeight, 5);
          ctx.fillStyle = gradient;
          ctx.fill();
        });
      } else {
        const points = series.map((point, index) => ({ x: xAt(index), y: yAt(point.count), count: point.count }));
        if (points.length) {
          ctx.beginPath();
          ctx.moveTo(points[0].x, baseY);
          ctx.lineTo(points[0].x, points[0].y);
          for (let index = 1; index < points.length; index++) {
            const previous = points[index - 1], current = points[index];
            const midX = (previous.x + current.x) / 2;
            ctx.quadraticCurveTo(previous.x, previous.y, midX, (previous.y + current.y) / 2);
          }
          const last = points[points.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.lineTo(last.x, baseY);
          ctx.closePath();
          const fill = ctx.createLinearGradient(0, top, 0, baseY);
          fill.addColorStop(0, 'rgba(255,255,255,.17)');
          fill.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = fill;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(points[0].x, points[0].y);
          for (let index = 1; index < points.length; index++) {
            const previous = points[index - 1], current = points[index];
            const midX = (previous.x + current.x) / 2;
            ctx.quadraticCurveTo(previous.x, previous.y, midX, (previous.y + current.y) / 2);
          }
          ctx.lineTo(last.x, last.y);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();

          points.forEach((point, index) => {
            if (point.count <= 0) return;
            ctx.beginPath();
            ctx.arc(point.x, point.y, index === points.length - 1 ? 3.5 : 2.4, 0, Math.PI * 2);
            ctx.fillStyle = accent;
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,.78)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          });
        }
      }

      // Keep x-axis labels readable at every range and window width.
      const desiredLabels = width < 520 ? 4 : 7;
      const labelEvery = Math.max(1, Math.ceil(series.length / desiredLabels));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,.36)';
      series.forEach((point, index) => {
        if (index % labelEvery !== 0 && index !== series.length - 1) return;
        ctx.fillText(formatDay(point.date, true), xAt(index), baseY + 12);
      });
    }
  }

  function showChartTooltip(event) {
    const canvas = document.getElementById('anChart');
    const stage = document.getElementById('anChartStage');
    const tooltip = document.getElementById('anChartTooltip');
    if (!canvas || !stage || !tooltip || !state.series.length) return;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const left = 38;
    const right = 12;
    const plotWidth = Math.max(1, width - left - right);
    const relativeX = Math.max(0, Math.min(plotWidth, event.clientX - rect.left - left));
    const index = Math.round((relativeX / plotWidth) * (state.series.length - 1));
    const point = state.series[index];
    if (!point) return;

    tooltip.innerHTML = '<strong>' + formatNumber(point.count) + '</strong><span>' +
      escapeHtml(point.date.toLocaleDateString('es-MX', { weekday: 'long', day: '2-digit', month: 'long' })) +
      '</span>';
    const stageRect = stage.getBoundingClientRect();
    const x = Math.max(8, Math.min(stageRect.width - 150, event.clientX - stageRect.left + 12));
    tooltip.style.left = x + 'px';
    tooltip.style.top = '12px';
    tooltip.classList.add('is-visible');
  }

  function bindChart() {
    const canvas = document.getElementById('anChart');
    if (!canvas || state.boundCanvas === canvas) return;
    state.boundCanvas = canvas;
    canvas.addEventListener('pointermove', showChartTooltip, { passive: true });
    canvas.addEventListener('pointerleave', () => {
      document.getElementById('anChartTooltip')?.classList.remove('is-visible');
    }, { passive: true });
    if (typeof ResizeObserver !== 'undefined' && !state.resizeObserver) {
      state.resizeObserver = new ResizeObserver(() => scheduleChartDraw());
      const stage = document.getElementById('anChartStage');
      if (stage) state.resizeObserver.observe(stage);
    } else {
      window.addEventListener('resize', scheduleChartDraw, { passive: true });
    }
  }

  function scheduleChartDraw() {
    if (state.resizeFrame) cancelAnimationFrame(state.resizeFrame);
    state.resizeFrame = requestAnimationFrame(() => {
      state.resizeFrame = 0;
      drawChart();
    });
  }

  function renderTools(events) {
    const box = document.getElementById('anTools');
    if (!box) return;
    const counts = new Map();
    events.forEach((event) => counts.set(event.op, (counts.get(event.op) || 0) + 1));
    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
    setText('anToolCount', entries.length + (entries.length === 1 ? ' herramienta' : ' herramientas'));
    if (!entries.length) {
      box.innerHTML = '<div class="an-inline-empty">Todavía no hay herramientas registradas.</div>';
      return;
    }
    const max = entries[0][1];
    box.innerHTML = entries.map(([name, count], index) => {
      const width = Math.max(4, (count / max) * 100);
      return '<div class="an-tool-row"><div class="an-tool-meta"><span>' +
        escapeHtml(name) + '</span><strong>' + formatNumber(count) +
        '</strong></div><div class="an-tool-track"><i style="width:' + width.toFixed(1) +
        '%;animation-delay:' + (index * 35) + 'ms"></i></div></div>';
    }).join('');
  }

  function renderHistory(events) {
    const box = document.getElementById('anHistory');
    if (!box) return;
    const recent = events.slice(-12).reverse();
    if (!recent.length) {
      box.innerHTML = '<div class="an-inline-empty">Todavía no hay actividad.<span>Las acciones que se registren aparecerán aquí.</span></div>';
      return;
    }
    box.innerHTML = recent.map((event) => {
      const error = event.status === 'error';
      const date = new Date(event.t).toLocaleString('es-MX', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      return '<div class="an-history-row' + (error ? ' is-error' : '') + '">' +
        '<span class="an-history-state">' + (error ? '!' : '✓') + '</span>' +
        '<span class="an-history-copy"><strong>' + escapeHtml(event.op) + '</strong>' +
        (event.detail ? '<small>' + escapeHtml(event.detail) + '</small>' : '') +
        '</span><time>' + escapeHtml(date) + '</time></div>';
    }).join('');
  }

  function render() {
    if (!page()) return;
    const events = readEvents();
    state.events = events;
    const errors = events.filter((event) => event.status === 'error').length;
    const todayStart = startOfDay(Date.now()).getTime();
    const today = events.filter((event) => event.t >= todayStart).length;
    setText('anTotal', formatNumber(events.length));
    setText('anDone', formatNumber(events.length - errors));
    setText('anErr', formatNumber(errors));
    setText('anToday', formatNumber(today));

    state.series = buildSeries(events, state.range);
    const rangeTotal = state.series.reduce((sum, point) => sum + point.count, 0);
    const peak = state.series.reduce((best, point) => point.count > best.count ? point : best, { count: 0, date: null });
    setText('anChartTotal', formatNumber(rangeTotal));
    setText('anChartRangeLabel', 'Últimos ' + state.range + ' días');
    setText('anChartCaption', 'Acciones registradas por día · ' + state.range + ' días');
    setText('anChartPeak', peak.count > 0 && peak.date
      ? 'Pico: ' + formatNumber(peak.count) + ' · ' + formatDay(peak.date, true)
      : 'Sin actividad registrada');

    const empty = document.getElementById('anChartEmpty');
    if (empty) empty.classList.toggle('is-hidden', rangeTotal > 0);
    ['line', 'bar'].forEach((type) => {
      const button = document.getElementById(type === 'line' ? 'anChartLine' : 'anChartBar');
      if (button) {
        button.classList.toggle('is-active', state.type === type);
        button.setAttribute('aria-pressed', String(state.type === type));
      }
    });
    document.querySelectorAll('#analyticsPage [data-range]').forEach((button) => {
      const active = Number(button.getAttribute('data-range')) === state.range;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    bindChart();
    drawChart();
    renderTools(events);
    renderHistory(events);
  }

  function setChartType(type) {
    state.type = type === 'bar' ? 'bar' : 'line';
    render();
  }

  function setRange(days) {
    const value = Number(days);
    state.range = [7, 14, 30].includes(value) ? value : 14;
    render();
  }

  function clearHistory() {
    if (!window.confirm('¿Borrar el historial de Analytics de este equipo?')) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ events: [] })); } catch (_) {}
    render();
    if (typeof window.showToast === 'function') window.showToast('Analytics', 'Historial limpiado', 'success');
  }

  window.__renderAnalyticsDashboard = render;
  window.renderAnalytics = render;
  window.setChartType = setChartType;
  window.setAnalyticsRange = setRange;
  window.clearAnalytics = clearHistory;

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) render();
  });

  // Recalculate once the lazy-loaded tab becomes visible again. This keeps the
  // canvas dimensions correct even when events arrive while Analytics is hidden.
  const analyticsHost = document.getElementById('tab-analytics');
  if (analyticsHost && typeof MutationObserver !== 'undefined') {
    const visibilityObserver = new MutationObserver(() => {
      if (analyticsHost.classList.contains('active')) render();
    });
    visibilityObserver.observe(analyticsHost, { attributes: true, attributeFilter: ['class'] });
  }

  requestAnimationFrame(render);
})();
