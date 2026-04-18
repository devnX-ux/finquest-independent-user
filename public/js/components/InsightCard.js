window.renderInsightCard = function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  
  // Theme logic
  const isHighlight = data.highlight === true;
  const bg = isHighlight ? 'rgba(255, 215, 0, 0.08)' : 'rgba(255, 235, 235, 0.95)';
  const borderCol = isHighlight ? '#ffd700' : '#d94747';
  const titleCol = isHighlight ? '#b8860b' : '#9c2424';
  const textCol = isHighlight ? '#555' : '#8f1c1c';

  card.className = 'insight-op-card pop-in' + (isHighlight ? ' highlight' : '');
  
  let innerHTML = `
    <div style="font-weight: 700; font-size: 14px; color: ${titleCol}; margin-bottom: 6px;">${data.title}</div>
    <div style="font-size: 13px; color: ${textCol}; line-height: 1.5;">${data.description}</div>
  `;

  if (data.stat) {
    innerHTML += `
      <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(0,0,0,0.05);">
        <div style="font-size: 20px; font-weight: 900; color: #b8860b;">${data.stat}</div>
        <div style="font-size: 11px; color: #8a6200; font-weight: 500;">${data.subtext}</div>
      </div>
    `;
  }

  card.innerHTML = innerHTML;
  
  // Base styles
  card.style.background = bg;
  card.style.borderLeft = `4px solid ${borderCol}`;
  card.style.borderRadius = '10px';
  card.style.padding = '14px 18px';
  card.style.marginBottom = '10px';
  card.style.boxShadow = isHighlight ? '0 4px 15px rgba(255, 215, 0, 0.15)' : '0 2px 8px rgba(0,0,0,0.08)';
  card.style.transition = 'all 0.3s ease';

  container.appendChild(card);
};

