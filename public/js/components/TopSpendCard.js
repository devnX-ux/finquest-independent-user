window.renderTopSpendCard = function(containerId, index, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  card.className = 'top-spend-card pop-in';
  card.style.animationDelay = (index * 0.15) + 's';

  // Semantic Icon Mapping
  const iconMap = {
    'Food Delivery': 'utensils',
    'Groceries': 'shopping-bag',
    'Fast Food': 'pizza',
    'Restaurants': 'utensils-crossed',
    'Coffee Shops': 'coffee',
    'Subscriptions': 'zap',
    'Entertainment': 'monitor-play',
    'Transport': 'train',
    'Shopping': 'shopping-cart',
    'Utilities': 'home',
    'Rent': 'key',
    'Healthcare': 'heart-pulse',
    'Peer Transfers': 'arrow-right-left',
    'Transfers': 'arrow-right-left'
  };

  const iconName = iconMap[data.name] || 'credit-card';

  card.innerHTML = `
    <div class="tsc-left">
      <div class="tsc-icon" style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); display:flex; align-items:center; justify-content:center; width:40px; height:40px; border-radius:10px;">
        <i data-lucide="${iconName}" style="width:20px; height:20px; color:#ccc; stroke-width:2"></i>
      </div>
      <div class="tsc-info" style="margin-left: 12px; display:flex; flex-direction:column; justify-content:center;">
        <div class="tsc-name" style="font-size:14px; font-weight:600; color:#fff;">${data.name}</div>
        <div class="tsc-pct" style="font-size:12px; color:#888;">${data.percentage || 0}% of total</div>
      </div>
    </div>
    <div class="tsc-amount" style="font-size:18px; font-weight:700; color:#fff;">€${Math.round(data.amount)}<span style="font-size:12px; color:#888;">/mo</span></div>
  `;

  // Apply some inline styles to override legacy CSS since we're upgrading fidelity
  card.style.display = 'flex';
  card.style.justifyContent = 'space-between';
  card.style.alignItems = 'center';
  card.style.background = 'rgba(255,255,255,0.02)';
  card.style.border = '1px solid rgba(255,255,255,0.04)';
  card.style.padding = '14px 18px';
  card.style.borderRadius = '12px';

  container.appendChild(card);
  
  if (window.lucide) {
    lucide.createIcons({ nameAttr: 'data-lucide' });
  }
};
