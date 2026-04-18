window.runStrategistFlow = async function() {
  console.log('[STRATEGIST] Starting. DEMO_PAYLOAD exists:', !!window.DEMO_PAYLOAD?.strategist);

  const data = window.DEMO_PAYLOAD?.strategist;
  if (!data) { console.error('[STRATEGIST] No data'); return; }

  if (window.activateAgent) window.activateAgent(2);

  let canvas = document.getElementById('agentCanvas');
  if (!canvas) {
    console.warn('[STRATEGIST] #agentCanvas missing, calling initStoryCanvas');
    if (window.initStoryCanvas) window.initStoryCanvas({});
    await new Promise(r => setTimeout(r, 200));
    canvas = document.getElementById('agentCanvas');
  }
  if (!canvas) { console.error('[STRATEGIST] #agentCanvas still missing'); return; }

  canvas.style.cssText = `
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 32px;
    box-sizing: border-box;
    overflow-y: auto;
  `;

  canvas.innerHTML = `
    <div id="strat-redirect" style="min-height:240px; flex-shrink:0; width:100%; box-sizing:border-box;"></div>
  `;

  const script = buildStrategistScript();
  for (const step of script) {
    await executeStrategistStep(step);
  }

  console.log('[STRATEGIST] Complete');
};

function buildStrategistScript() {
  const data = window.DEMO_PAYLOAD.strategist;

  const script = [];
  
  // 1. Intro
  script.push({ type: "init", text: data.intro });

  // 2. Redirect CTA (Center Panel)
  script.push({
    type: "redirect_cta",
    payload: data,
    text: data.redirectNarration
  });

  // 3. Commitment Moment (Full Screen)
  script.push({
    type: "commitment",
    payload: data,
    text: data.commitmentNarration
  });

  return script;
}

async function executeStrategistStep(step) {
  const wait = ms => new Promise(r => setTimeout(r, ms));

  try {
    switch (step.type) {
      case "init":
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("strategist", step.text); }
          catch(e) { console.warn('[STRATEGIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(600);
        break;

      case "redirect_cta":
        if (window.renderRedirectCTA) await window.renderRedirectCTA("strat-redirect", step.payload);
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("strategist", step.text); }
          catch(e) { console.warn('[STRATEGIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(1200);
        break;

      case "commitment":
        if (window.renderCommitmentMoment) await window.renderCommitmentMoment(step.payload);
        // Narration handled inside renderCommitmentMoment to sync with animations
        break;
    }
  } catch(e) {
    console.error('[STRATEGIST] executeStrategistStep crashed on type=' + step.type + ':', e);
  }
}

window.renderRedirectCTA = async function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'redirect-cta-container';
  
  let rowsHtml = '';
  data.redirectBreakdown.forEach((item, i) => {
    rowsHtml += `
      <div class="redirect-row" id="red-row-${i}">
        <span>${item.source}</span>
        <div style="display:flex; align-items:center;">
          <span style="color:#e8694a; font-weight:700;">-€${item.amount}/mo</span>
          <div class="checkbox-wrap" id="check-${i}">
            <svg class="check-svg" viewBox="0 0 14 14"><polyline points="3 7 6 10 11 4"></polyline></svg>
          </div>
        </div>
      </div>
    `;
  });

  wrapper.innerHTML = `
    <div class="poverty-title" style="margin-bottom:10px">Your Money, Redirected</div>
    ${rowsHtml}
    <div class="redirect-row total-row" id="red-row-total">
      <span>TOTAL REDIRECTED</span>
      <span style="color:#50c878">€<span id="red-total-val">0</span>/mo</span>
    </div>
  `;

  container.appendChild(wrapper);

  for (let i = 0; i < data.redirectBreakdown.length; i++) {
    await new Promise(r => setTimeout(r, 180));
    const row = document.getElementById(`red-row-${i}`);
    const check = document.getElementById(`check-${i}`);
    if (row) row.classList.add('visible');
    if (check) check.classList.add('checked');
  }

  await new Promise(r => setTimeout(r, 600));
  const totalRow = document.getElementById('red-row-total');
  if (totalRow) totalRow.classList.add('visible');

  // CountUp
  let cur = 0;
  const target = data.redirectAmount;
  const totalEl = document.getElementById('red-total-val');
  const timer = setInterval(() => {
    if (cur >= target) {
      totalEl.innerText = target;
      clearInterval(timer);
    } else {
      cur += Math.ceil(target / 10);
      totalEl.innerText = Math.min(cur, target);
    }
  }, 50);
};

window.renderCommitmentMoment = async function(data) {
  // Capture existing UI
  const main = document.querySelector('.main-wrapper');
  if (main) main.classList.add('collapsed');

  // Create overlay if not exists
  let overlay = document.getElementById('commitmentOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'commitmentOverlay';
    overlay.className = 'commitment-overlay';
    document.body.appendChild(overlay);
  }

  overlay.innerHTML = `
    <div class="commitment-card">
      <div style="width:100px; height:100px; margin: 0 auto 30px;">
        <dotlottie-player src="https://lottie.host/5d3de642-311b-4a40-919f-c2e00d48b355/KXfBYr2DOf.lottie" autoplay loop></dotlottie-player>
      </div>
      
      <div class="commitment-quote" id="commQuote"></div>

      <div class="commitment-input-wrap">
        <div style="font-size:12px; color:#666; text-transform:uppercase; margin-bottom:10px;">Monthly Contribution</div>
        <div class="commitment-input-box">€ ${data.redirectAmount}</div>
        <div class="commitment-after-tax" id="commAfterTax" style="opacity:0">
          After Latvia 20% tax rebate: <span style="color:#50c878">€ ${data.netCostAfterTax} /month</span> (€ ${data.netCostPerDay}/day)
        </div>
      </div>

      <div class="commitment-fv-label">By Age 65, This Becomes:</div>
      <div class="commitment-fv-value" id="commFV">€ 0</div>

      <button class="lock-in-btn" onclick="console.log('CTA_CLICKED')">Lock in my future →</button>

      <div class="commitment-secondary">
        <a class="ghost-link">[ Adjust amount ]</a>
        <a class="ghost-link">[ Explore funds ]</a>
      </div>
    </div>
    <div class="presentation-end-credit" id="endCredit">Prototype — Finquest AI × INDEXO Challenge 2026</div>
  `;

  // Entrance
  await new Promise(r => setTimeout(r, 100));
  overlay.classList.add('active');

  // Escape listener
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      overlay.classList.remove('active');
      if (main) main.classList.remove('collapsed');
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);

  // Quote Typewriter
  const quote = "The best time to start was yesterday. The second best time is right now.";
  const quoteEl = document.getElementById('commQuote');
  let charIdx = 0;
  const typeTimer = setInterval(() => {
    if (charIdx >= quote.length) {
      clearInterval(typeTimer);
    } else {
      quoteEl.textContent += quote[charIdx];
      charIdx++;
    }
  }, 28);

  // Narration Start
  if (window.speakSentence) window.speakSentence("strategist", data.commitmentNarration);

  // After-tax reveal
  await new Promise(r => setTimeout(r, 800));
  document.getElementById('commAfterTax').style.opacity = '1';

  // FV CountUp
  await new Promise(r => setTimeout(r, 600));
  const fvEl = document.getElementById('commFV');
  let cur = 0;
  const target = data.futureValueAtRedirect;
  const startTime = Date.now();
  const duration = 2500;

  const fvTimer = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Easing out
    const easeProgress = 1 - Math.pow(1 - progress, 3);
    cur = Math.floor(target * easeProgress);
    
    fvEl.innerText = `€ ${cur.toLocaleString()}`;

    if (progress >= 1) {
      clearInterval(fvTimer);
      fvEl.classList.add('gold');
      
      // End Credit
      setTimeout(() => {
        document.getElementById('endCredit').classList.add('visible');
      }, 3000);
    }
  }, 30);
};
