const CATEGORY_COLORS = {
  'Rent & Housing':    '#e74c3c',
  'Food & Dining':     '#e8694a',
  'Bars & Nightlife':  '#9b59b6',
  'Transport & Rides': '#e67e22',
  'Groceries':         '#4a9eff',
  'Subscriptions':     '#3498db',
  'Coffee Shops':      '#d4890a',
  'Shopping':          '#8e44ad',
  'Healthcare':        '#1abc9c',
  'Other':             '#555',
};

window.renderCategoryChart = function(containerId, dataArray) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.style.height = '100%';
  container.innerHTML = '<canvas id="topSpendChart" style="width:100%;height:100%;"></canvas>';
  const ctx = document.getElementById('topSpendChart').getContext('2d');

  const bgColors = dataArray.map(d => CATEGORY_COLORS[d.name] || '#4a9eff');
  const borderColors = dataArray.map(d => (CATEGORY_COLORS[d.name] || '#4a9eff') + 'cc');

  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: dataArray.map(d => d.name),
      datasets: [{
        data: dataArray.map(d => d.amount),
        backgroundColor: bgColors,
        borderColor: borderColors,
        borderWidth: 1,
        borderRadius: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` €${ctx.parsed.y}/mo (${dataArray[ctx.dataIndex].percentage}%)`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#888', font: { size: 11, weight: '600' } }
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: {
            color: '#666', font: { size: 11 },
            callback: v => '€' + v
          },
          beginAtZero: true
        }
      },
      animation: {
        duration: 2000,
        easing: 'easeOutQuart'
      }
    }
  });
};
