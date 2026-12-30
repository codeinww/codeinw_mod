let anChart = null;
let chartType = 'bar';

function setChartType(t) {
  chartType = t;
  document.getElementById('anChartBar').classList.toggle('primary', t === 'bar');
  document.getElementById('anChartLine').classList.toggle('primary', t === 'line');
  renderAnalytics();
}

function formatDuration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60);
  return h + 'h ' + (m % 60) + 'm';
}

async function renderAnalytics() {
  const data = JSON.parse(localStorage.getItem('codeinw_analytics') || '[]');
  const now = Date.now();
  const day = 86400000;
  
  document.getElementById('anTotal').textContent = data.length;
  document.getElementById('anToday').textContent = data.filter(e => now - e.ts < day).length;
  
  const totalTime = data.reduce((s, e) => s + (e.duration || 0), 0);
  document.getElementById('anTime').textContent = formatDuration(totalTime);
  
  const totalMsgs = data.reduce((s, e) => s + (e.messages || 0), 0);
  document.getElementById('anMsgs').textContent = totalMsgs.toLocaleString();
  
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const start = now - (i + 1) * day;
    const end = now - i * day;
    const count = data.filter(e => e.ts >= start && e.ts < end).length;
    days.push({ label: new Date(end).toLocaleDateString('es', { weekday: 'short' }), count });
  }
  
  const ctx = document.getElementById('anChart').getContext('2d');
  if (anChart) anChart.destroy();
  anChart = new Chart(ctx, {
    type: chartType === 'line' ? 'line' : 'bar',
    data: {
      labels: days.map(d => d.label),
      datasets: [{ data: days.map(d => d.count), backgroundColor: '#fff', borderColor: '#fff', borderWidth: 1, tension: 0.3 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: '#222' }, ticks: { color: '#666' } }, x: { grid: { display: false }, ticks: { color: '#666' } } } }
  });
  
  const tools = {};
  data.forEach(e => { tools[e.type || 'otro'] = (tools[e.type || 'otro'] || 0) + 1; });
  const toolsHtml = Object.entries(tools).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, c]) =>
    '<div class="card" style="padding:10px;text-align:center"><div style="font-size:10px;color:#777;text-transform:uppercase">' + t + '</div><div style="font-size:18px;font-weight:700">' + c + '</div></div>'
  ).join('');
  document.getElementById('anTools').innerHTML = toolsHtml || '<div style="color:#555;font-size:12px">Sin datos</div>';
  
  const hist = data.slice(-20).reverse().map(e =>
    '<div class="recent-item"><span style="color:#999">' + new Date(e.ts).toLocaleString('es', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '</span><span>' + (e.type || 'acción') + '</span></div>'
  ).join('');
  document.getElementById('anHistory').innerHTML = hist || '<div style="color:#555;padding:8px">Sin historial</div>';
}

function clearAnalytics() {
  if (confirm('¿Borrar historial?')) {
    localStorage.removeItem('codeinw_analytics');
    renderAnalytics();
  }
}

window.renderAnalytics = renderAnalytics;
window.setChartType = setChartType;
window.clearAnalytics = clearAnalytics;
