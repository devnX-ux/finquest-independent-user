# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start dev server with nodemon + livereload (runs predev kill-port first)
npm start        # Production start (node server.js directly)
```

No build step, no test suite. The app is plain Node.js + vanilla JS frontend.

## Environment

Requires a `.env` file with:
```
PORT=7777
ANTHROPIC_API_KEY=...
ELEVENLABS_API_KEY=...
OPENAI_API_KEY=...
```

`dotenv` is loaded with `{ override: true }` so `.env` always wins over shell environment variables. The server uses `findFreePort(PORT)` — if the configured port is busy it auto-increments rather than crashing.

## Architecture

**Single-file backend** (`server.js`) with three external modules:
- `parsers/revolut.js` — Revolut-specific PDF parser (no API cost)
- `realtime-proxy.js` — OpenAI Realtime API WebSocket proxy
- `public/js/` — all frontend code (no bundler, loaded as plain `<script>` tags)

### Data Flow

```
User uploads PDF
  → POST /api/upload-statement
  → isRevolutStatement()? → parseRevolut() (fast path, no API)
                          : extractWithClaude() (tool_use, chunked 40k chars)
  → returns { bankName, accountHolder, periodStart, periodEnd, currency, transactions[] }

Transactions trigger pipeline
  → WebSocket message { type: "pipeline.start", transactionData }
  → runMultiAgentPipeline() runs 4 agents sequentially:
      spending-analyst → reality-check-analyst → economist → strategist
  → Each agent: calcSummary() → getAgentContext() → Claude claude-sonnet-4-6 → JSON response
  → Each result streamed to frontend as { type: "agent.output", agentId, payload }
  → Frontend queues them via StoryQueue for sequential animated playback
```

### The Four Agents

Each agent in `AGENT_PROMPTS` (server.js) returns a strict JSON schema with `{ headline, insight, data[], impact, cta }`. The pipeline is sequential — each agent receives the previous agents' outputs as context. Insight text intentionally uses written-out numbers (e.g. "thirty thousand euros") for smooth ElevenLabs TTS.

### `calcSummary()` — Central Analytics Function

Lives in `server.js` (~line 446). Takes raw transaction data, computes:
- Monthly waste from `WASTE_CATS` (discretionary: food delivery, restaurants, subscriptions, shopping, etc.)
- Future value projection: 50% of monthly waste saved at 7%/yr over 40 years
- Top merchants and categories

A near-identical `computeSummary()` exists in `realtime-proxy.js` for the OpenAI voice path. If updating spending logic, update both.

### Frontend Modules

| File | Purpose |
|---|---|
| `main.js` | Agent panel UI, WebSocket client, pipeline orchestration |
| `analysis.js` | Charts and category visualisations (uses `processRawData()`) |
| `story.js` | `StoryQueue` — sequential animated playback of agent results |
| `agents.js` | Agent card rendering helpers |
| `realtime-client.js` | OpenAI Realtime voice session (browser ↔ `/realtime` WS) |
| `audio-processor.js` | Audio worklet for real-time voice processing |
| `conversation-ui.js` | Voice conversation overlay UI |

### API Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/upload-statement` | PDF upload + parse |
| POST | `/api/generate-agent-response` | Single agent call (legacy) |
| POST | `/api/tts` | ElevenLabs TTS → saves `.mp3` to `public/audio/` |
| GET | `/api/health` | Key presence check |
| GET | `/api/voices` | List ElevenLabs voices |
| WS | `/realtime` | Multiplexed: pipeline trigger + OpenAI voice proxy |

Audio files in `public/audio/` are auto-cleaned on startup and every hour (files older than 1 hour deleted).

### Transaction Categories

Canonical category enum used by both the Revolut parser and Claude extraction tool:
`SALARY, FOOD_DELIVERY, GROCERIES, RESTAURANTS, SUBSCRIPTIONS, ENTERTAINMENT, TRANSPORT, SHOPPING, UTILITIES, RENT, TRANSFERS, HEALTHCARE, OTHER`

`WASTE_CATS` (the "discretionary" subset used for savings analysis) is defined in both `server.js` and `realtime-proxy.js` — keep them in sync.
