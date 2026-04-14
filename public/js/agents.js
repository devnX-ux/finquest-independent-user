/* ════════════════════════════════════════════════════
   FINQUEST — AI AGENT ORCHESTRATION SYSTEM
   Handles: AI text generation → TTS → synchronized
   typewriter playback for each agent in sequence.
   ════════════════════════════════════════════════════ */

const AGENT_ORDER = ['analyst', 'economist', 'projector', 'coach'];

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

    this._setStatus('Preparing your personalized analysis...');
    this._disableNavButtons(true);

    try {
      await this._generateAllResponses();
      await this._generateAllAudio();

      this.state = 'speaking';
      this._disableNavButtons(false);
      this._speakCurrent();
    } catch (err) {
      console.error('Session error:', err);
      this._setStatus('Error: ' + err.message);
      this.state = 'idle';
      this._disableNavButtons(false);
    }
  }

  /* ── Step 1: generate all agent texts via Claude ── */
  async _generateAllResponses() {
    let context = '';
    for (let i = 0; i < AGENT_ORDER.length; i++) {
      const id    = AGENT_ORDER[i];
      const label = id.toUpperCase();
      this._setStatus(`${label} is analyzing… (${i + 1}/${AGENT_ORDER.length})`);

      try {
        const res = await fetch('/api/generate-agent-response', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ agentId: id, transactionData: this.transactionData, previousContext: context })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'generation failed');
        this.agentResponses[id] = json.response;
        context += `\n\n${label}: ${json.response}`;
        console.log(`✅ ${label} text ready`);
      } catch (e) {
        console.warn(`⚠️ ${label} text fallback:`, e.message);
        this.agentResponses[id] = `I'm having a brief technical moment — let me pass you to my colleague.`;
      }
    }
  }

  /* ── Step 2: generate TTS audio for all agents ── */
  async _generateAllAudio() {
    for (let i = 0; i < AGENT_ORDER.length; i++) {
      const id    = AGENT_ORDER[i];
      const label = id.toUpperCase();
      const text  = this.agentResponses[id];
      if (!text) continue;

      this._setStatus(`Recording ${label}'s voice… (${i + 1}/${AGENT_ORDER.length})`);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, agentId: id })
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'TTS failed');
        this.agentAudioUrls[id] = json.audioUrl;
        console.log(`✅ ${label} audio ready: ${json.audioUrl}`);
      } catch (e) {
        console.warn(`⚠️ ${label} audio unavailable:`, e.message);
        this.agentAudioUrls[id] = null;
      }
    }
  }

  /* ── Step 3: activate agent, play audio, run typewriter ── */
  _speakCurrent() {
    if (this.currentIdx >= AGENT_ORDER.length) {
      this._complete();
      return;
    }

    const id       = AGENT_ORDER[this.currentIdx];
    const agentDef = AGENTS.find(a => a.id === id); // from main.js
    const text     = this.agentResponses[id] || '';
    const audioUrl = this.agentAudioUrls[id];

    // ── Activate card visuals + lottie (main.js handles it) ──
    // Pass true to skip auto-narration; we handle text ourselves
    if (typeof activateAgent === 'function') {
      activateAgent(this.currentIdx, false, /* skipNarration= */ true);
    }

    // ── Override narration bar with AI text ──
    this._setNarrName(agentDef);
    window.typeNarration(text);

    this._setStatus(`${id.toUpperCase()} is speaking…`);

    // ── Play audio ──
    if (audioUrl) {
      this.audio.src = audioUrl;
      this.audio.play().catch(() => {
        this._promptAutoplay(audioUrl);
      });
    } else {
      // Fallback: wait proportional to text length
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
      setMsg(`Found ${count} transactions. Starting analysis…`);
      console.log(`✅ Parsed ${count} transactions`);

      setTimeout(() => {
        modal.classList.remove('active');
        // Reset modal
        dropzone.style.display = '';
        progress.classList.add('hidden');

        // Kick off orchestration
        window.orchestrator.start(json.data);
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
