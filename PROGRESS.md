# Finquest AI — Independent User App
## Build Progress

---

## Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js |
| Server | Express.js (port **6767**) |
| Live reload | `livereload` + `connect-livereload` |
| Charts | Chart.js 4.4 (CDN) |
| Icons | Lucide (CDN) |
| Animations | DotLottie player web component (`@dotlottie/player-component@2.7.12`) |
| Fonts | System stack (`-apple-system`, Segoe UI, Roboto) |
| Dev restart | nodemon |
| Version control | Git + GitHub (`Raghav-joshi21/finquest-independent-user`) |
| Auto-snapshots | Claude Code `Stop` hook → timestamped commit + push after every agent response |

---

## Project Structure

```
independent user/
├── server.js                  Express + livereload server (port 6767)
├── package.json
├── PROGRESS.md
├── .gitignore
├── .claude/
│   ├── settings.json          Auto-snapshot hook (fires on every agent Stop)
│   └── settings.local.json    Bash permission allowlist
└── public/
    ├── index.html             Main page
    ├── css/
    │   └── style.css          All styles (~900 lines)
    └── js/
        ├── main.js            Agent panel, narration engine, canvas, upload
        └── analysis.js        Financial analysis engine + Chart.js rendering
```

---

## UI Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│  NAVBAR                                                              │
│  [Independent User]  Product ▾  Connectors ▾  Pricing  🌙  Log in  [Try free]  ↑ │
└──────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────┐  ┌─────────────────────────┐
│                                      │  │  AI Live Sentiment      │
│                                      │  │  ┌──────────────────┐   │
│   CANVAS  (interactive dots grid)    │  │  │ ANALYST  ● Speak │   │  ← active: spinning
│                                      │  │  │  [Lottie anim]   │   │    comet border
│   — dots react to mouse cursor       │  │  └──────────────────┘   │
│   — dots drift toward cursor         │  │  ┌──────────────────┐   │
│   — glow effect on hover             │  │  │ ECONOMIST ● Wait │   │
│                                      │  │  │  [Lottie paused] │   │
│   When PDF uploaded:                 │  │  └──────────────────┘   │
│   → Loading animation + steps        │  │  ┌──────────────────┐   │
│   → Full analysis overlay            │  │  │ PROJECTOR ● Wait │   │
│                                      │  │  │  [Lottie paused] │   │
│  [Finquest ai V4.8]  ✳ Thinking..   │  │  └──────────────────┘   │
├──────────────────────────────────────┤  │  ┌──────────────────┐   │
│  [Lottie] Analyst  ~~~  narration... │  │  │ COACH    ● Wait  │   │
│                      [Next] [Skip]   │  │  │  [Lottie paused] │   │
└──────────────────────────────────────┘  │  └──────────────────┘   │
                                          └─────────────────────────┘
```

---

## Features Built

### 1. Navbar
- **Independent User** pill button (accent orange `#e8694a`)
- Product / Connectors dropdowns with chevron icons
- Pricing link
- Dark mode toggle (moon icon)
- Log in (ghost) + Try free (white filled) buttons
- Upload icon button (`#navUpload`) — triggers file picker, starts analysis flow

---

### 2. Interactive Dots Canvas
- `<canvas>` fills the entire chat area
- Grid of dots spaced 28px apart
- On **mousemove**: dots within 110px radius brighten and drift toward cursor
- Smooth easing via `requestAnimationFrame`
- `ResizeObserver` keeps grid responsive on window resize
- Continues running in background while analysis overlay is open

---

### 3. AI Agent Panel (right sidebar — 297px wide)

Four stacked agent cards: **ANALYST → ECONOMIST → PROJECTOR → COACH**

#### Agent Card Design
- Full-height **Lottie animation** fills each card portrait area (`<dotlottie-player>`)
- **Per-agent gradient background**: radial glow of agent color fading to `#0d0d0d`
- Bottom overlay shows: role icon (Lucide) + agent name + status dot ("Speaking" / "Waiting")
- Audio wave bars animate on the active card (`ac-waves`)
- Inactive cards dimmed to `brightness(0.45)`

#### Speaking Highlight — Spinning Comet Border
- Active card gets a `::before` pseudo-element border using `conic-gradient`
- Uses `@property --border-angle` (animatable CSS custom property)
- Arc: bright agent color → 55% → 20% → transparent over ~100°, rest invisible
- Rotates 360° continuously at 2.4s/revolution — looks like a comet tracing the card edge
- Hollow center via `mask-composite: exclude` so card content is fully visible
- Inactive cards: no border

#### Lottie Animation Control
- Only the **active/speaking** agent's animation plays (`.play()`)
- All others are **stopped** (`.stop()`) when not their turn
- Switches on `activateAgent(idx)` — play/stop called per player element

#### Agent Definitions

| Agent | Color | Icon | Role |
|-------|-------|------|------|
| ANALYST | `#e8694a` | `scan-search` | Data Analysis |
| ECONOMIST | `#9b59b6` | `trending-up` | Behavioral Patterns |
| PROJECTOR | `#4a9eff` | `zap` | Future Projections |
| COACH | `#50c878` | `target` | Action Planning |

---

### 4. Narration Bar (bottom of canvas column)

Persistent bar below the canvas showing what the active agent is saying.

- **Avatar**: active agent's Lottie animation displayed in a circular frame, border color matches agent color
- **Wave bars**: 5 animated bars pulse while typing (pause when typing completes)
- **Agent name**: updates on switch
- **Typewriter text**: HTML-aware character-by-character typing at 22ms/char
  - Supports `<strong>` tags — bold rendered mid-sentence
  - Tokenizer handles open/close tags correctly during typing
- **Next button**: skip current typing → advance to next narration line → advance to next agent
- **Skip to Action button**: jump directly to Coach + trigger analysis

#### Narration Sequencing
Each agent has 3 narration lines. Flow:
`Analyst line 1 → 2 → 3 → Economist line 1 → 2 → 3 → Projector → Coach`

---

### 5. Financial Analysis Overlay

Triggered when a file is uploaded (navbar upload button or drag-drop).

#### Loading State
- 3 concentric pulsing rings animation
- Animated `...` dots in title
- 5 steps tick in with green ✓ checkmarks
- Orange gradient progress bar

#### Section A — The 5 Eye-Openers
Cards slide in from left, staggered 0.11s. Each: emoji + colored border + title + body.

| # | Insight | Color |
|---|---------|-------|
| 1 | Saved €0 in 3/4 months | `#e8694a` |
| 2 | €750 to India in one day | `#f0a060` |
| 3 | €303 CHF not invested | `#50c878` |
| 4 | Crypto = speculation not savings | `#f7931a` |
| 5 | €0/month for retirement | `#9b59b6` |

#### Section B — Stats Row
4 cards with CountUp animation: Total income €2,986 · Total spent €2,934 · Saved €32 · €29/day avg

#### Section C — Dual Charts (Chart.js)
- **Category spending** — vertical bar, 9 categories, 950ms grow animation
- **Monthly cash flow** — grouped bar, green income vs orange expense

#### Section D — Hidden Money / Leakage
6 cards in 3-col grid. Total redirectable: **€114/month**

| Item | Amount |
|------|--------|
| Temu impulse | €74 |
| Bolt deliveries | €11 |
| Apple subscriptions | €17 |
| Narvasen kiosk | €8 |
| Fast food | €14 |
| Crypto redirect | €30 |

#### Section E — Live Pension Calculator
- Line chart: green = start age 19, orange = start age 35, gradient fills
- Drag slider €25–€300/month → chart + cards + highlight all update live
- Formula: `FV = PMT × ((1+r)ⁿ − 1) / r × (1+r)` at 6% annual / 12 monthly
- At €50/month: age 19 → **€143,160** vs age 35 → **€47,290** (3× more)

#### Section F — Summary + Actions
- Formatted paragraphs with bold highlights
- Latvia 3rd pillar tax rebate (20% on up to €4,000/year)
- Action buttons: "Show me Latvia pension options ↗" / "Build my budget plan ↗"

---

### 6. Version Control & Auto-Snapshots

- **GitHub repo**: `Raghav-joshi21/finquest-independent-user`
- **Claude Code hook** (`.claude/settings.json`): fires on every `Stop` event
  - Checks for any unstaged/staged changes
  - If changes exist: `git add -A` → `git commit -m "snapshot: YYYY-MM-DD HH:MM:SS"` → `git push`
  - Works for all agents (Claude, antigravity, any other) — hook is project-level
- To revert: `git log --oneline` → `git checkout <hash> -- .`

---

## Color Palette

| Token | Value | Usage |
|-------|-------|-------|
| `--accent` | `#e8694a` | Brand orange, buttons, Analyst |
| `--bg-page` | `#2c2c2c` | Page background |
| `--bg-nav` | `#111111` | Navbar |
| `--bg-chat` | `#080808` | Canvas/chat area |
| `--bg-panel` | `#1e1e1e` | Right panel |
| `--bg-input` | `#161616` | Input fields |
| `--border` | `#2e2e2e` | Borders |
| Economist | `#9b59b6` | Purple |
| Projector | `#4a9eff` | Blue |
| Coach | `#50c878` | Green |
| Crypto | `#f7931a` | Orange accent |

---

## What's NOT Yet Wired (Frontend Only)
- [ ] Actual PDF parsing (needs backend — pdfjs or server-side)
- [ ] Real AI model API calls
- [ ] Latvia pension fund live data
- [ ] Budget plan builder
- [ ] User auth (Log in / Try free)
- [ ] Data persistence
- [ ] Dropdown menus for Product / Connectors nav items

---

## Running Locally

```bash
cd "independent user"
npm install
npm run dev      # nodemon — auto-restarts on server changes
# or
npm start        # plain node

# open http://localhost:6767
```

Livereload active — any change to `public/` auto-refreshes the browser.
