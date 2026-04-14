# FutureMe Finance 💰

**Voice AI experience that encourages young people to start saving for retirement.**

Built for RTU Riga hackathon - demonstrates how AI can make pension savings emotionally compelling through conversational, personalized interactions.

## 🎯 What it does

1. **Upload** your bank statement (Revolut PDF)
2. **Listen** as 4 AI agents analyze YOUR spending
3. **See** synchronized visualizations with your actual numbers
4. **Take action** - redirects to pension provider (Indexo)

## 🎭 The 4 Agents

| Agent | Voice | Purpose |
|-------|-------|---------|
| 📊 Analyst | ash | Reveals your actual spending patterns |
| 🧠 Economist | coral | Explains WHY this happens (psychology) |
| 🚀 Projector | echo | Shows compound interest magic |
| 💪 Coach | shimmer | Gets you to take action |

## 🔧 Setup

### 1. Install dependencies
```bash
cd futureme-finance
npm install
```

### 2. Add your OpenAI API key
```bash
cp .env.example .env
# Edit .env and add your key:
# OPENAI_API_KEY=sk-your-key-here
```

### 3. Run the server
```bash
npm start
```

### 4. Open in browser
```
http://localhost:6767
```

## 🔑 Requirements

- **OpenAI API key** with Realtime API access
- **Node.js** 18+
- **Modern browser** (Chrome/Firefox/Safari)
- **Microphone** for voice interaction

## 📁 Project Structure

```
futureme-finance/
├── server.js           # Main server + OpenAI proxy
├── package.json        # Dependencies
├── .env.example        # Environment template
└── public/
    ├── index.html      # Main UI
    ├── css/
    │   ├── main.css          # Layout & components
    │   └── visualizations.css # All 16 visual types
    └── js/
        ├── main.js           # Client WebSocket & audio
        └── visualizations.js # Visualization engine
```

## 🎨 Visualizations

Each agent triggers synced visuals based on keywords:

- **Analyst**: Big numbers, merchant cards, yearly explosion
- **Economist**: Brain signals, dopamine bar, energy chart
- **Projector**: Growth chart, free money split, burger→money
- **Coach**: Future self, tiny action, tax bonus, CTA button

## 💡 Key Features

- **Real data injection** - agents use YOUR actual spending numbers
- **Keyword-triggered visuals** - synced to speech in real-time
- **Agent handoffs** - smooth transitions between agents
- **Voice interaction** - respond naturally with microphone
- **Latvia-specific** - 20% tax rebate messaging

## 🚀 Demo Mode

Click "Use demo data" to skip PDF upload and use sample numbers:
- €87/month discretionary spending
- Hesburger €47, Wolt €26, Bolt Food €14

## 🔊 How the Voice Works

1. Client connects to `/realtime` WebSocket
2. Server proxies to OpenAI Realtime API
3. Each agent has custom prompt with YOUR numbers injected
4. Audio streams back as PCM16, played in browser
5. Transcripts trigger synchronized visualizations

## 📄 License

MIT - Built for RTU Riga hackathon 2026
