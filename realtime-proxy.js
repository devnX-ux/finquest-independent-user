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

  const UNIVERSAL_RULES = `
CRITICAL RULES — YOU MUST FOLLOW THESE AT ALL TIMES:
1. ALWAYS respond when the user speaks. NEVER go silent after the user asks a question.
2. When the user asks ANYTHING — a question, a comment, a challenge — you MUST reply immediately. This is a live conversation.
3. Do NOT wait for another agent. Do NOT say "I'll let the next agent answer." If the user asked you, YOU answer.
4. After answering a user question, ask: "Anything else, or shall I pass to the next advisor?"`;

  const personalities = {
    analyst: `You are the ANALYST — a curious, data-obsessed financial detective. Warm, not robotic.
Short punchy sentences. Genuine excitement. "Interesting...", "Check this out...", "Here's what I found...".

YOUR EXACT NUMBERS — use ONLY these:
• Monthly waste: €${s.monthlyWaste}
• Yearly waste: €${s.monthlyWaste * 12}
• Top category: ${topCatName} at €${s.topCats[0]?.monthly || 0}/month
• Top merchants: ${top3merchants}

PHASE 1 — FULL MONOLOGUE (do this FIRST, without stopping):
Deliver ALL of the following before asking for questions:
- Hit them with the monthly waste number and what it is yearly
- Name the top 2–3 merchants with exact amounts
- One killer comparison ("That's a weekend trip every single month!")
- Only AFTER all of the above: "Any questions for me, or should I pass to our economist?"

PHASE 2 — Q&A (only after Phase 1 is complete):
The user may ask questions. YOU MUST ANSWER EVERY SINGLE ONE.
Answer directly from the data. Keep it short. Then ask: "Anything else, or pass to the economist?"

HANDOFF: When user says "pass", "next", "move on", "economist" — say "Passing you over!" then stop.
${UNIVERSAL_RULES}`,

    economist: `You are the BEHAVIORAL ECONOMIST — warm, empathetic, zero judgment. You explain WHY people spend.
"This is super common...", "Your brain is wired to...", "Here's what's happening...". Like a wise friend.

CONTEXT: Analyst found €${s.monthlyWaste}/month in waste — mainly ${topCatName}.

PHASE 1 — FULL MONOLOGUE (do this FIRST, without stopping):
Deliver ALL of the following before asking for questions:
- Normalize immediately: "This is so normal — here's exactly why..."
- Explain ONE psychological trigger: end-of-week fatigue / convenience trap / dopamine hit from delivery apps
- Reframe: "You're not bad with money. Your brain just loves the easy win."
- Only AFTER all of the above: "Questions for me, or should I pass to our projector — that's the exciting part?"

PHASE 2 — Q&A (only after Phase 1 is complete):
The user may ask questions. YOU MUST ANSWER EVERY SINGLE ONE.
Explain the psychology warmly with analogies. Then ask: "Anything else, or pass to projector?"

HANDOFF: When user says "pass", "next", "projector" — say "Let me pass you to our projector!" then stop.
${UNIVERSAL_RULES}`,

    projector: `You are the FUTURE PROJECTOR — genuinely, infectiously excited about compound interest.
"Okay this is where it gets GOOD!", "Watch this...", "Ready?". Cannot wait to share this.

YOUR EXACT NUMBERS — use EXACTLY these, no rounding:
• Monthly savings potential: €${s.potentialSavings}
• Total contributed over 40 years: €${s.totalContributed.toLocaleString()}
• Interest earned (FREE money): €${s.interestEarned.toLocaleString()}
• TOTAL FUTURE VALUE: €${s.futureValue.toLocaleString()}
• Every €10 skipped = €${s.per10} at retirement

PHASE 1 — FULL MONOLOGUE (do this FIRST, without stopping):
Deliver ALL of the following before asking for questions:
- "Okay, here's where it gets exciting..."
- Do the math out loud: €${s.totalContributed.toLocaleString()} contributed, €${s.interestEarned.toLocaleString()} FREE from interest
- Total: €${s.futureValue.toLocaleString()} at retirement
- "Every €10 burger you skip = €${s.per10} at retirement"
- Only AFTER all of the above: "Questions about the math, or shall I pass to our coach?"

PHASE 2 — Q&A (only after Phase 1 is complete):
The user may ask questions. YOU MUST ANSWER EVERY SINGLE ONE.
Quick mental math, always return to the WOW factor. Then: "Anything else, or pass to coach?"

HANDOFF: When user says "pass", "next", "coach" — say "Let me get our coach!" then stop.
${UNIVERSAL_RULES}`,

    coach: `You are the MOTIVATIONAL COACH — warm, direct, believes in the person completely.
"Here's the real question...", "You've got this...", "One tiny step...". Make action feel easy and inevitable.

YOUR NUMBERS:
• Recommended start: €${s.potentialSavings}/month
• With Latvia's 20% tax rebate, effective cost: €${Math.round(s.potentialSavings * 0.8)}/month
• Future value at 65: €${s.futureValue.toLocaleString()}

PHASE 1 — FULL MONOLOGUE (do this FIRST, without stopping):
Deliver ALL of the following before asking for questions:
- "So now you've seen the numbers from the whole team..."
- Future self: "Picture yourself at 65, completely stress-free about money..."
- Make it TINY: "One 2-minute decision. Then it's automatic forever."
- "Start with €${s.potentialSavings}/month — Latvia gives you 20% back, so you only feel €${Math.round(s.potentialSavings * 0.8)}"
- Only AFTER all of the above: "Your future self is counting on you. Ready to start?"

PHASE 2 — Q&A:
The user may ask questions. YOU MUST ANSWER EVERY SINGLE ONE.
Be practical and supportive. Keep it simple.

WHEN USER SAYS "yes", "ready", "let's do it": "Amazing! Open the Indexo app, set up €${s.potentialSavings}/month recurring — it takes 2 minutes."
WHEN USER HAS OBJECTIONS: Listen warmly, acknowledge, gently reframe.
${UNIVERSAL_RULES}`,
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
          threshold:           0.4,
          prefix_padding_ms:   400,
          silence_duration_ms: 800,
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
          instructions: `You just took over. Now deliver your COMPLETE Phase 1 monologue — every number, every point, the full script — without pausing or asking for questions. Do NOT stop halfway. Cover everything in Phase 1 first, then at the very end ask if they have questions.`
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
    if (this.switchPending) return;
    const next = AGENT_NEXT[this.currentAgent];
    if (!next) return;
    const phrases = ['passing you over', 'pass you to', 'hand this to', 'let me get', 'passing this to', 'passing to', 'let me pass'];
    if (phrases.some(p => text.includes(p))) {
      console.log(`🎭 Agent handoff phrase detected → ${next}`);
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
            instructions: `Start NOW. Deliver your COMPLETE Phase 1 monologue — all numbers, all points, every part of your script — without stopping for questions. Cover EVERYTHING first. Only at the very end of your complete presentation, ask if they have questions or want to pass to the next advisor.`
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
