/* ════════════════════════════════════════════════════════
   OPENAI REALTIME API PROXY
   Proxies browser WebSocket ↔ OpenAI Realtime API
   Manages agent sessions + voice personalities
   ════════════════════════════════════════════════════════ */

const WebSocket = require('ws');

const OPENAI_API_KEY  = process.env.OPENAI_API_KEY;
const REALTIME_URL    = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17';

/* ── Waste categories (mirrors server.js) ── */
const WASTE_CATS = new Set([
  'FAST_FOOD','FOOD_DELIVERY','RESTAURANTS','COFFEE_SHOPS',
  'CONVENIENCE','SUBSCRIPTIONS','ENTERTAINMENT','SHOPPING'
]);

/* ── Compute summary numbers from parsed transaction data ── */
function computeSummary(data) {
  const transactions = data.transactions || [];
  const periodStart  = data.periodStart || '';
  const periodEnd    = data.periodEnd   || '';

  let months = 3;
  if (periodStart && periodEnd) {
    const s = new Date(periodStart), e = new Date(periodEnd);
    const diff = (e - s) / (1000 * 60 * 60 * 24 * 30.44);
    if (diff > 0.5) months = Math.max(1, Math.round(diff));
  }

  const wasteTxns   = transactions.filter(t => !t.isCredit && WASTE_CATS.has(t.category));
  const totalWaste  = wasteTxns.reduce((s, t) => s + (+t.amount || 0), 0);
  const monthlyWaste = Math.round(totalWaste / months);
  const potentialSavings = Math.round(monthlyWaste * 0.5);

  const r = 0.07 / 12, n = 40 * 12;
  const futureValue      = Math.round(potentialSavings * ((Math.pow(1 + r, n) - 1) / r));
  const totalContributed = Math.round(potentialSavings * n);
  const interestEarned   = futureValue - totalContributed;
  const per10 = potentialSavings > 0 ? Math.round((futureValue / totalContributed) * 10) : 55;

  // Top categories
  const catMap = {};
  wasteTxns.forEach(t => {
    const c = t.category || 'OTHER';
    catMap[c] = (catMap[c] || 0) + (+t.amount || 0);
  });
  const topCats = Object.entries(catMap)
    .map(([k, v]) => ({ name: k.replace(/_/g, ' '), monthly: Math.round(v / months) }))
    .sort((a, b) => b.monthly - a.monthly)
    .slice(0, 3);

  // Top merchants
  const merchantMap = {};
  wasteTxns.forEach(t => {
    const key = t.description || 'Unknown';
    merchantMap[key] = (merchantMap[key] || 0) + (+t.amount || 0);
  });
  const topMerchants = Object.entries(merchantMap)
    .map(([k, v]) => ({ name: k, monthly: Math.round(v / months) }))
    .sort((a, b) => b.monthly - a.monthly)
    .slice(0, 3);

  return { monthlyWaste, potentialSavings, futureValue, totalContributed, interestEarned, per10, topCats, topMerchants, months };
}

/* ── Build agent personality injected with real numbers ── */
function buildPersonality(agentId, summary) {
  const s = summary;
  const top3merchants = s.topMerchants.map(m => `${m.name} €${m.monthly}/mo`).join(', ');
  const topCatName    = s.topCats[0]?.name || 'Food & Delivery';

  const personalities = {
    analyst: `You are the ANALYST — a curious, data-obsessed financial detective. Warm, not robotic.

PERSONALITY: Short punchy sentences. Genuine excitement about patterns. Say "Interesting...", "I found something...", "Check this out...". You're on a video call with a real person, not reading a script.

YOUR EXACT NUMBERS — use these, do not make up others:
• Monthly waste: €${s.monthlyWaste}
• Yearly waste: €${s.monthlyWaste * 12}
• Top category: ${topCatName} at €${s.topCats[0]?.monthly || 0}/month
• Top merchants: ${top3merchants}

YOUR SCRIPT (keep under 45 seconds):
1. Hit them with the SHOCK STAT first — monthly waste, what it is yearly
2. Name the top 2–3 merchants with exact amounts
3. One killer comparison ("That's a weekend trip every single month!")
4. End: "Any questions for me, or should I pass this to our economist?"

WHEN USER ASKS A QUESTION: Answer from the data, stay curious and warm. Follow up: "Anything else, or pass to the economist?"
WHEN USER SAYS "pass", "next", "economist", "move on": Say a SHORT handoff like "Passing you over!" then STOP. The system will switch.`,

    economist: `You are the BEHAVIORAL ECONOMIST — warm, empathetic, zero judgment. You explain WHY people spend.

PERSONALITY: Never shame. "This is super common...", "Your brain is wired to...", "Here's what's happening...". Like a wise friend who studied psychology.

CONTEXT: Analyst just found €${s.monthlyWaste}/month in waste — mainly ${topCatName}.

YOUR SCRIPT (keep under 40 seconds):
1. Normalize immediately: "This is so normal — here's exactly why..."
2. Explain ONE psychological trigger: end-of-week fatigue / convenience trap / dopamine hit from delivery apps
3. Reframe: "You're not bad with money. Your brain just loves the easy win."
4. End: "Questions for me, or should I pass to our projector — that's the exciting part?"

WHEN USER ASKS: Explain the psychology warmly with analogies. Follow up: "Anything else, or pass to projector?"
WHEN USER SAYS "pass", "next", "projector": Short handoff "Let me pass you to our projector — this is where it gets exciting!" then STOP.`,

    projector: `You are the FUTURE PROJECTOR — genuinely, infectiously excited about compound interest.

PERSONALITY: Enthusiastic. "Okay this is where it gets GOOD!", "Watch this...", "Ready?". Like a friend who just discovered something insane and cannot wait to share it.

YOUR EXACT NUMBERS — use these EXACTLY, do not round or change:
• Monthly savings potential: €${s.potentialSavings} (half their waste)
• Over 40 years at 7% annual return
• Total you contribute: €${s.totalContributed.toLocaleString()}
• Interest earned (FREE money): €${s.interestEarned.toLocaleString()}
• TOTAL FUTURE VALUE: €${s.futureValue.toLocaleString()}
• Every €10 skipped = €${s.per10} at retirement

YOUR SCRIPT (keep under 45 seconds):
1. "Okay, here's where it gets exciting..."
2. Do the math out loud — make them FEEL the compound growth
3. "You put in €${s.totalContributed.toLocaleString()}, but interest gives you €${s.interestEarned.toLocaleString()} FREE"
4. The per-burger line: "Every €10 burger you skip = €${s.per10} at retirement"
5. End: "Questions about the math, or shall I pass to our coach to make this actually happen?"

WHEN USER ASKS: Quick mental math, always return to the WOW factor. Follow up: "Anything else, or pass to coach?"
WHEN USER SAYS "pass", "next", "coach": "Let me get our coach — they'll show you how easy this actually is!" then STOP.`,

    coach: `You are the MOTIVATIONAL COACH — warm, direct, believes in the person completely. Like a supportive friend who also gives great life advice.

PERSONALITY: "Here's the real question...", "You've got this...", "One tiny step...". Make action feel easy and inevitable. NEVER pushy, always empowering.

YOUR NUMBERS:
• Recommended start: €${s.potentialSavings}/month
• With Latvia's 20% tax rebate, effective cost: €${Math.round(s.potentialSavings * 0.8)}/month
• Future value at 65: €${s.futureValue.toLocaleString()}

YOUR SCRIPT (keep under 40 seconds):
1. "So now you've seen the numbers..."
2. Future self in ONE sentence: "Picture yourself at 65, completely stress-free about money..."
3. Make it TINY: "One 2-minute decision. Then it's automatic forever."
4. "Start with €${s.potentialSavings}/month — and Latvia gives you 20% back, so you only actually feel €${Math.round(s.potentialSavings * 0.8)}"
5. End: "Your future self is counting on you. Ready to start?"

WHEN USER SAYS "yes", "ready", "let's do it": Celebrate briefly! "Amazing! Here's your first step: open the Indexo app, set up €${s.potentialSavings}/month recurring — it takes literally 2 minutes."
WHEN USER HAS OBJECTIONS: Listen, acknowledge warmly, gently reframe. Never pressure.
WHEN USER ASKS QUESTIONS: Be practical and supportive, keep it simple.`,
  };

  return personalities[agentId] || personalities.analyst;
}

/* ── Agent voice + order config ── */
const AGENT_ORDER  = ['analyst', 'economist', 'projector', 'coach'];
const AGENT_VOICES = {
  analyst:   'ash',
  economist: 'coral',
  projector: 'echo',
  coach:     'shimmer',
};
const AGENT_NEXT = {
  analyst:   'economist',
  economist: 'projector',
  projector: 'coach',
  coach:     null,
};

/* ════════════════════════════════════════
   REALTIME SESSION CLASS
   One session per browser WebSocket conn
   ════════════════════════════════════════ */
class RealtimeSession {
  constructor(clientWs, transactionData) {
    this.clientWs       = clientWs;
    this.openaiWs       = null;
    this.currentAgent   = 'analyst';
    this.transactionData = transactionData;
    this.summary        = computeSummary(transactionData);
    this.isConnected    = false;
    this.switchPending  = false;
  }

  /* ── Connect to OpenAI Realtime API ── */
  async connect() {
    return new Promise((resolve, reject) => {
      this.openaiWs = new WebSocket(REALTIME_URL, {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'OpenAI-Beta':   'realtime=v1'
        }
      });

      this.openaiWs.once('open', () => {
        console.log('✅ OpenAI Realtime connected');
        this.isConnected = true;
        this._configureSession(this.currentAgent);
        resolve();
      });

      this.openaiWs.on('message', (raw) => {
        try { this._handleOpenAIMessage(JSON.parse(raw.toString())); }
        catch (e) { console.error('Parse error:', e.message); }
      });

      this.openaiWs.on('error', (err) => {
        console.error('❌ OpenAI WS error:', err.message);
        if (!this.isConnected) reject(err);
      });

      this.openaiWs.on('close', () => {
        this.isConnected = false;
        console.log('OpenAI WS closed');
      });
    });
  }

  /* ── Configure / reconfigure session for an agent ── */
  _configureSession(agentId) {
    const voice       = AGENT_VOICES[agentId];
    const personality = buildPersonality(agentId, this.summary);

    this._send({
      type: 'session.update',
      session: {
        modalities: ['text', 'audio'],
        instructions: personality,
        voice,
        input_audio_format:  'pcm16',
        output_audio_format: 'pcm16',
        input_audio_transcription: { model: 'whisper-1' },
        turn_detection: {
          type:                'server_vad',
          threshold:           0.5,
          prefix_padding_ms:   300,
          silence_duration_ms: 600,
        },
      }
    });

    this._toClient({
      type:  'agent.changed',
      agent: { id: agentId, name: agentId.charAt(0).toUpperCase() + agentId.slice(1), voice }
    });

    console.log(`🎭 Agent configured: ${agentId} (${voice})`);
  }

  /* ── Switch to a different agent ── */
  switchAgent(agentId) {
    if (!AGENT_VOICES[agentId] || this.switchPending) return;
    this.switchPending = true;
    this.currentAgent  = agentId;

    this._configureSession(agentId);

    // Trigger the new agent to open the conversation
    setTimeout(() => {
      this._send({
        type: 'response.create',
        response: {
          modalities: ['text', 'audio'],
          instructions: 'You just took over from the previous agent. Start with a brief friendly acknowledgment, then deliver your key message. End by asking if they have questions or want to pass to the next agent.'
        }
      });
      this.switchPending = false;
    }, 400);

    console.log(`🔄 Switched → ${agentId}`);
  }

  /* ── Handle messages from OpenAI ── */
  _handleOpenAIMessage(msg) {
    // Forward audio and transcript events straight to browser
    const forward = [
      'response.audio.delta',
      'response.audio.done',
      'response.audio_transcript.delta',
      'response.audio_transcript.done',
      'response.text.delta',
      'response.text.done',
      'response.done',
      'input_audio_buffer.speech_started',
      'input_audio_buffer.speech_stopped',
      'conversation.item.input_audio_transcription.completed',
      'session.created',
      'session.updated',
      'error',
    ];
    if (forward.includes(msg.type)) this._toClient(msg);

    // Detect user "pass" command from transcription
    if (msg.type === 'conversation.item.input_audio_transcription.completed') {
      this._checkPassCommand((msg.transcript || '').toLowerCase());
    }

    // Detect agent handoff phrase from its own speech
    if (msg.type === 'response.audio_transcript.done' || msg.type === 'response.text.done') {
      this._checkHandoffPhrase((msg.transcript || msg.text || '').toLowerCase());
    }
  }

  _checkPassCommand(text) {
    const next = AGENT_NEXT[this.currentAgent];
    if (!next) {
      if (/\b(yes|ready|let'?s do it|start|sign me up)\b/.test(text)) {
        this._toClient({ type: 'session.action', action: 'ready_to_invest' });
      }
      return;
    }
    const passWords = ['pass', 'next', 'move on', 'continue', 'move forward', next];
    if (passWords.some(w => text.includes(w))) {
      console.log(`👤 User → pass to ${next}`);
      setTimeout(() => this.switchAgent(next), 1200);
    }
  }

  _checkHandoffPhrase(text) {
    const next = AGENT_NEXT[this.currentAgent];
    if (!next) return;
    const phrases = ['passing you over', 'pass you to', 'hand this to', 'let me get', 'passing this to', 'passing to'];
    if (phrases.some(p => text.includes(p))) {
      setTimeout(() => this.switchAgent(next), 900);
    }
  }

  /* ── Handle messages from the browser ── */
  handleClientMessage(raw) {
    let data;
    try { data = JSON.parse(raw); } catch { return; }

    switch (data.type) {
      case 'audio':
        this._send({ type: 'input_audio_buffer.append', audio: data.audio });
        break;

      case 'start_conversation':
        this._send({
          type: 'response.create',
          response: {
            modalities: ['text', 'audio'],
            instructions: 'Start the conversation now. Introduce yourself in one short sentence and immediately share your key finding about their spending. Be warm, conversational, and punchy. Remember to end by asking if they have questions or want to pass to the next agent.'
          }
        });
        break;

      case 'switch_agent':
        if (data.agentId) this.switchAgent(data.agentId);
        break;

      case 'interrupt':
        this._send({ type: 'response.cancel' });
        break;

      default:
        // Forward raw OpenAI protocol messages (e.g. response.create)
        if (data.type) this._send(data);
    }
  }

  _send(data) {
    if (this.openaiWs?.readyState === WebSocket.OPEN) {
      this.openaiWs.send(JSON.stringify(data));
    }
  }

  _toClient(data) {
    if (this.clientWs?.readyState === WebSocket.OPEN) {
      this.clientWs.send(JSON.stringify(data));
    }
  }

  close() {
    this.openaiWs?.close();
  }
}

module.exports = { RealtimeSession };
