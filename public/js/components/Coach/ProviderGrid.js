let selectedProviderState = null;

window.handleProviderSelect = function(cardElement, provider) {
  selectedProviderState = provider;
  
  // Clear other active states
  document.querySelectorAll('.coach-provider-card').forEach(c => {
    c.style.borderColor = 'rgba(255,255,255,0.05)';
    c.style.background = 'rgba(255,255,255,0.03)';
    c.style.transform = 'scale(1)';
    c.style.boxShadow = 'none';
  });

  // Activate selected
  cardElement.style.borderColor = '#1abc9c';
  cardElement.style.background = 'rgba(26, 188, 156, 0.05)';
  cardElement.style.transform = 'scale(1.02)';
  cardElement.style.boxShadow = '0 8px 24px rgba(26, 188, 156, 0.15)';

  // Activate CTA
  const cta = document.getElementById('coach-cta-btn');
  if (cta) {
    cta.style.opacity = '1';
    cta.style.pointerEvents = 'auto';
    cta.style.transform = 'translateY(0)';
  }
};

window.renderProviderGrid = function(containerId, optionsPayload) {
  const container = document.getElementById(containerId);
  if (!container) return;
  
  // reset state
  selectedProviderState = null;

  optionsPayload.forEach((opt, idx) => {
    const card = document.createElement('div');
    card.className = 'coach-provider-card';
    card.style.opacity = '0';
    card.style.animation = \`fade-in 0.6s ease \${idx * 0.15}s forwards\`;
    card.style.flex = '1';
    card.style.background = 'rgba(255,255,255,0.03)';
    card.style.border = '1px solid rgba(255,255,255,0.05)';
    card.style.borderRadius = '16px';
    card.style.padding = '24px';
    card.style.cursor = 'pointer';
    card.style.transition = 'all 0.2s ease-out';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.alignItems = 'center';

    card.innerHTML = \`
      <div style="width: 48px; height: 48px; background: rgba(255,255,255,0.08); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-bottom: 20px;">
        <i data-lucide="building-2" style="width: 24px; height: 24px; color: #ccc;"></i>
      </div>
      <div style="font-size: 18px; font-weight: 700; color: #fff; margin-bottom: 8px; text-align: center;">\${opt.name}</div>
      <div style="font-size: 12px; color: #1abc9c; background: rgba(26, 188, 156, 0.1); padding: 4px 10px; border-radius: 12px; font-weight: 600; margin-bottom: 16px;">\${opt.type}</div>
      <div style="font-size: 13px; color: #888; text-align: center; line-height: 1.4; margin-bottom: 20px; flex-grow: 1;">\${opt.description}</div>
      <div style="font-size: 11px; font-weight: 700; color: #555; text-transform: uppercase; letter-spacing: 0.05em; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 16px; width: 100%; text-align: center;">
        Highlight: \${opt.highlight}
      </div>
    \`;

    card.onmouseenter = () => {
      if (selectedProviderState !== opt) {
        card.style.background = 'rgba(255,255,255,0.05)';
        card.style.transform = 'translateY(-2px)';
      }
    };
    card.onmouseleave = () => {
      if (selectedProviderState !== opt) {
        card.style.background = 'rgba(255,255,255,0.03)';
        card.style.transform = 'translateY(0)';
      }
    };
    
    card.onclick = () => window.handleProviderSelect(card, opt);

    container.appendChild(card);
  });

  if (window.lucide) {
    lucide.createIcons();
  }
};

window.renderCTAButton = function(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = \`
    <button id="coach-cta-btn" style="opacity: 0; pointer-events: none; transform: translateY(10px); transition: all 0.4s ease; background: #fff; color: #000; border: none; padding: 16px 32px; font-size: 16px; font-weight: 700; border-radius: 30px; cursor: pointer; box-shadow: 0 4px 15px rgba(255,255,255,0.2);">
      Continue with selected provider
    </button>
  \`;
};
