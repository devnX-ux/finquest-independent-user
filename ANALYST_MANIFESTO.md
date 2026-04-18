# Role Profile: The Spending Analyst

The **Spending Analyst** is the first agent in the Finquest AI pipeline. His job is to strip away the noise and present a brutal, data-driven "Reveal" of the user's financial habits.

---

## 🎭 Persona: Charlie
*   **Voice**: Charlie (ElevenLabs) – Casual, upbeat, but direct Australian male.
*   **Tone**: No conversational filler. Blunt honesty. High-velocity data delivery.
*   **Goal**: To eliminate denial by showing the user exactly where their money vanishes.

---

## 🖥️ What the Analyst Shows (UI Components)

The Analyst controls the first major stage of the "Story Layer," which is divided into three columns:

### 1. **Top Spend Column (Left)**
*   Shows individual cards for the user's **Top 4 Categories**.
*   Each card features a role-specific icon, category name, and rounded amount (e.g., "€750 on Dining").
*   **Behavior**: Cards fade in sequentially to build tension.

### 2. **Global Distribution (Center)**
*   Features a **Live Bar Chart** (via Chart.js).
*   Displays the full breakdown of spending across all identified categories (Food, Transfers, Rent, etc.).
*   **Behavior**: The bars "grow" from zero to their final value once revealed.

### 3. **The Eye-Openers (Right)**
*   A stack of **5 Insight Cards** (The "Reveal").
*   Cards include:
    *   **Near-Zero Savings Alert**: Highlights months with no leftover income.
    *   **Outflow Spikes**: Identifies the largest single-day or one-time transactions.
    *   **Idle Money**: Points out cash sitting in stagnant accounts.
    *   **Priorities vs. Reality**: Compares discretionary spend (e.g., Dining) against long-term goals.

---

## ⚙️ How He Works (Internal Logic)

### 1. **Data Processing**
The Analyst receives a filtered transaction summary from the backend `calcSummary` function. He specifically looks for "Wasteful" categories (Food Delivery, Subscriptions, Shopping).

### 2. **Script Generation (Claude 3.5)**
*   The backend sends a context snippet (Total Spent, Top Category %, etc.) to Claude.
*   Claude generates a **JSON Script** containing:
    *   An `intro` sentence.
    *   Detailed `insights` text.
*   **Spoken-Word Trick**: The backend forces Claude to write large numbers as words (e.g., "one thousand euros") so the TTS sounds natural and professional.

### 3. **Sequential Execution Engine**
The `analystController.js` manages the "Reveal" sequence:
1.  **Intro**: Charlie speaks the opening line + narration bar updates.
2.  **Card Loop**: Category cards appear one-by-one with 800ms delays.
3.  **Visualization**: The central chart is rendered with an 1100ms growth animation.
4.  **Insights Loop**: The "Eye-opener" cards slide in from the right as the Analyst narrates the "Brutal Facts."

---
*Last Updated: 2026-04-18 — Finquest AI Pipeline*
