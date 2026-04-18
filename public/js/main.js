/* ════════════════════════════════════════════
   FINQUEST — AGENT PANEL + NARRATION ENGINE
   ════════════════════════════════════════════ */

/* ── Agent definitions ── */
const AGENTS = [
  {
    id:    'spending-analyst',
    name:  'Spending Analyst',
    role:  'Data Forensics',
    color: '#e8694a',
    img:   '/agent pic/Analyst.jpeg'
  },
  {
    id:    'economist',
    name:  'Economist',
    role:  'Unit Economics',
    color: '#4a9eff',
    img:   '/agent pic/economist.jpeg'
  },
  {
    id:    'strategist',
    name:  'Strategist',
    role:  'Action Planning',
    color: '#50c878',
    img:   '/agent pic/coach.jpeg'
  },
  {
    id:    'behaviorist',
    name:  'Behaviorist',
    role:  'Pattern Analysis',
    color: '#ff4a9e',
    img:   '/agent pic/behaviorist.jpeg'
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
window._wsEnabled     = false;

function initSocket() {
  if (!window._wsEnabled || window.DEMO_MODE === true) {
    if (window.DEMO_MODE === true) console.log('🎭 Demo mode — WebSocket/OpenAI disabled');
    return;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(`${protocol}//${window.location.host}/realtime`);
  
  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    
    if (msg.type === 'agent.start') {
      console.log(`Backend started generating: ${msg.agentId}`);
    }
    
    if (msg.type === 'agent.output') {
      if (window.queueAgentPayload) {
        window.queueAgentPayload(msg.agentId, msg.payload);
      }
    }
    
    if (msg.type === 'pipeline.complete') {
      console.log('✅ Pipeline finished.');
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
    card.className = 'agent-card inactive';
    card.id = 'agentCard-' + agent.id;
    card.setAttribute('data-agent', agent.id);

    card.innerHTML = `
      <div class="agent-card__comet-border"></div>
      <div class="agent-card__inner">
        <div class="agent-avatar-wrap">
          <img src="${agent.img}" alt="${agent.name}" class="agent-avatar" />
          <span class="agent-status-dot"></span>
        </div>
        <div class="agent-info">
          <span class="agent-name">${agent.name}</span>
          <span class="agent-role">${agent.role}</span>
          <span class="agent-status-label">Waiting</span>
        </div>
      </div>
    `;

    card.addEventListener('click', () => activateAgent(i, true));
    container.appendChild(card);
  });
}


/* ════════════════════════════════
   ACTIVATE AGENT
   ════════════════════════════════ */
async function activateAgent(idx, manualClick = false, visualOnly = false) {
  activeAgentIdx = idx;
  const agent = AGENTS[idx];

  AGENTS.forEach((a, i) => {
    const card = document.getElementById('agentCard-' + a.id);
    const label = card.querySelector('.agent-status-label');

    if (i === idx) {
      // Current active agent
      card.classList.remove('inactive', 'done');
      card.classList.add('active');
      label.textContent = 'Speaking';
    } else if (i < idx) {
      // Past agents
      card.classList.remove('active', 'inactive');
      card.classList.add('done');
      label.textContent = 'Done';
    } else {
      // Future agents
      card.classList.remove('active', 'done');
      card.classList.add('inactive');
      label.textContent = 'Waiting';
    }
  });

  const bar = document.getElementById('narrationBar');
  bar.style.setProperty('--narr-color', agent.color);

  const nameEl = document.getElementById('narrName');
  nameEl.textContent = agent.name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

  updateNarrAvatar(agent);

  if (!visualOnly) {
    typeNarration("Thinking...");
  }
}

/* ── Progress Ring ── */
window.updateProgressRing = function(value) {
  const ring = document.getElementById('progress-fill');
  const valEl = document.getElementById('progress-val');
  const labelEl = document.getElementById('progress-label');

  if (!ring || !valEl) return;

  let start = parseInt(valEl.innerText) || 0;
  const duration = 800;
  const startTime = performance.now();

  const animate = (currentTime) => {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easeProgress = 1 - Math.pow(1 - progress, 3);
    const currentVal = Math.floor(start + (value - start) * easeProgress);

    valEl.innerText = currentVal;
    ring.style.setProperty('--progress', currentVal);

    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      if (value >= 100) {
        document.getElementById('progress-container').classList.add('complete');
        labelEl.innerText = 'Ready to act';
      }
    }
  };
  requestAnimationFrame(animate);
};

async function speakSentence(agentId, text) {
  try {
    if (window.DEMO_MODE === true) {
      const filename = text.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30) + '.mp3';
      const demoUrl = `/audio/demo/${agentId}/${filename}`;
      
      try {
        const audioExists = await fetch(demoUrl, { method: 'HEAD' }).then(r => r.ok);
        if (audioExists) {
          audioPlayer.src = demoUrl;
          audioPlayer.playbackRate = 1.25;
          return new Promise((resolve) => {
            audioPlayer.onended = resolve;
            audioPlayer.onerror = resolve; // fallback to live would be better here but head check caught it
            if (window.typeNarration) window.typeNarration(text);
            audioPlayer.play().catch(resolve);
          });
        }
      } catch (e) {
        console.warn('Demo audio pre-check failed, falling back to live TTS');
      }
      // Fall through to live TTS if demo file doesn't exist
    }

    const ttsResp = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId, text })
    });
    const ttsJson = await ttsResp.json();
    if (ttsJson.success) {
      audioPlayer.src = ttsJson.audioUrl;
      audioPlayer.playbackRate = 1.25;
      // return a promise that resolves when audio ends
      return new Promise((resolve) => {
        audioPlayer.onended = resolve;
        audioPlayer.onerror = resolve;
        if (window.typeNarration) window.typeNarration(text);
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
  if (!wrap) return;
  wrap.innerHTML = `<img src="${agent.img}" alt="${agent.name}" style="width:100%;height:100%;display:block;border-radius:50%;object-fit:cover;object-position:center 15%;">`;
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
  // All agents done — nothing further needed, story canvas stays visible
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
      if (json.demoMode === true) {
        window.DEMO_MODE = true;
        window.DEMO_PAYLOAD = json.data;

        // Ensure WebSocket/OpenAI never starts
        if (socket) {
          socket.onclose = null;
          socket.close();
          socket = null;
        }

        // Fade out upload/thinking UI — do NOT hide .chat-area (storyLayer lives inside it)
        document.querySelectorAll(
          '#uploadZone, #dropZone, #uploadSection, #uploadArea, ' +
          '#landingScreen, #introScreen, .upload-zone, .drop-zone, ' +
          '#chatThinking, #chatInput, #mainChat'
        ).forEach(el => {
          el.style.transition = 'opacity 0.4s';
          el.style.opacity = '0';
          setTimeout(() => { el.style.display = 'none'; }, 400);
        });

        // Initialize the visual canvas
        if (window.initStoryCanvas) {
          window.initStoryCanvas(json.data.analyst);
        }

        await new Promise(resolve => setTimeout(resolve, 500));

        // Safety net: ensure storyLayer is visible before controllers paint into it
        const storyLayer = document.getElementById('storyLayer');
        if (storyLayer) {
          storyLayer.style.display = 'flex';
          storyLayer.style.flexDirection = 'column';
          storyLayer.style.position = 'fixed';
          storyLayer.style.inset = '0';
          storyLayer.style.zIndex = '50';
          storyLayer.style.background = '#0a0a14';
          storyLayer.style.overflow = 'hidden';
        }

        console.log('[DEMO] 1. Payload set. Starting Analyst.');
        try {
          await window.runAnalystFlow();
          console.log('[DEMO] 2. Analyst complete. Starting Economist.');
        } catch(e) {
          console.error('[DEMO] Analyst CRASHED:', e);
        }
        window.updateProgressRing && window.updateProgressRing(18);

        try {
          await window.runEconomistFlow();
          console.log('[DEMO] 3. Economist complete. Starting Strategist.');
        } catch(e) {
          console.error('[DEMO] Economist CRASHED:', e);
        }
        window.updateProgressRing && window.updateProgressRing(52);

        try {
          await window.runStrategistFlow();
          console.log('[DEMO] 4. Strategist complete. Starting Behaviorist.');
        } catch(e) {
          console.error('[DEMO] Strategist CRASHED:', e);
        }
        window.updateProgressRing && window.updateProgressRing(81);

        try {
          await window.runBehavioristFlow();
          console.log('[DEMO] 5. All agents complete.');
        } catch(e) {
          console.error('[DEMO] Behaviorist CRASHED:', e);
        }
        window.updateProgressRing && window.updateProgressRing(100);

        return;
      }
      window._wsEnabled = true;
      transactionData = json.data;
      window.transactionData = transactionData;
      console.log('✅ Data loaded:', transactionData);
      
      // Prep analytics data
      if (typeof window.prepAnalysisData === 'function') {
        window.prepAnalysisData(transactionData);
      }

      // Seed the live visual canvas immediately from raw data
      if (typeof window.initStoryCanvas === 'function') {
        window.initStoryCanvas(transactionData);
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
