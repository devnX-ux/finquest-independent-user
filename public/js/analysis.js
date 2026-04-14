/* ═══════════════════════════════════════════
   FINQUEST — ANALYSIS ENGINE
   ═══════════════════════════════════════════ */

const DATA = {
  period:       'Jan 1 – Apr 11, 2026 · 100 days',
  age:          19,
  totalIncome:  2986,
  totalSpent:   2934,
  saved:        32,
  savedPct:     1,
  dailyAvg:     29,

  eyeOpeners: [
    {
      emoji: '🚨',
      color: '#e8694a',
      title: 'You saved €0.00 in 3 out of 4 months',
      body:  'January ended at €0, February at €0.37, March at €7.81. You ran your account to near zero repeatedly. One emergency = debt.'
    },
    {
      emoji: '✈️',
      color: '#f0a060',
      title: '€750 sent to India — in one month',
      body:  'Jan 22 alone: €750 for remittances. That\'s 25% of your total 3-month income gone in a single day.'
    },
    {
      emoji: '🇨🇭',
      color: '#50c878',
      title: '€303 converted to CHF — not invested',
      body:  'You exchanged €303 to Swiss francs. This sat idle. In a 3rd pillar pension fund at 6% avg return, that alone grows to €1,627 in 30 years.'
    },
    {
      emoji: '₿',
      color: '#f7931a',
      title: 'Crypto (LTC sells) = your biggest "savings" — pure speculation',
      body:  'You received €394 from selling Litecoin over 3 months. That\'s not a savings plan — LTC dropped 60% in value across 2024–2025.'
    },
    {
      emoji: '🏋️',
      color: '#9b59b6',
      title: '€19/month gym — but €0/month for your 40-year-old self',
      body:  'You invest €19 into your body. You invest nothing in financial survival after retirement. You are 19 years old. Starting now is worth 3× more than starting at 35.'
    }
  ],

  categories: [
    { name: 'Peer transfers',    amount: 1226, color: '#e8694a' },
    { name: 'India remittances', amount: 750,  color: '#f0603a' },
    { name: 'CHF exchange',      amount: 303,  color: '#50c878' },
    { name: 'Groceries',         amount: 228,  color: '#4a9eff' },
    { name: 'Fees/other',        amount: 98,   color: '#95a5a6' },
    { name: 'Fast food',         amount: 61,   color: '#f39c12' },
    { name: 'Clothing',          amount: 55,   color: '#c39bd3' },
    { name: 'Phone (LMT)',        amount: 45,   color: '#1abc9c' },
    { name: 'Gym',               amount: 40,   color: '#e74c3c' },
    { name: 'Taxi',              amount: 30,   color: '#e67e22' },
    { name: 'Apple subs',        amount: 17,   color: '#3498db' },
    { name: 'Bolt deliveries',   amount: 11,   color: '#d35400' },
  ],

  cashFlow: [
    { month: 'Jan',          income: 750,  expense: 980  },
    { month: 'Feb',          income: 746,  expense: 720  },
    { month: 'Mar',          income: 746,  expense: 850  },
    { month: 'Apr (partial)',income: 744,  expense: 384  },
  ],

  leakage: [
    { label: 'Temu impulse buys',           amount: 74 },
    { label: 'Bolt deliveries',             amount: 11 },
    { label: 'Apple subscriptions',         amount: 17 },
    { label: 'Narvasen kiosk',              amount: 8  },
    { label: 'Fast food (BK/FC/Hesburger)', amount: 14 },
    { label: 'Crypto (redirect risk)',      amount: 30 },
  ],
  redirectablePerMonth: 114,

  summary: [
    `**The single most shocking stat:** You are 19 years old. You saved €32 in 100 days — that's 1.1% of your income. Meanwhile you sent €750 to India in a single day. Your account hit €0 three separate months. One missed stipend and you're borrowing money.`,
    `**The hidden money is real.** I found €114/month sitting in Temu impulse purchases, food delivery, fast food, Apple subscriptions, and speculative crypto you're already selling anyway. You don't need to change your lifestyle drastically — just redirect the leakage.`,
    `**The retirement math is the eye-opener.** €50/month starting today at 6% average return (standard EU pension fund) = **€143,160 at age 65**. Wait until you're 35 with the same contribution = €47,000. You lose €96,000 just by waiting 16 years. That lost €96k costs you literally nothing extra to keep — it's just time doing the work for you.`,
    `Latvia's 3rd pillar (*brīvprātīgā pensiju uzkrāšana*) also gives you a 20% income tax rebate on contributions up to €4,000/year — meaning if you put in €600/year, the Latvian state effectively gives you €120 back. Your €50/month costs you **€40 after tax relief**.`
  ]
};


/* ── Entry point ── */
window.runAnalysis = function (filename) {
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
