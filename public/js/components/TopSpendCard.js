const CARD_COLORS = {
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

window.renderTopSpendCard = function(containerId, index, payload) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const cardColor = CARD_COLORS[payload.name] || '#4a9eff';

  const card = document.createElement('div');
  card.style.cssText = `
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.08);
    border-top: 3px solid ${cardColor};
    border-radius: 10px;
    padding: 12px 14px;
    flex-shrink: 0;
    animation: fadeSlideDown 0.4s ease forwards;
    opacity: 0;
    cursor: default;
    transition: background 0.2s;
  `;
  card.style.animationDelay = (index * 0.12) + 's';

  card.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
      <div style="width:8px;height:8px;border-radius:50%;background:${cardColor};flex-shrink:0;"></div>
      <span style="font-size:11px;color:rgba(255,255,255,0.5);">${payload.percentage || 0}% of total</span>
    </div>
    <div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:4px;">${payload.name}</div>
    <div style="font-size:22px;font-weight:900;color:${cardColor};">
      €${Math.round(payload.amount)}<span style="font-size:11px;font-weight:400;color:rgba(255,255,255,0.3);">/mo</span>
    </div>
  `;

  container.appendChild(card);

  if (window.lucide) lucide.createIcons({ nameAttr: 'data-lucide' });
};
