window.runEconomistFlow = async function() {
  console.log('[ECONOMIST] Starting. DEMO_PAYLOAD exists:', !!window.DEMO_PAYLOAD?.economist);

  const data = window.DEMO_PAYLOAD?.economist;
  if (!data) { console.error('[ECONOMIST] No data'); return; }

  if (window.activateAgent) window.activateAgent(1);

  let canvas = document.getElementById('agentCanvas');
  if (!canvas) {
    console.warn('[ECONOMIST] #agentCanvas missing, calling initStoryCanvas');
    if (window.initStoryCanvas) window.initStoryCanvas({});
    await new Promise(r => setTimeout(r, 200));
    canvas = document.getElementById('agentCanvas');
  }
  if (!canvas) { console.error('[ECONOMIST] #agentCanvas still missing'); return; }

  canvas.style.cssText = `
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 32px;
    box-sizing: border-box;
    overflow-y: auto;
    align-items: stretch;
  `;

  canvas.innerHTML = `
    <div id="econ-poverty"  style="min-height:140px; flex-shrink:0; width:100%; box-sizing:border-box;"></div>
    <div id="econ-tax"      style="min-height:140px; flex-shrink:0; width:100%; box-sizing:border-box;"></div>
    <div id="econ-peers"    style="min-height:110px; flex-shrink:0; width:100%; box-sizing:border-box;"></div>
    <div id="econ-latvija"  style="min-height:110px; flex-shrink:0; width:100%; box-sizing:border-box;"></div>
  `;

  const script = buildEconomistScript();
  for (const step of script) {
    await executeEconomistStep(step);
  }

  console.log('[ECONOMIST] Complete');
};

function buildEconomistScript() {
  const data = window.DEMO_PAYLOAD.economist;

  const script = [];
  
  // 1. Initial Reveal - Unit Economics
  script.push({
    type: "init",
    text: data.intro
  });

  // 2. Poverty Gap Visualizer
  script.push({
    type: "poverty_gap",
    payload: { 
      projection: data.pensionProjection, 
      povertyLine: data.povertyLine,
      gap: data.povertyGap 
    },
    text: data.povertyNarration
  });

  // 3. Tax Relief Card
  script.push({
    type: "tax_relief",
    payload: {
      contribution: window.DEMO_PAYLOAD.analyst.suggestedContribution,
      rebate: window.DEMO_PAYLOAD.analyst.taxRebate,
      realCost: window.DEMO_PAYLOAD.analyst.netCostPerMonth,
      perDay: window.DEMO_PAYLOAD.analyst.netCostPerDay,
      boltRide: data.boltRideAvg
    },
    text: data.taxReliefNarration
  });

  // 4. Peer Cohort Strip
  script.push({
    type: "peer_benchmark",
    payload: {
      top: data.topQuartileSave,
      median: data.peerMedianSave,
      user: 0
    },
    text: data.peerNarration
  });

  // 5. latvija.lv Awareness
  script.push({
    type: "latvija_card",
    payload: { stat: data.latvijaStat },
    text: data.latvijaNarration
  });

  return script;
}

async function executeEconomistStep(step) {
  const wait = ms => new Promise(r => setTimeout(r, ms));

  try {
    switch (step.type) {
      case "init":
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("economist", step.text); }
          catch(e) { console.warn('[ECONOMIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(800);
        break;

      case "poverty_gap":
        if (window.renderPovertyBar) await window.renderPovertyBar("econ-poverty", step.payload);
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("economist", step.text); }
          catch(e) { console.warn('[ECONOMIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(1200);
        break;

      case "tax_relief":
        if (window.renderTaxCard) await window.renderTaxCard("econ-tax", step.payload);
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("economist", step.text); }
          catch(e) { console.warn('[ECONOMIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(1000);
        break;

      case "peer_benchmark":
        if (window.renderPeerStrip) await window.renderPeerStrip("econ-peers", step.payload);
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("economist", step.text); }
          catch(e) { console.warn('[ECONOMIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(1500);
        break;

      case "latvija_card":
        if (window.renderLatvijaCard) await window.renderLatvijaCard("econ-latvija", step.payload);
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("economist", step.text); }
          catch(e) { console.warn('[ECONOMIST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(1200);
        break;
    }
  } catch(e) {
    console.error('[ECONOMIST] executeEconomistStep crashed on type=' + step.type + ':', e);
  }
}

window.renderPovertyBar = async function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const visualizer = document.createElement('div');
  visualizer.className = 'poverty-visualizer';
  visualizer.innerHTML = `
    <div class="poverty-title">Retirement Income Forecast</div>
    
    <div style="font-size: 10px; color: #666; margin-bottom: 5px;">Latvia Poverty Line: €${data.povertyLine}</div>
    <div class="poverty-bar-wrap">
      <div class="poverty-bar" id="bar-poverty" style="background:#e8a838"></div>
      <div class="threshold-line" style="left: 100%;">
        <div class="threshold-label">POVERTY THRESHOLD</div>
      </div>
    </div>

    <div style="font-size: 10px; color: #666; margin-bottom: 5px;">Your Projection: €${data.projection}</div>
    <div class="poverty-bar-wrap">
      <div class="poverty-bar" id="bar-projection" style="background:#c0392b"></div>
    </div>

    <div class="poverty-gap-stat">
      <div class="gap-val" id="gap-count">€0</div>
      <div class="gap-msg" id="gap-label">You will retire below the poverty line.</div>
    </div>
  `;

  container.appendChild(visualizer);
  await new Promise(r => setTimeout(r, 100));

  document.getElementById('bar-poverty').style.width = '100%';
  document.getElementById('bar-projection').style.width = `${(data.projection / data.povertyLine) * 100}%`;

  await new Promise(r => setTimeout(r, 1200));

  // CountUp Gap
  let current = 0;
  const target = data.gap;
  const gapEl = document.getElementById('gap-count');
  const timer = setInterval(() => {
    if (current >= target) {
      gapEl.innerText = `-€${target}/month`;
      clearInterval(timer);
      document.getElementById('gap-label').style.opacity = '1';
    } else {
      current += Math.ceil(target / 15);
      gapEl.innerText = `-€${Math.min(current, target)}/month`;
    }
  }, 40);
};

window.renderTaxCard = async function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  card.className = 'tax-relief-card';
  card.innerHTML = `
    <div class="poverty-title" style="margin-bottom:15px">The State Pays Part of Your Pension</div>
    <div class="tr-row" id="tr-1"><span>Your contribution</span><span>€${data.contribution}</span></div>
    <div class="tr-row" id="tr-2"><span>Latvia tax rebate</span><span>-€${data.rebate}</span></div>
    <div class="tr-row real-cost" id="tr-3"><span>Your real cost</span><span>€${data.realCost} /mo</span></div>
    
    <div class="tr-comparison">
      <div class="tr-comp-item tr-row" id="tr-4" style="border:none">
        <div class="tr-comp-label">Per Day</div>
        <div class="tr-comp-val">€${data.perDay}</div>
      </div>
      <div class="tr-comp-item tr-row" id="tr-5" style="border:none">
        <div class="tr-comp-label">Bolt Ride Avg</div>
        <div class="tr-comp-val">€${data.boltRide}</div>
      </div>
    </div>
  `;

  container.appendChild(card);

  for (let i = 1; i <= 5; i++) {
    await new Promise(r => setTimeout(r, 200));
    const el = document.getElementById(`tr-${i}`);
    if (el) el.classList.add('visible');
  }
};

window.renderPeerStrip = async function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const strip = document.createElement('div');
  strip.className = 'peer-benchmark-strip';
  strip.innerHTML = `
    <div class="poverty-title" style="text-align:left; margin-bottom:15px">How Your Peers Save (Age 22, Latvia)</div>
    
    <div class="peer-row">
      <div class="peer-label">Top 25%</div>
      <div class="peer-bar-container">
        <div class="peer-bar" id="peer-top" style="background:rgba(255,255,255,0.2)"></div>
      </div>
      <div class="peer-val">€${data.top}/mo</div>
    </div>

    <div class="peer-row">
      <div class="peer-label">Median</div>
      <div class="peer-bar-container">
        <div class="peer-bar" id="peer-median" style="background:#e8a838"></div>
      </div>
      <div class="peer-val">€${data.median}/mo</div>
    </div>

    <div class="peer-row">
      <div class="peer-label">You</div>
      <div class="peer-bar-container">
        <div class="pulse-dot"></div>
        <div class="peer-bar" style="width:0%"></div>
      </div>
      <div class="peer-val" style="color:#c0392b; font-weight:700">€0/mo</div>
    </div>

    <div id="peer-tagline" style="font-size:12px; font-weight:700; color:#fff; margin-top:15px; opacity:0; transition:opacity 0.5s ease">
      "9 out of 10 of your peers save more than you."
    </div>
  `;

  container.appendChild(strip);

  await new Promise(r => setTimeout(r, 200));
  document.getElementById('peer-top').style.width = '100%';
  document.getElementById('peer-median').style.width = `${(data.median / data.top) * 100}%`;

  await new Promise(r => setTimeout(r, 800));
  document.getElementById('peer-tagline').style.opacity = '1';
};

window.renderLatvijaCard = async function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  card.className = 'latvija-aware-card';
  card.innerHTML = `
    <div class="la-top">
      <div style="font-size: 10px; font-weight: 800; color: #e8a838; margin-bottom: 12px; display: flex; align-items: center;">
        <span style="font-size: 14px; margin-right: 6px;">⚠</span> WHEN DID YOU LAST CHECK YOUR PENSION?
      </div>
      <div style="font-size: 13px; color: #aaa; line-height: 1.5;">
        Latvia's pension balance is visible at <strong style="color:#fff">latvija.lv</strong> — updated monthly.
      </div>
      <div style="margin-top: 15px; font-size: 12px; color: #888;">
        ${data.stat}. <br>
        Your 2nd pillar balance: <span style="font-family:monospace; color:#e8a838; font-weight:700;">UNKNOWN</span><span class="la-pulsing-dot"></span>
      </div>
    </div>
    <div class="la-bottom">
      <div style="font-size: 12px; color: #fff; margin-bottom: 4px;">You check your Revolut <strong style="color:#fff">4× a day</strong>.</div>
      <div style="font-size: 12px; color: #fff;">You've checked your pension <strong style="color:#e8a838">0× this year</strong>.</div>
      <div style="margin-top: 12px; font-size: 11px; font-style: italic; color: rgba(255,255,255,0.4);">"What you don't measure, you don't manage."</div>
    </div>
  `;

  container.appendChild(card);
};

