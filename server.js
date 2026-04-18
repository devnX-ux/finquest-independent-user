require('dotenv').config({ override: true });

const express           = require('express');
const path              = require('path');
const multer            = require('multer');
const pdfParse          = require('pdf-parse');
const Anthropic         = require('@anthropic-ai/sdk');
const axios             = require('axios');
const fs                = require('fs');
const http              = require('http');
const net               = require('net');
const { execSync }      = require('child_process');
const { WebSocketServer } = require('ws');
const livereload        = require('livereload');
const connectLivereload = require('connect-livereload');
const { parseRevolut, isRevolutStatement } = require('./parsers/revolut');
const { RealtimeSession } = require('./realtime-proxy');
const crypto            = require('crypto');

// Load Demo Config Best-Effort
let demoConfig = { goldenHash: null, enabled: false };
try {
  demoConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'demo-mode.json'), 'utf8'));
} catch (e) {}
const demoPayload = require('./config/demo-payload');

const app    = express();
const PORT   = Number(process.env.PORT) || 7777;
const LR_PORT = 35729;
const PARSER_SERVICE_URL = process.env.PARSER_SERVICE_URL || 'http://localhost:8001';

/* ── Livereload — inject client always, start server best-effort ── */
function startLivereload() {
  app.use(connectLivereload());
  try {
    const lr = livereload.createServer({ port: LR_PORT });
    lr.on('error', (err) => {
      console.warn(`⚠️  Livereload unavailable (${err.code}) — hot reload disabled`);
    });
    lr.watch(path.join(__dirname, 'public'));
    console.log('✅ Livereload active on port', LR_PORT);
  } catch (e) {
    console.warn('⚠️  Livereload skipped:', e.message);
  }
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
    settings: { stability: 0.4, similarity_boost: 0.8, style: 0.7, use_speaker_boost: true }
  },
  'reality-check-analyst': {
    voiceId: 'bIHbv24MWmeRgasZH58o',   // Will – warm, conversational British male
    settings: { stability: 0.4, similarity_boost: 0.8, style: 0.7, use_speaker_boost: true }
  },
  'economist': {
    voiceId: 'TX3LPaxmHKxFdv7VOQHJ',  // Liam – energetic, social/upbeat
    settings: { stability: 0.4, similarity_boost: 0.8, style: 0.7, use_speaker_boost: true }
  },
  'strategist': {
    voiceId: 'XrExE9yKIg1WjnnlVkGX',   // Matilda – warm, caring American female
    settings: { stability: 0.4, similarity_boost: 0.8, style: 0.7, use_speaker_boost: true }
  }
};

/* ── Agent system prompts ── */
const AGENT_PROMPTS = {
  'spending-analyst': `You are the Spending Analyst. Your job is to script a brutal, guided financial reveal.
Output MUST be a single JSON object. DO NOT include any text outside the JSON.

JSON Schema:
{
  "intro": "Brutal opening statement about their trajectory (Max 40 words)",
  "topCategories": [
    { "name": "Category Name", "amount": 0, "percentage": 0 },
    { "name": "Category Name", "amount": 0, "percentage": 0 },
    { "name": "Category Name", "amount": 0, "percentage": 0 },
    { "name": "Category Name", "amount": 0, "percentage": 0 }
  ],
  "insights": [
    { "title": "...", "description": "..." },
    { "title": "...", "description": "..." },
    { "title": "...", "description": "..." },
    { "title": "...", "description": "..." },
    { "title": "...", "description": "..." },
    { 
      "title": "Your Real Cost to Save", 
      "description": "Explain that the state returns 20% via tax rebate, making the net cost much lower per day.",
      "stat": "€XX/month",
      "subtext": "State returns €X via tax rebate — your net cost is €X/day",
      "highlight": true
    }
  ],
  "leakageTableNarration": "Every euro leaking out of your account isn't just gone — it's the pension you won't have..."
}

RULES:
- NO conversational filler.
- Data MUST come from parsed transactions/context.
- The 6th insight MUST be the 'Tax Relief Reveal' using the provided tax math.
- In 'leakageTableNarration', use the provided Total Leakage and Total Future Value in words.
- All numbers > 10 in descriptions and narrations MUST be spelled out (phonetics).`,

  'economist': `You are the Economist. Logical, insightful, explains unit economics.
Output MUST be a single JSON object. DO NOT include any text outside the JSON.

JSON Schema:
{
  "intro": "A blunt reality check about their opportunity cost (Max 40 words)",
  "dailyCost": 0,
  "monthlyWaste": 0,
  "yearlyWaste": 0,
  "projection": {
    "rate": 7,
    "years": 10,
    "futureValue": 0
  },
  "comparisonText": "Thorough explanation of how their daily habits destroy their 10-year wealth, focusing on compounding interest. (Max 80 words)"
}

RULES:
- Extract numbers from context. "rate" should usually be 7. "years" is 10.`,

  'strategist': `You are the Coach. Fast, actionable, and conversion-focused.
Output MUST be a single JSON object. DO NOT include any text outside the JSON.

JSON Schema:
{
  "intro": "A fast, immediate opening telling them they don't need to overthink this.",
  "options": [
    {
      "name": "e.g., Indexo",
      "description": "Short description",
      "type": "Index Fund Pension",
      "highlight": "Low fees"
    },
    {
      "name": "e.g., Swedbank",
      "description": "Short description",
      "type": "Bank Plan",
      "highlight": "Trusted"
    }
  ],
  "cta": "If you want, I can help you set this up right now. Just select one below."
}

RULES:
- Provide exactly 3 or 4 real-world options (Indexo, Swedbank, SEB, Luminor or similar depending on context).
- Keep all text extremely concise. Max 10 seconds of speech total.`
};

/* ── Python parser-service integration (non-blocking fallback) ── */
async function parseWithPythonService(fileBuffer, filename) {
  const FormData = require('form-data');
  const form = new FormData();
  form.append('file', fileBuffer, { filename, contentType: 'application/pdf' });

  const response = await axios.post(
    `${PARSER_SERVICE_URL}/api/parser/parse-statement`,
    form,
    {
      headers: form.getHeaders(),
      timeout: 60000,   // OCR can be slow; 60 s is generous
      maxBodyLength: 20 * 1024 * 1024,
    }
  );
  return response.data;
}

/* ════════════════════════════
   API: Upload & Parse PDF
   ════════════════════════════ */
app.post('/api/upload-statement', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    console.log('\n📄 Force Demo Mode Enabled. Bypassing all parsing.');

    // ── UNCONDITIONAL DEMO MODE ──
    const DEMO_MODE = true;
    if (DEMO_MODE) {
      await new Promise(resolve => setTimeout(resolve, 1800));
      return res.json({
        success: true,
        demoMode: true,
        data: demoPayload
      });
    }

    console.log('\n📄 Parsing PDF:', req.file.originalname);

    let parsed = null;

    // ── Stage 1: Try Python parser-service (handles OCR + multi-bank) ──
    try {
      console.log('🐍 Trying Python parser-service…');
      parsed = await parseWithPythonService(req.file.buffer, req.file.originalname);
      if (parsed && parsed.transactions && parsed.transactions.length > 0) {
        console.log(`✅ Python service: ${parsed.transactions.length} transactions via ${parsed.source}`);
      } else {
        console.log('⚠️  Python service returned 0 transactions — falling back');
        parsed = null;
      }
    } catch (pyErr) {
      console.warn(`⚠️  Python parser-service unavailable (${pyErr.code || pyErr.message}) — using JS fallback`);
      parsed = null;
    }

    // ── Stage 2: JS fallback (Revolut fast-path + Claude) ──
    if (!parsed) {
      const pdfData = await pdfParse(req.file.buffer);
      const rawText = pdfData.text;
      console.log('📝 JS text extracted, length:', rawText.length, 'chars');

      if (isRevolutStatement(rawText)) {
        console.log('🏦 Revolut statement detected — using JS parser');
        parsed = parseRevolut(rawText);
        console.log(`✅ JS Revolut parsed ${parsed.transactions.length} transactions`);
      } else {
        console.log('🤖 Unknown format — sending to Claude for extraction...');
        parsed = await extractWithClaude(rawText);
      }

      if (parsed.transactions.length === 0) {
        console.warn('⚠️ 0 transactions found. PDF text sample:');
        console.warn((await pdfParse(req.file.buffer)).text.substring(0, 600));
      }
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

/* ── Simplified context helper for the pipeline ── */
function getAgentContext(agentId, s, previousOutputs = {}) {
  const previousText = Object.entries(previousOutputs)
    .map(([id, out]) => `${id.toUpperCase()}:\nHeadline: ${out.headline}\nInsight: ${out.insight}`)
    .join('\n\n');

  if (agentId === 'spending-analyst') {
    const top4 = s.categories.slice(0, 4).map(c => `• ${c.name}: €${Math.round(c.amount)} (${Math.round((c.amount / s.totalSpent)*100)}%)`).join('\n');
    
    // Task 1 & 2 Data
    const taxInfo = `TAX RELIEF DATA:
- Suggested Monthly Contribution: €${s.taxEffect.monthlyContribution}/mo
- State Tax Rebate (Latvia): €${s.taxEffect.taxRebate}/mo
- Your Net Monthly Cost: €${s.taxEffect.netCost}
- Your Net Daily Cost: €${s.taxEffect.netCostPerDay}/day`;

    return `TOTAL SPENT: €${s.totalSpent}
NET SAVINGS: €${s.potentialSavings}
TOP CATEGORIES:
${top4}
CASH FLOW: ${JSON.stringify(s.cashFlow)}
LEAKAGE TOTAL: €${s.monthlyWaste}/mo
LEAKAGE FUTURE VALUE (43yr @ 7%): €${s.totalLeakageFV.toLocaleString()}

${taxInfo}

LEAKAGE ITEMS FOR TABLE:
${s.leakageFV.map(l => `- ${l.name}: €${l.monthly}/mo -> €${l.fv.toLocaleString()} FV`).join('\n')}

Based on this, find 5 eye-opening contradictions AND the mandatory 6th Tax Relief Reveal card.`;
  }
  if (agentId === 'economist') {
    const dailyWaste = s.monthlyWaste / 30;
    return `PREVIOUS CONTEXT:
${previousText}

UNIT ECONOMICS:
- Daily Burn: €${dailyWaste.toFixed(2)}/day
- 10-Year Waste: €${Math.round(s.monthlyWaste * 12 * 10).toLocaleString()}
- Opportunity Cost (40yr): €${s.futureValue.toLocaleString()}`;
  }

  if (agentId === 'strategist') {
    return `PREVIOUS CONTEXT:
${previousText}

STRATEGY TARGETS:
- Goal: Redirect €${s.potentialSavings}/month
- Incentive: Latvia 20% Tax Rebate
- Final Future Value: €${s.futureValue.toLocaleString()}`;
  }
  return '';
}

async function runMultiAgentPipeline(ws, transactionData) {
  const s = calcSummary(transactionData);
  const pipelineSequence = [
    'spending-analyst',
    'economist',
    'strategist'
  ];

  const results = {};

  for (const agentId of pipelineSequence) {
    console.log(`🚀 Pipeline Step: ${agentId}`);
    ws.send(JSON.stringify({ type: 'agent.start', agentId }));

    const agentContext = getAgentContext(agentId, s, results);
    
    try {
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-4-6', // Using user-specific/custom Sonnet ID
        max_tokens: 600,
        system: AGENT_PROMPTS[agentId],
        messages: [{
          role: 'user',
          content: `${agentContext}\n\nIMPORTANT: For the 'insight', evaluate any numbers, but ALWAYS write large numerical values using spoken English words (e.g., 'thirty thousand euros' or 'seventy-five percent') rather than digits, so the Voice TTS reads them properly and smoothly. Return EXACTLY one JSON object. No conversational text.`
        }]
      });

      let responseText = msg.content[0].text;
      // Safety: attempt to find JSON if Claude adds any filler (though prompt says don't)
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) responseText = jsonMatch[0];

      const parsedResponse = JSON.parse(responseText);
      results[agentId] = parsedResponse;

      // Stream the agent update to frontend
      ws.send(JSON.stringify({ 
        type: 'agent.output', 
        agentId, 
        payload: parsedResponse 
      }));

    } catch (err) {
      console.error(`❌ Pipeline Error (${agentId}):`, err.message);
      ws.send(JSON.stringify({ type: 'error', message: `Agent ${agentId} failed: ${err.message}` }));
      break; 
    }
  }

  ws.send(JSON.stringify({ type: 'pipeline.complete', results }));
}

app.post('/api/generate-agent-response', async (req, res) => {
  // Keeping this for legacy compatibility or direct calls
  try {
    const { agentId, transactionData, previousContext } = req.body;
    const s = calcSummary(transactionData);
    const agentContext = getAgentContext(agentId, s);
    
    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 400,
      system: AGENT_PROMPTS[agentId],
      messages: [{ role: 'user', content: `${agentContext}\n\n${previousContext || ''}` }]
    });

    res.json({ success: true, response: msg.content[0].text });
  } catch (err) {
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
  const leakageItems = Object.entries(merchantMap)
    .map(([name, d]) => ({ 
      name, 
      amount: d.amount, 
      count: d.count, 
      monthly: Math.round(d.amount / months) 
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  // Task 2: Individual Leakage FV (43 years @ 7%)
  const r_fv = 0.07 / 12;
  const n_fv = 43 * 12;
  const leakageFV = leakageItems.map(item => {
    const fv = item.monthly * ((Math.pow(1 + r_fv, n_fv) - 1) / r_fv);
    return { ...item, fv: Math.round(fv / 100) * 100 };
  });
  const totalLeakageFV = leakageFV.reduce((sum, item) => sum + item.fv, 0);

  // Task 1: Tax Relief Calculations
  const monthlyContribution = Math.round(monthlyWaste * 0.57);
  const taxRebate = Math.round(monthlyContribution * 0.20);
  const netCost = monthlyContribution - taxRebate;
  const netCostPerDay = +(netCost / 30).toFixed(2);

  const taxEffect = {
    monthlyContribution,
    taxRebate,
    netCost,
    netCostPerDay
  };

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
    topMerchants: leakageItems,
    leakageFV,
    totalLeakageFV,
    taxEffect,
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
    if (demoConfig.enabled === true) {
      ws.close();
      console.log('🎭 Demo mode — WebSocket connection rejected');
      return;
    }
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
        } 
        else if (msg.type === 'pipeline.start' && msg.transactionData) {
          console.log(`⚡ Starting Pipeline for session ${sid}`);
          runMultiAgentPipeline(ws, msg.transactionData);
        }
        else if (session) {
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

/* ── Utility: Clean audio directory on start ── */
function cleanAudioDir() {
  try {
    const files = fs.readdirSync(audioDir);
    for (const file of files) {
      if (file.endsWith('.mp3')) fs.unlinkSync(path.join(audioDir, file));
    }
    console.log('🧹 Cleaned up old audio files.');
  } catch (_) {}
}

/* ── Find first free TCP port starting from 'start' ── */
function findFreePort(start) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(findFreePort(start + 1)));
    probe.once('listening', () => probe.close(() => resolve(start)));
    probe.listen(start);
  });
}

/* ── Start HTTP + WebSocket server ── */
function startServer(port) {
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/realtime' });

  wss.on('error', (err) => console.error('❌ WSS Error:', err.message));
  setupRealtimeWS(wss);

  httpServer.listen(port, () => {
    console.log('\n═══════════════════════════════════════════');
    console.log('  🚀  FINQUEST AI SERVER');
    console.log('═══════════════════════════════════════════');
    console.log(`  🌐  http://localhost:${port}`);
    console.log(`  💬  ws://localhost:${port}/realtime`);
    console.log(`  🔑  Anthropic:   ${process.env.ANTHROPIC_API_KEY  ? '✅' : '❌ MISSING'}`);
    console.log(`  🎤  ElevenLabs:  ${process.env.ELEVENLABS_API_KEY ? '✅' : '❌ MISSING'}`);
    console.log(`  🤖  OpenAI:      ${process.env.OPENAI_API_KEY     ? '✅' : '❌ MISSING'}`);
    console.log('═══════════════════════════════════════════\n');
  });

  httpServer.on('error', (err) => {
    console.error(`❌ Server error on port ${port}:`, err.message);
    process.exit(1);
  });

  const shutdown = () => {
    console.log('\n🛑 Shutting down Finquest server...');
    wss.close();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 2000);
  };

  if (process.listeners('SIGTERM').length === 0) {
    process.on('SIGTERM', shutdown);
    process.on('SIGINT',  shutdown);
  }
}

cleanAudioDir();
findFreePort(PORT).then(startServer);
