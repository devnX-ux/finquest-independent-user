# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start dev server with nodemon + livereload on port 35729 (kills port first)
npm start        # Production start (node server.js directly)
node scripts/precache-demo-audio.js  # Pre-generate all demo mode ElevenLabs audio
```

No build step, no test suite. The app is plain Node.js + vanilla JS frontend (no bundler).

## Environment

Requires a `.env` file with:
```
PORT=7777
ANTHROPIC_API_KEY=...
ELEVENLABS_API_KEY=...
OPENAI_API_KEY=...
```

`dotenv` is loaded with `{ override: true }` so `.env` always wins. The server uses `findFreePort(PORT)` — if the configured port is busy it auto-increments rather than crashing.

The Python parser microservice runs separately on port 8001 (`PARSER_SERVICE_URL=http://localhost:8001`).

## Demo Mode

`DEMO_MODE` is forced `true` unconditionally in `server.js` (~line 209). In demo mode, PDF parsing and Claude agent calls are bypassed entirely — the server returns pre-baked data from `config/demo-payload.js`. To use real parsing/agents, set `DEMO_MODE = false` manually.

Demo audio is pre-cached to `public/audio/demo/{agentId}/{filename}.mp3`. Run `precache-demo-audio.js` after changing agent copy to refresh it.

## Architecture

**Single-file backend** (`server.js`) with external modules:
- `parsers/revolut.js` — Revolut-specific PDF parser (no API cost)
- `realtime-proxy.js` — OpenAI Realtime API WebSocket proxy + voice agent personalities
- `config/demo-payload.js` — static demo data (analyst, economist, strategist, behaviorist objects)
- `config/country-adapters.js` — per-country tax rates, pension portals, peer benchmarks (Latvia, Germany, UK)

### PDF Parse Fallback Chain

```
POST /api/upload-statement
  → DEMO_MODE? → return demo-payload data immediately
  → isRevolutStatement()? → parseRevolut() (JS, no API)
  → parser-service running? → POST http://localhost:8001/parse-statement (Python, supports OCR)
  → extractWithClaude() (claude-sonnet-4-6 tool_use, chunked 40k chars)
  → returns { bankName, accountHolder, periodStart, periodEnd, currency, transactions[] }
```

### Multi-Agent Pipeline (Non-Demo)

```
WebSocket { type: "pipeline.start", transactionData }
  → runMultiAgentPipeline() — 4 agents sequentially:
      spending-analyst → reality-check-analyst → economist → strategist
  → Each: calcSummary() → getAgentContext() → Claude → JSON { headline, insight, data[], impact, cta }
  → Each result: { type: "agent.output", agentId, payload } streamed to frontend
  → Frontend: window.queueAgentPayload(agentId, payload) → engine.js processes queue
```

Insight text intentionally uses written-out numbers (e.g. "thirty thousand euros") for smooth ElevenLabs TTS.

### `calcSummary()` — Central Analytics Function

Lives in `server.js` (~line 446). Computes monthly waste from `WASTE_CATS` (discretionary categories), future value projection (50% of monthly waste × 7%/yr × 40 years), top merchants and categories. A near-identical `computeSummary()` in `realtime-proxy.js` serves the voice path — **keep both in sync** when changing spending logic.

### WebSocket Protocol (`/realtime`)

The single `/realtime` WS endpoint is multiplexed:

| Message (client → server) | Effect |
|---|---|
| `{ type: "init", transactionData }` | Opens OpenAI Realtime session (voice path) |
| `{ type: "pipeline.start", transactionData }` | Triggers Claude multi-agent pipeline |

| Message (server → client) | Meaning |
|---|---|
| `{ type: "agent.start", agentId }` | Agent beginning |
| `{ type: "agent.output", agentId, payload }` | Agent result ready |
| `{ type: "pipeline.complete" }` | All agents done |
| `{ type: "error", message }` | Error occurred |

### Frontend Execution Engine

The frontend follows a controller-per-agent pattern introduced after the original `story.js`:

```
window.queueAgentPayload(agentId, payload)   ← called from main.js on WS "agent.output"
  → engine.js processQueue()
  → runAgent(agentId, payload)
  → buildScript() per controller → array of { action, data, wait } steps
  → executeStep() dispatches to window.renderXXX(containerId, data) component functions
```

**Controller files** (one per agent, in `public/js/`):
- `analystController.js` — spending breakdown steps (stats grid, category chart, top spend cards, daily cost)
- `economistController.js` — future value projection steps (projection graph, future value display)
- `behavioristController.js` — behavioral risk score gauge, impulse vs. neglect breakdown, emotional heatmap
- `strategistController.js` — provider selection grid, CTA steps

**Component library** (`public/js/components/`): Each exports `window.renderXXX(containerId, data)`:
- `StatsGrid.js` — 4-card financial summary (income, spent, saved, daily avg)
- `CategoryChart.js` — spending category pie/bar chart
- `InsightCard.js` — styled insight reveal card
- `TopSpendCard.js` — individual category spend card
- `DailyCost.js` — daily burn visualization
- `ProjectionGraph.js` — 10-year savings line chart
- `FutureValueDisplay.js` — compound interest reveal
- `Coach/ProviderGrid.js` — provider selection grid for strategist

### OpenAI Realtime Voice Path

`realtime-proxy.js` manages per-session OpenAI Realtime API connections. The `buildPersonality()` function injects real transaction numbers into 4 voice agent prompts: Analyst, Economist, Projector, Coach. Each follows a PHASE 1 (full monologue) → PHASE 2 (Q&A) → HANDOFF protocol.

`realtime-client.js` in the browser connects to `/realtime`, handles PCM16 audio at 24 kHz via AudioWorklet, and exposes callbacks: `onAgentChange`, `onTranscript`, `onUserTranscript`, `onStateChange`, `onError`, `onReady`.

### Python Parser Microservice (`parser-service/`)

Separate FastAPI service (`app/main.py`) with routes `/health`, `/parse-statement`, `/debug-text`. Orchestrated via `app/pipeline.py` with multiple parser strategies (`parsers/revolut.py`, `parsers/pdfplumber_parser.py`) and OCR support (`preprocessing/ocr.py`) for scanned PDFs. Run via Docker (`Dockerfile` + `docker-compose.yml` in `parser-service/`).

### Transaction Categories

Canonical enum used by both parsers and Claude extraction:
`SALARY, FOOD_DELIVERY, GROCERIES, RESTAURANTS, SUBSCRIPTIONS, ENTERTAINMENT, TRANSPORT, SHOPPING, UTILITIES, RENT, TRANSFERS, HEALTHCARE, OTHER`

`WASTE_CATS` (discretionary subset for savings analysis) is defined in both `server.js` and `realtime-proxy.js` — keep them in sync.

### API Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/upload-statement` | PDF upload + parse (respects DEMO_MODE) |
| POST | `/api/generate-agent-response` | Single agent call (legacy) |
| POST | `/api/tts` | ElevenLabs TTS → `public/audio/{file}.mp3` |
| GET | `/api/health` | Key presence check |
| GET | `/api/voices` | List ElevenLabs voices |
| WS | `/realtime` | Multiplexed: pipeline trigger + OpenAI voice proxy |

Audio files in `public/audio/` (except `demo/`) are auto-cleaned on startup and hourly (files older than 1 hour).
