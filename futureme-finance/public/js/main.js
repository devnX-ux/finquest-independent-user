// ============================================
// FUTUREME FINANCE - MAIN CLIENT
// ============================================

// State
let ws = null;
let audioContext = null;
let currentAgent = 'analyst';
let transactionData = null;
let isRecording = false;
let mediaRecorder = null;
let vizEngine = null;

// DOM Elements
const uploadSection = document.getElementById('uploadSection');
const conversationSection = document.getElementById('conversationSection');
const fileInput = document.getElementById('fileInput');
const uploadZone = document.getElementById('uploadZone');
const uploadProgress = document.getElementById('uploadProgress');
const demoBtn = document.getElementById('demoBtn');
const startBtn = document.getElementById('startBtn');
const micControls = document.getElementById('micControls');
const micBtn = document.getElementById('micBtn');
const skipBtn = document.getElementById('skipBtn');
const transcriptContent = document.getElementById('transcriptContent');
const connectionStatus = document.getElementById('connectionStatus');

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  // Initialize visualization engine
  vizEngine = new VisualizationEngine('visualizationCanvas');
  
  // Setup upload handlers
  setupUpload();
  
  // Setup controls
  startBtn.addEventListener('click', startConversation);
  micBtn.addEventListener('click', toggleMicrophone);
  skipBtn.addEventListener('click', skipToNextAgent);
  demoBtn.addEventListener('click', useDemoData);
  
  // Setup agent card clicks
  document.querySelectorAll('.agent-card').forEach(card => {
    card.addEventListener('click', () => {
      const agentId = card.dataset.agent;
      if (ws && agentId !== currentAgent) {
        skipToAgent(agentId);
      }
    });
  });
  
  // Initialize dots canvas
  initDotsCanvas();
});

// ============================================
// FILE UPLOAD
// ============================================

function setupUpload() {
  uploadZone.addEventListener('click', () => fileInput.click());
  
  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('dragover');
  });
  
  uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('dragover');
  });
  
  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') {
      handleFile(file);
    }
  });
  
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFile(file);
  });
}

async function handleFile(file) {
  uploadProgress.style.display = 'block';
  uploadProgress.querySelector('.progress-text').textContent = 'Analyzing your spending...';
  
  const formData = new FormData();
  formData.append('statement', file);
  
  try {
    const response = await fetch('/api/upload-statement', {
      method: 'POST',
      body: formData
    });
    
    const result = await response.json();
    
    if (result.success) {
      transactionData = result.summary;
      showConversationSection();
    } else {
      alert('Failed to process file. Please try again.');
      uploadProgress.style.display = 'none';
    }
  } catch (error) {
    console.error('Upload error:', error);
    alert('Upload failed. Please try again.');
    uploadProgress.style.display = 'none';
  }
}

function useDemoData() {
  transactionData = {
    monthlyWaste: 87,
    yearlyWaste: 1044,
    topMerchants: [
      { name: 'Hesburger', amount: 47 },
      { name: 'Wolt', amount: 26 },
      { name: 'Bolt Food', amount: 14 }
    ]
  };
  showConversationSection();
}

function showConversationSection() {
  uploadSection.style.display = 'none';
  conversationSection.style.display = 'flex';
  
  // Set initial agent as active
  setActiveAgent('analyst');
}

// ============================================
// WEBSOCKET CONNECTION
// ============================================

async function startConversation() {
  startBtn.disabled = true;
  startBtn.innerHTML = '<span class="btn-icon">⏳</span><span class="btn-text">Connecting...</span>';
  
  // Update status
  updateStatus('Connecting...', 'connecting');
  
  try {
    // Connect WebSocket
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${protocol}//${location.host}/realtime`);
    
    ws.onopen = () => {
      console.log('WebSocket connected');
      
      // Initialize session with transaction data
      ws.send(JSON.stringify({
        type: 'init',
        transactionData: transactionData
      }));
    };
    
    ws.onmessage = handleWebSocketMessage;
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      updateStatus('Connection error', 'error');
    };
    
    ws.onclose = () => {
      console.log('WebSocket closed');
      updateStatus('Disconnected', 'disconnected');
    };
    
  } catch (error) {
    console.error('Connection error:', error);
    startBtn.disabled = false;
    startBtn.innerHTML = '<span class="btn-icon">▶️</span><span class="btn-text">Retry</span>';
    updateStatus('Error', 'error');
  }
}

function handleWebSocketMessage(event) {
  const msg = JSON.parse(event.data);
  
  switch (msg.type) {
    case 'session.ready':
      updateStatus('Connected', 'connected');
      startBtn.style.display = 'none';
      micControls.style.display = 'flex';
      
      // Start conversation
      ws.send(JSON.stringify({ type: 'start_conversation' }));
      break;
    
    case 'agent.changed':
      setActiveAgent(msg.agent.id);
      vizEngine.onAgentChange(msg.agent.id);
      break;
    
    case 'response.audio_transcript.delta':
      appendTranscript(msg.delta || '');
      vizEngine.onTranscript(msg.delta || '', currentAgent);
      break;
    
    case 'response.audio_transcript.done':
      // Full transcript received
      vizEngine.onTranscript(msg.transcript || '', currentAgent);
      break;
    
    case 'response.audio.delta':
      // Play audio
      playAudioChunk(msg.delta);
      break;
    
    case 'conversation.item.input_audio_transcription.completed':
      // User speech transcribed
      showUserMessage(msg.transcript || '');
      break;
    
    case 'input_audio_buffer.speech_started':
      // User started speaking - show indicator
      transcriptContent.innerHTML = '<span class="listening">🎤 Listening...</span>';
      break;
    
    case 'action':
      if (msg.action === 'redirect_to_indexo') {
        // Show success and redirect
        showSuccess();
      }
      break;
    
    case 'error':
      console.error('Server error:', msg);
      updateStatus('Error', 'error');
      break;
  }
}

// ============================================
// AGENT MANAGEMENT
// ============================================

function setActiveAgent(agentId) {
  currentAgent = agentId;
  
  // Update agent cards
  document.querySelectorAll('.agent-card').forEach(card => {
    const cardAgent = card.dataset.agent;
    card.classList.remove('active');
    
    const order = ['analyst', 'economist', 'projector', 'coach'];
    const currentIdx = order.indexOf(agentId);
    const cardIdx = order.indexOf(cardAgent);
    
    if (cardAgent === agentId) {
      card.classList.add('active');
    } else if (cardIdx < currentIdx) {
      card.classList.add('completed');
    }
  });
  
  // Clear transcript for new agent
  transcriptContent.innerHTML = '';
}

function skipToNextAgent() {
  const order = ['analyst', 'economist', 'projector', 'coach'];
  const currentIdx = order.indexOf(currentAgent);
  
  if (currentIdx < order.length - 1) {
    skipToAgent(order[currentIdx + 1]);
  }
}

function skipToAgent(agentId) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'skip_to_agent',
      agentId: agentId
    }));
  }
}

// ============================================
// MICROPHONE
// ============================================

async function toggleMicrophone() {
  if (isRecording) {
    stopRecording();
  } else {
    await startRecording();
  }
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    // Create audio context if needed
    if (!audioContext) {
      audioContext = new AudioContext({ sampleRate: 24000 });
    }
    
    const source = audioContext.createMediaStreamSource(stream);
    const processor = audioContext.createScriptProcessor(4096, 1, 1);
    
    processor.onaudioprocess = (e) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        const inputData = e.inputBuffer.getChannelData(0);
        
        // Convert to 16-bit PCM
        const pcm16 = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          pcm16[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32768));
        }
        
        // Convert to base64
        const base64 = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)));
        
        ws.send(JSON.stringify({
          type: 'audio',
          audio: base64
        }));
      }
    };
    
    source.connect(processor);
    processor.connect(audioContext.destination);
    
    mediaRecorder = { stream, source, processor };
    isRecording = true;
    micBtn.classList.add('active');
    
  } catch (error) {
    console.error('Microphone error:', error);
    alert('Could not access microphone. Please check permissions.');
  }
}

function stopRecording() {
  if (mediaRecorder) {
    mediaRecorder.processor.disconnect();
    mediaRecorder.source.disconnect();
    mediaRecorder.stream.getTracks().forEach(track => track.stop());
    mediaRecorder = null;
  }
  
  isRecording = false;
  micBtn.classList.remove('active');
}

// ============================================
// AUDIO PLAYBACK
// ============================================

const audioQueue = [];
let isPlaying = false;

function playAudioChunk(base64Audio) {
  if (!base64Audio) return;
  
  try {
    // Decode base64
    const binaryString = atob(base64Audio);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    audioQueue.push(bytes);
    if (!isPlaying) {
      playNextChunk();
    }
  } catch (error) {
    console.error('Audio decode error:', error);
  }
}

async function playNextChunk() {
  if (audioQueue.length === 0) {
    isPlaying = false;
    return;
  }
  
  isPlaying = true;
  const chunk = audioQueue.shift();
  
  if (!audioContext) {
    audioContext = new AudioContext({ sampleRate: 24000 });
  }
  
  try {
    // Convert Int16 to Float32
    const int16 = new Int16Array(chunk.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }
    
    // Create audio buffer
    const buffer = audioContext.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    
    // Play
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    source.onended = () => playNextChunk();
    source.start();
    
  } catch (error) {
    console.error('Audio playback error:', error);
    playNextChunk();
  }
}

// ============================================
// UI HELPERS
// ============================================

function appendTranscript(text) {
  if (!text) return;
  
  // Remove placeholder
  const placeholder = transcriptContent.querySelector('.transcript-placeholder, .listening');
  if (placeholder) placeholder.remove();
  
  transcriptContent.textContent += text;
}

function showUserMessage(text) {
  if (!text) return;
  
  transcriptContent.innerHTML = `<span class="user-message">You: ${text}</span>`;
  
  // Clear after a moment
  setTimeout(() => {
    transcriptContent.innerHTML = '';
  }, 2000);
}

function updateStatus(text, state) {
  const statusDot = connectionStatus.querySelector('.status-dot');
  const statusText = connectionStatus.querySelector('.status-text');
  
  statusText.textContent = text;
  statusDot.className = 'status-dot ' + state;
}

function showSuccess() {
  // Create success overlay
  const overlay = document.createElement('div');
  overlay.className = 'success-overlay';
  overlay.innerHTML = `
    <div class="success-content">
      <div class="success-icon">🎉</div>
      <div class="success-title">Amazing!</div>
      <div class="success-text">Redirecting you to Indexo...</div>
    </div>
  `;
  document.body.appendChild(overlay);
  
  // Redirect after delay
  setTimeout(() => {
    window.location.href = 'https://indexo.lv/signup';
  }, 2500);
}

// CTA handler
window.startInvesting = () => {
  showSuccess();
};

// ============================================
// DOTS CANVAS ANIMATION
// ============================================

function initDotsCanvas() {
  const canvas = document.getElementById('dotsCanvas');
  if (!canvas) return;
  
  const ctx = canvas.getContext('2d');
  const dots = [];
  const numDots = 50;
  
  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }
  
  resize();
  window.addEventListener('resize', resize);
  
  // Create dots
  for (let i = 0; i < numDots; i++) {
    dots.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      r: Math.random() * 2 + 1
    });
  }
  
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Update and draw dots
    dots.forEach(dot => {
      dot.x += dot.vx;
      dot.y += dot.vy;
      
      // Bounce off edges
      if (dot.x < 0 || dot.x > canvas.width) dot.vx *= -1;
      if (dot.y < 0 || dot.y > canvas.height) dot.vy *= -1;
      
      // Draw dot
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fillStyle = '#e8694a';
      ctx.fill();
    });
    
    // Draw connections
    dots.forEach((a, i) => {
      dots.slice(i + 1).forEach(b => {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 100) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(232, 105, 74, ${1 - dist / 100})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      });
    });
    
    requestAnimationFrame(animate);
  }
  
  animate();
}

// Add success overlay styles
const style = document.createElement('style');
style.textContent = `
  .success-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.9);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    animation: fadeIn 0.5s ease;
  }
  .success-content {
    text-align: center;
    animation: scaleIn 0.5s ease;
  }
  .success-icon { font-size: 80px; margin-bottom: 24px; }
  .success-title { font-size: 36px; font-weight: 700; color: #50c878; margin-bottom: 12px; }
  .success-text { font-size: 18px; color: #888; }
  .user-message { color: #4a9eff; font-style: italic; }
  .listening { color: #e8694a; font-style: italic; }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes scaleIn { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
`;
document.head.appendChild(style);
