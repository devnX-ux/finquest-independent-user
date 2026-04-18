/* ════════════════════════════════════════════════
   ANALYST CONTROLLER (STEP-BY-STEP ENGINE)
   ════════════════════════════════════════════════ */

window.runAnalystFlow = async function() {
  console.log('[ANALYST] Starting');

  const data = window.DEMO_PAYLOAD?.analyst;
  if (!data) { console.error('[ANALYST] No data in DEMO_PAYLOAD'); return; }

  if (window.activateAgent) window.activateAgent(0);
  if (window.updateProgressRing) window.updateProgressRing(0);

  // Safe canvas lookup — fall back to initStoryCanvas if needed
  let canvas = document.getElementById('agentCanvas');
  if (!canvas) {
    console.warn('[ANALYST] #agentCanvas missing, calling initStoryCanvas');
    if (window.initStoryCanvas) window.initStoryCanvas(data);
    await new Promise(r => setTimeout(r, 200));
    canvas = document.getElementById('agentCanvas');
  }
  if (!canvas) { console.error('[ANALYST] #agentCanvas still not found'); return; }

  canvas.style.cssText = `
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-rows: 104px 1fr;
    grid-template-columns: 245px 1fr 260px;
    gap: 0;
    box-sizing: border-box;
    overflow: hidden;
  `;

  canvas.innerHTML = `
    <div id="analyst-cards" style="
      grid-column: 1 / -1;
      display: flex; gap: 8px; align-items: stretch;
      padding: 8px 14px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      box-sizing: border-box; overflow: hidden;
    "></div>
    <div id="analyst-left" style="
      overflow: hidden; padding: 8px 12px;
      border-right: 1px solid rgba(255,255,255,0.06);
      box-sizing: border-box;
      display: flex; flex-direction: column; gap: 6px;
    "></div>
    <div id="analyst-center" style="
      overflow: hidden; padding: 10px 14px;
      border-right: 1px solid rgba(255,255,255,0.06);
      box-sizing: border-box;
      display: flex; flex-direction: column; gap: 8px;
    ">
      <div id="analyst-chart" style="flex: 0 0 46%;"></div>
      <div id="analyst-leakage" style="flex: 1; overflow: hidden;"></div>
    </div>
    <div id="analyst-insights" style="
      overflow: hidden; padding: 10px 14px;
      box-sizing: border-box;
      display: flex; flex-direction: column; gap: 5px;
    "></div>
  `;

  console.log('[ANALYST] Layout built. Running script steps.');
  const script = buildAnalystScript();
  for (const step of script) {
    await executeStep(step);
  }

  if (window.updateProgressRing) window.updateProgressRing(18);
  console.log('[ANALYST] Complete');
};

function buildAnalystScript() {
  const data = window.DEMO_PAYLOAD.analyst;

  const script = [];
  
  // Intro point
  script.push({ type: "intro", text: data.intro || "Let's look at your recent behavior." });

  // Add the 4 top cards sequentially
  if (data.topCategories && data.topCategories.length > 0) {
    data.topCategories.forEach((cat, index) => {
      if (cat.name) {
        script.push({ 
          type: "card", 
          payload: { ...cat, index },
          text: index === 0 ? `You are spending over ${cat.amount} euros a month on ${cat.name}` : undefined
        });
      }
    });
  }

  // Show the chart
  if (data.topCategories && data.topCategories.length > 0) {
    script.push({
      type: "chart",
      payload: data.topCategories,
      text: "This is exactly where your money is actually going. It's not where you think."
    });
  }

  // Leakage-to-FV table
  if (data.leakageItems && data.leakageItems.length > 0) {
    script.push({
      type: "leakage_table",
      payload: data.leakageItems,
      text: data.leakageTableNarration
    });
  }

  // Task: Heatmap
  if (data.emotionalHeatmap) {
    script.push({
      type: "heatmap",
      payload: data.emotionalHeatmap,
      delay: 600
    });
    script.push({
      type: "heatmap_narration",
      text: data.heatmapNarration,
    });
  }

  script.push({ type: "burn_rate_card" });
  script.push({ type: "savings_gauge" });

  // Reveal Eye Openers sequentially
  if (data.insights && data.insights.length > 0) {
    data.insights.forEach((insight, index) => {
      if (insight.title) {
        script.push({
          type: "insight",
          payload: insight,
          text: index === 0 ? "You need to see this clearly. " + insight.description : insight.description,
          delay: index === 4 ? 1900 : 1000
        });
      }
    });
  }

  return script;
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function executeStep(step) {
  try {
    switch (step.type) {
      case "intro":
        if (window.typeNarration) window.typeNarration(step.text);
        if (window.speakSentence) {
          try { await window.speakSentence("spending-analyst", step.text); }
          catch(e) { console.warn('[ANALYST] TTS failed, continuing:', e.message); await wait(1500); }
        }
        await wait(500);
        break;

      case "card":
        if (window.renderTopSpendCard) window.renderTopSpendCard("analyst-cards", step.payload.index, step.payload);
        const lastCard = document.getElementById("analyst-cards")?.lastChild;
        if (lastCard) { lastCard.style.flex = '1'; lastCard.style.minWidth = '0'; lastCard.style.padding = '10px 12px'; }
        if (step.text) {
          if (window.typeNarration) window.typeNarration(step.text);
          if (window.speakSentence) {
            try { await window.speakSentence("spending-analyst", step.text); }
            catch(e) { console.warn('[ANALYST] TTS failed, continuing:', e.message); await wait(1500); }
          }
        }
        await wait(800);
        break;

      case "chart":
        if (window.renderCategoryChart) window.renderCategoryChart("analyst-chart", step.payload);
        if (step.text) {
          if (window.typeNarration) window.typeNarration(step.text);
          if (window.speakSentence) {
            try { await window.speakSentence("spending-analyst", step.text); }
            catch(e) { console.warn('[ANALYST] TTS failed, continuing:', e.message); await wait(1500); }
          }
        }
        await wait(600);
        break;

      case "heatmap":
        if (window.renderHeatmap) await window.renderHeatmap("analyst-left", step.payload);
        await wait(400);
        break;

      case "heatmap_narration":
        if (step.text) {
          if (window.typeNarration) window.typeNarration(step.text);
          if (window.speakSentence) {
            try { await window.speakSentence("spending-analyst", step.text); }
            catch(e) { console.warn('[ANALYST] TTS failed, continuing:', e.message); await wait(1500); }
          }
        }
        await wait(1200);
        break;

      case "leakage_table":
        if (window.renderLeakageFVTable) await window.renderLeakageFVTable("analyst-leakage", step.payload);
        if (step.text) {
          if (window.typeNarration) window.typeNarration(step.text);
          if (window.speakSentence) {
            try { await window.speakSentence("spending-analyst", step.text); }
            catch(e) { console.warn('[ANALYST] TTS failed, continuing:', e.message); await wait(1500); }
          }
        }
        await wait(1200);
        break;

      case "burn_rate_card":
        renderBurnRateCard("analyst-left");
        await wait(400);
        break;

      case "savings_gauge":
        renderSavingsGauge("analyst-left");
        await wait(400);
        break;

      case "insight":
        if (window.renderInsightCard) window.renderInsightCard("analyst-insights", step.payload);
        if (step.text) {
          if (window.typeNarration) window.typeNarration(step.text);
          if (window.speakSentence) {
            try { await window.speakSentence("spending-analyst", step.text); }
            catch(e) { console.warn('[ANALYST] TTS failed, continuing:', e.message); await wait(1500); }
          }
        }
        await wait(step.delay || 1000);
        break;
    }
  } catch(e) {
    console.error('[ANALYST] executeStep crashed on type=' + step.type + ':', e);
  }
}

window.renderLeakageFVTable = async function(containerId, leakageData) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const wrap = document.createElement('div');
  wrap.className = 'leakage-fv-table-wrap';
  
  let rowsHtml = '';
  let totalMonthly = 0;
  let totalFV = 0;

  leakageData.forEach((item, i) => {
    totalMonthly += item.monthly;
    totalFV += item.fv;
    rowsHtml += `
      <tr class="leakage-row" id="lrow-${i}">
        <td data-label="LEAK SOURCE">${item.name}</td>
        <td data-label="€/MONTH">€${item.monthly}</td>
        <td data-label="PENSION VALUE @ 65" class="fv-col">€${item.fv.toLocaleString()}</td>
      </tr>
    `;
  });

  rowsHtml += `
    <tr class="sum-row leakage-row" id="lrow-sum" style="
      background: rgba(80,200,120,0.08);
      border-top: 1px solid rgba(80,200,120,0.2);
    ">
      <td data-label="LEAK SOURCE" style="font-weight:800;color:#fff;">TOTAL REDIRECTABLE</td>
      <td data-label="€/MONTH" style="font-weight:800;color:#fff;">€${totalMonthly}</td>
      <td data-label="PENSION VALUE @ 65" class="fv-col" style="font-size:15px;font-weight:800;color:#50c878;">
        €${totalFV.toLocaleString()}
        <span style="font-size:9px;color:#50c878;background:rgba(80,200,120,0.15);padding:2px 6px;border-radius:4px;margin-left:4px;">NEAR MILLIONAIRE</span>
      </td>
    </tr>
  `;

  wrap.innerHTML = `
    <table class="leakage-fv-table">
      <thead>
        <tr>
          <th>LEAK SOURCE</th>
          <th>€/MONTH</th>
          <th>PENSION VALUE @ 65</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;

  container.appendChild(wrap);

  // Staggered animation
  for (let i = 0; i <= leakageData.length; i++) {
    const id = i === leakageData.length ? 'sum' : i;
    const row = document.getElementById(`lrow-${id}`);
    if (row) {
      await wait(300);
      row.classList.add('animate');
    }
  }
};

window.renderHeatmap = async function(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'heatmap-container';
  wrapper.innerHTML = `
    <div class="heatmap-label">Emotional Spend Timeline — March 2026</div>
    <div class="heatmap-grid" id="heatmapGrid">
      <div class="heatmap-header-day">Mon</div>
      <div class="heatmap-header-day">Tue</div>
      <div class="heatmap-header-day">Wed</div>
      <div class="heatmap-header-day">Thu</div>
      <div class="heatmap-header-day">Fri</div>
      <div class="heatmap-header-day">Sat</div>
      <div class="heatmap-header-day">Sun</div>
    </div>
    <div class="heatmap-stat-strip" id="heatmapStats">
      <div class="heatmap-stat">
        <div class="label">WEEKDAY AVG</div>
        <div class="value" id="val-weekday">€0</div>
        <div class="sublabel" style="color:#666">CONTROLLED</div>
      </div>
      <div class="heatmap-stat">
        <div class="label">WEEKEND AVG</div>
        <div class="value" id="val-weekend">€0</div>
        <div class="sublabel" style="color:var(--heatmap-peak)">← RISK WINDOW</div>
      </div>
    </div>
  `;

  container.appendChild(wrapper);
  const grid = document.getElementById('heatmapGrid');

  // March 2026 starts on Sunday (Day 1 is Sunday)
  // Mon Tue Wed Thu Fri Sat Sun
  //                          1
  //  2   3   4   5   6   7   8
  // ...
  const startPadding = 6; // 6 empty cells (Mon-Sat)
  for(let i=0; i<startPadding; i++) {
    const pad = document.createElement('div');
    grid.appendChild(pad);
  }

  const getColor = (amt) => {
    if (amt <= 15) return 'var(--heatmap-low)';
    if (amt <= 25) return 'var(--heatmap-mild)';
    if (amt <= 40) return 'var(--heatmap-medium)';
    if (amt <= 55) return 'var(--heatmap-high)';
    return 'var(--heatmap-peak)';
  };

  // Render cells
  const cells = [];
  data.dailySpend.forEach((amt, i) => {
    const day = i + 1;
    const isRisk = data.highRiskDays.includes(day);
    const cell = document.createElement('div');
    cell.className = 'heatmap-cell' + (isRisk ? ' risk-day' : '');
    cell.style.background = getColor(amt);
    cell.innerHTML = `<span>${day}</span>`;
    grid.appendChild(cell);
    cells.push(cell);
  });

  // Animate cells
  for (const cell of cells) {
    await wait(30);
    cell.classList.add('visible');
  }

  await wait(400);

  // Reveal stats
  const stats = document.getElementById('heatmapStats');
  stats.classList.add('visible');

  // CountUp logic (simplified)
  const animateValue = (id, target) => {
    let current = 0;
    const el = document.getElementById(id);
    const interval = setInterval(() => {
      if (current >= target) {
        el.innerText = `€${target}`;
        clearInterval(interval);
      } else {
        current += Math.ceil(target / 10);
        el.innerText = `€${current}`;
      }
    }, 40);
  };

  animateValue('val-weekday', data.avgWeekdaySpend);
  animateValue('val-weekend', data.avgWeekendSpend);
};

function renderBurnRateCard(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  card.style.cssText = `
    background: rgba(232,105,74,0.06);
    border: 1px solid rgba(232,105,74,0.2);
    border-radius: 12px;
    padding: 10px 12px;
    flex-shrink: 0;
  `;

  card.innerHTML = `
    <div style="font-size:10px;color:rgba(255,255,255,0.35);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Daily Burn Rate</div>
    <div style="display:flex;align-items:baseline;gap:4px;margin-bottom:10px;">
      <span id="burnRateVal" style="font-size:22px;font-weight:900;color:#e8694a;">€0</span>
      <span style="font-size:13px;color:rgba(255,255,255,0.3);">/day</span>
    </div>
    <div style="height:4px;background:rgba(255,255,255,0.06);border-radius:2px;overflow:hidden;">
      <div id="burnBar" style="height:100%;width:0%;background:linear-gradient(90deg,#e8694a,#c0392b);border-radius:2px;transition:width 1.2s ease;"></div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:6px;">
      <span style="font-size:10px;color:rgba(255,255,255,0.25);">€0</span>
      <span style="font-size:10px;color:rgba(255,255,255,0.25);">€100/day ideal max</span>
    </div>
    <div style="margin-top:10px;font-size:11px;color:rgba(255,255,255,0.4);line-height:1.5;">
      Of which <span style="color:#e8694a;font-weight:600;">€11.90</span> is pure discretionary waste — redirectable today.
    </div>
  `;

  container.appendChild(card);

  setTimeout(() => {
    let v = 0;
    const target = 89.26;
    const interval = setInterval(() => {
      v = Math.min(v + 3.2, target);
      const el = document.getElementById('burnRateVal');
      if (el) el.textContent = '€' + v.toFixed(2);
      const bar = document.getElementById('burnBar');
      if (bar) bar.style.width = Math.min((v / 100) * 100, 100) + '%';
      if (v >= target) clearInterval(interval);
    }, 40);
  }, 300);
}

function renderSavingsGauge(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const card = document.createElement('div');
  card.style.cssText = `
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.07);
    border-radius: 12px;
    padding: 8px 12px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  `;

  card.innerHTML = `
    <div style="font-size:10px;color:rgba(255,255,255,0.35);text-transform:uppercase;letter-spacing:0.08em;width:100%;">Savings Rate</div>
    <svg viewBox="0 0 120 70" width="100" height="55">
      <path d="M 10 60 A 50 50 0 0 1 110 60" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="10" stroke-linecap="round"/>
      <path d="M 10 60 A 50 50 0 0 1 10.01 60" fill="none" stroke="#c0392b" stroke-width="10" stroke-linecap="round" id="savingsArc"/>
      <text x="60" y="55" text-anchor="middle" fill="#fff" font-size="18" font-weight="900" id="savingsPct">0%</text>
    </svg>
    <div style="width:100%;display:flex;justify-content:space-between;font-size:10px;color:rgba(255,255,255,0.25);margin-top:-4px;">
      <span>0%</span>
      <span style="color:#c0392b;font-weight:700;">CRITICAL</span>
      <span>20%</span>
    </div>
    <div style="font-size:11px;color:rgba(255,255,255,0.4);text-align:center;line-height:1.5;">
      EU recommended: <span style="color:#50c878;">20%</span> &nbsp;|&nbsp; Marta's rate: <span style="color:#c0392b;font-weight:700;">0%</span>
    </div>
  `;

  container.appendChild(card);

  setTimeout(() => {
    const arc = document.getElementById('savingsArc');
    const lbl = document.getElementById('savingsPct');
    if (arc) arc.setAttribute('d', 'M 10 60 A 50 50 0 0 1 10.5 59.8');
    if (lbl) { lbl.style.fill = '#c0392b'; lbl.textContent = '0%'; }
  }, 500);
}

