window.renderStatsGrid = function(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const D = window.DATA || {};

  const inc = D.totalIncome || 0;
  const spt = D.totalSpent || 0;
  const sav = D.saved || 0;
  const avg = D.dailyAvg || 0;

  const pctSpent = inc ? Math.round((spt / inc) * 100) : 0;
  const pctSaved = inc ? Math.round((sav / inc) * 100) : 0;

  // Render Header Date
  container.innerHTML = `
    <div style="font-size: 26px; font-weight: 700; color: #fff; margin-bottom: 2px;">Your money — the full picture</div>
    <div style="font-size: 14px; color: #aaa; margin-bottom: 20px;">${D.period || 'Unknown period'}</div>
    
    <div style="display: flex; gap: 16px; width: 100%;">
      <!-- Card 1 -->
      <div style="flex: 1; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; padding: 18px; display: flex; flex-direction: column;">
        <span style="font-size: 13px; font-weight: 500; color: #ccc;">Total income</span>
        <span style="font-size: 26px; font-weight: 700; color: #1abc9c; margin-top: 6px;">€${inc.toLocaleString()}</span>
        <span style="font-size: 13px; color: #888; margin-top: 6px;">incl. stipends & transfers</span>
      </div>
      
      <!-- Card 2 -->
      <div style="flex: 1; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; padding: 18px; display: flex; flex-direction: column;">
        <span style="font-size: 13px; font-weight: 500; color: #ccc;">Total spent</span>
        <span style="font-size: 26px; font-weight: 700; color: #ff5e5e; margin-top: 6px;">€${spt.toLocaleString()}</span>
        <span style="font-size: 13px; color: #888; margin-top: 6px;">${pctSpent}% of income</span>
      </div>
      
      <!-- Card 3 -->
      <div style="flex: 1; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; padding: 18px; display: flex; flex-direction: column;">
        <span style="font-size: 13px; font-weight: 500; color: #ccc;">Saved</span>
        <span style="font-size: 26px; font-weight: 700; color: #3498db; margin-top: 6px;">€${sav.toLocaleString()}</span>
        <span style="font-size: 13px; color: #888; margin-top: 6px;">only ${pctSaved}% of income</span>
      </div>
      
      <!-- Card 4 -->
      <div style="flex: 1; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 12px; padding: 18px; display: flex; flex-direction: column;">
        <span style="font-size: 13px; font-weight: 500; color: #ccc;">Per day average spend</span>
        <span style="font-size: 26px; font-weight: 700; color: #fff; margin-top: 6px;">€${avg.toLocaleString()}</span>
        <span style="font-size: 13px; color: #888; margin-top: 6px;">discretionary</span>
      </div>
    </div>
  `;
};
