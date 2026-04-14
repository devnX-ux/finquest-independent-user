/* ════════════════════════════════════════════════════
   AUDIO PROCESSOR WORKLET
   Runs in a dedicated thread (AudioWorkletGlobalScope).
   Captures mic chunks, converts Float32 → PCM16 → base64,
   and posts to main thread for WebSocket transmission.
   ════════════════════════════════════════════════════ */

class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // 100 ms at 24 kHz = 2400 samples
    this.bufferSize  = 2400;
    this.buffer      = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    for (let i = 0; i < channel.length; i++) {
      this.buffer[this.bufferIndex++] = channel[i];

      if (this.bufferIndex >= this.bufferSize) {
        // Float32 → PCM16
        const pcm16 = new Int16Array(this.bufferSize);
        for (let j = 0; j < this.bufferSize; j++) {
          const s  = Math.max(-1, Math.min(1, this.buffer[j]));
          pcm16[j] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }

        // PCM16 bytes → base64
        const bytes  = new Uint8Array(pcm16.buffer);
        let   binary = '';
        // Process in chunks to avoid call stack limits
        const CHUNK = 8192;
        for (let k = 0; k < bytes.length; k += CHUNK) {
          binary += String.fromCharCode(...bytes.subarray(k, k + CHUNK));
        }

        this.port.postMessage({ type: 'audio', audio: btoa(binary) });
        this.bufferIndex = 0;
      }
    }

    return true; // keep processor alive
  }
}

registerProcessor('audio-processor', AudioProcessor);
