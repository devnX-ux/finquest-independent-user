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
| Fonts | System stack (`-apple-system`, Segoe UI, Roboto) |
| Dev restart | nodemon |

---

## Project Structure

```
independent user/
├── server.js                  Express + livereload server (port 6767)
├── package.json
└── public/
    ├── index.html             Main page
    ├── css/
    │   └── style.css          All styles (~850 lines)
    └── js/
        ├── main.js            Interactive behaviors (canvas, upload, video)
        └── analysis.js        Financial analysis engine + Chart.js rendering
```

---

## UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  NAVBAR                                                         │
│  [Independent User]  Product ▾  Connectors ▾  Pricing  🌙  Log in  [Try free] │
└─────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────┐  ┌───────────────────────┐
│                                    │  │  VIDEO CALL CARD      │
│                                    │  │  ● LIVE  Video Call   │
│   CANVAS  (interactive dots grid)  │  │  ┌─────────────────┐  │
│                                    │  │  │  16:9 viewport  │  │
│   — dots react to mouse cursor     │  │  │  camera feed    │  │
│   — dots drift toward cursor       │  │  └─────────────────┘  │
│   — glow effect on hover           │  │    [🎤]   [📹]        │
│                                    │  ├───────────────────────┤
│   When PDF uploaded:               │  │  AI ANALYSIS PANEL    │
│   → Analysis overlay appears here  │  │  ┌─────────────────┐  │
│                                    │  │  │ Drop files here │  │
│  [Finquest ai V4.8]   ✳ Thinking.. │  │  └─────────────────┘  │
└────────────────────────────────────┘  │  AI Model selector    │
                                        │  Prompt textarea      │
                                        │  [Run Analysis →]     │
                                        │  Quick Prompts        │
                                        └───────────────────────┘
```

---

## Features Built

### 1. Navbar
- **Independent User** pill button (accent orange `#e8694a`)
- Product / Connectors dropdowns with chevron icons
- Pricing link
- Dark mode toggle (moon icon via Lucide)
- Log in (ghost) + Try free (white filled) buttons

---

### 2. Interactive Dots Canvas
- `<canvas>` fills the entire chat area
- Grid of dots spaced 28px apart
- On **mousemove**: dots within 110px radius brighten and drift toward cursor
- Smooth easing via `requestAnimationFrame`
- `ResizeObserver` keeps grid responsive on window resize
- Dots continue running in background during analysis overlay

---

### 3. Video Call Card (top of right sidebar)
- **16:9 aspect ratio** viewport
- Pulsing orange **LIVE** dot indicator
- **Camera button** — requests `getUserMedia`, streams to `<video>` element
  - Toggles `video` ↔ `video-off` Lucide icon
  - Red tint when camera off
- **Mic button** — toggles audio track enabled/disabled
  - Toggles `mic` ↔ `mic-off` Lucide icon
  - Red tint when muted
- PiP self-view thumbnail (bottom-right of viewport) when camera active
- Placeholder silhouette shown when camera off
- Icons from **Lucide** library — clean 1.8px stroke weight

---

### 4. AI Analysis Panel (right sidebar, below video)
**Width: 286px** (220 × 1.3 = 30% wider than original)

Sections (top to bottom):
- **Panel header** — "AI Analysis" title + V4.8 badge
- **Upload zone** — drag & drop or click; accepts `.pdf .csv .xlsx .xls .txt`
  - Shows uploaded file list with icon (color-coded by type), name, size, remove button
  - **Triggers financial analysis on first file upload**
- **AI Model selector** — GPT-4o / GPT-4 Turbo / Claude 3.5 Sonnet / Gemini 1.5 Pro / LLaMA 3.1 70B
- **Prompt textarea** — with live character counter
- **Run Analysis button** (orange) — ready to wire to backend
- **Quick Prompts** — 4 preset buttons that fill textarea:
  - Summarize insights
  - Extract financials
  - Find risks
  - Executive summary

---

### 5. Financial Analysis Overlay (appears on canvas when PDF uploaded)

Triggered automatically when a file is added to the upload zone.

#### Loading State
- 3 concentric pulsing rings animation
- Animated `...` dots in title
- 5 steps tick in with green ✓ checkmarks:
  1. Extracting transactions
  2. Categorizing spending patterns
  3. Detecting leakage & waste
  4. Calculating pension projections
  5. Generating eye-openers
- Orange gradient progress bar

#### Section A — The 5 Eye-Openers
Cards slide in from left with staggered delay (0.11s each).
Each card has: emoji · colored left border · bold title · body text

| # | Insight | Color |
|---|---------|-------|
| 1 | Saved €0 in 3/4 months | `#e8694a` |
| 2 | €750 to India in one day | `#f0a060` |
| 3 | €303 CHF not invested | `#50c878` |
| 4 | Crypto = speculation not savings | `#f7931a` |
| 5 | €0/month for retirement | `#9b59b6` |

#### Section B — Stats Row (4 cards, CountUp animation)
- Total income: **€2,986**
- Total spent: **€2,934** ← highlighted orange
- Saved: **€32**
- Per day average: **€29**

#### Section C — Dual Charts (Chart.js)
- **Category spending** — vertical bar chart, 9 categories, each in distinct color, 950ms grow animation
- **Monthly cash flow** — grouped bar chart, green income vs orange expense per month

#### Section D — Hidden Money / Leakage
6 cards in 3-column grid showing redirectable spend:

| Item | Amount |
|------|--------|
| Temu impulse buys | €74 |
| Bolt deliveries | €11 |
| Apple subscriptions | €17 |
| Narvasen kiosk | €8 |
| Fast food | €14 |
| Crypto (redirect risk) | €30 |
| **Total redirectable** | **€114/month** |

#### Section E — Live Pension Calculator
- Line chart: **green** = start now (age 19), **orange** = start at 35
- Gradient fill under each curve
- **Drag slider** €25 → €300/month → chart + result cards + insight text all update live
- Compound interest formula: `FV = PMT × ((1+r)ⁿ − 1) / r × (1+r)`
- Rate: 6% annual / 12 monthly
- Result cards show final value + total invested for each scenario
- Highlight box: shows multiplier and cost-of-waiting in €

*Example at €50/month:*
- Start age 19 → **€143,160** at 65 (invested €27,600)
- Start age 35 → **€47,290** at 65 (invested €18,000)
- **3.0× more money** by starting 16 years earlier

#### Section F — Summary Text
Formatted paragraphs with bold highlights. Covers:
- Shocking savings stat
- The hidden money finding
- Retirement math breakdown
- Latvia 3rd pillar tax rebate (20% on up to €4,000/year)

#### Action Buttons
- "Show me Latvia pension options ↗"
- "Build my budget plan ↗"

---

## Color Palette

| Token | Value | Usage |
|-------|-------|-------|
| `--accent` | `#e8694a` | Brand orange, buttons, highlights |
| `--bg-page` | `#2c2c2c` | Page background |
| `--bg-nav` | `#111111` | Navbar |
| `--bg-chat` | `#080808` | Canvas/chat area |
| `--bg-panel` | `#1e1e1e` | Right panel |
| `--bg-input` | `#161616` | Input fields |
| `--border` | `#2e2e2e` | Borders |
| Green | `#50c878` | Pension growth, positive |
| Orange | `#f7931a` | Crypto indicator |

---

## What's NOT Yet Wired (Frontend Only)
- [ ] Actual PDF parsing (needs backend — pdfjs or server-side)
- [ ] Real AI model API calls (Run Analysis button logs to console)
- [ ] Video call signaling (WebRTC peer connection)
- [ ] Latvia pension fund data (static placeholder)
- [ ] Budget plan builder
- [ ] User auth (Log in / Try free)
- [ ] Data persistence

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

Livereload is active — any change to `public/` auto-refreshes the browser.
