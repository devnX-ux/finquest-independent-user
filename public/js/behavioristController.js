window.runBehavioristFlow = async function() {
  console.log('[BEHAVIORIST] Starting. DEMO_PAYLOAD exists:', !!window.DEMO_PAYLOAD?.behaviorist);

  const data = window.DEMO_PAYLOAD?.behaviorist;
  if (!data) { console.error('[BEHAVIORIST] No data'); return; }

  if (window.activateAgent) window.activateAgent(3);

  const script = buildBehavioristScript();
  for (const step of script) {
    await executeBehavioristStep(step);
  }

  console.log('[BEHAVIORIST] Complete');
};

function buildBehavioristScript() {
  const data = window.DEMO_PAYLOAD.behaviorist;
  return [
    { type: "takeover", payload: data, text: data.reframeNarration }
  ];
}

async function executeBehavioristStep(step) {
  const wait = ms => new Promise(r => setTimeout(r, ms));

  try {
  if (step.type === "takeover") {
    // 1. Fade Panels out
    const main = document.querySelector('.main-wrapper');
    const overlay = document.getElementById('commitmentOverlay');
    if (overlay) overlay.classList.remove('active');
    if (main) main.classList.add('collapsed');

    // 2. Create Behaviorist Overlay
    let bOverlay = document.getElementById('behavioristOverlay');
    if (!bOverlay) {
      bOverlay = document.createElement('div');
      bOverlay.id = 'behavioristOverlay';
      bOverlay.className = 'behaviorist-overlay';
      document.body.appendChild(bOverlay);
    }
    
    bOverlay.innerHTML = `
      <div class="behaviorist-panel" id="bp-left" style="opacity:0">
        <div class="poverty-title">Behavioral Risk Score</div>
        <svg class="gauge-svg" viewBox="0 0 200 120">
          <defs>
            <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#e8a838" />
              <stop offset="100%" stop-color="#c0392b" />
            </linearGradient>
          </defs>
          <path class="gauge-bg" d="M20,100 A80,80 0 0,1 180,100" />
          <path class="gauge-fill" id="gauge-fill" d="M20,100 A80,80 0 0,1 180,100" />
        </svg>
        <div class="risk-number" id="risk-val">0</div>
        <div style="text-align:center; margin-top:10px;">
          <div style="font-size:12px; font-weight:800; color:#c0392b; letter-spacing:0.1em;">HIGH IMPULSE SENSITIVITY</div>
          <div style="font-size:10px; color:#555; margin-top:4px;">Top 8% of behavioural leakage profiles</div>
        </div>
      </div>

      <div class="behaviorist-panel" id="bp-center" style="opacity:0">
        <div class="poverty-title">What's Driving It</div>
        <div class="stat-row" id="bs-1"><span>Trigger type</span><span style="color:#fff">SOCIAL + LATE NIGHT</span></div>
        <div class="stat-row" id="bs-2"><span>Peak window</span><span style="color:#fff">${step.payload.peakImpulseDay} ${step.payload.peakImpulseWindow}</span></div>
        <div class="stat-row" id="bs-3"><span>Impulse total</span><span style="color:#c0392b; font-weight:700;">€${step.payload.impulseTotal}/mo</span></div>
        <div class="stat-row" id="bs-4"><span>Pattern repeat</span><span style="color:#fff">Every weekend, 8 of 8</span></div>
        
        <div style="margin-top:40px;">
          <div class="behavioral-bar-wrap"><div class="behavioral-bar" id="bar-impulse" style="background:#c0392b"></div></div>
          <div style="display:flex; justify-content:space-between; font-size:10px; color:#555;"><span>IMPULSE</span><span>€${step.payload.impulseTotal}</span></div>
          
          <div class="behavioral-bar-wrap"><div class="behavioral-bar" id="bar-neglect" style="background:#e8a838"></div></div>
          <div style="display:flex; justify-content:space-between; font-size:10px; color:#555;"><span>NEGLECT</span><span>€${step.payload.needsTotal}</span></div>
        </div>
      </div>

      <div class="behaviorist-panel" id="bp-right" style="opacity:0">
        <div class="reframe-text" id="reframe-typewriter"></div>
        <div class="reframe-sub" id="reframe-sub">
          Marta didn't fail to save.<br>
          The leakage was invisible.<br><br>
          <strong>Finquest made it visible.</strong><br>
          That's the only thing that needed to change.
        </div>
      </div>
    `;

    await wait(400);
    bOverlay.classList.add('active');

    // 3. LEFT PANEL
    await wait(600);
    document.getElementById('bp-left').style.opacity = '1';
    await wait(500);
    
    // Animate Gauge
    const score = step.payload.behavioralRiskScore;
    const fill = document.getElementById('gauge-fill');
    const fullLen = 251.3;
    const offset = fullLen - (score / 100) * fullLen;
    fill.style.strokeDashoffset = offset;

    // CountUp Score
    let cur = 0;
    const valEl = document.getElementById('risk-val');
    const riskTimer = setInterval(() => {
      if (cur >= score) {
        valEl.innerText = score;
        clearInterval(riskTimer);
      } else {
        cur++;
        valEl.innerText = cur;
      }
    }, 20);

    // 4. CENTER PANEL
    await wait(1000);
    document.getElementById('bp-center').style.opacity = '1';
    for(let i=1; i<=4; i++) {
       await wait(150);
       document.getElementById(`bs-${i}`).classList.add('visible');
    }
    await wait(400);
    document.getElementById('bar-impulse').style.width = '85%';
    document.getElementById('bar-neglect').style.width = '15%';

    // 5. RIGHT PANEL
    await wait(1000);
    document.getElementById('bp-right').style.opacity = '1';
    
    // Narration
    if (window.speakSentence) window.speakSentence("behaviorist", step.text);

    // Typewriter
    const lines = ["THIS IS NOT A", "WILLPOWER PROBLEM.", "THIS IS A", "VISIBILITY PROBLEM."];
    const typeWrap = document.getElementById('reframe-typewriter');
    for (const line of lines) {
       const div = document.createElement('div');
       typeWrap.appendChild(div);
       for (let char of line) {
         await wait(22);
         div.textContent += char;
       }
       await wait(200);
    }
    
    await wait(800);
    document.getElementById('reframe-sub').style.opacity = '1';
  }
  } catch(e) {
    console.error('[BEHAVIORIST] executeBehavioristStep crashed:', e);
  }
}
