window.renderCategoryChart = function(containerId, dataArray) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = '<canvas id="topSpendChart"></canvas>';
  const ctx = document.getElementById('topSpendChart').getContext('2d');

  // Colors: top 2 get bright highlight, rest get dimmed
  const colors = dataArray.map((_, i) => i < 2 ? '#4a9eff' : 'rgba(255,255,255,0.2)');

  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: dataArray.map(d => d.name),
      datasets: [{
        data: dataArray.map(d => d.amount),
        backgroundColor: colors,
        borderWidth: 0,
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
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
