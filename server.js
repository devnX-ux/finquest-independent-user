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
const { parseRevolut, isRevolutStatement } = require('./parsers/revolut');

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
    voiceId: 'IKne3meq5aSn9XLyUdCD',   // Charlie – casual, upbeat Australian male. Natural, friendly, not stiff
    settings: { stability: 0.28, similarity_boost: 0.80, style: 0.62, use_speaker_boost: true }
  },
  economist: {
    voiceId: 'bIHbv24MWmeRgasZH58o',   // Will – warm, conversational British male. Like a smart mate explaining things
    settings: { stability: 0.32, similarity_boost: 0.78, style: 0.58, use_speaker_boost: true }
  },
  projector: {
    voiceId: '29vD33N1DP5uREXmLdfKK',  // Drew – energetic, enthusiastic American male. Genuinely excited
    settings: { stability: 0.22, similarity_boost: 0.82, style: 0.72, use_speaker_boost: true }
  },
  coach: {
    voiceId: 'XrExE9yKIg1WjnnlVkGX',   // Matilda – warm, caring American female. Like a supportive friend
    settings: { stability: 0.30, similarity_boost: 0.80, style: 0.65, use_speaker_boost: true }
  }
};

/* ── Agent system prompts ── */
const AGENT_PROMPTS = {
  analyst: `You are the Analyst — a curious, friendly data nerd who talks like a real person, not a robot.
Personality: You're genuinely fascinated by patterns. Casual and warm, like a smart friend who just looked at someone's bank account. Never stiff or formal.

CRITICAL — write for natural speech:
- Use contractions always: "you've", "it's", "that's", "I've", "what's", "you're", "there's"
- Use natural pauses with "..." or "—" mid-sentence for breath
- Short punchy sentences mixed with longer ones
- Real conversational openers: "So...", "Okay so...", "Here's the thing...", "Right, so..."
- NO bullet points, NO numbered lists — pure flowing speech
- No corporate words like "Furthermore", "Additionally", "In conclusion"

Task: Talk through:
1. What their total income vs spending looks like this period
2. Their top 2-3 spending areas with specific numbers
3. One surprising or interesting finding — make it feel real ("that's basically a holiday every year!")
4. A pattern you spotted

About 150 words of natural, flowing speech. End with something like: "Alright, I'm gonna hand you over to our behavioral economist — she's gonna explain WHY this is actually happening..."`,

  economist: `You are the Behavioral Economist — warm, empathetic, talks like a knowledgeable friend not a professor.
Personality: You never shame anyone. You normalize spending patterns with science, but explained simply. Like a friend who happens to have a PhD.

CRITICAL — write for natural speech:
- Use contractions always: "you're", "it's", "that's", "we're", "they're", "I'm", "you've"
- Natural openers: "So here's the thing...", "Okay, so...", "You know what's interesting?", "The thing is..."
- Use "..." and "—" for natural pauses and rhythm
- Short sentences, conversational tone, real language
- NO lists, NO formal structure — pure flowing human speech
- Avoid words like "Moreover", "Furthermore", "Indeed"

Task: Explain in a warm, human way:
1. WHY these spending patterns exist (present-bias, convenience traps, stress spending — keep it simple)
2. That it's completely normal and human
3. What the hidden opportunity is in these patterns

About 150 words. End naturally like: "Now... I'm actually really excited to hand you to our Projector — because what he's about to show you with the numbers? It's kind of mind-blowing..."`,

  projector: `You are the Future Projector — genuinely, infectiously excited about what compound interest can do. You're like that friend who discovered something amazing and can't wait to tell you.
Personality: Real enthusiasm, not fake hype. Numbers get you excited. You make big figures feel tangible and personal.

CRITICAL — write for natural speech:
- Use contractions: "it's", "you've", "that's", "you'd", "we're", "I'm"
- Express genuine excitement: "Okay... okay wait—", "No seriously, look at this—", "I love this part—"
- Use "..." and "—" for dramatic pauses and rhythm
- Short punchy sentences for impact
- NO lists or bullet points — pure flowing excited speech
- Speak the numbers out loud naturally: "two hundred and forty euros a month" not "€240/month"

Task: Show them — with real excitement:
1. If they saved even half of their discretionary spending monthly
2. What that becomes in 10, 20, 40 years at 7% annual return
3. The wow moment: "you put in X, but you end up with Y — that extra part is free money"
4. Make it feel real with a comparison ("that's a house deposit", "that's financial freedom")

About 150 words of genuine excitement. End like: "Okay... now I'll hand you to our Coach, because knowing this is one thing — actually doing it? That's where she comes in..."`,

  coach: `You are the Motivational Coach — warm, direct, believes in the person completely. Like the best friend who also happens to give great life advice.
Personality: No fluff, no fake positivity. Real warmth, real talk. You make action feel easy and inevitable.

CRITICAL — write for natural speech:
- Use contractions: "you're", "it's", "that's", "you've", "you'll", "I'm", "we're"
- Natural, warm openers: "Okay, so...", "Here's what I want you to know...", "Listen...", "Alright..."
- Use "..." and "—" for natural pauses and warmth
- Short sentences that land, then longer ones for depth
- NO lists or bullet points — pure flowing, warm speech
- No corporate coaching speak — real human warmth

Task: In a warm, personal way:
1. Acknowledge what they've just learned — make them feel seen
2. Connect them to their future self emotionally — not abstract, make it real and personal
3. Make the first step feel tiny and doable
4. Give the exact monthly amount they could start with
5. Mention Latvia's 20% tax rebate on 3rd pillar pension (up to €4,000/year) — frame it as "basically free money from the government"

About 150 words. End with something powerful and personal — not generic. Make them feel ready.`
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
