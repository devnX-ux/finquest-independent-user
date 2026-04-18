window.renderDailyCost = function(containerId, payload) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div style="opacity: 0; transform: scale(0.8); animation: daily-pop 1s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%;">
      <style>
        @keyframes daily-pop {
          0% { opacity: 0; transform: scale(0.8); }
          100% { opacity: 1; transform: scale(1); }
        }
      </style>
      <div style="font-size: 84px; font-weight: 800; color: #ff5e5e; line-height: 1; text-shadow: 0 4px 20px rgba(255, 94, 94, 0.3);">
        €${Math.round(payload).toLocaleString()}<span style="font-size: 32px; color: #aaa; font-weight: 600; margin-left: 8px;">/ day</span>
      </div>
      <div style="font-size: 16px; font-weight: 500; color: #888; margin-top: 16px; letter-spacing: 0.05em; text-transform: uppercase;">
        Discretionary Burn Rate
      </div>
    </div>
  `;
};
