window.renderMonthlyTransition = function(containerId, payload) {
  const leftZone = document.getElementById('eco-left');
  const centerZone = document.getElementById('eco-center');
  const rightZone = document.getElementById('eco-right');
  if (!leftZone || !centerZone || !rightZone) return;

  const monthly = Math.round(payload);
  const yearly = Math.round(payload * 12);

  // Capture existing daily cost from center and move it left
  const dailyHTML = centerZone.innerHTML;
  centerZone.innerHTML = '';
  
  leftZone.innerHTML = `
    <div style="opacity: 0; transform: translateX(50px); animation: slide-left 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards; display: flex; flex-direction: column; align-items: center; justify-content: center; transform-origin: right;">
      <style>
        @keyframes slide-left {
          0% { opacity: 0; transform: translateX(50px) scale(1.1); }
          100% { opacity: 0.6; transform: translateX(0) scale(0.6); }
        }
        @keyframes pop-center {
          0% { opacity: 0; transform: scale(0.8); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes slide-right {
          0% { opacity: 0; transform: translateX(-50px); }
          100% { opacity: 1; transform: translateX(0); }
        }
      </style>
      ${dailyHTML}
    </div>
  `;

  // Spawn Monthly in Center
  centerZone.innerHTML = `
    <div style="opacity: 0; animation: pop-center 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.3s forwards; display: flex; flex-direction: column; align-items: center;">
      <div style="font-size: 84px; font-weight: 800; color: #ff9e5e; line-height: 1; text-shadow: 0 4px 20px rgba(255, 158, 94, 0.3);">
        €${monthly.toLocaleString()}<span style="font-size: 32px; color: #aaa; font-weight: 600; margin-left: 8px;">/ mo</span>
      </div>
      <div style="font-size: 16px; font-weight: 500; color: #888; margin-top: 16px; letter-spacing: 0.05em; text-transform: uppercase;">
        Monthly Drain
      </div>
    </div>
  `;

  // Spawn Yearly in Right
  rightZone.innerHTML = `
    <div style="opacity: 0; animation: slide-right 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.8s forwards; display: flex; flex-direction: column; align-items: center;">
      <div style="font-size: 64px; font-weight: 800; color: #ff5e5e; line-height: 1; text-shadow: 0 4px 20px rgba(255, 94, 94, 0.2);">
        €${yearly.toLocaleString()}<span style="font-size: 24px; color: #aaa; margin-left: 8px;">/ yr</span>
      </div>
      <div style="font-size: 14px; font-weight: 500; color: #888; margin-top: 12px; letter-spacing: 0.1em; text-transform: uppercase;">
        Vaporized Annually
      </div>
    </div>
  `;
};
