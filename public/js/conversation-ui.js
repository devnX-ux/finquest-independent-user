/* ════════════════════════════════════════════════════
   FINQUEST — CONVERSATION UI CONTROLLER
   Bridges RealtimeVoiceClient ↔ existing DOM/agent UI
   ════════════════════════════════════════════════════ */

class ConversationUI {
  constructor() {
    this.client          = new RealtimeVoiceClient();
    this.isActive        = false;
    this.transcript      = '';
    this.agentOrder      = ['analyst', 'economist', 'projector', 'coach'];
    this.agentColors     = {
      analyst:   '#e8694a',
      economist: '#9b59b6',
      projector: '#4a9eff',
      coach:     '#50c878',
    };

    this._bindCallbacks();
  }

  /* ═══════════════════════════════
     SETUP
     ═══════════════════════════════ */

  _bindCallbacks() {
    this.client.onAgentChange    = (a) => this._onAgentChange(a);
    this.client.onTranscript     = (t, final) => this._onTranscript(t, final);
    this.client.onUserTranscript = (t) => this._onUserTranscript(t);
    this.client.onStateChange    = (s) => this._onStateChange(s);
    this.client.onError          = (m) => this._onError(m);
  }

  /* Called by agents.js after a PDF is parsed and ready */
  prepareSession(transactionData) {
    window.currentTransactionData = transactionData;
    this._setStatus('✅ Statement parsed — click "Start Session" to talk with your advisors');

    const btn = document.getElementById('btnStartConv');
    if (btn) {
      btn.disabled = false;
      btn.classList.add('ready');
    }
  }

  /* ═══════════════════════════════
     START
     ═══════════════════════════════ */

  async start() {
    if (!window.currentTransactionData) {
      this._setStatus('❌ Please upload a bank statement first');
      return;
    }

    const btn = document.getElementById('btnStartConv');
    if (btn) { btn.disabled = true; btn.textContent = 'Connecting…'; }

    this._setStatus('Connecting to AI advisors…');

    try {
      await this.client.connect(window.currentTransactionData);
      await this.client.startListening();
      this.client.startConversation();

      this.isActive = true;

      if (btn) { btn.style.display = 'none'; }

      // Show mic button once live
      const micBtn = document.getElementById('btnMicToggle');
      if (micBtn) {
        micBtn.style.display = '';
        micBtn.classList.add('active');
      }

    } catch (err) {
      console.error('Start failed:', err);
      this._setStatus('❌ ' + err.message);
      if (btn) { btn.disabled = false; btn.textContent = 'Start Session'; }
    }
  }

  /* ═══════════════════════════════
     CLIENT CALLBACKS
     ═══════════════════════════════ */

  _onAgentChange(agent) {
    // Update narration bar name + color
    const nameEl = document.getElementById('narrName');
    const bar    = document.getElementById('narrationBar');
    if (nameEl) nameEl.textContent = agent.name.charAt(0).toUpperCase() + agent.name.slice(1).toLowerCase();
    if (bar)    bar.style.setProperty('--narr-color', this.agentColors[agent.id] || '#e8694a');

    // Update narration bar avatar (Lottie)
    const agentDef = (typeof AGENTS !== 'undefined') ? AGENTS.find(a => a.id === agent.id) : null;
    if (agentDef && typeof updateNarrAvatar === 'function') updateNarrAvatar(agentDef);

    // Activate the right agent card (skipNarration=true — we handle text ourselves)
    const idx = this.agentOrder.indexOf(agent.id);
    if (idx !== -1 && typeof activateAgent === 'function') activateAgent(idx, false, true);

    // Clear transcript for new speaker
    this.transcript = '';
    const textEl = document.getElementById('narrText');
    if (textEl) { textEl.textContent = ''; textEl.scrollTop = 0; }

    this._setStatus(`${agent.name} is speaking…`);
    document.getElementById('narrWaves')?.classList.remove('paused');
  }

  _onTranscript(delta, isFinal) {
    if (isFinal) {
      this.transcript = delta;
    } else {
      this.transcript += delta;
    }
    const el = document.getElementById('narrText');
    if (el) {
      el.textContent  = this.transcript;
      el.scrollTop    = el.scrollHeight;
    }
  }

  _onUserTranscript(text) {
    if (!text.trim()) return;
    console.log('🗣 User:', text);
    this._setStatus(`You: "${text.length > 60 ? text.slice(0, 60) + '…' : text}"`);
    // Revert status after 2.5 s
    setTimeout(() => {
      if (this.client.isSpeaking) {
        this._setStatus(`${this.client.currentAgent?.name || 'Agent'} is speaking…`);
      } else {
        this._setStatus('Listening… ask a question or say "pass"');
      }
    }, 2500);
  }

  _onStateChange(state) {
    const agentName = this.client.currentAgent?.name || 'Agent';
    const statusMap = {
      listening:     'Listening… ask a question or say "pass" to move on',
      user_speaking: '🎤 Listening to you…',
      processing:    'Processing your question…',
      agent_speaking:`${agentName} is speaking…`,
      disconnected:  'Session ended',
      ready_to_invest: '🎉 Amazing! Opening Indexo for you…',
    };
    this._setStatus(statusMap[state] || state);

    // Wave animation
    const waves = document.getElementById('narrWaves');
    if (waves) {
      if (state === 'agent_speaking' || state === 'user_speaking') {
        waves.classList.remove('paused');
      } else {
        waves.classList.add('paused');
      }
    }

    // Mic button visual feedback
    const micBtn = document.getElementById('btnMicToggle');
    if (micBtn) {
      micBtn.classList.toggle('user-speaking', state === 'user_speaking');
    }

    if (state === 'ready_to_invest') {
      setTimeout(() => { window.open('https://indexo.lv', '_blank'); }, 1500);
    }
  }

  _onError(msg) {
    console.error('Realtime error:', msg);
    this._setStatus('❌ ' + msg);
    const btn = document.getElementById('btnStartConv');
    if (btn) { btn.disabled = false; btn.textContent = 'Start Session'; btn.style.display = ''; }
  }

  /* ═══════════════════════════════
     UI HELPERS
     ═══════════════════════════════ */

  _setStatus(text) {
    const el = document.querySelector('.thinking-text');
    if (el) el.textContent = text;
  }

  toggleMic() {
    if (this.client.isListening) {
      this.client.stopListening();
      document.getElementById('btnMicToggle')?.classList.remove('active');
    } else {
      this.client.startListening().catch(e => this._onError(e.message));
      document.getElementById('btnMicToggle')?.classList.add('active');
    }
  }

  skipToNext() {
    if (!this.isActive) return;
    const cur  = this.client.currentAgent?.id;
    const next = { analyst: 'economist', economist: 'projector', projector: 'coach' }[cur];
    if (next) this.client.skipToAgent(next);
  }

  skipToCoach() {
    if (!this.isActive) return;
    this.client.skipToAgent('coach');
  }
}

/* ═══════════════════════════════════════════
   BOOT — runs after DOM ready
   ═══════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  window.conversationUI = new ConversationUI();

  /* Start Session button */
  document.getElementById('btnStartConv')?.addEventListener('click', () => {
    window.conversationUI.start();
  });

  /* Mic toggle */
  document.getElementById('btnMicToggle')?.addEventListener('click', () => {
    window.conversationUI.toggleMic();
  });

  /* Override existing Next/Skip buttons when session is live */
  document.getElementById('btnNarrNext')?.addEventListener('click', () => {
    if (window.conversationUI?.isActive) window.conversationUI.skipToNext();
    // else: main.js advanceNarration() handles demo mode
  });

  document.getElementById('btnNarrSkip')?.addEventListener('click', () => {
    if (window.conversationUI?.isActive) window.conversationUI.skipToCoach();
  });

  console.log('💬 Conversation UI ready');
});
