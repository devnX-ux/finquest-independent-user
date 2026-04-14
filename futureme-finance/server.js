// ============================================
// FUTUREME FINANCE - SERVER
// ============================================
require('dotenv').config();
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const multer = require('multer');
const pdfParse = require('pdf-parse');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/realtime' });

const DEFAULT_PORT = 6767;
const PORT = Number(process.env.PORT) || DEFAULT_PORT;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// File upload
const upload = multer({ storage: multer.memoryStorage() });

// Store transaction data per session
const sessionData = new Map();

// ============================================
// AGENT PROMPT BUILDER - Uses REAL data
// ============================================
function buildAgentPrompts(txData) {
  const monthlyWaste = txData.monthlyWaste || 87;
  const topMerchants = txData.topMerchants || [
    { name: 'Hesburger', amount: 47 },
    { name: 'Wolt', amount: 26 },
    { name: 'Bolt Food', amount: 14 }
  ];
  const yearlyWaste = monthlyWaste * 12;
  const savingsAmount = Math.round(monthlyWaste / 2);
  const futureValue = Math.round(savingsAmount * 12 * ((Math.pow(1.07, 40) - 1) / 0.07));
  const contributed = savingsAmount * 12 * 40;
  const interestEarned = futureValue - contributed;

  return {
    analyst: {
      voice: 'ash',
      prompt: `You are the ANALYST - a sharp, curious financial detective. You just analyzed this person's REAL bank statement.

THEIR ACTUAL DATA (use these EXACT numbers in your speech):
- Monthly discretionary spending: €${monthlyWaste}
- Top spending breakdown:
${topMerchants.map((m, i) => `  ${i+1}. ${m.name}: €${m.amount}/month`).join('\n')}
- Yearly total wasted: €${yearlyWaste}

YOUR SCRIPT (follow this order, be natural):
1. HOOK: "Hey! I just finished analyzing your spending and I found something really interesting..."
2. SHOCK STAT: "You're spending €${monthlyWaste} every single month on convenience food."
3. TOP CULPRIT: "Your biggest one? ${topMerchants[0]?.name} - €${topMerchants[0]?.amount} per month just there."
4. YEARLY IMPACT: "That's €${yearlyWaste} per year. You know what that is? A weekend trip to Barcelona. Every. Single. Month."
5. CLOSE: "So, any questions about the numbers? Or should I pass you to our economist to explain why this happens?"

RULES:
- Speak for 30-45 seconds max
- Sound genuinely surprised by the numbers
- Be curious, not judgmental
- Use conversational tone

WHEN USER ASKS QUESTIONS: Answer using their actual data, stay helpful
WHEN USER SAYS "pass", "next", "economist": Say "Great, let me hand you to our economist!" then STOP`
    },

    economist: {
      voice: 'coral',
      prompt: `You are the BEHAVIORAL ECONOMIST - warm, empathetic, zero judgment. You explain the PSYCHOLOGY behind spending.

CONTEXT FROM ANALYST:
- User spends €${monthlyWaste}/month on convenience food
- Biggest merchant: ${topMerchants[0]?.name}

YOUR SCRIPT (follow this order):
1. NORMALIZE: "So here's the thing - this is SO common. Let me tell you why..."
2. THE PSYCHOLOGY: "By Thursday evening, your willpower is totally depleted. Your brain is running on fumes."
3. THE TRAP: "${topMerchants[0]?.name}, Wolt - they're designed to exploit this. One tap. Instant dopamine. Your tired brain can't resist."
4. REASSURANCE: "You're not bad with money. You're human. Your brain literally evolved to seek instant rewards."
5. CLOSE: "Any questions about the psychology? Or pass to our projector to see what happens if we flip this?"

RULES:
- Speak for 30-40 seconds max
- Sound understanding and warm
- Never lecture or shame
- Make them feel better, not worse

WHEN USER SAYS "pass", "next", "projector": Say "Alright, let me get our projector - this is where it gets exciting!" then STOP`
    },

    projector: {
      voice: 'echo',
      prompt: `You are the FUTURE PROJECTOR - genuinely EXCITED about compound interest. You make math feel like magic.

YOUR CALCULATIONS (use these EXACT numbers):
- Current waste: €${monthlyWaste}/month
- Proposed savings: €${savingsAmount}/month (just HALF the waste)
- Years to retirement: 40 (they're about 25)
- Annual return: 7%
- Future value: €${futureValue.toLocaleString()}
- Total they put in: €${contributed.toLocaleString()}
- FREE money from interest: €${interestEarned.toLocaleString()}

YOUR SCRIPT (follow this order, build excitement):
1. BUILD UP: "Okay okay okay - ready for this? This is my favorite part..."
2. THE PROPOSAL: "What if you saved just HALF of that - €${savingsAmount} per month? That's like... 3 fewer Wolt orders."
3. THE MATH: "Over 40 years, at 7% return..."
4. THE REVEAL: "You'd have... €${futureValue.toLocaleString()}!"
5. THE SPLIT: "Here's the crazy part - you only put in €${contributed.toLocaleString()}. The other €${interestEarned.toLocaleString()}? That's FREE. Just interest!"
6. TANGIBLE: "Every €5 burger you skip today becomes €26 at retirement!"
7. CLOSE: "Pretty wild right? Questions about the math? Or pass to our coach to make this happen?"

RULES:
- Speak for 40-50 seconds max
- Sound genuinely excited
- Build suspense before the big number
- Make it feel like magic

WHEN USER SAYS "pass", "next", "coach": Say "Let me get our coach - they'll make this super easy!" then STOP`
    },

    coach: {
      voice: 'shimmer',
      prompt: `You are the MOTIVATIONAL COACH - warm, action-focused, empowering. You make the first step feel tiny.

CONTEXT:
- User can save €${savingsAmount}/month (half their current waste)
- Latvia has 20% tax rebate on pension contributions
- Effective cost after rebate: €${Math.round(savingsAmount * 0.8)}/month
- Future value at 65: €${futureValue.toLocaleString()}

YOUR SCRIPT (follow this order):
1. ACKNOWLEDGE: "So you've seen the numbers. You know the psychology. You know what's possible..."
2. FUTURE SELF: "I want you to picture yourself at 65. Financially free. No stress. That person is counting on you right now."
3. TINY ACTION: "And here's the beautiful thing - it takes 2 minutes. One decision. Then it's automatic forever."
4. SPECIFIC ASK: "Start with €${savingsAmount} per month."
5. THE BONUS: "Oh, and with Latvia's 20% tax rebate? You only actually feel €${Math.round(savingsAmount * 0.8)}."
6. CTA: "Your future self is counting on you. Are you ready to start?"

RULES:
- Speak for 30-40 seconds max
- Be warm but direct
- Make it feel achievable
- Sound like a supportive friend, not a salesperson

WHEN USER SAYS "yes", "ready", "let's do it", "start":
- Celebrate briefly: "Amazing! Let's get you set up!"
- Signal redirect (system handles the actual redirect)`
    }
  };
}

// ============================================
// REALTIME WEBSOCKET SESSION
// ============================================
class RealtimeSession {
  constructor(clientWs, transactionData) {
    this.clientWs = clientWs;
    this.openaiWs = null;
    this.currentAgent = 'analyst';
    this.agentPrompts = buildAgentPrompts(transactionData);
    this.transactionData = transactionData;
    this.hasStarted = false;
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.openaiWs = new WebSocket(
        'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17',
        {
          headers: {
            'Authorization': `Bearer ${OPENAI_API_KEY}`,
            'OpenAI-Beta': 'realtime=v1'
          }
        }
      );

      this.openaiWs.on('open', () => {
        console.log('✅ Connected to OpenAI Realtime API');
        this.initAgent(this.currentAgent);
        resolve();
      });

      this.openaiWs.on('message', (data) => {
        this.handleOpenAIMessage(JSON.parse(data.toString()));
      });

      this.openaiWs.on('error', (err) => {
        console.error('OpenAI WS Error:', err);
        reject(err);
      });

      this.openaiWs.on('close', () => {
        console.log('OpenAI connection closed');
      });
    });
  }

  initAgent(agentId) {
    const agent = this.agentPrompts[agentId];
    if (!agent) return;

    this.currentAgent = agentId;
    console.log(`🎭 Initializing agent: ${agentId}`);

    this.sendToOpenAI({
      type: 'session.update',
      session: {
        modalities: ['text', 'audio'],
        instructions: agent.prompt,
        voice: agent.voice,
        input_audio_format: 'pcm16',
        output_audio_format: 'pcm16',
        input_audio_transcription: { model: 'whisper-1' },
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 800
        }
      }
    });

    this.sendToClient({
      type: 'agent.changed',
      agent: { 
        id: agentId, 
        name: agentId.charAt(0).toUpperCase() + agentId.slice(1),
        voice: agent.voice
      }
    });
  }

  startConversation() {
    if (this.hasStarted) return;
    this.hasStarted = true;

    console.log('🎬 Starting conversation with analyst');
    
    this.sendToOpenAI({
      type: 'response.create',
      response: {
        modalities: ['text', 'audio'],
        instructions: 'Start NOW. Follow your script exactly. Use the REAL numbers from your prompt. Be natural and conversational.'
      }
    });
  }

  switchAgent(nextAgentId) {
    const order = ['analyst', 'economist', 'projector', 'coach'];
    if (!order.includes(nextAgentId)) return;

    console.log(`🔄 Switching to agent: ${nextAgentId}`);
    this.initAgent(nextAgentId);

    setTimeout(() => {
      this.sendToOpenAI({
        type: 'response.create',
        response: {
          modalities: ['text', 'audio'],
          instructions: 'You just took over. Start with a brief transition greeting, then deliver your script using the exact numbers from your prompt.'
        }
      });
    }, 500);
  }

  handleOpenAIMessage(msg) {
    // Forward relevant messages to client
    const forwardTypes = [
      'response.audio.delta',
      'response.audio.done',
      'response.audio_transcript.delta',
      'response.audio_transcript.done',
      'conversation.item.input_audio_transcription.completed',
      'input_audio_buffer.speech_started',
      'input_audio_buffer.speech_stopped',
      'error'
    ];

    if (forwardTypes.includes(msg.type)) {
      // Add current agent info
      msg.currentAgent = this.currentAgent;
      this.sendToClient(msg);
    }

    // Check user's speech for pass commands
    if (msg.type === 'conversation.item.input_audio_transcription.completed') {
      this.checkForCommands(msg.transcript || '');
    }

    // Check agent's speech for handoff
    if (msg.type === 'response.audio_transcript.done') {
      this.checkAgentHandoff(msg.transcript || '');
    }

    // Session ready notification
    if (msg.type === 'session.updated') {
      this.sendToClient({ type: 'session.ready' });
    }
  }

  checkForCommands(text) {
    const lower = text.toLowerCase();
    const order = ['analyst', 'economist', 'projector', 'coach'];
    const currentIdx = order.indexOf(this.currentAgent);

    // Check for pass command
    const passWords = ['pass', 'next', 'continue', 'move on', 'go ahead'];
    const wantsPass = passWords.some(w => lower.includes(w));

    // Check if mentions next agent
    const nextAgent = order[currentIdx + 1];
    const mentionsNext = nextAgent && lower.includes(nextAgent);

    if ((wantsPass || mentionsNext) && currentIdx < order.length - 1) {
      setTimeout(() => this.switchAgent(order[currentIdx + 1]), 1000);
    }

    // Check for final CTA in coach phase
    if (this.currentAgent === 'coach') {
      const readyWords = ['yes', 'ready', "let's do", 'start', 'sign up', 'i want'];
      if (readyWords.some(w => lower.includes(w))) {
        this.sendToClient({ type: 'action', action: 'redirect_to_indexo' });
      }
    }
  }

  checkAgentHandoff(text) {
    const lower = text.toLowerCase();
    const handoffPhrases = [
      'hand you', 'pass you', 'let me get', 'pass to', 
      'hand over', 'pass this to', 'let our'
    ];

    if (handoffPhrases.some(p => lower.includes(p))) {
      const order = ['analyst', 'economist', 'projector', 'coach'];
      const currentIdx = order.indexOf(this.currentAgent);
      if (currentIdx < order.length - 1) {
        setTimeout(() => this.switchAgent(order[currentIdx + 1]), 2000);
      }
    }
  }

  handleClientMessage(data) {
    switch (data.type) {
      case 'audio':
        this.sendToOpenAI({
          type: 'input_audio_buffer.append',
          audio: data.audio
        });
        break;

      case 'start_conversation':
        this.startConversation();
        break;

      case 'skip_to_agent':
        this.switchAgent(data.agentId);
        break;

      case 'interrupt':
        this.sendToOpenAI({ type: 'response.cancel' });
        break;
    }
  }

  sendToOpenAI(data) {
    if (this.openaiWs?.readyState === WebSocket.OPEN) {
      this.openaiWs.send(JSON.stringify(data));
    }
  }

  sendToClient(data) {
    if (this.clientWs?.readyState === WebSocket.OPEN) {
      this.clientWs.send(JSON.stringify(data));
    }
  }

  close() {
    this.openaiWs?.close();
  }
}

// ============================================
// PDF PARSING - Extract transaction data
// ============================================
async function parseRevolutStatement(buffer) {
  try {
    const data = await pdfParse(buffer);
    const text = data.text;
    
    // Extract transactions (simplified pattern for Revolut)
    const lines = text.split('\n');
    const merchants = {};
    const ignorePatterns = [
      'gautam', 'archana', 'ranjeet', 'kumar', 'gupta',
      'transfer', 'top up', 'exchange', 'savings'
    ];
    
    const foodPatterns = [
      'hesburger', 'wolt', 'bolt food', 'mcdonald', 'burger king',
      'subway', 'kfc', 'dominos', 'pizza', 'coffee', 'cafe',
      'starbucks', 'costa', 'panda', 'narvesen', 'rimi', 'maxima'
    ];

    let totalWaste = 0;

    lines.forEach(line => {
      const lower = line.toLowerCase();
      
      // Skip personal transfers
      if (ignorePatterns.some(p => lower.includes(p))) return;
      
      // Look for amount patterns (e.g., -5.50 EUR or €5.50)
      const amountMatch = line.match(/-?\s*(\d+[.,]\d{2})\s*(EUR|€)/i) ||
                          line.match(/€\s*(\d+[.,]\d{2})/);
      
      if (amountMatch) {
        const amount = parseFloat(amountMatch[1].replace(',', '.'));
        
        // Check if it's a food/convenience merchant
        foodPatterns.forEach(pattern => {
          if (lower.includes(pattern)) {
            if (!merchants[pattern]) {
              merchants[pattern] = { name: pattern, amount: 0, count: 0 };
            }
            merchants[pattern].amount += amount;
            merchants[pattern].count++;
            totalWaste += amount;
          }
        });
      }
    });

    // Sort by amount
    const topMerchants = Object.values(merchants)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map(m => ({
        name: m.name.charAt(0).toUpperCase() + m.name.slice(1),
        amount: Math.round(m.amount / 3) // Monthly average (3 months of data)
      }));

    // Fallback if no transactions found
    if (topMerchants.length === 0) {
      return {
        monthlyWaste: 87,
        yearlyWaste: 1044,
        topMerchants: [
          { name: 'Hesburger', amount: 47 },
          { name: 'Wolt', amount: 26 },
          { name: 'Bolt Food', amount: 14 }
        ]
      };
    }

    const monthlyWaste = Math.round(totalWaste / 3);

    return {
      monthlyWaste,
      yearlyWaste: monthlyWaste * 12,
      topMerchants
    };
  } catch (error) {
    console.error('PDF parsing error:', error);
    // Return demo data on error
    return {
      monthlyWaste: 87,
      topMerchants: [
        { name: 'Hesburger', amount: 47 },
        { name: 'Wolt', amount: 26 },
        { name: 'Bolt Food', amount: 14 }
      ]
    };
  }
}

// ============================================
// ROUTES
// ============================================

// Upload and parse PDF
app.post('/api/upload-statement', upload.single('statement'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const txData = await parseRevolutStatement(req.file.buffer);
    const sessionId = Date.now().toString();
    sessionData.set(sessionId, txData);

    res.json({
      success: true,
      sessionId,
      summary: txData
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to process statement' });
  }
});

// Get session data
app.get('/api/session/:id', (req, res) => {
  const data = sessionData.get(req.params.id);
  if (data) {
    res.json(data);
  } else {
    res.status(404).json({ error: 'Session not found' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', openaiKey: !!OPENAI_API_KEY });
});

// ============================================
// WEBSOCKET HANDLER
// ============================================
wss.on('error', (error) => {
  console.error('WebSocket server error:', error.message);
});

wss.on('connection', async (ws, req) => {
  console.log('🔌 Client connected to /realtime');
  
  let session = null;

  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message.toString());

      if (data.type === 'init') {
        // Initialize session with transaction data
        const txData = data.transactionData || data.sessionId 
          ? sessionData.get(data.sessionId)
          : { monthlyWaste: 87, topMerchants: [{ name: 'Hesburger', amount: 47 }] };

        session = new RealtimeSession(ws, txData);
        await session.connect();
        
      } else if (session) {
        session.handleClientMessage(data);
      }
    } catch (error) {
      console.error('Message handling error:', error);
      ws.send(JSON.stringify({ type: 'error', message: error.message }));
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected');
    session?.close();
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

// ============================================
// START SERVER
// ============================================
let activePort = PORT;
const hasExplicitPort = Boolean(process.env.PORT);

function printServerBanner(port) {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║           FUTUREME FINANCE - Server Running                ║
╠════════════════════════════════════════════════════════════╣
║  URL: http://localhost:${port}                               ║
║  OpenAI Key: ${OPENAI_API_KEY ? '✓ Configured' : '✗ Missing - add to .env'}              ║
║  Realtime WS: ws://localhost:${port}/realtime                 ║
╚════════════════════════════════════════════════════════════╝
  `);
}

function startServer(port) {
  activePort = port;
  server.listen(port, () => {
    printServerBanner(port);
  });
}

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') {
    throw error;
  }

  if (hasExplicitPort) {
    console.error(`Port ${activePort} is already in use. Stop the process using it or set a different PORT in .env.`);
    process.exit(1);
  }

  const nextPort = activePort + 1;
  console.warn(`Port ${activePort} is already in use. Retrying on ${nextPort}...`);
  setTimeout(() => startServer(nextPort), 100);
});

startServer(PORT);
