window.renderFutureValueDisplay = function(containerId, payload) {
  const container = document.getElementById(containerId);
  if (!container) return;

  // Append underneath the graph (or replace the graph entirely if user meant to clear canvas, but usually preserving graph on background is more impactful)
  // For maximum impact, we will overlay this onto the graph canvas directly.
  const graphContainer = container.querySelector('#ecoProjCanvas')?.parentElement;
  
  if (graphContainer) {
    const rate = 7 / 100;
    const years = 10;
    const yearlyContrib = window.DATA ? Math.round(window.DATA.redirectablePerMonth * 12) : 1000;
    let finalVal = 0;
    for (let i = 0; i < years; i++) {
        finalVal = (finalVal + yearlyContrib) * (1 + rate);
    }
    finalVal = Math.round(finalVal);

    const overlay = document.createElement('div');
    overlay.style.position = 'absolute';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.background = 'linear-gradient(to top, rgba(17,17,17,0.95) 10%, rgba(17,17,17,0.4) 100%)';
    overlay.style.borderRadius = '16px';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'column';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'flex-end';
    overlay.style.paddingBottom = '60px';
    overlay.style.opacity = '0';
    overlay.style.animation = 'fade-in 1.5s ease 0.5s forwards';

    overlay.innerHTML = `
      <div style="font-size: 16px; font-weight: 500; color: #1abc9c; letter-spacing: 0.1em; text-transform: uppercase; margin-bottom: 8px;">
        10-Year Opportunity Cost
      </div>
      <div style="font-size: 96px; font-weight: 800; color: #fff; line-height: 1; text-shadow: 0 8px 30px rgba(26, 188, 156, 0.4);">
        €${finalVal.toLocaleString()}
      </div>
      <div style="font-size: 18px; color: #aaa; margin-top: 16px; width: 80%; text-align: center; line-height: 1.4;">
        This is exactly what your current discretionary spending habits are costing your future self.
      </div>
    `;

    graphContainer.appendChild(overlay);
  }
};
