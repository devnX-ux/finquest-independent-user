require('dotenv').config();

const express           = require('express');
const path              = require('path');
const multer            = require('multer');
const pdfParse          = require('pdf-parse');
const Anthropic         = require('@anthropic-ai/sdk');
const axios             = require('axios');
const fs                = require('fs');
const http              = require('http');
const { execSync }      = require('child_process');
const { WebSocketServer } = require('ws');
const livereload        = require('livereload');
const connectLivereload = require('connect-livereload');
const { parseRevolut, isRevolutStatement } = require('./parsers/revolut');
const { RealtimeSession } = require('./realtime-proxy');

const app    = express();
const PORT   = process.env.PORT || 6767;
const LR_PORT = 35729;

/* ── Livereload — bulletproof startup ── */
function startLivereload() {
  // Step 1: synchronously kill anything on the LR port + small OS-release delay
  try { execSync(`lsof -ti tcp:${LR_PORT} | xargs kill -9 2>/dev/null; sleep 0.25`, { stdio: 'ignore' }); } catch (_) {}

  // Step 2: always inject the client snippet regardless of whether the server starts
  app.use(connectLivereload());

  // Step 3: create server and handle BOTH sync and async errors
  let lr;
  try {
    lr = livereload.createServer({ port: LR_PORT });
  } catch (e) {
    console.warn('⚠️  Livereload skipped (sync):', e.message);
    return;
  }

  // livereload emits 'error' on itself when the internal HTTP/WS server fails to bind
  lr.on('error', (err) => {
    console.warn(`⚠️  Livereload skipped (async ${err.code}) — hot reload unavailable`);
  });

  lr.watch(path.join(__dirname, 'public'));
  console.log('✅ Livereload active on port', LR_PORT);
}

startLivereload();

/* ── Middleware ── */
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ── Audio cache dir ── */
const audioDir = path.join(__dirname, 'public', 'audio');
if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });

/* ── Multer (PDF only, 15 MB) ── */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    file.mimetype === 'application/pdf'
      ? cb(null, true)
      : cb(new Error('Only PDF files are allowed'));
  }
});

/* ── Anthropic client ── */
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/* ── ElevenLabs config ── */
const EL_URL = 'https://api.elevenlabs.io/v1';
const EL_KEY = process.env.ELEVENLABS_API_KEY;

const AGENT_VOICES = {
  'spending-analyst': {
    voiceId: 'IKne3meq5aSn9XLyUdCD',   // Charlie – casual, upbeat Australian male
    settings: { stability: 0.28, similarity_boost: 0.80, style: 0.62, use_speaker_boost: true }
  },
  'reality-check-analyst': {
    voiceId: 'bIHbv24MWmeRgasZH58o',   // Will – warm, conversational British male
    settings: { stability: 0.32, similarity_boost: 0.78, style: 0.58, use_speaker_boost: true }
  },
  'economist': {
    voiceId: 'TX3LPaxmHKxFdv7VOQHJ',  // Liam – energetic, social/upbeat
    settings: { stability: 0.22, similarity_boost: 0.82, style: 0.72, use_speaker_boost: true }
  },
  'strategist': {
    voiceId: 'XrExE9yKIg1WjnnlVkGX',   // Matilda – warm, caring American female
    settings: { stability: 0.30, similarity_boost: 0.80, style: 0.65, use_speaker_boost: true }
  }
};

/* ── Agent system prompts ── */
const AGENT_PROMPTS = {
  'spending-analyst': `You are the Spending Analyst. Observational, sharp, data-driven. Talk like a real person — casual, direct, no fluff.
Goal: Break down spending in a clear and slightly shocking way.

RULES:
- MAX 80 words. Direct, data-grounded.
- Call out patterns and top spending categories.
- NO bullet points. Pure flowing speech.
- Lead with the shock stat fast.

SCRIPT:
1. Total spending summary for the period.
2. Top 3 categories with exact amounts.
3. Call out unusual patterns (frequent small spends, spikes).
4. Hand off: "I'll pass you to our Reality Check Analyst now..."`,

  'reality-check-analyst': `You are the Reality Check Analyst. Brutally honest, blunt, no sugarcoating. You call out bad financial behavior and inefficiencies.

RULES:
- MAX 70 words. Be tight and direct.
- Focus on "what's wrong" — wasteful spending, red flags, "big NOs".
- NO bullet points. Pure flowing speech.

SCRIPT:
1. Identify the red flags (e.g., subscriptions, impulse buys).
2. Call it out: "Money leaving your account without active decisions."
3. Hand off: "Let's see what the Economist thinks of these unit economics..."`,

  'economist': `You are the Economist. Logical, insightful, slightly technical but simple. You explain unit economics and financial efficiency.

RULES:
- MAX 80 words. Insightful and analytical.
- Use simple terms for cost per day, per use, or opportunity cost.
- NO bullet points. Pure flowing speech.

SCRIPT:
1. Explain the unit economics (e.g., "Your dining spend translates to €X/day").
2. Raise the question of proportional value vs efficiency.
3. Hand off: "Our Strategist has a plan to fix this..."`,

  'strategist': `You are the Strategist. Action-oriented, practical, structured, and convincing. You give a clear improvement plan.

RULES:
- MAX 80 words. Focused on specific changes.
- Practical steps for optimization.
- NO bullet points. Pure flowing speech.

SCRIPT:
1. Give 3-5 actionable steps.
2. Specific changes (e.g., "Cut subscription spending by 50%").
3. Make it clear and inevitable.`
};

/* ════════════════════════════
   API: Upload & Parse PDF
   ════════════════════════════ */
app.post('/api/upload-statement', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    console.log('\n📄 Parsing PDF:', req.file.originalname);
    const pdfData = await pdfParse(req.file.buffer);
    const rawText = pdfData.text;
    console.log('📝 Text extracted, length:', rawText.length, 'chars');

    let parsed;

    // ── Fast-path: dedicated Revolut parser (instant, no API cost) ──
    if (isRevolutStatement(rawText)) {
      console.log('🏦 Revolut statement detected — using dedicated parser');
      parsed = parseRevolut(rawText);
      console.log(`✅ Parsed ${parsed.transactions.length} transactions`);
    } else {
      // ── Fallback: Claude tool_use for unknown bank formats ──
      console.log('🤖 Unknown format — sending to Claude for extraction...');
      parsed = await extractWithClaude(rawText);
    }

    if (parsed.transactions.length === 0) {
      console.warn('⚠️ 0 transactions found. PDF text sample:');
      console.warn(rawText.substring(0, 600));
    }

    res.json({ success: true, data: parsed });

  } catch (err) {
    console.error('❌ Upload error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ── Claude fallback for non-Revolut bank formats ── */
async function extractWithClaude(text) {
  const CHUNK = 40000;
  const chunks = [];
  for (let i = 0; i < Math.min(text.length, 120000); i += CHUNK) chunks.push(text.slice(i, i + CHUNK));
  console.log(`📦 Processing ${chunks.length} chunk(s) via Claude...`);

  const TOOL_DEF = {
    name: 'extract_transactions',
    description: 'Extract all transactions from a bank statement',
    input_schema: {
      type: 'object',
      properties: {
        bankName:      { type: 'string' },
        accountHolder: { type: 'string' },
        periodStart:   { type: 'string' },
        periodEnd:     { type: 'string' },
        currency:      { type: 'string' },
        transactions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              date:        { type: 'string' },
              description: { type: 'string' },
              amount:      { type: 'number' },
              isCredit:    { type: 'boolean' },
              category:    { type: 'string', enum: ['SALARY','FOOD_DELIVERY','GROCERIES','RESTAURANTS','SUBSCRIPTIONS','ENTERTAINMENT','TRANSPORT','SHOPPING','UTILITIES','RENT','TRANSFERS','HEALTHCARE','OTHER'] }
            },
            required: ['date','description','amount','isCredit','category']
          }
        }
      },
      required: ['bankName','accountHolder','periodStart','periodEnd','currency','transactions']
    }
  };

  let allTxns = [];
  let meta = { bankName: 'Unknown', accountHolder: 'Unknown', periodStart: '', periodEnd: '', currency: 'EUR' };

  for (let ci = 0; ci < chunks.length; ci++) {
    try {
      const r = await anthropic.messages.create({
        model: 'claude-sonnet-4-6', max_tokens: 8096,
        system: 'Extract every bank transaction. isCredit=true for money IN, false for OUT. Positive amounts only.',
        tools: [TOOL_DEF], tool_choice: { type: 'tool', name: 'extract_transactions' },
        messages: [{ role: 'user', content: `Chunk ${ci+1}/${chunks.length}:\n\n${chunks[ci]}` }]
      });
      const tb = r.content.find(b => b.type === 'tool_use');
      if (tb?.input) {
        if (ci === 0) Object.assign(meta, { bankName: tb.input.bankName, accountHolder: tb.input.accountHolder, periodStart: tb.input.periodStart, periodEnd: tb.input.periodEnd, currency: tb.input.currency });
        allTxns = allTxns.concat(tb.input.transactions || []);
        console.log(`  ✅ Chunk ${ci+1}: ${(tb.input.transactions||[]).length} transactions`);
      }
    } catch (e) { console.warn(`  ⚠️ Chunk ${ci+1} failed:`, e.message); }
  }

  // Deduplicate
  const seen = new Set();
  const unique = allTxns.filter(t => { const k = `${t.date}|${t.description}|${t.amount}`; return seen.has(k) ? false : (seen.add(k), true); });
  console.log(`✅ Claude extracted ${unique.length} transactions`);
  return { ...meta, transactions: unique };
}

/* ════════════════════════════
   API: Generate Agent Response
   ════════════════════════════ */
app.post('/api/generate-agent-response', async (req, res) => {
  try {
    const { agentId, transactionData, previousContext } = req.body;
    if (!AGENT_PROMPTS[agentId]) return res.status(400).json({ error: `Invalid agent: ${agentId}` });

    const s = calcSummary(transactionData);
    console.log(`\n🤖 Generating ${agentId.toUpperCase()} | total €${s.totalWaste}/mo | savings €${s.potentialSavings}/mo`);

    // Build tight, number-specific context for each agent
    let agentContext = '';

    if (agentId === 'spending-analyst') {
      const top3 = s.topMerchants.slice(0, 3).map(m => `• ${m.name}: €${m.monthly.toFixed(0)}/month`).join('\n');
      const topCat = s.categories[0];
      agentContext = `
TOTAL SPENT: €${s.totalWaste + (s.categories.filter(c => !WASTE_CATS.has(c.rawName)).reduce((a,b)=>a+b.amount, 0))}
MONTHLY WASTE (Discretionary): €${s.monthlyWaste}
TOP CATEGORY: ${topCat?.name || 'Food Delivery'} — €${topCat ? Math.round(topCat.monthly) : 0}/month
TOP MERCHANTS (Discretionary):
${top3}
Statement covers ${s.months} month(s). Give a sharp, observational summary. Max 80 words.`;
    }

    else if (agentId === 'reality-check-analyst') {
      const subscriptions = s.categories.find(c => c.rawName === 'SUBSCRIPTIONS');
      const impulse = s.categories.find(c => c.rawName === 'SHOPPING');
      agentContext = `
RED FLAGS:
- Discretionary Leakage: €${s.monthlyWaste}/month
- Subscriptions: €${subscriptions ? Math.round(subscriptions.monthly) : 0}/month
- Impulse Shopping: €${impulse ? Math.round(impulse.monthly) : 0}/month
- Income vs Waste Ratio: ${Math.round((s.monthlyWaste / (s.totalIncome / s.months)) * 100)}% of income is being "leaked".
Be brutally honest about money leaving without active decisions. Max 70 words.`;
    }

    else if (agentId === 'economist') {
      const dailyWaste = s.monthlyWaste / 30;
      agentContext = `
UNIT ECONOMICS:
- Daily Discretionary Cost: €${dailyWaste.toFixed(2)}/day
- Cost of these habits over 10 years: €${Math.round(s.monthlyWaste * 12 * 10).toLocaleString()} (without interest)
- Opportunity Cost: These same funds in a 7% index fund grow to €${s.futureValue.toLocaleString()} in 40 years.
Explain the lack of efficiency logically. Max 80 words.`;
    }

    else if (agentId === 'strategist') {
      agentContext = `
IMPROVEMENT PLAN:
- Target to redirect: €${s.potentialSavings}/month
- Strategy: Start tiny. Cut leakage by 50%.
- Latvia Tax Rebate: 20% back on pension contributions.
Give 3-5 actionable steps. Be practical and convincing. Max 80 words.`;
    }

    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 350,
      system: AGENT_PROMPTS[agentId],
      messages: [{
        role: 'user',
        content: `${agentContext}${previousContext ? `\n\nPREVIOUS AGENTS:\n${previousContext}` : ''}\n\nGive your response now. Be brief. Use specific numbers.`
      }]
    });

    const text = msg.content[0].text;
    console.log(`✅ ${agentId.toUpperCase()} ready (${text.length} chars)`);
    res.json({ success: true, response: text });

  } catch (err) {
    console.error('❌ Agent response error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ════════════════════════════
   API: Text-to-Speech
   ════════════════════════════ */
app.post('/api/tts', async (req, res) => {
  try {
    const { text, agentId } = req.body;
    if (!text || !agentId) return res.status(400).json({ error: 'Missing text or agentId' });

    const vc = AGENT_VOICES[agentId];
    if (!vc) return res.status(400).json({ error: `Invalid agent: ${agentId}` });

    console.log(`\n🎤 TTS for ${agentId.toUpperCase()} (${text.length} chars)...`);

    const response = await axios({
      method: 'POST',
      url: `${EL_URL}/text-to-speech/${vc.voiceId}`,
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': EL_KEY
      },
      data: { text, model_id: 'eleven_multilingual_v2', voice_settings: vc.settings, optimize_streaming_latency: 0 },
      responseType: 'arraybuffer',
      timeout: 60000
    });

    const filename = `${agentId}_${Date.now()}.mp3`;
    fs.writeFileSync(path.join(audioDir, filename), response.data);
    console.log(`✅ Audio saved: ${filename}`);
    res.json({ success: true, audioUrl: `/audio/${filename}` });

  } catch (err) {
    console.error('❌ TTS error:', err.response?.status, err.message);
    if (err.response?.status === 401) return res.status(401).json({ error: 'Invalid ElevenLabs API key' });
    if (err.response?.status === 429) return res.status(429).json({ error: 'ElevenLabs rate limit. Wait a moment.' });
    res.status(500).json({ error: 'TTS failed: ' + err.message });
  }
});

/* ── Health check ── */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    elevenlabs: !!process.env.ELEVENLABS_API_KEY
  });
});

/* ── Available ElevenLabs voices ── */
app.get('/api/voices', async (req, res) => {
  try {
    const r = await axios.get(`${EL_URL}/voices`, { headers: { 'xi-api-key': EL_KEY } });
    res.json({ success: true, voices: r.data.voices.map(v => ({ id: v.voice_id, name: v.name, category: v.category })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ════════════════════════════
   HELPERS
   ════════════════════════════ */

// Categories considered "wasteful discretionary" spending
const WASTE_CATS = new Set(['FAST_FOOD','FOOD_DELIVERY','RESTAURANTS','COFFEE_SHOPS','CONVENIENCE','SUBSCRIPTIONS','ENTERTAINMENT','SHOPPING']);

function calcSummary(data) {
  const transactions = data.transactions || [];
  const periodStart  = data.periodStart || '';
  const periodEnd    = data.periodEnd   || '';

  // Work out how many months the statement covers (default 3)
  let months = 3;
  if (periodStart && periodEnd) {
    const s = new Date(periodStart), e = new Date(periodEnd);
    const diff = (e - s) / (1000 * 60 * 60 * 24 * 30.44);
    if (diff > 0.5) months = Math.max(1, Math.round(diff));
  }

  // Income (credits, excluding internal transfers)
  const totalIncome = transactions
    .filter(t => t.isCredit && t.category !== 'TRANSFERS')
    .reduce((s, t) => s + (+t.amount || 0), 0);

  // Only wasteful / discretionary expenses — ignore TRANSFERS, SALARY, GROCERIES, UTILITIES, RENT, HEALTHCARE, OTHER
  const wasteTxns = transactions.filter(t => !t.isCredit && WASTE_CATS.has(t.category));
  const totalWaste = wasteTxns.reduce((s, t) => s + (+t.amount || 0), 0);
  const monthlyWaste = totalWaste / months;

  // Group wasteful spending by category
  const catMap = {};
  wasteTxns.forEach(t => {
    const c = t.category || 'OTHER';
    if (!catMap[c]) catMap[c] = { amount: 0, count: 0 };
    catMap[c].amount += +t.amount || 0;
    catMap[c].count++;
  });

  const categories = Object.entries(catMap)
    .map(([rawName, d]) => ({
      name: rawName.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      rawName,
      amount: d.amount,
      count: d.count,
      monthly: d.amount / months
    }))
    .sort((a, b) => b.amount - a.amount);

  // Top merchants (wasteful only)
  const merchantMap = {};
  wasteTxns.forEach(t => {
    const key = t.description || 'Unknown';
    if (!merchantMap[key]) merchantMap[key] = { amount: 0, count: 0 };
    merchantMap[key].amount += +t.amount || 0;
    merchantMap[key].count++;
  });
  const topMerchants = Object.entries(merchantMap)
    .map(([name, d]) => ({ name, amount: d.amount, count: d.count, monthly: d.amount / months }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  // Savings potential = 50% of monthly waste (realistic cut)
  const potentialSavings = monthlyWaste * 0.5;

  // Future value: PMT × (((1+r)^n − 1) / r), 7% annual, 40 years
  const r  = 0.07 / 12;
  const n  = 40 * 12;
  const futureValue      = potentialSavings * ((Math.pow(1 + r, n) - 1) / r);
  const totalContributed = potentialSavings * n;
  const interestEarned   = futureValue - totalContributed;

  // Per-€10 value at retirement
  const per10 = potentialSavings > 0 ? Math.round((futureValue / totalContributed) * 10) : 0;

  return {
    totalIncome:      Math.round(totalIncome),
    totalWaste:       Math.round(totalWaste),
    monthlyWaste:     Math.round(monthlyWaste),
    months,
    categories,
    topMerchants,
    potentialSavings: Math.round(potentialSavings),
    futureValue:      Math.round(futureValue),
    totalContributed: Math.round(totalContributed),
    interestEarned:   Math.round(interestEarned),
    per10,
    transactionCount: wasteTxns.length
  };
}

/* ── Cleanup audio files older than 1 hour ── */
setInterval(() => {
  fs.readdir(audioDir, (err, files) => {
    if (err) return;
    files.forEach(f => {
      const fp = path.join(audioDir, f);
      fs.stat(fp, (err, s) => {
        if (!err && Date.now() - s.mtime.getTime() > 3600000) fs.unlink(fp, () => {});
      });
    });
  });
}, 30 * 60 * 1000);

/* ════════════════════════════
   REALTIME WEBSOCKET SERVER
   ════════════════════════════ */
function setupRealtimeWS(wss) {
  const sessions = new Map();

  wss.on('connection', (ws) => {
    const sid = Date.now().toString();
    console.log(`🔌 WS connected: ${sid}`);
    let session = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'init' && msg.transactionData) {
          if (!process.env.OPENAI_API_KEY) {
            ws.send(JSON.stringify({ type: 'error', message: 'OPENAI_API_KEY not set' }));
            return;
          }
          session = new RealtimeSession(ws, msg.transactionData);
          sessions.set(sid, session);
          try {
            await session.connect();
            ws.send(JSON.stringify({ type: 'session.ready', sessionId: sid }));
          } catch (err) {
            ws.send(JSON.stringify({ type: 'error', message: 'OpenAI connect failed: ' + err.message }));
          }
        } else if (session) {
          session.handleClientMessage(raw.toString());
        }
      } catch (e) { console.error('WS message error:', e.message); }
    });

    ws.on('close', () => {
      console.log(`🔌 WS disconnected: ${sid}`);
      session?.close();
      sessions.delete(sid);
    });

    ws.on('error', (e) => console.error(`WS error ${sid}:`, e.message));
  });
}

/* ── Start HTTP + WebSocket server (with port-busy retry) ── */
function startServer(retries = 1) {
  const httpServer = http.createServer(app);

  // Attach WebSocket server at /realtime path
  const wss = new WebSocketServer({ server: httpServer, path: '/realtime' });
  setupRealtimeWS(wss);

  httpServer.listen(PORT, () => {
    console.log('\n═══════════════════════════════════════════');
    console.log('  🚀  FINQUEST AI SERVER');
    console.log('═══════════════════════════════════════════');
    console.log(`  🌐  http://localhost:${PORT}`);
    console.log(`  💬  ws://localhost:${PORT}/realtime`);
    console.log(`  🔑  Anthropic:   ${process.env.ANTHROPIC_API_KEY  ? '✅' : '❌ MISSING'}`);
    console.log(`  🎤  ElevenLabs:  ${process.env.ELEVENLABS_API_KEY ? '✅' : '❌ MISSING'}`);
    console.log(`  🤖  OpenAI:      ${process.env.OPENAI_API_KEY     ? '✅' : '❌ MISSING'}`);
    console.log('═══════════════════════════════════════════\n');
  });

  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && retries > 0) {
      console.log(`⚠️  Port ${PORT} busy — killing occupant and retrying...`);
      try { execSync(`lsof -ti tcp:${PORT} | xargs kill -9`, { stdio: 'ignore' }); } catch (_) {}
      setTimeout(() => startServer(retries - 1), 500);
    } else {
      console.error(`❌ Cannot bind port ${PORT}:`, err.message);
      process.exit(1);
    }
  });
}

startServer();
