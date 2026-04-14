/* ════════════════════════════════════════════════════
   FINQUEST — REALTIME VOICE CLIENT
   Manages WebSocket connection, mic capture, and
   PCM16 audio playback for the advisory session.
   ════════════════════════════════════════════════════ */

class RealtimeVoiceClient {
  constructor() {
    this.ws              = null;
    this.audioCtx        = null;   // for mic capture
    this.playbackCtx     = null;   // for agent audio playback
    this.mediaStream     = null;
    this.workletNode     = null;
    this.isConnected     = false;
    this.isListening     = false;
    this.isSpeaking      = false;
    this.currentAgent    = null;
    this.transactionData = null;

    // Gapless audio playback
    this.nextPlayAt      = 0;      // AudioContext time for next chunk
    this.SAMPLE_RATE     = 24000;  // OpenAI Realtime uses 24 kHz PCM16

    // Callbacks (set by ConversationUI)
    this.onAgentChange    = null;
    this.onTranscript     = null;  // (delta, isFinal)
    this.onUserTranscript = null;
    this.onStateChange    = null;
    this.onError          = null;
    this.onReady          = null;
  }

  /* ═══════════════════════════════
     CONNECTION
     ═══════════════════════════════ */

  async connect(transactionData) {
    this.transactionData = transactionData;

    return new Promise((resolve, reject) => {
      const url  = `ws://${window.location.host}/realtime`;
      this.ws    = new WebSocket(url);

      // Override onmessage temporarily to catch session.ready
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'session.ready') {
          this.isConnected   = true;
          this.ws.onmessage  = (e) => this._handleMessage(JSON.parse(e.data));
          console.log('✅ Realtime session ready');
          resolve();
        } else if (msg.type === 'error') {
          reject(new Error(msg.message));
        }
      };

      this.ws.onopen = () => {
        this.ws.send(JSON.stringify({ type: 'init', transactionData }));
      };

      this.ws.onerror = (e) => {
        this.onError?.('WebSocket connection failed');
        reject(e);
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this.onStateChange?.('disconnected');
      };
    });
  }

  disconnect() {
    this.stopListening();
    this.ws?.close();
    this.ws          = null;
    this.isConnected = false;
  }

  /* ═══════════════════════════════
     MESSAGE HANDLING
     ═══════════════════════════════ */

  _handleMessage(msg) {
    switch (msg.type) {

      case 'agent.changed':
        this.currentAgent = msg.agent;
        this.isSpeaking   = false;
        this.nextPlayAt   = 0;
        this.onAgentChange?.(msg.agent);
        break;

      case 'response.audio.delta':
        this._playAudioChunk(msg.delta);
        if (!this.isSpeaking) {
          this.isSpeaking = true;
          this.onStateChange?.('agent_speaking');
        }
        break;

      case 'response.audio.done':
        // Silence after last chunk — state transitions once playback drains
        setTimeout(() => {
          this.isSpeaking = false;
          this.onStateChange?.('listening');
        }, 800);
        break;

      case 'response.audio_transcript.delta':
        this.onTranscript?.(msg.delta, false);
        break;

      case 'response.audio_transcript.done':
        this.onTranscript?.(msg.transcript, true);
        break;

      case 'input_audio_buffer.speech_started':
        this.onStateChange?.('user_speaking');
        break;

      case 'input_audio_buffer.speech_stopped':
        this.onStateChange?.('processing');
        break;

      case 'conversation.item.input_audio_transcription.completed':
        this.onUserTranscript?.(msg.transcript || '');
        break;

      case 'session.action':
        if (msg.action === 'ready_to_invest') {
          console.log('🎉 User ready to invest!');
          this.onStateChange?.('ready_to_invest');
        }
        break;

      case 'error':
        console.error('Realtime API error:', msg);
        this.onError?.(msg.error?.message || 'Unknown realtime error');
        break;
    }
  }

  /* ═══════════════════════════════
     MIC INPUT
     ═══════════════════════════════ */

  async startListening() {
    if (this.isListening) return;

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount:     1,
        sampleRate:       this.SAMPLE_RATE,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl:  true,
      }
    });

    this.audioCtx = new AudioContext({ sampleRate: this.SAMPLE_RATE });
    await this.audioCtx.audioWorklet.addModule('/js/audio-processor.js');

    const source        = this.audioCtx.createMediaStreamSource(this.mediaStream);
    this.workletNode    = new AudioWorkletNode(this.audioCtx, 'audio-processor');

    this.workletNode.port.onmessage = ({ data }) => {
      if (data.type === 'audio' && this.isConnected) {
        this.ws.send(JSON.stringify({ type: 'audio', audio: data.audio }));
      }
    };

    source.connect(this.workletNode);
    // Don't connect to destination — avoids mic echo in headphones
    this.isListening = true;
    this.onStateChange?.('listening');
    console.log('🎤 Mic active');
  }

  stopListening() {
    this.mediaStream?.getTracks().forEach(t => t.stop());
    this.workletNode?.disconnect();
    this.audioCtx?.close();
    this.mediaStream = this.workletNode = this.audioCtx = null;
    this.isListening = false;
  }

  /* ═══════════════════════════════
     AUDIO OUTPUT — gapless PCM16
     ═══════════════════════════════ */

  _playAudioChunk(base64) {
    try {
      if (!this.playbackCtx) {
        this.playbackCtx = new AudioContext({ sampleRate: this.SAMPLE_RATE });
        this.nextPlayAt  = this.playbackCtx.currentTime;
      }
      if (this.playbackCtx.state === 'suspended') this.playbackCtx.resume();

      // base64 → PCM16 → Float32
      const bin    = atob(base64);
      const bytes  = Uint8Array.from(bin, c => c.charCodeAt(0));
      const pcm16  = new Int16Array(bytes.buffer);
      const f32    = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) f32[i] = pcm16[i] / 32768.0;

      const buf    = this.playbackCtx.createBuffer(1, f32.length, this.SAMPLE_RATE);
      buf.copyToChannel(f32, 0);

      const src    = this.playbackCtx.createBufferSource();
      src.buffer   = buf;
      src.connect(this.playbackCtx.destination);

      // Schedule exactly after previous chunk → gapless
      const startAt = Math.max(this.nextPlayAt, this.playbackCtx.currentTime);
      src.start(startAt);
      this.nextPlayAt = startAt + buf.duration;
    } catch (e) {
      console.warn('Audio chunk error:', e.message);
    }
  }

  /* ═══════════════════════════════
     CONVERSATION CONTROLS
     ═══════════════════════════════ */

  startConversation() {
    this._wsSend({ type: 'start_conversation' });
    this.onStateChange?.('agent_speaking');
  }

  skipToAgent(agentId) {
    this._wsSend({ type: 'switch_agent', agentId });
  }

  interrupt() {
    this._wsSend({ type: 'interrupt' });
    this.isSpeaking = false;
    this.nextPlayAt = 0;
  }

  _wsSend(data) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }
}

window.RealtimeVoiceClient = RealtimeVoiceClient;
