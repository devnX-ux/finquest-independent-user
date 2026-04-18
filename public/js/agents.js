/* ════════════════════════════════════════════════════
   FINQUEST — AI AGENT ORCHESTRATION SYSTEM
   Handles: AI text generation → TTS → synchronized
   typewriter playback for each agent in sequence.
   ════════════════════════════════════════════════════ */

const AGENT_ORDER = ['spending-analyst', 'economist', 'strategist', 'behaviorist'];

class SessionOrchestrator {
  constructor() {
    this.state            = 'idle'; // idle | loading | speaking | complete
    this.currentIdx       = 0;
    this.agentResponses   = {};
    this.agentAudioUrls   = {};
    this.transactionData  = null;
    this.audio            = new Audio();
    this.audioFailed      = false;

    this.audio.addEventListener('ended',  () => this._onAudioEnded());
    this.audio.addEventListener('error',  () => this._onAudioEnded());
  }

  /* ── Public entry point ── */
  async start(transactionData) {
    this.transactionData = transactionData;
    this.state           = 'loading';
    this.currentIdx      = 0;
    this.agentResponses  = {};
    this.agentAudioUrls  = {};
    // Promises so _speakCurrent can await a specific agent's readiness
    this._audioReady     = {};

    this._setStatus('Analyst is thinking…');
    this._disableNavButtons(true);

    // Pipeline: generate agent 0 text+audio, start speaking immediately,
    // then prepare agents 1-3 in the background while audio plays.
    try {
      await this._prepareAgent(0); // wait for first agent fully ready
      this.state = 'speaking';
      this._disableNavButtons(false);
      this._speakCurrent();

      // Kick off remaining agents in background — no await
      this._prepareRemaining();
    } catch (err) {
      console.error('Session error:', err);
      this._setStatus('Error: ' + err.message);
      this.state = 'idle';
      this._disableNavButtons(false);
    }
  }

  /* ── Prepare one agent: fetch text then fetch audio ── */
  async _prepareAgent(i, previousContext = '') {
    const id    = AGENT_ORDER[i];
    const label = id.toUpperCase();

    // ── Text ──
    if (!this.agentResponses[id]) {
        this._setStatus(`${label} is analyzing…`);
        
        if (window.DEMO_MODE === true && window.DEMO_PAYLOAD[id]) {
          this.agentResponses[id] = window.DEMO_PAYLOAD[id].insight || window.DEMO_PAYLOAD[id].intro || window.DEMO_PAYLOAD[id].cta;
          // For Analyst specifically, we may want something more
          if (id === 'analyst') this.agentResponses[id] = window.DEMO_PAYLOAD.analyst.intro;
          console.log(`✨ ${label} using demo text`);
        } else {
          try {
            const res  = await fetch('/api/generate-agent-response', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ agentId: id, transactionData: this.transactionData, previousContext })
            });
            const json = await res.json();
            if (!json.success) throw new Error(json.error);
            this.agentResponses[id] = json.response;
            console.log(`✅ ${label} text ready`);
          } catch (e) {
            console.warn(`⚠️ ${label} text fallback:`, e.message);
            this.agentResponses[id] = `Let me pass things along to my colleague now.`;
          }
        }
    }

    // ── Audio ──
    const text = this.agentResponses[id];
    // Store a promise so _speakCurrent can await it
    this._audioReady[id] = (async () => {
      this._setStatus(`${label} is speaking…`);
      
      if (window.DEMO_MODE === true) {
         // Check if demo audio exists
         const demoAudioUrl = `/audio/demo/${id}.mp3`;
         this.agentAudioUrls[id] = demoAudioUrl;
         console.log(`✨ ${label} using pre-cached demo audio`);
      } else {
        try {
          const res  = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, agentId: id })
          });
          const json = await res.json();
          if (!json.success) throw new Error(json.error);
          this.agentAudioUrls[id] = json.audioUrl;
          console.log(`✅ ${label} audio ready`);
        } catch (e) {
          console.warn(`⚠️ ${label} audio unavailable:`, e.message);
          this.agentAudioUrls[id] = null;
        }
      }
    })();

    await this._audioReady[id];
  }

  /* ── Prepare agents 1-3 sequentially in the background ── */
  async _prepareRemaining() {
    let context = `ANALYST: ${this.agentResponses['analyst'] || ''}`;
    for (let i = 1; i < AGENT_ORDER.length; i++) {
      await this._prepareAgent(i, context);
      const id = AGENT_ORDER[i];
      context += `\n\n${id.toUpperCase()}: ${this.agentResponses[id] || ''}`;
    }
  }

  /* ── Activate agent, await audio if still preparing, then play ── */
  async _speakCurrent() {
    if (this.currentIdx >= AGENT_ORDER.length) {
      this._complete();
      return;
    }

    const id       = AGENT_ORDER[this.currentIdx];
    this.state     = 'speaking';
    
    // Update Progress Ring
    const progressMap = {
      'spending-analyst': 0,
      'economist': 18,
      'strategist': 52,
      'behaviorist': 81
    };
    if (window.updateProgressRing) {
      window.updateProgressRing(progressMap[id] || 0);
    }

    const agentDef = AGENTS.find(a => a.id === id);

    // If this agent's audio isn't ready yet (background prep still running),
    // show a brief "preparing" status and wait for it
    if (this._audioReady[id] && !this.agentAudioUrls.hasOwnProperty(id)) {
      this._setStatus(`Preparing ${id.toUpperCase()}…`);
      await this._audioReady[id];
    }

    const text     = this.agentResponses[id] || '';
    const audioUrl = this.agentAudioUrls[id];

    // Activate card + lottie visuals
    if (typeof activateAgent === 'function') {
      activateAgent(this.currentIdx, false, true);
    }

    // Start typewriter in narration bar
    this._setNarrName(agentDef);
    window.typeNarration(text);
    this._setStatus(`${id.toUpperCase()} is speaking…`);

    // Play audio
    if (audioUrl) {
      this.audio.src = audioUrl;
      this.audio.play().catch(() => this._promptAutoplay(audioUrl));
    } else {
      const ms = Math.max(8000, text.length * 42);
      setTimeout(() => this._onAudioEnded(), ms);
    }
  }

  _onAudioEnded() {
    // Brief pause between agents, then advance
    setTimeout(() => {
      this.currentIdx++;
      this._speakCurrent();
    }, 1200);
  }

  /* ── Called by Next button ── */
  skipCurrent() {
    this.audio.pause();
    this.audio.currentTime = 0;
    if (typeof skipTyping === 'function') skipTyping();
    this.currentIdx++;
    if (this.state === 'speaking') this._speakCurrent();
  }

  /* ── Jump straight to Coach ── */
  skipToCoach() {
    this.audio.pause();
    this.audio.currentTime = 0;
    if (typeof skipTyping === 'function') skipTyping();
    this.currentIdx = AGENT_ORDER.indexOf('coach');
    if (this.state === 'speaking') this._speakCurrent();
  }

  _complete() {
    this.state = 'complete';
    this._setStatus('✨ Analysis complete — ready to take action?');
    document.getElementById('narrWaves').classList.add('paused');
    
    if (window.updateProgressRing) {
      window.updateProgressRing(100);
    }
    
    console.log('🎉 Advisory session complete');
  }

  /* ── Autoplay blocked: wait for first user click ── */
  _promptAutoplay(url) {
    this._setStatus('🔊 Click anywhere to enable audio');
    const handler = () => {
      this.audio.src = url;
      this.audio.play().catch(() => {});
      document.removeEventListener('click', handler);
    };
    document.addEventListener('click', handler, { once: true });
  }

  /* ── UI helpers ── */
  _setStatus(text) {
    const el = document.querySelector('.thinking-text');
    if (el) el.textContent = text;
  }

  _setNarrName(agentDef) {
    if (!agentDef) return;
    const bar  = document.getElementById('narrationBar');
    const name = document.getElementById('narrName');
    if (bar)  bar.style.setProperty('--narr-color', agentDef.color);
    if (name) name.textContent = agentDef.name.charAt(0) + agentDef.name.slice(1).toLowerCase();
  }

  _disableNavButtons(disabled) {
    ['btnNarrNext', 'btnNarrSkip'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.disabled         = disabled;
        el.style.opacity    = disabled ? '0.4' : '';
        el.style.pointerEvents = disabled ? 'none' : '';
      }
    });
  }
}

/* ════════════════════════════
   UPLOAD MODAL SYSTEM
   ════════════════════════════ */
function initUploadModal() {
  const modal     = document.getElementById('uploadModal');
  const navUpload = document.getElementById('navUpload');
  const closeBtn  = document.querySelector('.upload-modal-close');
  const dropzone  = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const progress  = document.getElementById('uploadProgress');
  const statusEl  = document.querySelector('.upload-status');

  if (!modal) return;

  /* open */
  navUpload?.addEventListener('click', e => {
    e.preventDefault();
    modal.classList.add('active');
  });

  /* close — button */
  closeBtn?.addEventListener('click', () => modal.classList.remove('active'));

  /* close — backdrop */
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.classList.remove('active');
  });

  /* close — Escape */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') modal.classList.remove('active');
  });

  /* drag-drop */
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev =>
    dropzone?.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); })
  );
  ['dragenter', 'dragover'].forEach(ev =>
    dropzone?.addEventListener(ev, () => dropzone.classList.add('dragover'))
  );
  ['dragleave', 'drop'].forEach(ev =>
    dropzone?.addEventListener(ev, () => dropzone.classList.remove('dragover'))
  );
  dropzone?.addEventListener('drop', e => {
    const f = e.dataTransfer.files[0];
    if (f?.type === 'application/pdf') processFile(f);
    else alert('Please drop a PDF file.');
  });

  /* browse click */
  dropzone?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', e => {
    if (e.target.files[0]) processFile(e.target.files[0]);
    e.target.value = '';
  });

  async function processFile(file) {
    console.log('📄 File selected:', file.name, `(${(file.size / 1024).toFixed(1)} KB)`);

    // Show progress bar
    dropzone.style.display  = 'none';
    progress.classList.remove('hidden');

    const setMsg = msg => { if (statusEl) statusEl.textContent = msg; };

    try {
      setMsg('Uploading and parsing bank statement…');
      const fd = new FormData();
      fd.append('file', file);

      const res = await fetch('/api/upload-statement', { method: 'POST', body: fd });
      let json;
      try { json = await res.json(); }
      catch (parseErr) {
        throw new Error(`Server returned non-JSON response (HTTP ${res.status}). Check server console.`);
      }
      if (!res.ok || !json.success) throw new Error(json.error || `HTTP ${res.status}`);

      const count = json.data.transactions?.length || 0;
      setMsg(`Found ${count} transactions. Ready to start your session!`);
      console.log(`✅ Parsed ${count} transactions`);

      setTimeout(() => {
        modal.classList.remove('active');
        // Reset modal
        dropzone.style.display = '';
        progress.classList.add('hidden');

        // Hand off to realtime conversation UI
        if (json.data.isDemo) {
          window.DEMO_MODE = true;
          window.DEMO_PAYLOAD = json.data.demoPayload;
          window.currentTransactionData = json.data;
          console.log('⚡ DEMO MODE ACTIVE ⚡');
        } else {
          window.DEMO_MODE = false;
        }

        window.conversationUI?.prepareSession(json.data);
      }, 700);

    } catch (err) {
      console.error('❌ Upload error:', err);
      setMsg('Error: ' + err.message);
      setTimeout(() => {
        dropzone.style.display = '';
        progress.classList.add('hidden');
      }, 3000);
    }
  }
}

/* ════════════════════════════
   BOOT
   ════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  window.orchestrator = new SessionOrchestrator();

  // Wire Next / Skip buttons to orchestrator when a session is running,
  // otherwise fall through to the static demo behaviour in main.js
  document.getElementById('btnNarrNext')?.addEventListener('click', () => {
    if (window.orchestrator.state === 'speaking') {
      window.orchestrator.skipCurrent();
    }
    // else: main.js advanceNarration() handles it (already bound)
  });

  document.getElementById('btnNarrSkip')?.addEventListener('click', () => {
    if (window.orchestrator.state === 'speaking') {
      window.orchestrator.skipToCoach();
    }
  });

  initUploadModal();
  console.log('🎭 Agent orchestration system ready');
});
