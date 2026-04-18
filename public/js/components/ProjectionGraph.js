window.renderProjectionGraph = function(containerId, payload) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const rate = (payload.rate || 7) / 100;
  const years = payload.years || 10;
  const yearlyContrib = window.DATA ? Math.round(window.DATA.redirectablePerMonth * 12) : 1000;

  // Compute compound interest points
  const labels = [];
  const values = [];
  let currentVal = 0;

  for (let i = 0; i <= years; i++) {
    labels.push(`Year ${i}`);
    values.push(Math.round(currentVal));
    currentVal = (currentVal + yearlyContrib) * (1 + rate);
  }

  // Clear existing UI elements to pull maximum visual attention
  const leftZone = document.getElementById('eco-left');
  const rightZone = document.getElementById('eco-right');
  if (leftZone) leftZone.style.opacity = '0';
  if (rightZone) rightZone.style.opacity = '0';

  // Prepend container with inner positioning
  const graphHtml = `
    <style>
      @keyframes sweep-in {
        0% { opacity: 0; transform: translateX(300px); width: 0; }
        100% { opacity: 1; transform: translateX(0); width: 800px; }
      }
    </style>
    <div style="opacity: 0; animation: sweep-in 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards; max-width: 95vw; height: 350px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 16px; padding: 24px; position: absolute; z-index: 10; display: flex; flex-direction: column;">
      <canvas id="ecoProjCanvas" style="flex: 1;"></canvas>
    </div>
  `;

  container.innerHTML = graphHtml;

  // Initialize Chart.js safely after DOM insertion
  setTimeout(() => {
    const ctx = document.getElementById('ecoProjCanvas');
    if (!ctx) return;

    const grad = ctx.getContext('2d').createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, 'rgba(26, 188, 156, 0.4)');
    grad.addColorStop(1, 'rgba(26, 188, 156, 0.0)');

    new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Your Trajectory',
            data: values,
            borderColor: '#1abc9c',
            backgroundColor: grad,
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            borderWidth: 3,
            zIndex: 10
          },
          {
            label: 'Median Peer',
            data: Array(labels.length).fill(payload.peerMedianFV || 60400),
            borderColor: 'rgba(232, 168, 56, 0.6)',
            borderDash: [5, 5],
            fill: false,
            tension: 0,
            pointRadius: 0,
            borderWidth: 2
          },
          {
            label: 'Top 25%',
            data: Array(labels.length).fill(payload.topQuartileFV || 223100),
            borderColor: 'rgba(255, 255, 255, 0.3)',
            borderDash: [5, 5],
            fill: false,
            tension: 0,
            pointRadius: 0,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { 
          legend: { 
            display: true, 
            position: 'bottom',
            labels: { color: '#666', font: { size: 10 }, usePointStyle: true }
          } 
        },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#888', font: { size: 10 } } },
          y: {
            grid: { color: 'rgba(255,255,255,.05)' },
            ticks: { color: '#888', font: { size: 10 }, callback: v => '€' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v) },
            beginAtZero: true
          }
        }
      }
    });

  }, 100);
};
