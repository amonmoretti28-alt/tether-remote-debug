// script.js
// Initialize charts with placeholder data and handle manual data entry

// Utility: get stored value or default
function getStoredOrDefault(key, defaultValue) {
  const stored = localStorage.getItem(key);
  return stored !== null ? JSON.parse(stored) : defaultValue;
}

// Default metrics
const defaults = {
  closeRate: 70,
  replyRate: 55,
  pendingProjects: 12,
  overallPerf: 80,
  taskSeries: [12, 15, 9, 13, 17, 14, 11] // dummy CPU-like values
};

// Retrieve values (persisted)
const metrics = {
  closeRate: getStoredOrDefault('closeRate', defaults.closeRate),
  replyRate: getStoredOrDefault('replyRate', defaults.replyRate),
  pendingProjects: getStoredOrDefault('pendingProjects', defaults.pendingProjects),
  overallPerf: getStoredOrDefault('overallPerf', defaults.overallPerf),
  taskSeries: getStoredOrDefault('taskSeries', defaults.taskSeries)
};

// Chart instances
let closeRateChart, replyRateChart, pendingProjectsChart, performanceChart, taskManagerChart;

function createDoughnut(ctx, value, label) {
  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: [label, 'Remaining'],
      datasets: [{
        data: [value, 100 - value],
        backgroundColor: ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0.2)'],
        borderWidth: 0
      }]
    },
    options: {
      cutout: '70%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { animateScale: true }
    }
  });
}

function createBar(ctx, value) {
  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Pending'],
      datasets: [{
        label: 'Projects',
        data: [value],
        backgroundColor: 'rgba(255,255,255,0.8)'
      }]
    },
    options: {
      indexAxis: 'y',
      scales: { x: { beginAtZero: true, ticks: { color: '#fff' } }, y: { ticks: { color: '#fff' } } },
      plugins: { legend: { display: false } }
    }
  });
}

function createPie(ctx, value) {
  return new Chart(ctx, {
    type: 'pie',
    data: {
      labels: ['Perf', 'Rest'],
      datasets: [{
        data: [value, 100 - value],
        backgroundColor: ['rgba(255,255,255,0.85)', 'rgba(255,255,255,0.25)'],
        borderWidth: 0
      }]
    },
    options: { plugins: { legend: { display: false }, tooltip: { enabled: false } } }
  });
}

function createLine(ctx, series) {
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: series.map((_, i) => `T${i + 1}`),
      datasets: [{
        label: 'Usage',
        data: series,
        borderColor: 'rgba(255,255,255,0.9)',
        backgroundColor: 'rgba(255,255,255,0.2)',
        tension: 0.4,
        fill: true
      }]
    },
    options: {
      scales: { x: { ticks: { color: '#fff' } }, y: { ticks: { color: '#fff' } } },
      plugins: { legend: { display: false } }
    }
  });
}

function initCharts() {
  closeRateChart = createDoughnut(document.getElementById('closeRateChart'), metrics.closeRate, 'Close');
  replyRateChart = createDoughnut(document.getElementById('replyRateChart'), metrics.replyRate, 'Reply');
  pendingProjectsChart = createBar(document.getElementById('pendingProjectsChart'), metrics.pendingProjects);
  performanceChart = createPie(document.getElementById('performanceChart'), metrics.overallPerf);
  taskManagerChart = createLine(document.getElementById('taskManagerChart'), metrics.taskSeries);
}

// Modal handling
const modal = document.getElementById('modal');
const editBtn = document.getElementById('editBtn');
const closeModal = document.getElementById('closeModal');
const dataForm = document.getElementById('dataForm');

editBtn.onclick = () => modal.classList.remove('hidden');
closeModal.onclick = () => modal.classList.add('hidden');
window.onclick = e => { if (e.target === modal) modal.classList.add('hidden'); };

// Populate form with current values
function populateForm() {
  document.getElementById('closeRateInput').value = metrics.closeRate;
  document.getElementById('replyRateInput').value = metrics.replyRate;
  document.getElementById('pendingProjectsInput').value = metrics.pendingProjects;
  document.getElementById('overallPerfInput').value = metrics.overallPerf;
}
populateForm();

// Update charts when form submitted
dataForm.addEventListener('submit', e => {
  e.preventDefault();
  // Grab values
  const cr = Number(document.getElementById('closeRateInput').value);
  const rr = Number(document.getElementById('replyRateInput').value);
  const pp = Number(document.getElementById('pendingProjectsInput').value);
  const op = Number(document.getElementById('overallPerfInput').value);

  // Update metric store & localStorage
  metrics.closeRate = cr; metrics.replyRate = rr; metrics.pendingProjects = pp; metrics.overallPerf = op;
  localStorage.setItem('closeRate', JSON.stringify(cr));
  localStorage.setItem('replyRate', JSON.stringify(rr));
  localStorage.setItem('pendingProjects', JSON.stringify(pp));
  localStorage.setItem('overallPerf', JSON.stringify(op));

  // Update chart data
  closeRateChart.data.datasets[0].data = [cr, 100 - cr];
  closeRateChart.update();
  replyRateChart.data.datasets[0].data = [rr, 100 - rr];
  replyRateChart.update();
  pendingProjectsChart.data.datasets[0].data = [pp];
  pendingProjectsChart.update();
  performanceChart.data.datasets[0].data = [op, 100 - op];
  performanceChart.update();

  modal.classList.add('hidden');
});

// Initialize on page load
window.addEventListener('load', initCharts);
