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
    layer.innerHTML = '<div id="storyVisuals" class="story-visual-container"></div>';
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
      if (agentId === 'spending-analyst' && isFirst) {
        action = 'SHOW_PIE';
      } else if (agentId === 'reality-check-analyst') {
        const foundBrand = Object.keys(brandStyles).find(b => text.toLowerCase().includes(b.toLowerCase()));
        if (foundBrand) {
          action = 'SHOW_BRAND_CARD';
          payload = { brand: foundBrand };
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
    
    // 3. Pause for readability/sync (1.5s - 2.5s based on text length)
    const delay = Math.max(2000, text.length * 50);
    await new Promise(r => setTimeout(r, delay));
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

  // Play TTS for this specific segment
  if (window.speakSentence) {
    await window.speakSentence(agentId, text);
  }

  // Trigger Visual Action
  if (action) {
    triggerVisualAction(action, payload);
  }
}

/**
 * Maps story commands to DOM/Chart updates.
 */
function triggerVisualAction(action, payload) {
  const container = document.getElementById('storyVisuals');
  console.log(`✨ Visual Trigger: ${action}`, payload);

  switch (action) {
    case 'SHOW_PIE':
      if (window.renderStoryPie) window.renderStoryPie(container);
      break;
      
    case 'SHOW_BRAND_CARD':
      createBrandCard(container, payload.brand);
      break;
      
    case 'SHOW_PROJECTION':
      if (window.renderStoryProjection) window.renderStoryProjection(container);
      break;
      
    case 'SHOW_ACTION_CARDS':
      showActionCards(container);
      break;
  }
}

/**
 * Creates and animates a BrandCard.
 */
function createBrandCard(container, brandName) {
  const style = brandStyles[brandName] || { color: "#444", emoji: brandName[0] };
  
  // Find data for this brand if possible (from the agent's data array)
  const brandData = FinquestState.storyData.data?.find(d => d.toLowerCase().includes(brandName.toLowerCase())) || brandName;

  const card = document.createElement('div');
  card.className = 'story-brand-card';
  card.style.setProperty('--brand-color', style.color);
  
  // Random placement for "organic" feel
  card.style.left = (20 + Math.random() * 50) + '%';
  card.style.top = (20 + Math.random() * 50) + '%';

  card.innerHTML = `
    <div class="brand-icon">${style.emoji}</div>
    <div class="brand-info">
      <div class="brand-name">${brandName}</div>
      <div class="brand-amount">${brandData.split('—')[1] || '€??'}</div>
      <div class="brand-visits">Recurring pattern detected</div>
    </div>
  `;
  
  container.appendChild(card);
}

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
