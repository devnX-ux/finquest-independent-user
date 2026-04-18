window.renderInsightCard = function(containerId, insight) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  card.style.cssText = `
    background: ${insight.highlight ? 'rgba(240,192,64,0.08)' : 'rgba(255,255,255,0.04)'};
    border: 1px solid ${insight.highlight ? 'rgba(240,192,64,0.3)' : 'rgba(255,255,255,0.07)'};
    border-left: 3px solid ${insight.highlight ? '#f0c040' : '#e8694a'};
    border-radius: 10px;
    padding: 10px 12px;
    flex-shrink: 0;
    animation: slideInRight 0.4s ease forwards;
    opacity: 0;
  `;

  card.innerHTML = `
    <div style="
      font-size: 10px;
      font-weight: 700;
      color: ${insight.highlight ? '#f0c040' : '#e8694a'};
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 4px;
    ">${insight.title}</div>
    <div style="
      font-size: 11px;
      color: rgba(255,255,255,0.6);
      line-height: 1.5;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    ">${insight.description}</div>
    ${insight.stat ? `
      <div style="
        font-size: 18px;
        font-weight: 800;
        color: #f0c040;
        margin-top: 6px;
      ">${insight.stat}</div>
    ` : ''}
  `;

  container.appendChild(card);
  requestAnimationFrame(() => { card.style.opacity = '1'; });
};
