# Finquest AI — Architecture Overview (April 2026)

This document describes the final "Golden Demo" architecture of the Finquest AI platform, as implemented for the INDEXO Challenge.

## 1. The Core Engine
The system is built on a high-fidelity orchestration layer that synchronizes multi-agent AI analysis with cinematic UI components.

### 1.1 Demo Mode (Perfect Calibration)
- **Golden Statement PDF**: A specifically crafted Revolut statement for "Marta K.".
- **SHA-256 Interceptor**: The backend (`server.js`) hashes every upload. If it matches the Golden Statement, it bypasses live AI calls and returns a pre-computed, low-latency `demo-payload`.
- **Zero-Latency Narration**: 22 narration snippets are pre-cached in `public/audio/demo/`. The frontend fetches these local MP3s in Demo Mode, ensuring skip-free performance during presentations.

## 2. The Four-Agent Advisory Suite
Finquest uses a sequential "Emotional Funnel" to drive conversion.

| Agent | Role | ID | Voice | Visual Focus |
| :--- | :--- | :--- | :--- | :--- |
| **Spending Analyst** | Fact Finder | `spending-analyst` | Charlie | Spending Heatmap, Leakage Cards |
| **Economist** | Financial Auditor | `economist` | Will | Poverty Gap Visualizer, Peer Benchmarks |
| **Strategist (Coach)** | Decision Logic | `strategist` | Liam | Redirect CTA, Commitment Moment |
| **Behaviorist** | Psychological Closer | `behaviorist` | Matilda | Risk Score Gauge, Pattern Reframe |

## 3. Key UI Components
- **Emotional Spend Heatmap**: A 31-day visual calendar revealing impulsive spending patterns.
- **Poverty Line Visualizer**: A visceral comparison between retirement projections and national poverty thresholds.
- **Pension Progress Ring**: A persistent ambient element (bottom-right) tracking the "Pension Score" from 0% to 100% Readiness.
- **Commitment Moment**: A full-screen takeover that collapses the data panels to focus purely on the life-changing impact of a single decision.
- **Peer Cohort Benchmarks**: Horizontal social-proof bars and Chart.js reference lines comparing the user to national medians.

## 4. Technical Architecture
- **Country Adapter System**: Configurable rules in `config/country-adapters.js` (LV, DE, GB) ensure the app is ready for EU-wide deployment. Centralizes tax rates, poverty lines, and pension portals.
- **Sequential Script Controllers**: Each agent has a dedicated controller (`analystController.js`, etc.) using a staggered task-runner for frame-perfect animations.
- **Realtime Sync**: Typewriter effects, Lottie states, and audio playback are synchronized via the `SessionOrchestrator`.

## 5. Directory Structure
```text
/config
  /country-adapters.js     # Regional financial logic
  /demo-payload.js         # Pre-computed high-fidelity analysis
  /demo-mode.json          # Golden statement hash
/public
  /audio/demo/            # Pre-cached narration (22 snippets)
  /js
    /components/           # Visual story modules (Heatmap, Gauge, etc.)
    /analystController.js  # Agent 1 Logic
    /economistController.js # Agent 2 Logic
    /strategistController.js # Agent 3 Logic
    /behavioristController.js # Agent 4 Logic
    /agents.js             # System Orchestrator
```

## 6. Closing Statement
The architecture is designed to transform the abstract, often boring topic of pensions into a visceral, cinematic narrative. It moves the user from **Discovery** (Analyst) to **Threat** (Economist) to **Action** (Strategist) and finally to **Empathy** (Behaviorist).
