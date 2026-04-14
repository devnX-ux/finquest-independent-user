// ============================================
// VISUALIZATION ENGINE
// ============================================

class VisualizationEngine {
  constructor(containerId = 'visualizationCanvas') {
    this.container = document.getElementById(containerId);
    this.shownVisuals = new Set();
    this.currentAgent = null;
    
    if (this.container) {
      this.container.innerHTML = '<div class="viz-layer"></div>';
      this.layer = this.container.querySelector('.viz-layer');
    }
  }

  // Keyword triggers for each agent
  triggers = {
    analyst: [
      { kw: ['€87', '87 euro', 'eighty-seven'], viz: 'bigNumber', data: { value: 87, label: 'Monthly Waste' } },
      { kw: ['hesburger'], viz: 'merchantCard', data: { name: 'Hesburger', icon: '🍔', color: '#e31e24', amount: 47 } },
      { kw: ['wolt'], viz: 'merchantCard', data: { name: 'Wolt', icon: '🛵', color: '#00c2e8', amount: 26 } },
      { kw: ['bolt food'], viz: 'merchantCard', data: { name: 'Bolt Food', icon: '⚡', color: '#34d186', amount: 14 } },
      { kw: ['per year', 'yearly', '1044', '1,044'], viz: 'yearlyExplosion', data: { value: 1044 } },
      { kw: ['barcelona', 'trip', 'weekend'], viz: 'comparison', data: { emoji: '✈️', title: 'Weekend in Barcelona' } }
    ],
    economist: [
      { kw: ['brain', 'wired'], viz: 'brain' },
      { kw: ['dopamine', 'reward', 'instant'], viz: 'dopamine' },
      { kw: ['thursday', 'tired', 'fatigue', 'depleted'], viz: 'weekEnergy' },
      { kw: ['not bad with money', 'human', 'not your fault'], viz: 'reassurance' }
    ],
    projector: [
      { kw: ['€43', '43 euro', 'forty-three', 'half'], viz: 'savingsAmount', data: { value: 43 } },
      { kw: ['compound', 'interest', 'grows'], viz: 'growthChart' },
      { kw: ['113,733', '113733', 'hundred thirteen'], viz: 'bigNumber', data: { value: 113733, label: 'Future Value', prefix: '€' } },
      { kw: ['free money', '93,000', 'free'], viz: 'freeMoney', data: { contributed: 20640, interest: 93093 } },
      { kw: ['€5 burger', 'skip today', 'becomes'], viz: 'burgerToMoney' }
    ],
    coach: [
      { kw: ['picture yourself', '65', 'future self'], viz: 'futureSelf' },
      { kw: ['2 minute', 'two minute', 'tiny'], viz: 'tinyAction' },
      { kw: ['20%', 'twenty percent', 'tax rebate', 'latvia'], viz: 'taxBonus' },
      { kw: ['ready to start', 'counting on you'], viz: 'ctaButton' }
    ]
  };

  onTranscript(text, agentId) {
    if (!text || !this.layer) return;
    this.currentAgent = agentId;
    const lower = text.toLowerCase();
    const agentTriggers = this.triggers[agentId] || [];

    agentTriggers.forEach(t => {
      const triggered = t.kw.some(k => lower.includes(k.toLowerCase()));
      const vizId = t.viz + JSON.stringify(t.data || {});

      if (triggered && !this.shownVisuals.has(vizId)) {
        this.shownVisuals.add(vizId);
        this.show(t.viz, t.data);
      }
    });
  }

  onAgentChange(agentId) {
    this.currentAgent = agentId;
    this.shownVisuals.clear();
    this.clearAll();
  }

  show(type, data = {}) {
    const el = document.createElement('div');
    el.className = `viz-item viz-${type}`;

    switch (type) {
      case 'bigNumber':
        el.innerHTML = `
          <div class="big-num-val"><span class="prefix">${data.prefix || '€'}</span><span class="num">0</span></div>
          <div class="big-num-label">${data.label}</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.countUp(el.querySelector('.num'), data.value);
        this.autoRemove(el, 4000);
        break;

      case 'merchantCard':
        el.style.setProperty('--color', data.color);
        el.innerHTML = `
          <div class="merchant-icon">${data.icon}</div>
          <div class="merchant-name">${data.name}</div>
          <div class="merchant-amount">€${data.amount}<span>/mo</span></div>
          <div class="merchant-bar"><div class="bar-fill"></div></div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        setTimeout(() => el.querySelector('.bar-fill').style.width = '80%', 200);
        this.autoRemove(el, 4000);
        break;

      case 'yearlyExplosion':
        el.innerHTML = `
          <div class="yearly-calc">€87 × 12 =</div>
          <div class="yearly-total"><span class="num">€0</span><span class="label">per year!</span></div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        setTimeout(() => {
          this.countUp(el.querySelector('.num'), data.value, '€');
          el.classList.add('explode');
        }, 500);
        this.autoRemove(el, 4500);
        break;

      case 'comparison':
        el.innerHTML = `
          <div class="comp-equals">=</div>
          <div class="comp-emoji">${data.emoji}</div>
          <div class="comp-title">${data.title}</div>
          <div class="comp-freq">Every month!</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4000);
        break;

      case 'brain':
        el.innerHTML = `
          <div class="brain-emoji">🧠</div>
          <div class="brain-signals"><div class="signal"></div><div class="signal"></div><div class="signal"></div></div>
          <div class="brain-label">Your Brain on Convenience</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 3500);
        break;

      case 'dopamine':
        el.innerHTML = `
          <div class="dopa-icon">⚡</div>
          <div class="dopa-text">Instant Reward</div>
          <div class="dopa-bar"><div class="dopa-fill"></div></div>
          <div class="dopa-desc">Wolt = 1 tap away</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        setTimeout(() => el.querySelector('.dopa-fill').style.width = '100%', 300);
        this.autoRemove(el, 3500);
        break;

      case 'weekEnergy':
        el.innerHTML = `
          <div class="week-title">Your Energy Level</div>
          <div class="week-bars">
            <div class="week-bar" style="--h:90%"><span>Mon</span></div>
            <div class="week-bar" style="--h:80%"><span>Tue</span></div>
            <div class="week-bar" style="--h:65%"><span>Wed</span></div>
            <div class="week-bar low" style="--h:40%"><span>Thu</span></div>
            <div class="week-bar low" style="--h:30%"><span>Fri</span></div>
          </div>
          <div class="week-note">Wolt orders spike here! 📱</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4500);
        break;

      case 'reassurance':
        el.innerHTML = `
          <div class="reassure-icon">💚</div>
          <div class="reassure-text">You're not bad with money.<br><span>You're human.</span></div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4000);
        break;

      case 'savingsAmount':
        el.innerHTML = `
          <div class="save-label">Save just half:</div>
          <div class="save-amount">€${data.value}<span>/month</span></div>
          <div class="save-note">= 3 fewer Wolt orders</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4000);
        break;

      case 'growthChart':
        el.innerHTML = `
          <div class="growth-title">The Power of Compound Interest</div>
          <svg viewBox="0 0 400 180" class="growth-svg">
            <defs><linearGradient id="gGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" style="stop-color:#50c878;stop-opacity:0.2"/>
              <stop offset="100%" style="stop-color:#50c878;stop-opacity:0.7"/>
            </linearGradient></defs>
            <path class="growth-area" d="M20 160Q100 140,200 100T380 20L380 160Z" fill="url(#gGrad)"/>
            <path class="growth-line contrib" d="M20 160Q100 150,200 130T380 90"/>
            <path class="growth-line total" d="M20 160Q100 130,200 80T380 20"/>
          </svg>
          <div class="growth-labels"><span>Today</span><span>Age 65</span></div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        setTimeout(() => el.querySelectorAll('.growth-line').forEach(l => l.classList.add('draw')), 100);
        this.autoRemove(el, 5500);
        break;

      case 'freeMoney':
        el.innerHTML = `
          <div class="money-split">
            <div class="money-part"><div class="money-label">You put in</div><div class="money-val">€${data.contributed.toLocaleString()}</div></div>
            <div class="money-plus">+</div>
            <div class="money-part free"><div class="money-label">Interest gives</div><div class="money-val">€${data.interest.toLocaleString()}</div><div class="money-badge">FREE! 🎉</div></div>
          </div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 5000);
        break;

      case 'burgerToMoney':
        el.innerHTML = `
          <div class="transform">
            <div class="t-from"><div class="t-icon">🍔</div><div class="t-val">€5</div><div class="t-label">Skip today</div></div>
            <div class="t-arrow"><div class="arrow-line"></div><div class="arrow-years">40 years</div></div>
            <div class="t-to"><div class="t-icon">💰</div><div class="t-val">€26</div><div class="t-label">At retirement</div></div>
          </div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4500);
        break;

      case 'futureSelf':
        el.innerHTML = `
          <div class="future-avatar"><div class="future-glow"></div><div class="future-emoji">👴</div></div>
          <div class="future-age">You at 65</div>
          <div class="future-msg">Financially free. No stress.</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4500);
        break;

      case 'tinyAction':
        el.innerHTML = `
          <div class="tiny-icon">⏱️</div>
          <div class="tiny-time">2 minutes</div>
          <div class="tiny-text">One decision.<br>Then it's automatic forever.</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4000);
        break;

      case 'taxBonus':
        el.innerHTML = `
          <div class="tax-flag">🇱🇻</div>
          <div class="tax-content">
            <div class="tax-title">Latvia Tax Rebate</div>
            <div class="tax-value">20% BACK</div>
            <div class="tax-desc">On every euro you invest</div>
          </div>
          <div class="tax-badge">Free money!</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        this.autoRemove(el, 4500);
        break;

      case 'ctaButton':
        el.innerHTML = `
          <div class="cta-text">Ready to start?</div>
          <button class="cta-btn" onclick="window.startInvesting?.()">🚀 Start with €43/month</button>
          <div class="cta-sub">Takes 2 minutes. Cancel anytime.</div>`;
        this.layer.appendChild(el);
        this.animateIn(el);
        // CTA stays visible - no auto-remove
        break;
    }
  }

  animateIn(el) {
    el.style.opacity = '0';
    el.style.transform = 'scale(0.8)';
    requestAnimationFrame(() => {
      el.style.transition = 'all 0.5s cubic-bezier(0.4,0,0.2,1)';
      el.style.opacity = '1';
      el.style.transform = 'scale(1)';
    });
  }

  autoRemove(el, delay) {
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-20px)';
      setTimeout(() => el.remove(), 500);
    }, delay);
  }

  countUp(el, target, prefix = '') {
    let current = 0;
    const step = target / 40;
    const interval = setInterval(() => {
      current += step;
      if (current >= target) {
        current = target;
        clearInterval(interval);
      }
      el.textContent = prefix + Math.round(current).toLocaleString();
    }, 30);
  }

  clearAll() {
    if (this.layer) this.layer.innerHTML = '';
  }
}

window.VisualizationEngine = VisualizationEngine;
