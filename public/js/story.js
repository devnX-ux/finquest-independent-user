/* ════════════════════════════════════════════
   FINQUEST — LIVE VISUAL CANVAS ENGINE
   Builds the transaction map + cinematic story
   ════════════════════════════════════════════ */

/* ── Category → color map ── */
const CAT_COLORS_MAP = {
  FOOD_DELIVERY:  '#f0603a',
  FAST_FOOD:      '#e8694a',
  RESTAURANTS:    '#e8694a',
  GROCERIES:      '#4a9eff',
  TRANSPORT:      '#e67e22',
  SUBSCRIPTIONS:  '#3498db',
  ENTERTAINMENT:  '#c39bd3',
  SHOPPING:       '#9b59b6',
  UTILITIES:      '#1abc9c',
  RENT:           '#e74c3c',
  HEALTHCARE:     '#95a5a6',
  COFFEE_SHOPS:   '#d4890a',
  CONVENIENCE:    '#d4890a',
  SALARY:         '#50c878',
  TRANSFERS:      '#2a2a2a',
  OTHER:          '#404040',
};

const WASTE_CATS = new Set([
  'FOOD_DELIVERY','FAST_FOOD','RESTAURANTS','COFFEE_SHOPS',
  'CONVENIENCE','SUBSCRIPTIONS','ENTERTAINMENT','SHOPPING'
]);

/* ══════════════════════════════
   QUEUE SYSTEM
   ══════════════════════════════ */
const StoryQueue = [];
let isStoryPlaying = false;
let canvasReady    = false;

window.queueAgentFlow = function(agentId, data) {
  StoryQueue.push({ agentId, data });
  if (!isStoryPlaying) processStoryQueue();
};

async function processStoryQueue() {
  if (StoryQueue.length === 0) { isStoryPlaying = false; return; }
  isStoryPlaying = true;
  const { agentId, data } = StoryQueue.shift();

  if (typeof AGENTS !== 'undefined' && typeof activateAgent === 'function') {
    const idx = AGENTS.findIndex(a => a.id === agentId);
    if (idx !== -1) activateAgent(idx, false, true);
  }

  await runAgentFlow(agentId, data);
  processStoryQueue();
}

/* ══════════════════════════════
   CANVAS INIT — called right after PDF parses
   ══════════════════════════════ */
window.initStoryCanvas = function(rawData) {
  const layer = document.getElementById('storyLayer');
  console.log('[CANVAS] initStoryCanvas called. #storyLayer exists:', !!layer);
  if (!layer) {
    console.error('[CANVAS] #storyLayer not found in DOM');
    return;
  }

  // Show the layer — CSS already handles position:absolute within .chat-area
  // Never set position:fixed — that breaks the contained layout
  layer.style.display = 'flex';
  layer.style.flexDirection = 'column';
  layer.style.width = '100%';
  layer.style.height = '100%';

  layer.innerHTML = `
    <div id="agentCanvas" style="
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      overflow: hidden;
      position: relative;
    ">
      <div style="color:rgba(255,255,255,0.15); font-size:13px; letter-spacing:0.1em;">
        Initializing...
      </div>
    </div>
    <button id="skipStoryBtn" style="
      position: absolute;
      top: 12px; right: 12px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.1);
      color: rgba(255,255,255,0.5);
      padding: 5px 12px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
      z-index: 20;
    ">Skip →</button>
  `;

  document.getElementById('skipStoryBtn')?.addEventListener('click', () => {
    if (window.audioPlayer) {
      window.audioPlayer.pause();
      window.audioPlayer.src = '';
    }
  });

  canvasReady = true;
  console.log('[CANVAS] initStoryCanvas complete. #agentCanvas ready.');
};

/* ══════════════════════════════
   MAIN AGENT FLOW
   ══════════════════════════════ */
async function runAgentFlow(agentId, data) {
  if (!canvasReady) window.initStoryCanvas(window.transactionData);

  if (agentId === 'spending-analyst') {
    if (window.runAnalystFlow) {
      await window.runAnalystFlow(data);
      return;
    }
  }

  if (agentId === 'economist') {
    if (window.runEconomistFlow) {
      await window.runEconomistFlow(data);
      return;
    }
  }

  if (agentId === 'strategist') {
    if (window.runStrategistFlow) {
      await window.runStrategistFlow(data);
      return;
    }
  }

  if (agentId === 'behaviorist') {
    if (window.runBehavioristFlow) {
      await window.runBehavioristFlow(data);
      return;
    }
  }

  const segments = data.insight
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .filter(s => s.trim());
  const parts = segments.length ? segments : [data.insight];

  for (let i = 0; i < parts.length; i++) {
    const text = parts[i].trim();

    // Trigger visuals on first segment only
    if (i === 0) triggerAgentVisual(agentId, data);

    if (window.typeNarration) window.typeNarration(text);
    if (window.speakSentence) await window.speakSentence(agentId, text);

    await new Promise(r => setTimeout(r, 300));
  }
}

/* ══════════════════════════════
   VISUAL DISPATCH
   ══════════════════════════════ */
function triggerAgentVisual(agentId, data) {
  const D = window.DATA;
  if (!D) return;

  // Fade out intro title when first agent fires
  const intro = document.getElementById('storyIntroTitle');
  const introSub = document.getElementById('storyIntroSub');
  if (intro && intro.style.opacity !== '0') {
    intro.style.transition = 'opacity 0.4s, transform 0.4s';
    intro.style.opacity = '0';
    intro.style.transform = 'translateY(-8px)';
    introSub.style.transition = 'opacity 0.3s';
    introSub.style.opacity = '0';
  }

  switch (agentId) {

    /* ─── SPENDING ANALYST ─── */
    case 'spending-analyst': {
      const topM = getTopMerchant();
      const topCat = D.categories.filter(c =>
        !['Other', 'Transfers'].includes(c.name)
      )[0];

      setTypography({
        headline: `You spent <span class="hl-accent">€${D.totalSpent.toLocaleString()}</span>`,
        stat:     topM
          ? `<span class="hl-accent">${topM.pct}%</span> went to <strong>${topM.name}</strong>`
          : topCat
            ? `Biggest category: <strong>${topCat.name}</strong>`
            : '',
        sub:      `Across ${D.cashFlow.length || '?'} months · ${D.categories.length} categories tracked`,
      });

      setTimeout(() => showSummaryPanel(D), 700);
      break;
    }

    /* ─── ECONOMIST ─── */
    case 'economist': {
      const daily = Math.round(D.redirectablePerMonth / 30);
      const tenYr = Math.round(
        D.redirectablePerMonth * 12 * ((Math.pow(1.07, 10) - 1) / 0.07)
      );

      setTypography({
        headline: `<span class="hl-warn">€${daily}</span> vanishing every day`,
        stat:     `→ <strong>€${tenYr.toLocaleString()}</strong> in 10 years if invested at 7%`,
        sub:      data.impact || '',
      });

      setTimeout(() => showProjectionPanel(D), 600);
      break;
    }

    /* ─── STRATEGIST ─── */
    case 'strategist': {
      setTypography({
        headline: `Save <span class="hl-green">€${D.redirectablePerMonth.toLocaleString()}</span>/month`,
        stat:     `Starting today → <strong>${65 - 19} years</strong> of compounding`,
        sub:      data.cta || '',
      });

      setTimeout(() => showActionPanel(data), 500);
      break;
    }
  }
}

/* ══════════════════════════════
   TYPOGRAPHY
   ══════════════════════════════ */
function setTypography({ headline, stat, sub }) {
  const hEl = document.getElementById('storyHeadline');
  const sEl = document.getElementById('storyStatLine');
  const bEl = document.getElementById('storySubline');
  if (!hEl) return;

  // Clear → set → animate in
  [hEl, sEl, bEl].forEach(el => {
    el.style.animation = 'none';
    el.style.opacity = '0';
  });

  requestAnimationFrame(() => {
    hEl.innerHTML = headline || '';
    sEl.innerHTML = stat || '';
    bEl.innerHTML = sub || '';

    void hEl.offsetWidth; // reflow

    hEl.style.animation = 'typo-in 0.55s cubic-bezier(0.16,1,0.3,1) forwards';
    sEl.style.animation = 'typo-in 0.55s cubic-bezier(0.16,1,0.3,1) 0.1s forwards';
    bEl.style.animation = 'typo-in 0.45s cubic-bezier(0.16,1,0.3,1) 0.2s forwards';
  });
}

/* ══════════════════════════════
   BUBBLE FIELD — real transaction nodes
   ══════════════════════════════ */
function scatterTransactionBubbles(transactions) {
  const field = document.getElementById('storyBubbleField');
  if (!field) return;
  field.innerHTML = '';

  // Group debits by merchant, sum amounts
  const map = {};
  transactions.filter(t => !t.isCredit).forEach(t => {
    const key = (t.description || 'Unknown').trim().slice(0, 22);
    if (!map[key]) map[key] = { name: key, amount: 0, category: t.category || 'OTHER' };
    map[key].amount += +(t.amount) || 0;
  });

  const items = Object.values(map)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 15);

  if (!items.length) return;

  const maxAmt = items[0].amount;
  const placed = [];

  items.forEach((item, i) => {
    const bubble = document.createElement('div');
    bubble.className = 'story-bubble';
    bubble.dataset.category = item.category;

    const color = CAT_COLORS_MAP[item.category] || '#555';

    // Find non-overlapping position (bubbles in middle-bottom area, clear of UI chrome)
    let x, y, tries = 0;
    do {
      x = 4 + Math.random() * 60;    // left 4% – 64% (right panel lives 68%+)
      y = 32 + Math.random() * 52;   // top  32% – 84% (typography lives above)
      tries++;
    } while (tries < 40 && placed.some(p => Math.hypot(p.x - x, p.y - y) < 11));
    placed.push({ x, y });

    // Scale bubble by amount
    const scale = 0.72 + (item.amount / maxAmt) * 0.52;

    bubble.style.cssText = `
      left: ${x}%;
      top:  ${y}%;
      transform: scale(${scale});
      transform-origin: top left;
      animation-delay: ${i * 0.055}s;
    `;

    const shortName = item.name.length > 15 ? item.name.slice(0, 15) + '…' : item.name;
    bubble.innerHTML = `
      <div class="bubble-name">${shortName}</div>
      <div class="bubble-amt" style="color:${color}">€${Math.round(item.amount).toLocaleString()}</div>
    `;
    field.appendChild(bubble);
  });
}

function highlightWasteBubbles() {
  document.querySelectorAll('.story-bubble').forEach(b => {
    if (WASTE_CATS.has(b.dataset.category)) {
      b.classList.add('bubble-waste');
    } else {
      b.classList.add('bubble-muted');
    }
  });
}

/* ══════════════════════════════
   RIGHT PANEL — Spending Summary
   ══════════════════════════════ */
function showSummaryPanel(D) {
  const panel = document.getElementById('storyRightPanel');
  if (!panel) return;

  const cats = D.categories
    .filter(c => !['Other', 'Transfers'].includes(c.name))
    .slice(0, 4);
  const display = cats.length ? cats : D.categories.slice(0, 4);

  panel.innerHTML = `
    <div class="srp-label">Spending Summary</div>
    <div class="srp-meta">${D.period || ''}</div>
    <div class="srp-rows">
      ${display.map(c => `
        <div class="srp-row">
          <div class="srp-dot" style="background:${c.color}"></div>
          <div class="srp-cat">${c.name}</div>
          <div class="srp-amt">€${c.amount.toLocaleString()}</div>
        </div>
      `).join('')}
    </div>
  `;
  panel.classList.add('srp-on');
}

/* ── Behavioral Clusters bar ── */
function showClustersPanel(D) {
  const bar = document.getElementById('storyBottomBar');
  if (!bar) return;

  const months = D.cashFlow.length || 1;
  const monthlyTotal = Math.round(D.totalSpent / months);
  const comfortZone  = Math.max(0, monthlyTotal - D.redirectablePerMonth);

  bar.innerHTML = `
    <div class="sbb-chip">
      <div class="sbb-dot" style="background:#50c878"></div>
      <div>
        <div class="sbb-label">Comfort Zone</div>
        <div class="sbb-val">€${comfortZone.toLocaleString()}<span class="sbb-unit">/mo</span></div>
      </div>
    </div>
    <div class="sbb-chip">
      <div class="sbb-dot" style="background:#e8694a"></div>
      <div>
        <div class="sbb-label">Impulse Zone</div>
        <div class="sbb-val">€${D.redirectablePerMonth.toLocaleString()}<span class="sbb-unit">/mo</span></div>
      </div>
    </div>
  `;
  bar.classList.add('sbb-on');
}

/* ── Projection Panel ── */
function showProjectionPanel(D) {
  const panel = document.getElementById('storyRightPanel');
  if (!panel) return;

  const monthly = D.redirectablePerMonth || 100;
  panel.innerHTML = `
    <div class="srp-label">10-Year Growth</div>
    <div class="srp-proj-wrap"><canvas id="storyProjCanvas"></canvas></div>
    <div class="srp-meta">€${monthly}/mo invested @ 7% yield</div>
  `;
  panel.classList.add('srp-on');

  setTimeout(() => {
    const canvas = document.getElementById('storyProjCanvas');
    if (!canvas || typeof Chart === 'undefined') return;
    const labels = [], values = [];
    for (let y = 0; y <= 10; y++) {
      labels.push(y === 0 ? 'Now' : `Yr ${y}`);
      values.push(Math.round(monthly * 12 * ((Math.pow(1.07, y) - 1) / 0.07)));
    }
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 130);
    grad.addColorStop(0, 'rgba(80,200,120,.35)');
    grad.addColorStop(1, 'rgba(80,200,120,0)');
    new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data: values,
          borderColor: '#50c878',
          backgroundColor: grad,
          fill: true,
          tension: 0.45,
          pointRadius: 0,
          borderWidth: 2.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 1600, easing: 'easeOutQuart' },
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,.03)' }, ticks: { color: '#555', font: { size: 9 } } },
          y: {
            grid: { color: 'rgba(255,255,255,.04)' },
            ticks: {
              color: '#555', font: { size: 9 },
              callback: v => '€' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v)
            },
            beginAtZero: true
          }
        }
      }
    });
  }, 80);
}

/* ── Action Plan ── */
function showActionPanel(data) {
  const panel = document.getElementById('storyRightPanel');
  if (!panel) return;

  const steps = (data.data || []).slice(0, 4);
  panel.innerHTML = `
    <div class="srp-label">Action Plan</div>
    <div class="srp-actions">
      ${steps.map((step, i) => `
        <div class="srp-action" style="animation-delay:${i * 0.12}s">
          <div class="srp-action-num">${i + 1}</div>
          <div class="srp-action-text">${step}</div>
        </div>
      `).join('')}
    </div>
  `;
  panel.classList.add('srp-on');
}

/* ══════════════════════════════
   UTIL — top merchant from raw transactions
   ══════════════════════════════ */
function getTopMerchant() {
  const txns = window.transactionData?.transactions || [];
  const map = {};
  let total = 0;
  txns.filter(t => !t.isCredit).forEach(t => {
    const key = (t.description || 'Unknown').trim().slice(0, 20);
    map[key] = (map[key] || 0) + (+(t.amount) || 0);
    total += +(t.amount) || 0;
  });
  const top = Object.entries(map).sort((a, b) => b[1] - a[1])[0];
  if (!top || total === 0) return null;
  const name = top[0].length > 16 ? top[0].slice(0, 16) : top[0];
  return { name, pct: Math.round((top[1] / total) * 100) };
}

/* ── Exports ── */
window.runAgentFlow   = runAgentFlow;
window.FinquestState  = {};
