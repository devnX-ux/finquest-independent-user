/* ═══════════════════════════════════════════
   FINQUEST — ANALYSIS ENGINE
   ═══════════════════════════════════════════ */

let DATA = null;

const CAT_COLORS = {
  'PEER_TRANSFERS': '#e8694a',
  'FOOD_DELIVERY': '#f0603a',
  'GROCERIES': '#4a9eff',
  'TRANSPORT': '#e67e22',
  'SUBSCRIPTIONS': '#3498db',
  'ENTERTAINMENT': '#c39bd3',
  'SHOPPING': '#9b59b6',
  'UTILITIES': '#1abc9c',
  'RENT': '#e74c3c',
  'HEALTHCARE': '#95a5a6',
  'OTHER': '#607d8b'
};

function processRawData(raw) {
  const txns = raw.transactions || [];
  const items = txns.filter(t => !t.isCredit);
  const totalIncome = txns.filter(t => t.isCredit).reduce((s, t) => s + t.amount, 0);
  const totalSpent = items.reduce((s, t) => s + t.amount, 0);
  
  // Group by category
  const catMap = {};
  items.forEach(t => {
    const c = t.category || 'OTHER';
    if (!catMap[c]) catMap[c] = 0;
    catMap[c] += t.amount;
  });
  
  const categories = Object.entries(catMap)
    .map(([name, amount]) => ({
      name: name.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase()),
      amount: Math.round(amount),
      color: CAT_COLORS[name] || CAT_COLORS['OTHER']
    }))
    .sort((a, b) => b.amount - a.amount);

  // Cash flow by month
  const flowMap = {};
  txns.forEach(t => {
    const m = t.date.split(' ')[0]; // Basic "Jan", "Feb" extraction
    if (!flowMap[m]) flowMap[m] = { income: 0, expense: 0 };
    if (t.isCredit) flowMap[m].income += t.amount;
    else flowMap[m].expense += t.amount;
  });
  
  const cashFlow = Object.entries(flowMap).map(([month, d]) => ({
    month,
    income: Math.round(d.income),
    expense: Math.round(d.expense)
  }));

  // Leakage (Discretionary)
  const leakageCats = ['FOOD_DELIVERY', 'SUBSCRIPTIONS', 'ENTERTAINMENT', 'SHOPPING'];
  const leakage = items
    .filter(t => leakageCats.includes(t.category))
    .slice(0, 8)
    .map(t => ({ label: t.description, amount: Math.round(t.amount) }));

  const months = cashFlow.length || 1;
  const redirectablePerMonth = Math.round(items.filter(t => leakageCats.includes(t.category)).reduce((s, t) => s + t.amount, 0) / months);

  // Eye openers (Dynamic-ish)
  const topCat = categories[0]?.name || 'Unknown';
  const saved = totalIncome - totalSpent;
  
  return {
    period: `${raw.periodStart || 'Unknown'} – ${raw.periodEnd || 'Unknown'}`,
    age: 19, // Default for now
    totalIncome: Math.round(totalIncome),
    totalSpent: Math.round(totalSpent),
    saved: Math.round(saved),
    dailyAvg: Math.round(totalSpent / (months * 30)),
    categories,
    cashFlow,
    leakage,
    redirectablePerMonth,
    eyeOpeners: [
      { emoji: '📊', color: '#e8694a', title: `Your top expense is ${topCat}`, body: `You spent €${categories[0]?.amount || 0} on ${topCat} over this period.` },
      { emoji: '🚨', color: '#f0a060', title: 'Savings Rate', body: `You are saving roughly ${Math.max(0, Math.round((saved / totalIncome) * 100))}% of your income.` },
      { emoji: '⚡', color: '#50c878', title: 'Redirectable Wealth', body: `We found €${redirectablePerMonth}/month in discretionary leakage that could be compounding instead.` }
    ],
    summary: [
      `Based on your statement, your total spending reached **€${Math.round(totalSpent).toLocaleString()}**.`,
      `The biggest opportunity lies in your **${topCat}** spending, which represents a significant portion of your outflow.`,
      `By redirecting just half of your discretionary leakage (€${Math.round(redirectablePerMonth/2)}/mo), you could build a substantial safety net for your future self.`
    ]
  };
}


/* ── Entry point ── */
window.prepAnalysisData = function(rawResponse) {
  DATA = processRawData(rawResponse);
  console.log('📊 Analysis data prepped for story.');
  return DATA;
};

window.runAnalysis = function (rawResponse) {
  DATA = processRawData(rawResponse);
  const overlay = document.getElementById('analysisOverlay');
  const badge   = document.getElementById('chatBadge');
  const thinking = document.getElementById('chatThinking');
  overlay.classList.remove('hidden');
  if (badge)   badge.style.opacity   = '0';
  if (thinking) thinking.style.opacity = '0';
  animateLoading();
};


/* ── Loading sequence ── */
function animateLoading() {
  const steps = document.querySelectorAll('.load-step');
  const fill  = document.getElementById('loadBarFill');
  const loadState = document.getElementById('loadingState');

  // Animate dots in title
  const dotsEl = document.getElementById('loadDots');
  let dotCount = 0;
  const dotTimer = setInterval(() => {
    dotCount = (dotCount + 1) % 4;
    dotsEl.textContent = '.'.repeat(dotCount);
  }, 400);

  let i = 0;
  const stepTimer = setInterval(() => {
    if (i < steps.length) {
      steps[i].classList.add('active');
      fill.style.width = ((i + 1) / steps.length * 100) + '%';
      i++;
    } else {
      clearInterval(stepTimer);
      clearInterval(dotTimer);
      setTimeout(() => {
        loadState.style.opacity = '0';
        setTimeout(() => {
          loadState.style.display = 'none';
          showContent();
        }, 350);
      }, 500);
    }
  }, 520);
}


/* ── Show content ── */
function showContent() {
  const content = document.getElementById('analysisContent');
  content.classList.remove('hidden');

  renderEyeOpeners();
  renderStats();
  renderLeakage();
  renderSummary();

  // Charts need a tick to paint dimensions
  setTimeout(() => { renderCategoryChart(); renderCashflowChart(); }, 80);
  setTimeout(() => { renderPensionChart(50); initSlider(); }, 160);

  document.getElementById('closeAnalysis').addEventListener('click', closeAnalysis);
}

function closeAnalysis() {
  const overlay  = document.getElementById('analysisOverlay');
  const badge    = document.getElementById('chatBadge');
  const thinking = document.getElementById('chatThinking');

  overlay.classList.add('hidden');
  if (badge)   badge.style.opacity   = '1';
  if (thinking) thinking.style.opacity = '1';

  // Reset loading state for next time
  const loadState = document.getElementById('loadingState');
  loadState.style.display = '';
  loadState.style.opacity = '1';
  document.getElementById('analysisContent').classList.add('hidden');
  document.getElementById('loadBarFill').style.width = '0';
  document.querySelectorAll('.load-step').forEach(s => s.classList.remove('active'));
}


/* ── Eye-Openers ── */
function renderEyeOpeners() {
  const grid = document.getElementById('eyeGrid');
  grid.innerHTML = '';
  DATA.eyeOpeners.forEach((item, i) => {
    const card = document.createElement('div');
    card.className = 'eye-card';
    card.style.setProperty('--card-color', item.color);
    card.style.animationDelay = (i * 0.11) + 's';
    card.innerHTML = `
      <div class="eye-emoji">${item.emoji}</div>
      <div>
        <div class="eye-title">${item.title}</div>
        <div class="eye-text">${item.body}</div>
      </div>`;
    grid.appendChild(card);
  });
}


/* ── Stats ── */
function renderStats() {
  const specs = [
    { label: 'Total income',        value: DATA.totalIncome, prefix: '€', note: 'Incl. stipends & crypto' },
    { label: 'Total spent',         value: DATA.totalSpent,  prefix: '€', note: '99% of income', hl: true },
    { label: 'Saved',               value: DATA.saved,       prefix: '€', note: 'only 1% of income' },
    { label: 'Per day average spend',value: DATA.dailyAvg,   prefix: '€', note: 'across 100 days' },
  ];
  const grid = document.getElementById('statsGrid');
  grid.innerHTML = '';
  specs.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'stat-card' + (s.hl ? ' stat-hl' : '');
    el.style.animationDelay = (0.05 + i * 0.08) + 's';
    el.innerHTML = `
      <div class="stat-label">${s.label}</div>
      <div class="stat-value">${s.prefix}0</div>
      <div class="stat-note">${s.note}</div>`;
    grid.appendChild(el);
    countUp(el.querySelector('.stat-value'), s.value, s.prefix, 1100 + i * 80);
  });
}

function countUp(el, target, prefix, duration) {
  const start = performance.now();
  (function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = prefix + Math.round(eased * target).toLocaleString();
    if (t < 1) requestAnimationFrame(tick);
  })(performance.now());
}


/* ── Category Chart ── */
let catChart = null;
function renderCategoryChart() {
  const canvas = document.getElementById('categoryChart');
  if (!canvas) return;
  if (catChart) catChart.destroy();

  const d = DATA.categories.slice(0, 9);
  catChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: d.map(x => x.name),
      datasets: [{
        data: d.map(x => x.amount),
        backgroundColor: d.map(x => x.color + 'bb'),
        borderColor:     d.map(x => x.color),
        borderWidth: 1.5,
        borderRadius: 4,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 950, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: tooltipDefaults({ label: ctx => ' €' + ctx.parsed.y })
      },
      scales: {
        x: chartScaleX({ maxRotation: 35 }),
        y: chartScaleY({ callback: v => '€' + v })
      }
    }
  });
}


/* ── Cashflow Chart ── */
let flowChart = null;
function renderCashflowChart() {
  const canvas = document.getElementById('cashflowChart');
  if (!canvas) return;
  if (flowChart) flowChart.destroy();

  const d = DATA.cashFlow;
  flowChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: d.map(x => x.month),
      datasets: [
        {
          label: 'Income',
          data: d.map(x => x.income),
          backgroundColor: 'rgba(80,200,120,.65)',
          borderColor: '#50c878',
          borderWidth: 1.5,
          borderRadius: 4,
          borderSkipped: false,
        },
        {
          label: 'Expense',
          data: d.map(x => x.expense),
          backgroundColor: 'rgba(232,105,74,.65)',
          borderColor: '#e8694a',
          borderWidth: 1.5,
          borderRadius: 4,
          borderSkipped: false,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 950, easing: 'easeOutQuart' },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#555', font: { size: 10 }, boxWidth: 10, boxHeight: 10 }
        },
        tooltip: tooltipDefaults({ label: ctx => ` ${ctx.dataset.label}: €${ctx.parsed.y}` })
      },
      scales: {
        x: chartScaleX(),
        y: chartScaleY({ callback: v => '€' + v })
      }
    }
  });
}


/* ── Leakage ── */
function renderLeakage() {
  const grid = document.getElementById('leakageGrid');
  grid.innerHTML = '';
  DATA.leakage.forEach((item, i) => {
    const el = document.createElement('div');
    el.className = 'leakage-card';
    el.style.animationDelay = (i * 0.06) + 's';
    el.innerHTML = `<div class="leakage-label">${item.label}</div><div class="leakage-amount">€${item.amount}</div>`;
    grid.appendChild(el);
  });
  document.getElementById('redirectTotal').textContent = '€' + DATA.redirectablePerMonth + ' / month';
}


/* ── Pension Calculator ── */
function calcPension(startAge, monthly, targetAge = 65, rate = 0.06) {
  const n = (targetAge - startAge) * 12;
  const r = rate / 12;
  const fv = monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
  return { fv: Math.round(fv), invested: monthly * n };
}

function pensionSeries(startAge, monthly) {
  const ages = [], values = [];
  for (let age = startAge; age <= 65; age++) {
    ages.push('Age ' + age);
    values.push(calcPension(startAge, monthly, age).fv);
  }
  return { ages, values };
}

let pensionChartInst = null;
function renderPensionChart(monthly) {
  const canvas = document.getElementById('pensionChart');
  if (!canvas) return;

  const d      = DATA;
  const nowAge = d.age;

  // Full age axis from now → 65
  const labels = [];
  for (let a = nowAge; a <= 65; a++) labels.push('Age ' + a);

  const nowVals = labels.map((_, i) => calcPension(nowAge, monthly, nowAge + i).fv);
  const latVals = labels.map((_, i) => {
    const age = nowAge + i;
    return age >= 35 ? calcPension(35, monthly, age).fv : null;
  });

  if (pensionChartInst) {
    // Smooth update without full rebuild
    pensionChartInst.data.datasets[0].data = nowVals;
    pensionChartInst.data.datasets[1].data = latVals;
    pensionChartInst.update('active');
    renderPensionCards(monthly);
    return;
  }

  const ctx = canvas.getContext('2d');
  const h   = canvas.offsetHeight || 220;

  const g1 = ctx.createLinearGradient(0, 0, 0, h);
  g1.addColorStop(0, 'rgba(80,200,120,.35)');
  g1.addColorStop(1, 'rgba(80,200,120,0)');

  const g2 = ctx.createLinearGradient(0, 0, 0, h);
  g2.addColorStop(0, 'rgba(232,105,74,.22)');
  g2.addColorStop(1, 'rgba(232,105,74,0)');

  pensionChartInst = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: `Start now (age ${nowAge})`,
          data: nowVals,
          borderColor: '#50c878',
          backgroundColor: g1,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          tension: 0.42,
          fill: true,
        },
        {
          label: 'Start at 35',
          data: latVals,
          borderColor: '#e8694a',
          backgroundColor: g2,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          tension: 0.42,
          fill: true,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 1100, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#555', font: { size: 10 }, boxWidth: 24, boxHeight: 2 }
        },
        tooltip: tooltipDefaults({
          label: ctx => ` ${ctx.dataset.label}: €${Math.round(ctx.parsed.y).toLocaleString()}`
        })
      },
      scales: {
        x: chartScaleX({ maxTicksLimit: 9 }),
        y: chartScaleY({ callback: v => '€' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v) })
      }
    }
  });

  renderPensionCards(monthly);
}

function renderPensionCards(monthly) {
  const nowRes = calcPension(DATA.age, monthly);
  const latRes = calcPension(35,      monthly);
  const diff   = nowRes.fv - latRes.fv;
  const mult   = (nowRes.fv / (latRes.fv || 1));

  document.getElementById('pensionCards').innerHTML = `
    <div class="prc green">
      <div class="prc-label">Start now (age ${DATA.age}) — ${65 - DATA.age} years</div>
      <div class="prc-value">€${nowRes.fv.toLocaleString()}</div>
      <div class="prc-note">total invested: €${nowRes.invested.toLocaleString()}</div>
    </div>
    <div class="prc red">
      <div class="prc-label">Start at 35 — 30 years</div>
      <div class="prc-value">€${latRes.fv.toLocaleString()}</div>
      <div class="prc-note">total invested: €${latRes.invested.toLocaleString()}</div>
    </div>`;

  document.getElementById('pensionHighlight').innerHTML = `
    <div class="highlight-box">
      <div class="hl-heading">💡 The math is brutal in your favour right now</div>
      <p>Starting at ${DATA.age} vs 35 with the same <strong>€${monthly}/month</strong>: you end up with
        <strong>${mult.toFixed(1)}× more money</strong> by contributing only
        €${((65 - DATA.age - 30) * monthly * 12).toLocaleString()} extra.
        Every year you wait costs you roughly
        <strong>€${Math.round(diff / (65 - 35)).toLocaleString()}</strong> at retirement.
      </p>
    </div>`;
}


/* ── Slider ── */
function initSlider() {
  const slider      = document.getElementById('contribSlider');
  const sliderValue = document.getElementById('sliderValue');
  const label       = document.getElementById('pensionContribLabel');
  if (!slider) return;

  slider.addEventListener('input', () => {
    const v = parseInt(slider.value, 10);
    sliderValue.textContent = '€' + v + ' / month';
    label.textContent       = '€' + v;
    renderPensionChart(v);
  });
}


/* ── Summary ── */
function renderSummary() {
  const section = document.getElementById('summarySection');
  const body = DATA.summary.map(p => {
    const html = p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    return `<p>${html}</p>`;
  }).join('');
  section.innerHTML = `
    <div class="summary-title">The brutal honest truth from your own numbers</div>
    <div class="summary-body">${body}</div>`;
}


/* ── Chart.js Helpers ── */
function tooltipDefaults({ label }) {
  return {
    backgroundColor: '#141414',
    borderColor: '#282828',
    borderWidth: 1,
    titleColor: '#ddd',
    bodyColor:  '#888',
    padding: 10,
    callbacks: { label }
  };
}
function chartScaleX({ maxRotation = 0, maxTicksLimit } = {}) {
  return {
    grid: { color: 'rgba(255,255,255,0.03)' },
    ticks: {
      color: '#444',
      font: { size: 9.5 },
      maxRotation,
      ...(maxTicksLimit ? { maxTicksLimit } : {})
    }
  };
}
function chartScaleY({ callback } = {}) {
  return {
    grid: { color: 'rgba(255,255,255,0.04)' },
    ticks: { color: '#444', font: { size: 9.5 }, callback },
    beginAtZero: true,
  };
}

/* ════════════════════════════════════════════
   STORY-SPECIFIC RENDERING
   ════════════════════════════════════════════ */

window.renderStoryPie = function(container) {
  const wrap = document.createElement('div');
  wrap.className = 'story-chart-wrap';
  wrap.innerHTML = '<canvas id="storyPieCanvas"></canvas>';
  container.appendChild(wrap);

  if (!DATA) {
    console.warn('⚠️ DATA not prepped yet for Pie Chart');
    return;
  }

  const cats = DATA.categories.slice(0, 5); // Just top 5 for story
  const ctx = document.getElementById('storyPieCanvas').getContext('2d');
  
  new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: cats.map(c => c.name),
      datasets: [{
        data: cats.map(c => c.amount),
        backgroundColor: cats.map(c => c.color),
        borderWidth: 0,
        hoverOffset: 15
      }]
    },
      options: {
      cutout: '60%',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: { color: '#bbb', font: { size: 14, weight: '600' }, padding: 20, boxWidth: 12 }
        }
      },
      animation: {
        duration: 2000,
        animateRotate: true,
        animateScale: true
      }
    }
  });
};

window.renderStoryProjection = function(container) {
  const wrap = document.createElement('div');
  wrap.className = 'story-chart-wrap';
  wrap.style.maxWidth = '550px';
  wrap.innerHTML = '<canvas id="storyProjectionCanvas"></canvas>';
  container.appendChild(wrap);

  if (!DATA) {
    console.warn('⚠️ DATA not prepped yet for Projection Chart');
    return;
  }

  const monthly = DATA.redirectablePerMonth || 100;
  const labels = [];
  const values = [];
  for (let i = 0; i <= 30; i++) {
    labels.push(`Year ${i}`);
    // Simple 7% compound interest calc
    const fv = monthly * 12 * ((Math.pow(1.07, i) - 1) / 0.07);
    values.push(Math.round(fv));
  }

  const ctx = document.getElementById('storyProjectionCanvas').getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, 'rgba(80,200,120,0.3)');
  gradient.addColorStop(1, 'rgba(80,200,120,0)');

  new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Projected Growth (7% yield)',
        data: values,
        borderColor: '#50c878',
        backgroundColor: gradient,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        borderWidth: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        x: { duration: 3000, from: 0 },
        y: { duration: 1500, from: 500 }
      },
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: { display: false },
        y: {
          grid: { display: false },
          ticks: { color: '#888', font: { size: 12 } }
        }
      }
    }
  });
};
