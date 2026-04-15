/* ════════════════════════════════════════════
   FINQUEST — AGENT PANEL + NARRATION ENGINE
   ════════════════════════════════════════════ */

/* ── Agent definitions ── */
const AGENTS = [
  {
    id:    'spending-analyst',
    name:  'SPENDING ANALYST',
    role:  'Data Breakdown',
    color: '#e8694a',
    icon:  'scan-search',
    lottie: 'https://lottie.host/511d132a-315a-43a1-9faa-72a6ff5e4812/LBeTBk6Pit.lottie'
  },
  {
    id:    'reality-check-analyst',
    name:  'REALITY CHECK',
    role:  'Brutal Honesty',
    color: '#9b59b6',
    icon:  'trending-up',
    lottie: 'https://lottie.host/5e0df0d4-bcf3-44ec-baf3-67bf01a7d24e/5PxLh9i1Vs.lottie'
  },
  {
    id:    'economist',
    name:  'ECONOMIST',
    role:  'Unit Economics',
    color: '#4a9eff',
    icon:  'zap',
    lottie: 'https://lottie.host/b2ec8a10-249f-4717-ae89-85a2a1eeb062/0jIDBa2Q9T.lottie'
  },
  {
    id:    'strategist',
    name:  'COACH',
    role:  'Improvement Plan',
    color: '#50c878',
    icon:  'target',
    lottie: 'https://lottie.host/5d3de642-311b-4a40-919f-c2e00d48b355/KXfBYr2DOf.lottie'
  }
];


/* ── State ── */
let activeAgentIdx   = 0;
let narrationLineIdx = 0;
let typeTimer        = null;
let isTyping         = false;
let transactionData  = null;
let currentAgentData = null;
let audioPlayer      = new Audio();
let socket           = null;

function initSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(`${protocol}//${window.location.host}/realtime`);
  
  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    
    if (msg.type === 'agent.start') {
      console.log(`Backend started generating: ${msg.agentId}`);
    }
    
    if (msg.type === 'agent.output') {
      if (window.queueAgentFlow) {
        window.queueAgentFlow(msg.agentId, msg.payload);
      } else {
        updateAgentWithData(msg.agentId, msg.payload);
      }
    }
    
    if (msg.type === 'pipeline.complete') {
      console.log('✅ Pipeline finished. Waiting for story to conclude...');
    }
    
    if (msg.type === 'error') {
      typeNarration("Technical error: " + msg.message);
    }
  };

  socket.onclose = () => {
    console.log('🔌 Socket disconnected. Retrying in 3s...');
    setTimeout(initSocket, 3000);
  };
}


/* ════════════════════════════════
   BUILD AGENT CARDS
   ════════════════════════════════ */
function buildAgentCards() {
  const container = document.getElementById('apCards');
  container.innerHTML = '';

  AGENTS.forEach((agent, i) => {
    const card = document.createElement('div');
    card.className = 'agent-card' + (i === 0 ? ' active' : '');
    card.id = 'agentCard-' + agent.id;
    card.style.setProperty('--agent-color', agent.color);

    card.innerHTML = `
      <div class="ac-portrait">
        <dotlottie-player src="${agent.lottie}" autoplay loop id="lottie-${agent.id}" style="width:100%;height:100%;display:block;"></dotlottie-player>
      </div>
      <div class="ac-overlay">
        <div class="ac-name-row">
          <i data-lucide="${agent.icon}" class="ac-role-icon" style="width:12px;height:12px;stroke-width:2.2"></i>
          <span class="ac-agent-name">${agent.name}</span>
          ${i === 0 ? '<div class="ac-waves"><span></span><span></span><span></span></div>' : ''}
        </div>
        <div class="ac-status ${i === 0 ? 'speaking' : 'waiting'}" id="acStatus-${agent.id}">
          <div class="ac-status-dot"></div>
          <span>${i === 0 ? 'Speaking' : 'Waiting'}</span>
        </div>
      </div>`;

    card.addEventListener('click', () => activateAgent(i, true));
    container.appendChild(card);
  });

  // Render Lucide icons injected via data-lucide
  lucide.createIcons();
}


/* ════════════════════════════════
   ACTIVATE AGENT
   ════════════════════════════════ */
async function activateAgent(idx, manualClick = false, visualOnly = false) {
  activeAgentIdx = idx;
  const agent = AGENTS[idx];

  AGENTS.forEach((a, i) => {
    const card = document.getElementById('agentCard-' + a.id);
    const status = document.getElementById('acStatus-' + a.id);
    const nameRow = card.querySelector('.ac-name-row');

    if (i === idx) {
      card.classList.add('active');
      status.className = 'ac-status speaking';
      status.innerHTML = '<div class="ac-status-dot"></div><span>Speaking</span>';
      if (!nameRow.querySelector('.ac-waves')) {
        const waves = document.createElement('div');
        waves.className = 'ac-waves';
        waves.innerHTML = '<span></span><span></span><span></span>';
        nameRow.appendChild(waves);
      }
    } else {
      card.classList.remove('active');
      status.className = 'ac-status waiting';
      status.innerHTML = '<div class="ac-status-dot"></div><span>Waiting</span>';
      const waves = nameRow.querySelector('.ac-waves');
      if (waves) waves.remove();
    }
  });

  const bar = document.getElementById('narrationBar');
  bar.style.setProperty('--narr-color', agent.color);

  const nameEl = document.getElementById('narrName');
  nameEl.textContent = agent.name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

  updateNarrAvatar(agent);

  if (!visualOnly) {
    typeNarration("Thinking...");
    // Pipeline will handle the actual data push
  }

  if (manualClick) highlightAgentSection(agent.id);
}

async function speakSentence(agentId, text) {
  try {
    const ttsResp = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId, text })
    });
    const ttsJson = await ttsResp.json();
    if (ttsJson.success) {
      audioPlayer.src = ttsJson.audioUrl;
      // return a promise that resolves when audio ends
      return new Promise((resolve) => {
        audioPlayer.onended = resolve;
        audioPlayer.onerror = resolve;
        audioPlayer.play();
      });
    }
  } catch (e) {
    console.error('TTS error:', e);
  }
}

window.speakSentence = speakSentence;

async function updateAgentWithData(agentId, data) {
  // Legacy fallback
  const agent = AGENTS.find(a => a.id === agentId);
  if (!agent) return;
  typeNarration(data.insight);
  speakSentence(agentId, data.insight);
}


/* ── Narration bar avatar ── */
function updateNarrAvatar(agent) {
  const wrap = document.getElementById('narrAvatar');
  wrap.innerHTML = `<dotlottie-player src="${agent.lottie}" autoplay loop style="width:100%;height:100%;display:block;border-radius:50%;overflow:hidden;"></dotlottie-player>`;
}


/* ════════════════════════════════
   TYPEWRITER NARRATION
   ════════════════════════════════ */

// Stores whatever text was last passed to typeNarration so skipTyping can complete it
let currentNarrationFull = '';

function typeNarration(text) {
  const el    = document.getElementById('narrText');
  const waves = document.getElementById('narrWaves');
  if (!el) return;

  // Store for skip completion
  currentNarrationFull = text;

  if (typeTimer) clearInterval(typeTimer);
  el.textContent = '';
  waves.classList.remove('paused');
  isTyping = true;

  // Strip any HTML tags — AI responses are plain text, safe to display as text
  const plain = text.replace(/<[^>]*>/g, '');
  let ci = 0;

  typeTimer = setInterval(() => {
    if (ci >= plain.length) {
      clearInterval(typeTimer);
      isTyping = false;
      waves.classList.add('paused');
      return;
    }
    // Type 2 chars per tick for longer texts so it doesn't drag on forever
    const chunkSize = plain.length > 300 ? 2 : 1;
    el.textContent += plain.slice(ci, ci + chunkSize);
    ci += chunkSize;
    // Auto-scroll narration bar so latest text is always visible
    el.scrollTop = el.scrollHeight;
  }, 20);
}

function skipTyping() {
  if (typeTimer) clearInterval(typeTimer);
  isTyping = false;
  const el = document.getElementById('narrText');
  if (el) {
    el.textContent = currentNarrationFull.replace(/<[^>]*>/g, '');
    el.scrollTop = el.scrollHeight;
  }
  document.getElementById('narrWaves')?.classList.add('paused');
}

function advanceNarration() {
  if (isTyping) { skipTyping(); return; }
  // Automated flow doesn't use manual advance between agents.
  // We can keep it to skip typing or show the final dashboard.
  if (activeAgentIdx === AGENTS.length - 1 && transactionData) {
     if (typeof runAnalysis === 'function') runAnalysis(transactionData);
  }
}

async function handleFileUpload(file) {
  if (!file) return;
  
  // Show thinking state in the UI
  const thinking = document.getElementById('chatThinking');
  if (thinking) thinking.style.opacity = '1';
  typeNarration("Uploading and analyzing your statement...");

  try {
    const formData = new FormData();
    formData.append('file', file);

    const resp = await fetch('/api/upload-statement', {
      method: 'POST',
      body: formData
    });
    
    const json = await resp.json();
    if (json.success) {
      transactionData = json.data;
      window.transactionData = transactionData;
      console.log('✅ Data loaded:', transactionData);
      
      // Prep data for the storytelling visuals
      if (typeof window.prepAnalysisData === 'function') {
        window.prepAnalysisData(transactionData);
      }
      
      // Open socket and start pipeline
      if (!socket || socket.readyState !== WebSocket.OPEN) initSocket();
      
      // Wait a moment for socket to open if needed
      const checkSocket = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          clearInterval(checkSocket);
          socket.send(JSON.stringify({ 
            type: 'pipeline.start', 
            transactionData: transactionData 
          }));
        }
      }, 100);
    } else {
      typeNarration("Sorry, I couldn't process that PDF. Make sure it's a valid bank statement.");
    }
  } catch (e) {
    console.error('Upload error:', e);
    typeNarration("Connection error. Is the server running?");
  } finally {
    if (thinking) thinking.style.opacity = '0';
  }
}

function skipToAction() {
  if (typeTimer) clearInterval(typeTimer);
  isTyping = false;
  activateAgent(AGENTS.length - 1);
  if (typeof runAnalysis === 'function' && transactionData) runAnalysis(transactionData);
}

function highlightAgentSection(agentId) {
  const overlay = document.getElementById('analysisOverlay');
  if (!overlay || overlay.classList.contains('hidden')) return;
  const map = { 
    'spending-analyst': '#eyeGrid', 
    'reality-check-analyst': '.stats-row', 
    'economist': '.charts-duo', 
    'strategist': '.summary-section' 
  };
  const target = overlay.querySelector(map[agentId]);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


/* ════════════════════════════════
   GLOBAL EXPORTS (used by agents.js)
   ════════════════════════════════ */
window.activateAgent  = activateAgent;
window.typeNarration  = typeNarration;
window.skipTyping     = skipTyping;


/* ════════════════════════════════
   INTERACTIVE DOTS CANVAS
   ════════════════════════════════ */
(function () {
  const canvas = document.getElementById('dots-canvas');
  const ctx    = canvas.getContext('2d');
  const SPACING = 28, BASE_R = 1.4, BASE_A = 0.18, INF_R = 110, STR = 18, GLOW = 0.75;
  let mouse = { x: -9999, y: -9999 }, dots = [], W, H;

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    W = canvas.width = r.width; H = canvas.height = r.height;
    dots = [];
    for (let row = 0; row < Math.ceil(H / SPACING) + 1; row++)
      for (let col = 0; col < Math.ceil(W / SPACING) + 1; col++)
        dots.push({ ox: col * SPACING, oy: row * SPACING, x: col * SPACING, y: row * SPACING });
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const d of dots) {
      const dx = mouse.x - d.ox, dy = mouse.y - d.oy;
      const dist = Math.hypot(dx, dy);
      let a = BASE_A, r = BASE_R, sx = 0, sy = 0;
      if (dist < INF_R) {
        const t = 1 - dist / INF_R;
        a  = BASE_A + (GLOW - BASE_A) * t * t;
        r  = BASE_R + 1.6 * t;
        sx = (dx / (dist || 1)) * STR * t;
        sy = (dy / (dist || 1)) * STR * t;
      }
      d.x += (d.ox + sx - d.x) * 0.12;
      d.y += (d.oy + sy - d.y) * 0.12;
      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }

  canvas.parentElement.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left; mouse.y = e.clientY - rect.top;
  });
  canvas.parentElement.addEventListener('mouseleave', () => { mouse.x = -9999; mouse.y = -9999; });

  new ResizeObserver(resize).observe(canvas.parentElement);
  resize(); draw();
})();


/* ════════════════════════════════
   INIT
   ════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  initSocket();
  buildAgentCards();
  activateAgent(0, false, true); 

  document.getElementById('btnNarrNext').addEventListener('click', advanceNarration);
  document.getElementById('btnNarrSkip').addEventListener('click', skipToAction);

  // File Upload trigger
  const navUpload = document.getElementById('navUpload');
  if (navUpload) {
    navUpload.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.pdf';
      input.onchange = (e) => handleFileUpload(e.target.files[0]);
      input.click();
    });
  }
});
