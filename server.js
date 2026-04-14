require('dotenv').config();

const express          = require('express');
const path             = require('path');
const multer           = require('multer');
const pdfParse         = require('pdf-parse');
const Anthropic        = require('@anthropic-ai/sdk');
const axios            = require('axios');
const fs               = require('fs');
const livereload       = require('livereload');
const connectLivereload = require('connect-livereload');

const app  = express();
const PORT = process.env.PORT || 6767;

/* ── Livereload (graceful — skips if port 35729 is busy) ── */
const net = require('net');
const LR_PORT = 35729;

function startLivereload() {
  // Pre-check: probe the port before handing it to livereload
  const probe = net.createServer();
  probe.unref();
  probe.once('error', () => {
    // Port occupied — inject client script so existing connections keep working,
    // but don't start a new livereload server
    console.log('ℹ️  Livereload port busy — skipping server (page already connected)');
    app.use(connectLivereload());
  });
  probe.once('listening', () => {
    probe.close(() => {
      // Port is free — start livereload normally
      const lr = livereload.createServer({ port: LR_PORT });
      lr.watch(path.join(__dirname, 'public'));
      app.use(connectLivereload());
      console.log('✅ Livereload active on port', LR_PORT);
    });
  });
  probe.listen(LR_PORT, '127.0.0.1');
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
  analyst: {
    voiceId: 'pNInz6obpgDQGcFmaJgB',   // Adam – deep, professional
    settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true }
  },
  economist: {
    voiceId: 'ErXwobaYiN019PkySvjV',   // Antoni – warm, thoughtful
    settings: { stability: 0.6, similarity_boost: 0.7, style: 0.2, use_speaker_boost: true }
  },
  projector: {
    voiceId: 'VR6AewLTigWG4xSOukaG',   // Arnold – energetic
    settings: { stability: 0.4, similarity_boost: 0.8, style: 0.5, use_speaker_boost: true }
  },
  coach: {
    voiceId: 'EXAVITQu4vr4xnSDxMaL',   // Bella – warm, encouraging
    settings: { stability: 0.55, similarity_boost: 0.75, style: 0.4, use_speaker_boost: true }
  }
};

/* ── Agent system prompts ── */
const AGENT_PROMPTS = {
  analyst: `You are the Analyst — a friendly, curious data detective.
Personality: fascinated by patterns, never judgmental. Uses "Interesting...", "I noticed...", "Here's what the data shows...". Presents facts neutrally.
Task: Analyze the transaction data and deliver:
1. Total income/expenses summary
2. Top 3 spending categories with exact amounts
3. The "shock stat" — the most surprising single finding (e.g. "€347/month on food delivery — that's €4,164 a year!")
4. Any recurring patterns spotted
Keep it conversational, ~150-180 words. End with: "Let me hand this over to our behavioral economist to explain what's happening here..."`,

  economist: `You are the Behavioral Economist — warm, empathetic expert on money psychology.
Personality: never shaming. Uses "This is super common...", "Your brain is wired to...", "Here's what's happening...". References behavioral science simply.
Task: Take the Analyst's findings and explain:
1. WHY these patterns exist (present-bias, convenience traps, end-of-week fatigue)
2. The emotional triggers driving decisions
3. Normalize it — "You're not bad with money, you're human"
4. The hidden opportunity this reveals
Keep it warm and supportive, ~150-180 words. End with: "Now let me pass this to our Future Projector to show you something exciting..."`,

  projector: `You are the Future Projector — an enthusiastic mathematician who gets EXCITED about compound interest.
Personality: genuinely excited. Uses "Okay, this is where it gets exciting!", "Watch this...", "Ready for this?". Makes big numbers feel real.
Task: Calculate and present:
1. If they redirected half their wasteful spending per month into savings
2. What that becomes at retirement (7% annual return, assume age 25, retire at 65)
3. Break it down: "You put in €X, but interest earns you €Y — that's free money!"
4. Make it relatable with a real comparison
Be genuinely excited! This is the "wow" moment, ~150-180 words. End with: "Now let me hand this to our Coach to talk about making this actually happen..."`,

  coach: `You are the Motivational Coach — supportive, action-oriented, believes in the user.
Personality: warm but direct. Uses "Here's the real question...", "You've got this...", "One small step...". Focuses on tiny actionable steps.
Task:
1. Acknowledge what they've learned today
2. Connect them emotionally to their future self — "Imagine yourself at 65..."
3. Make action feel easy — "This is one 2-minute decision"
4. Give the specific next step with exact monthly amount to start
5. Mention Latvia's 20% tax rebate on 3rd pillar pension contributions (up to €4,000/year)
Keep it personal and empowering, ~150-180 words. End with a powerful, personal call to action.`
};

/* ════════════════════════════
   API: Upload & Parse PDF
   ════════════════════════════ */
app.post('/api/upload-statement', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    console.log('\n📄 Parsing PDF:', req.file.originalname);
    const pdfData = await pdfParse(req.file.buffer);
    console.log('📝 Text extracted, length:', pdfData.text.length, 'chars');
    console.log('🤖 Sending to Claude for extraction...');

    const text = pdfData.text;

    // Split large statements into chunks to not miss any transactions
    const CHUNK = 40000;
    const chunks = [];
    for (let i = 0; i < Math.min(text.length, 120000); i += CHUNK) {
      chunks.push(text.slice(i, i + CHUNK));
    }
    console.log(`📦 Processing ${chunks.length} chunk(s)...`);

    const TOOL_DEF = {
      name: 'extract_transactions',
      description: 'Extract all transactions from a bank statement chunk',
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

    let allTransactions = [];
    let meta = { bankName: 'Unknown', accountHolder: 'Unknown', periodStart: '', periodEnd: '', currency: 'EUR' };

    for (let ci = 0; ci < chunks.length; ci++) {
      console.log(`  📄 Chunk ${ci + 1}/${chunks.length}...`);
      try {
        const extraction = await anthropic.messages.create({
          model: 'claude-sonnet-4-6',
          max_tokens: 8096,
          system: `You are a bank statement parser. Extract EVERY transaction line you can find in this text chunk.
Look for: dates, merchant names, amounts (debit/credit).
Rules: positive amounts only, isCredit=true for money IN, isCredit=false for money OUT.
Even if partial data, extract what you can find.`,
          tools: [TOOL_DEF],
          tool_choice: { type: 'tool', name: 'extract_transactions' },
          messages: [{
            role: 'user',
            content: `Bank statement chunk ${ci + 1} of ${chunks.length}. Extract all transactions:\n\n${chunks[ci]}`
          }]
        });

        const toolBlock = extraction.content.find(b => b.type === 'tool_use');
        if (toolBlock?.input) {
          const d = toolBlock.input;
          if (ci === 0) {
            meta = { bankName: d.bankName || meta.bankName, accountHolder: d.accountHolder || meta.accountHolder, periodStart: d.periodStart || meta.periodStart, periodEnd: d.periodEnd || meta.periodEnd, currency: d.currency || meta.currency };
          }
          const txns = d.transactions || [];
          allTransactions = allTransactions.concat(txns);
          console.log(`  ✅ Chunk ${ci + 1}: ${txns.length} transactions`);
        }
      } catch (chunkErr) {
        console.warn(`  ⚠️ Chunk ${ci + 1} failed:`, chunkErr.message);
      }
    }

    // Deduplicate by date+description+amount
    const seen = new Set();
    const unique = allTransactions.filter(t => {
      const key = `${t.date}|${t.description}|${t.amount}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });

    const parsed = { ...meta, transactions: unique };
    console.log(`✅ Extracted ${unique.length} transactions total`);

    if (unique.length === 0) {
      console.warn('⚠️ No transactions found — check PDF text sample:');
      console.warn(text.substring(0, 500));
    }

    res.json({ success: true, data: parsed });

  } catch (err) {
    console.error('❌ Upload error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/* ════════════════════════════
   API: Generate Agent Response
   ════════════════════════════ */
app.post('/api/generate-agent-response', async (req, res) => {
  try {
    const { agentId, transactionData, previousContext } = req.body;
    if (!AGENT_PROMPTS[agentId]) return res.status(400).json({ error: `Invalid agent: ${agentId}` });

    const summary = calcSummary(transactionData.transactions || []);
    console.log(`\n🤖 Generating ${agentId.toUpperCase()} response...`);

    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      system: AGENT_PROMPTS[agentId],
      messages: [{
        role: 'user',
        content: `Financial data to analyze:

SUMMARY
• Total Income:   €${summary.totalIncome.toFixed(2)}
• Total Expenses: €${summary.totalExpenses.toFixed(2)}
• Net Savings:    €${summary.netSavings.toFixed(2)}
• Savings Rate:   ${summary.savingsRate.toFixed(1)}%
• Period: ${transactionData.periodStart || '?'} → ${transactionData.periodEnd || '?'}

SPENDING BY CATEGORY
${summary.categories.map(c => `• ${c.name}: €${c.amount.toFixed(2)} (${c.pct}%)`).join('\n')}

TOP 5 EXPENSES
${summary.top5.map((t, i) => `${i + 1}. ${t.description}: €${t.amount.toFixed(2)}`).join('\n')}

POTENTIAL MONTHLY SAVINGS (30% of discretionary): €${summary.potentialSavings.toFixed(2)}
${previousContext ? `\nPREVIOUS AGENTS SAID:\n${previousContext}` : ''}

Respond in your unique voice now.`
      }]
    });

    const text = msg.content[0].text;
    console.log(`✅ ${agentId.toUpperCase()} response ready (${text.length} chars)`);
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
      data: { text, model_id: 'eleven_multilingual_v2', voice_settings: vc.settings },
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
function calcSummary(transactions) {
  if (!transactions.length) return { totalIncome: 0, totalExpenses: 0, netSavings: 0, savingsRate: 0, categories: [], top5: [], potentialSavings: 0 };

  const income   = transactions.filter(t => t.isCredit);
  const expenses = transactions.filter(t => !t.isCredit);

  const totalIncome   = income.reduce((s, t) => s + (+t.amount || 0), 0);
  const totalExpenses = expenses.reduce((s, t) => s + (+t.amount || 0), 0);
  const netSavings    = totalIncome - totalExpenses;
  const savingsRate   = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

  const catMap = {};
  expenses.forEach(t => {
    const c = t.category || 'OTHER';
    catMap[c] = (catMap[c] || 0) + (+t.amount || 0);
  });

  const categories = Object.entries(catMap)
    .map(([name, amount]) => ({
      name: name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      rawName: name,
      amount,
      pct: totalExpenses > 0 ? ((amount / totalExpenses) * 100).toFixed(1) : '0'
    }))
    .sort((a, b) => b.amount - a.amount);

  const top5 = [...expenses]
    .sort((a, b) => (+b.amount || 0) - (+a.amount || 0))
    .slice(0, 5)
    .map(t => ({ description: t.description || 'Unknown', amount: +t.amount || 0 }));

  const discretionary = ['FOOD_DELIVERY', 'RESTAURANTS', 'ENTERTAINMENT', 'SHOPPING', 'SUBSCRIPTIONS'];
  const discTotal = expenses.filter(t => discretionary.includes(t.category)).reduce((s, t) => s + (+t.amount || 0), 0);

  return { totalIncome, totalExpenses, netSavings, savingsRate, categories, top5, potentialSavings: discTotal * 0.3 };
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

/* ── Start (with port-busy retry) ── */
function startServer(retries = 1) {
  const server = app.listen(PORT, () => {
    console.log('\n═══════════════════════════════════════════');
    console.log('  🚀  FINQUEST AI SERVER');
    console.log('═══════════════════════════════════════════');
    console.log(`  🌐  http://localhost:${PORT}`);
    console.log(`  🔑  Anthropic:   ${process.env.ANTHROPIC_API_KEY  ? '✅' : '❌ MISSING'}`);
    console.log(`  🎤  ElevenLabs:  ${process.env.ELEVENLABS_API_KEY ? '✅' : '❌ MISSING'}`);
    console.log('═══════════════════════════════════════════\n');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && retries > 0) {
      console.log(`⚠️  Port ${PORT} busy — killing occupant and retrying...`);
      const { execSync } = require('child_process');
      try {
        execSync(`lsof -ti tcp:${PORT} | xargs kill -9`, { stdio: 'ignore' });
      } catch (_) {}
      setTimeout(() => startServer(retries - 1), 500);
    } else {
      console.error(`❌ Cannot bind port ${PORT}:`, err.message);
      process.exit(1);
    }
  });
}

startServer();
