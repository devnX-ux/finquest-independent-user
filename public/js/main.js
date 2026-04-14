/* ════════════════════════════════════════════
   FINQUEST — AGENT PANEL + NARRATION ENGINE
   ════════════════════════════════════════════ */

/* ── Agent definitions ── */
const AGENTS = [
  {
    id: 'analyst',
    name: 'ANALYST',
    role: 'Data Analysis',
    color: '#e8694a',
    icon: 'scan-search',
    lottie: 'https://lottie.host/511d132a-315a-43a1-9faa-72a6ff5e4812/LBeTBk6Pit.lottie',
    narrations: [
      'Processing your statement... Found <strong>247 transactions</strong>. Let me categorize these and find the interesting patterns...',
      'You earned <strong>€2,986</strong> but spent <strong>€2,934</strong> — that\'s 99% of your income gone. You saved just <strong>€32</strong> in 100 days.',
      'Three months ended at <strong>zero balance</strong>. One emergency = debt. The Economist will explain why this keeps happening.'
    ]
  },
  {
    id: 'economist',
    name: 'ECONOMIST',
    role: 'Behavioral Patterns',
    color: '#9b59b6',
    icon: 'trending-up',
    lottie: 'https://lottie.host/5e0df0d4-bcf3-44ec-baf3-67bf01a7d24e/5PxLh9i1Vs.lottie',
    narrations: [
      'Your spending shows classic <strong>present-bias</strong>. You\'re optimizing for today while ignoring 46 years of future you.',
      'That €750 India transfer? <strong>Loss aversion</strong> — helping family feels more urgent than your own retirement.',
      'I found <strong>€114/month</strong> in invisible micro-transactions. Small enough that your brain treats them as zero.'
    ]
  },
  {
    id: 'projector',
    name: 'PROJECTOR',
    role: 'Future Projections',
    color: '#4a9eff',
    icon: 'zap',
    lottie: 'https://lottie.host/b2ec8a10-249f-4717-ae89-85a2a1eeb062/0jIDBa2Q9T.lottie',
    narrations: [
      'Two futures. Start <strong>€50/month at age 19</strong> — you reach <strong>€143,160</strong> at 65. Same at 35: <strong>€47,290</strong>.',
      'You lose <strong>€96,000</strong> by waiting 16 years. Not by spending more — just by doing nothing.',
      'Drag the slider below and watch your future change. Every €25 extra compounds into <strong>thousands more</strong> at retirement.'
    ]
  },
  {
    id: 'coach',
    name: 'COACH',
    role: 'Action Planning',
    color: '#50c878',
    icon: 'target',
    lottie: 'https://lottie.host/5d3de642-311b-4a40-919f-c2e00d48b355/KXfBYr2DOf.lottie',
    narrations: [
      'Here\'s your <strong>3-step action plan</strong>. No lifestyle overhaul — just redirect the leakage you\'re already losing.',
      'Stop 3 things: Temu (€74) + Bolt delivery (€11) + kiosk (€8). <strong>€93/month recovered</strong> immediately.',
      'Set up Latvia 3rd pillar pension. €50/month costs you <strong>€40 after 20% tax rebate</strong>. Start today — not next month.'
    ]
  }
];


/* ── State ── */
let activeAgentIdx   = 0;
let narrationLineIdx = 0;
let typeTimer        = null;
let isTyping         = false;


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
        <dotlottie-player src="${agent.lottie}" ${i === 0 ? 'autoplay' : ''} loop id="lottie-${agent.id}" style="width:100%;height:100%;display:block;"></dotlottie-player>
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
function activateAgent(idx, manualClick = false) {
  activeAgentIdx   = idx;
  narrationLineIdx = 0;

  AGENTS.forEach((a, i) => {
    const card    = document.getElementById('agentCard-' + a.id);
    const status  = document.getElementById('acStatus-' + a.id);
    const nameRow = card.querySelector('.ac-name-row');
    const player  = document.getElementById('lottie-' + a.id);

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
      if (player) player.play();
    } else {
      card.classList.remove('active');
      status.className = 'ac-status waiting';
      status.innerHTML = '<div class="ac-status-dot"></div><span>Waiting</span>';
      const waves = nameRow.querySelector('.ac-waves');
      if (waves) waves.remove();
      if (player) player.stop();
    }
  });

  const agent = AGENTS[idx];
  const bar   = document.getElementById('narrationBar');
  bar.style.setProperty('--narr-color', agent.color);

  const nameEl = document.getElementById('narrName');
  nameEl.textContent = agent.name.charAt(0) + agent.name.slice(1).toLowerCase();

  updateNarrAvatar(agent);
  typeNarration(agent.narrations[0]);

  if (manualClick) highlightAgentSection(agent.id);
}


/* ── Narration bar avatar ── */
function updateNarrAvatar(agent) {
  const wrap = document.getElementById('narrAvatar');
  wrap.innerHTML = `<dotlottie-player src="${agent.lottie}" autoplay loop style="width:100%;height:100%;display:block;border-radius:50%;overflow:hidden;"></dotlottie-player>`;
}


/* ════════════════════════════════
   TYPEWRITER NARRATION
   ════════════════════════════════ */
function typeNarration(htmlString) {
  const el    = document.getElementById('narrText');
  const waves = document.getElementById('narrWaves');

  if (typeTimer) clearInterval(typeTimer);
  el.innerHTML = '';
  waves.classList.remove('paused');
  isTyping = true;

  // Tokenise: each token is either a tag string or a single char
  const tokens = [];
  let i = 0;
  while (i < htmlString.length) {
    if (htmlString[i] === '<') {
      const end = htmlString.indexOf('>', i);
      tokens.push({ tag: htmlString.slice(i, end + 1) });
      i = end + 1;
    } else {
      tokens.push({ char: htmlString[i++] });
    }
  }

  let ci = 0, openTags = [], plainSoFar = '';

  typeTimer = setInterval(() => {
    if (ci >= tokens.length) {
      clearInterval(typeTimer);
      isTyping = false;
      waves.classList.add('paused');
      return;
    }
    const tok = tokens[ci++];
    if (tok.tag) {
      if (tok.tag.startsWith('</')) openTags.pop();
      else openTags.push(tok.tag);
    } else {
      plainSoFar += tok.char;
    }

    let html = openTags.join('') + plainSoFar;
    openTags.forEach(t => {
      const name = t.match(/<(\w+)/)?.[1];
      if (name) html += `</${name}>`;
    });
    el.innerHTML = html;
  }, 22);
}

function skipTyping() {
  if (typeTimer) clearInterval(typeTimer);
  isTyping = false;
  document.getElementById('narrText').innerHTML = AGENTS[activeAgentIdx].narrations[narrationLineIdx];
  document.getElementById('narrWaves').classList.add('paused');
}

function advanceNarration() {
  if (isTyping) { skipTyping(); return; }

  const agent = AGENTS[activeAgentIdx];
  narrationLineIdx++;

  if (narrationLineIdx < agent.narrations.length) {
    typeNarration(agent.narrations[narrationLineIdx]);
  } else if (activeAgentIdx < AGENTS.length - 1) {
    activateAgent(activeAgentIdx + 1);
    highlightAgentSection(AGENTS[activeAgentIdx].id);
  }
}

function skipToAction() {
  if (typeTimer) clearInterval(typeTimer);
  isTyping = false;
  activateAgent(AGENTS.length - 1);
  if (typeof runAnalysis === 'function') runAnalysis('statement.pdf');
}

function highlightAgentSection(agentId) {
  const overlay = document.getElementById('analysisOverlay');
  if (!overlay || overlay.classList.contains('hidden')) return;
  const map = { analyst: '#eyeGrid', economist: '.charts-duo', projector: '.pension-section', coach: '.summary-section' };
  const target = overlay.querySelector(map[agentId]);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


/* ════════════════════════════════
   FILE UPLOAD (navbar icon)
   ════════════════════════════════ */
(function () {
  const btn   = document.getElementById('navUpload');
  const input = document.getElementById('navFileInput');
  if (!btn || !input) return;

  btn.addEventListener('click', () => input.click());

  input.addEventListener('change', () => {
    const f = input.files[0];
    if (!f) return;
    btn.style.borderColor = '#50c878';
    btn.style.color       = '#50c878';
    setTimeout(() => { btn.style.borderColor = ''; btn.style.color = ''; }, 1200);
    activateAgent(0);
    setTimeout(() => { if (typeof runAnalysis === 'function') runAnalysis(f.name); }, 3200);
  });
})();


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
  buildAgentCards();
  activateAgent(0);
  document.getElementById('btnNarrNext').addEventListener('click', advanceNarration);
  document.getElementById('btnNarrSkip').addEventListener('click', skipToAction);
});
