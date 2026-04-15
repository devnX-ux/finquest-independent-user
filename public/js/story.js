/* ════════════════════════════════════════════
   FINQUEST — STORY & FLOW ENGINE
   ════════════════════════════════════════════ */

const FinquestState = {
  activeAgent: null,
  currentStep: 0,
  storyData: {},
  visuals: {
    pieChart: null,
    brandCards: [],
    projectionChart: null
  }
};

const brandStyles = {
  Rimi: { color: "#E30613", emoji: "🛒" },
  Hesburger: { color: "#E2231A", emoji: "🍔" },
  Bolt: { color: "#34D186", emoji: "⚡" },
  Revolut: { color: "#0075eb", emoji: "💳" },
  Netflix: { color: "#E50914", emoji: "🎬" },
  Spotify: { color: "#1DB954", emoji: "🎵" },
  Amazon: { color: "#FF9900", emoji: "📦" }
};

/* ── Queue System ── */
const StoryQueue = [];
let isStoryPlaying = false;

window.queueAgentFlow = function(agentId, data) {
  StoryQueue.push({ agentId, data });
  if (!isStoryPlaying) {
    processStoryQueue();
  }
};

async function processStoryQueue() {
  if (StoryQueue.length === 0) {
    isStoryPlaying = false;
    return;
  }
  isStoryPlaying = true;
  const { agentId, data } = StoryQueue.shift();
  
  // Sync the UI avatar exactly when the agent is permitted to speak
  if (typeof AGENTS !== 'undefined' && typeof activateAgent === 'function') {
    const idx = AGENTS.findIndex(a => a.id === agentId);
    if (idx !== -1) activateAgent(idx, false, true);
  }

  await runAgentFlow(agentId, data);
  processStoryQueue();
}

/**
 * Main entrance for an agent's visual story.
 */
async function runAgentFlow(agentId, data) {
  console.log(`🎬 Running Story Flow for: ${agentId}`);
  FinquestState.activeAgent = agentId;
  FinquestState.storyData = data;
  
  const layer = document.getElementById('storyLayer');
  if (layer) {
    layer.style.display = 'flex';
    layer.style.opacity = '1';
    if (!document.getElementById('skipStoryBtn')) {
      layer.innerHTML = `
        <button id="skipStoryBtn" class="skip-story-btn">Skip to Action <span>&rarr;</span></button>
        <div id="storyVisuals" class="story-grid-scene">
          <div class="story-scene-header">
            <div class="story-scene-title">Your financial behavior, <span>revealed.</span></div>
            <div class="story-scene-sub" id="storySceneSub">Every transaction you made is now visible as patterns.</div>
          </div>
          <div class="story-scene-body">
            <div class="scene-left-col" id="pillConstellation"></div>
            <div class="scene-right-col" id="dataPanels"></div>
          </div>
        </div>
      `;
      document.getElementById('skipStoryBtn').addEventListener('click', () => {
        StoryQueue.length = 0;
        isStoryPlaying = false;
        layer.style.display = 'none';
        if (window.audioPlayer) {
          window.audioPlayer.pause();
          window.audioPlayer.src = '';
        }
        if (typeof window.runAnalysis === 'function') {
          window.runAnalysis(window.transactionData);
        }
      });
    }
  }

  // Break the insight into meaningful segments/sentences
  // Improved regex to handle cases where trailing punctuation is missing
  const segments = data.insight.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(s => s.trim().length > 0);
  const flowSegments = segments.length > 0 ? segments : [data.insight];
  
  for (let i = 0; i < flowSegments.length; i++) {
    const text = flowSegments[i].trim();
    const isFirst = (i === 0);
    const isLast = (i === flowSegments.length - 1);
    
    // 1. Determine Action
    let action = null;
    let payload = null;

    try {
      if (agentId === 'spending-analyst') {
        if (isFirst) action = 'SHOW_SUMMARY_PANEL';
        else action = 'SCATTER_PILLS';
      } else if (agentId === 'reality-check-analyst') {
        if (isFirst) action = 'SHOW_CLUSTERS_PANEL';
        else {
          const foundBrand = Object.keys(brandStyles).find(b => text.toLowerCase().includes(b.toLowerCase()));
          if (foundBrand) {
            action = 'SHOW_BRAND_CARD';
            payload = { brand: foundBrand };
          }
        }
      } else if (agentId === 'economist' && isFirst) {
        action = 'SHOW_PROJECTION';
      } else if (agentId === 'strategist' && isLast) {
        action = 'SHOW_ACTION_CARDS';
      }

      // 2. Execute Step
      await executeStoryStep(text, action, payload, agentId);
    } catch (err) {
      console.error('❌ Story step failed:', err);
    }
    
    // 3. Small pause for a natural breath between sentences
    await new Promise(r => setTimeout(r, 400));
  }

  // Final Transition: If this was the strategist, trigger the full dashboard
  if (agentId === 'strategist') {
    console.log('🏁 Story concluded. Transitioning to dashboard...');
    setTimeout(() => {
      if (typeof window.runAnalysis === 'function') {
        // We use the full transactionData from the state if available
        window.runAnalysis(window.transactionData); 
      }
    }, 3000);
  }
}

/**
 * Handles a single beat of the story.
 */
async function executeStoryStep(text, action, payload, agentId) {
  // Update Narration UI
  if (window.typeNarration) {
    window.typeNarration(text);
  }

  // 1. Trigger Visual Action immediately so it appears WHILE speaking
  if (action) {
    triggerVisualAction(action, payload);
  }

  // 2. Play TTS for this specific segment and wait for it to finish
  if (window.speakSentence) {
    await window.speakSentence(agentId, text);
  }
}

/**
 * Maps story commands to DOM/Chart updates.
 */
function triggerVisualAction(action, payload) {
  const container = document.getElementById('storyVisuals');
  console.log(`✨ Visual Trigger: ${action}`, payload);

  switch (action) {
    case 'SHOW_SUMMARY_PANEL':
      if (window.renderSummaryPanel) window.renderSummaryPanel();
      break;
      
    case 'SCATTER_PILLS':
      if (window.scatterPillCards) window.scatterPillCards();
      break;
      
    case 'SHOW_CLUSTERS_PANEL':
      if (window.renderClustersPanel) window.renderClustersPanel();
      break;
      
    case 'SHOW_PIE':
      container.innerHTML = '';
      if (window.renderStoryPie) window.renderStoryPie(container);
      break;
      
    case 'SHOW_BRAND_CARD':
      createBrandCard(payload.brand);
      break;
      
    case 'SHOW_PROJECTION':
      container.innerHTML = '';
      document.getElementById('pillConstellation').innerHTML = ''; // Clear constellation for projection
      document.getElementById('dataPanels').innerHTML = ''; // Clear side panels
      if (window.renderStoryProjection) window.renderStoryProjection(container);
      break;
      
    case 'SHOW_ACTION_CARDS':
      container.innerHTML = '';
      showActionCards(container);
      break;
  }
}

/**
 * Creates and animates a BrandCard.
 */
function createBrandCard(brandName) {
  const container = document.getElementById('pillConstellation');
  if (!container) return;

  const style = brandStyles[brandName] || { color: "#333", emoji: brandName[0] };
  const brandData = FinquestState.storyData.data?.find(d => d.toLowerCase().includes(brandName.toLowerCase())) || brandName;
  const amountMatch = brandData.match(/€[\d.,]+/);
  const amountStr = amountMatch ? amountMatch[0] : '€??';

  const card = document.createElement('div');
  card.className = 'pill-motion-card';
  // If color is very dark, apply dark theme
  const isDark = style.color !== '#fff' && style.color !== '#f9f9f9';
  if (isDark) card.setAttribute('data-theme', 'dark');
  
  card.style.setProperty('--brand-bg', style.color);
  
  // Constellation scattering logic
  card.style.left = (10 + Math.random() * 70) + '%';
  card.style.top = (10 + Math.random() * 70) + '%';

  card.innerHTML = `
    <div class="pill-icon">${style.emoji}</div>
    <div class="pill-content">
      <div class="pill-name">${brandName}</div>
      <div class="pill-sub">Recent transaction</div>
    </div>
    <div class="pill-amount">${amountStr}</div>
  `;
  
  container.appendChild(card);
}

// ── Dashboard Data Components ──

window.renderSummaryPanel = function() {
  const container = document.getElementById('dataPanels');
  if (!container || !window.DATA) return;

  // Render Spending Summary based on core categories
  let cats = window.DATA.categories.filter(c => c.name !== 'Other' && c.name !== 'Transfers').slice(0, 3);
  if (cats.length === 0) cats = window.DATA.categories.slice(0, 3);
  
  const panel = document.createElement('div');
  panel.className = 'glass-data-panel';
  panel.innerHTML = `
    <div class="panel-header">Spending Summary</div>
    <div class="panel-list">
      ${cats.map(c => `
        <div class="panel-row">
          <div class="p-row-left">
            <div class="p-row-icon" style="color: ${c.color}">${c.name[0]}</div>
            <div class="p-row-text">${c.name}</div>
          </div>
          <div class="p-row-amount">€${c.amount}</div>
        </div>
      `).join('')}
    </div>
  `;
  container.appendChild(panel);
};

window.scatterPillCards = function() {
  // Scatter 2-3 generic top merchants
  if (!window.DATA || !window.DATA.eyeOpeners) return;
  const genericBrands = ['Bolt', 'Uber Eats', 'Netflix', 'Spotify', 'Wolt'];
  const brand = genericBrands[Math.floor(Math.random() * genericBrands.length)];
  createBrandCard(brand);
};

window.renderClustersPanel = function() {
  const container = document.getElementById('dataPanels');
  if (!container || !window.DATA) return;

  // Use raw stats from analysis
  const monthlyLeakage = window.DATA.redirectablePerMonth || 150;
  const safeSpend = Math.round((window.DATA.totalSpent / 3) - monthlyLeakage); // rough guess for visual

  const panel = document.createElement('div');
  panel.className = 'glass-data-panel';
  panel.style.animationDelay = '0.2s';
  panel.innerHTML = `
    <div class="panel-header">Behavioral Clusters</div>
    <div class="panel-split">
      <div class="panel-half">
        <div class="half-label"><span style="color:#50c878">✓</span> Comfort Zone</div>
        <div class="half-val" style="color:#111">€${safeSpend} <span style="font-size:12px;color:#888;font-weight:500;">/month</span></div>
        <div class="half-sub">Sustained behavior</div>
      </div>
      <div class="panel-half">
        <div class="half-label"><span style="color:#e8694a">⚡</span> Impulse Zone</div>
        <div class="half-val">€${monthlyLeakage} <span style="font-size:12px;color:#888;font-weight:500;">/month</span></div>
        <div class="half-sub">Discretionary drift</div>
      </div>
    </div>
  `;
  container.appendChild(panel);
};

function showActionCards(container) {
  const data = FinquestState.storyData.data || [];
  container.innerHTML = ''; // Clear for final cards
  
  const wrap = document.createElement('div');
  wrap.className = 'action-story-wrap fade-in-up';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '12px';
  wrap.style.width = '100%';
  wrap.style.maxWidth = '400px';

  data.forEach((step, i) => {
    const card = document.createElement('div');
    card.className = 'story-brand-card';
    card.style.position = 'static';
    card.style.animationDelay = (i * 0.2) + 's';
    card.innerHTML = `<div class="brand-icon" style="background:#50c878">✓</div><div class="brand-info"><div class="brand-visits">${step}</div></div>`;
    wrap.appendChild(card);
  });

  container.appendChild(wrap);
}

// Attach to window
window.runAgentFlow = runAgentFlow; // Kept for fallback/testing
window.FinquestState = FinquestState;
