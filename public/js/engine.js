/* ════════════════════════════════════════════════
   UNIFIED EXECUTION ENGINE
   Replaces story.js and analystController.js
   ════════════════════════════════════════════════ */

const appState = {
  currentAgent: null,
  isPlaying: false,
  queue: []
};

const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function speak(text) {
  if (window.speakSentence) {
    await window.speakSentence(appState.currentAgent, text);
  }
}

// ── 1. PIPELINE ENTRY ──
window.queueAgentPayload = async function(agentId, data) {
  console.log(`📥 Queuing payload for: ${agentId}`);
  appState.queue.push({ agentId, data });
  
  if (!appState.isPlaying) {
    appState.isPlaying = true;
    processQueue();
  }
};

async function processQueue() {
  while (appState.queue.length > 0) {
    const next = appState.queue.shift();
    await runAgent(next.agentId, next.data);
  }
  
  appState.isPlaying = false;
  appState.currentAgent = null;
  console.log("✅ Live Queue clear.");
  
  if (window.advanceNarration) window.advanceNarration();
}

// ── 2. AGENT RUNNER ──
async function runAgent(agentId, data) {
  appState.currentAgent = agentId;
  console.log(`▶️ Running agent: ${agentId}`);

  // Highlight active agent in left UI Panel (if function exists)
  // Determine index to highlight UI card
  const agentIds = ['spending-analyst', 'economist', 'strategist'];
  if (window.activateAgent) window.activateAgent(agentIds.indexOf(agentId));

  resetCanvas(agentId);
  const script = buildScript(agentId, data);

  for (const step of script) {
    await executeStep(agentId, step);
  }
  
  // Brief pause before handing off to next agent
  await wait(300);
}

// ── 3. SCRIPT BUILDER ──
function buildScript(agentId, data) {
  const script = [];

  if (agentId === 'spending-analyst') {
    script.push({ type: 'stats' });
    if (data.intro) script.push({ type: 'intro', text: data.intro });
    if (data.topCategories) {
      data.topCategories.forEach((cat, index) => {
        script.push({ 
          type: 'card', 
          payload: { ...cat, index }, 
          text: index === 0 ? `You are spending over ${cat.amount} euros a month on ${cat.name}` : null 
        });
      });
      script.push({ 
        type: 'chart', 
        payload: data.topCategories, 
        text: "This is exactly where your money is actually going." 
      });
    }
    if (data.insights) {
      data.insights.forEach((insight, index) => {
        script.push({ 
          type: 'insight', 
          payload: { ...insight, index, total: data.insights.length }, 
          text: index === 0 ? "You need to see this clearly. " + insight.description : insight.description 
        });
      });
    }
    return script;
  }

  if (agentId === 'economist') {
    if (data.intro) script.push({ type: 'intro', text: data.intro });
    if (data.dailyCost) script.push({ type: 'daily', payload: data.dailyCost });
    if (data.monthlyWaste) script.push({ type: 'monthly', payload: data.monthlyWaste });
    if (data.projection) script.push({ type: 'projection', payload: data.projection });
    if (data.comparisonText) script.push({ type: 'comparison', text: data.comparisonText });
    return script;
  }

  if (agentId === 'strategist') {
    if (data.intro) script.push({ type: 'intro', text: data.intro });
    if (data.options) script.push({ type: 'showOptions', payload: data.options });
    if (data.cta) script.push({ type: 'cta', text: data.cta });
    return script;
  }

  return script;
}

// ── 4. EXECUTION DISPATCHER ──
async function executeStep(agentId, step) {
  switch (agentId) {
    case 'spending-analyst':
      if (step.type === 'stats') {
        if (window.renderStatsGrid) window.renderStatsGrid("engine-top");
      } else if (step.type === 'intro') {
        await speak(step.text);
      } else if (step.type === 'card') {
        if (window.renderTopSpendCard) window.renderTopSpendCard("engine-left", step.payload.index, step.payload);
        if (step.text) await speak(step.text);
        await wait(100);
      } else if (step.type === 'chart') {
        if (window.renderCategoryChart) window.renderCategoryChart("engine-center", step.payload);
        if (step.text) await speak(step.text);
        await wait(200);
      } else if (step.type === 'insight') {
        if (window.renderInsightCard) window.renderInsightCard("engine-right", step.payload);
        if (step.text) await speak(step.text);
        await wait(100);
      }
      break;

    case 'economist':
      if (step.type === 'intro') {
        await speak(step.text);
      } else if (step.type === 'daily') {
        if (window.renderDailyCost) window.renderDailyCost('eco-center', step.payload);
        await speak("This is what your habits cost you every single day");
        await wait(700);
      } else if (step.type === 'monthly') {
        if (window.renderMonthlyTransition) window.renderMonthlyTransition('engine-eco-grid', step.payload);
        await speak("That adds up faster than you think");
        await wait(800);
      } else if (step.type === 'projection') {
        if (window.renderProjectionGraph) window.renderProjectionGraph('eco-center', step.payload);
        await speak("If invested, this becomes");
        await wait(1000);
      } else if (step.type === 'comparison') {
        if (window.renderFutureValueDisplay) window.renderFutureValueDisplay('eco-center', step.payload);
        await speak(step.text);
        await wait(1000);
      }
      break;

    case 'strategist':
      if (step.type === 'intro') {
        await speak(step.text);
      } else if (step.type === 'showOptions') {
        if (window.renderProviderGrid) window.renderProviderGrid('strat-actions', step.payload);
        await wait(500);
      } else if (step.type === 'cta') {
        if (window.renderCTAButton) window.renderCTAButton('coach-cta-container');
        await speak(step.text);
        await wait(200);
      }
      break;
  }
}

// ── 5. UI RESET STATE MANAGER ──
function resetCanvas(agentId) {
  const layer = document.getElementById('storyLayer');
  if (!layer) return;
  layer.style.display = 'flex';
  layer.style.opacity = '1';

  if (agentId === 'spending-analyst') {
    layer.innerHTML = `
      <div id="engineVisuals" style="width:100%; height:100%; opacity: 0; animation: fade-in 0.5s forwards; display: flex; flex-direction: column; padding: 40px; box-sizing: border-box;">
        
        <!-- Top Stats Row -->
        <div id="engine-top" style="flex-shrink: 0; display: flex; flex-direction: column; margin-bottom: 32px;"></div>

        <!-- Bottom Grid -->
        <div id="analystLayoutBottom" style="display: flex; gap: 40px; flex: 1; min-height: 0;">
          <div style="width: 280px; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; padding-right: 10px;" id="engine-left"></div>
          
          <div style="flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center;" id="engine-center"></div>
          
          <div style="width: 480px; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; padding-right: 10px;" id="engine-right">
            <div id="eye-openers-label" style="font-size: 11px; font-weight: 700; color: #aaa; letter-spacing: 0.08em; margin-bottom: 4px; display: none;">THE 5 EYE-OPENERS</div>
          </div>
        </div>

      </div>
    `;
  } else if (agentId === 'economist') {
    layer.innerHTML = `
      <div id="engineVisuals" style="width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; opacity: 0; animation: fade-in 0.5s forwards;">
        <div id="engine-eco-grid" style="width: 100%; height: 100%; padding: 40px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; position: relative;">
          <!-- Zones for dynamic layout injection -->
          <div id="eco-left" style="flex: 1; display: flex; justify-content: center; align-items: center; position: relative; z-index: 2;"></div>
          <div id="eco-center" style="flex: 1.5; display: flex; justify-content: center; align-items: center; position: relative; z-index: 1;"></div>
          <div id="eco-right" style="flex: 1; display: flex; justify-content: center; align-items: center; position: relative; z-index: 2;"></div>
        </div>
      </div>
    `;
  } else if (agentId === 'strategist') {
    layer.innerHTML = `
      <div id="engineVisuals" style="width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; opacity: 0; animation: fade-in 0.5s forwards;">
        <h2 style="color:#fff;font-size:32px;margin-bottom:30px;">Choose Your Provider</h2>
        <div id="strat-actions" style="width:1000px; max-width:95%; display:flex; justify-content: center; gap:16px; margin-bottom: 30px;">
        </div>
        <div id="coach-cta-container"></div>
      </div>
    `;
  }
}

// ── 6. COMPONENT RENDERING ──
function renderProjection(payload) {
  const monthly = (window.DATA && window.DATA.redirectablePerMonth) ? window.DATA.redirectablePerMonth : 500;
  
  const canvas = document.getElementById('ecoProjCanvas');
  if (!canvas || typeof Chart === 'undefined') return;
  
  const labels = [], values = [];
  for (let y = 0; y <= 10; y++) {
    labels.push(y === 0 ? 'Now' : `Yr ${y}`);
    values.push(Math.round(monthly * 12 * ((Math.pow(1.07, y) - 1) / 0.07)));
  }

  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 300);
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
      animation: { duration: 2500, easing: 'easeOutQuart' },
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.03)' }, ticks: { color: '#888' } },
        y: {
          grid: { color: 'rgba(255,255,255,.04)' },
          ticks: { color: '#888', callback: v => '€' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v) },
          beginAtZero: true
        }
      }
    }
  });
}

function renderActionCard(payload) {
  const container = document.getElementById('strat-actions');
  if (!container) return;

  const card = document.createElement('div');
  card.className = 'insight-op-card slide-left';
  card.style.background = 'rgba(74, 158, 255, 0.05)';
  card.style.borderLeft = '4px solid #4a9eff';
  
  card.innerHTML = `
    <div class="ioc-content" style="padding: 20px;">
      <div style="font-weight:700; color:#fff; font-size:18px; margin-bottom:8px;">Step ${payload.index + 1}</div>
      <div style="color:#bbb; font-size:15px; line-height:1.5;">${payload.step}</div>
    </div>
  `;
  container.appendChild(card);
}

// Fade animation for layout initialization
const style = document.createElement('style');
style.textContent = `
  @keyframes fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;
document.head.appendChild(style);
