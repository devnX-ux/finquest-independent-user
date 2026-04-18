require('dotenv').config({ override: true });
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const demoPayload = require('../config/demo-payload');

const EL_URL = 'https://api.elevenlabs.io/v1';
const EL_KEY = process.env.ELEVENLABS_API_KEY;

const AGENT_VOICES = {
  'spending-analyst': 'IKne3meq5aSn9XLyUdCD', // Charlie
  'economist': 'bIH9z6mS1uzLqXBh9yG2',      // Will
  'strategist': 'TX3LPaxmHKxFdv7VOQHJ',     // Liam
  'behaviorist': 'XrExE9yKIg1WjnnlVkGX'      // Matilda
};

async function precache() {
    const outputBase = path.join(__dirname, '..', 'public', 'audio', 'demo');
    if (!fs.existsSync(outputBase)) fs.mkdirSync(outputBase, { recursive: true });

    const tasks = [];

    // Analyst
    const a = demoPayload.analyst;
    tasks.push({ id: 'spending-analyst', text: a.intro });
    a.topCategories.forEach((c, i) => {
        if (i === 0) tasks.push({ id: 'spending-analyst', text: `You are spending over ${c.amount} euros a month on ${c.name}` });
    });
    tasks.push({ id: 'spending-analyst', text: "This is exactly where your money is actually going. It's not where you think." });
    tasks.push({ id: 'spending-analyst', text: a.leakageTableNarration });
    tasks.push({ id: 'spending-analyst', text: a.heatmapNarration });
    a.insights.forEach((ins, i) => {
        const text = i === 0 ? "You need to see this clearly. " + ins.description : ins.description;
        tasks.push({ id: 'spending-analyst', text });
    });

    // Economist
    tasks.push({ id: 'economist', text: demoPayload.economist.intro });
    tasks.push({ id: 'economist', text: demoPayload.economist.povertyNarration });
    tasks.push({ id: 'economist', text: demoPayload.economist.taxReliefNarration });
    tasks.push({ id: 'economist', text: demoPayload.economist.peerNarration });
    tasks.push({ id: 'economist', text: demoPayload.economist.latvijaNarration });
    tasks.push({ id: 'economist', text: demoPayload.economist.insight });

    // Strategist
    tasks.push({ id: 'strategist', text: demoPayload.strategist.intro });
    tasks.push({ id: 'strategist', text: demoPayload.strategist.redirectNarration });
    tasks.push({ id: 'strategist', text: demoPayload.strategist.commitmentNarration });
    tasks.push({ id: 'strategist', text: demoPayload.strategist.cta });

    // Behaviorist
    tasks.push({ id: 'behaviorist', text: demoPayload.behaviorist.reframeNarration });

    console.log(`🎤 Starting precache for ${tasks.length} audio snippets...`);

    for (const task of tasks) {
        const agentId = task.id;
        const text = task.text;
        const filename = text.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30) + '.mp3';
        const dir = path.join(outputBase, agentId);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const filePath = path.join(dir, filename);

        if (fs.existsSync(filePath)) {
            console.log(`⏩ Skipping (exists): ${filename}`);
            continue;
        }

        console.log(`🔊 Generating: ${filename} (${agentId})`);
        try {
            const voiceId = AGENT_VOICES[agentId];
            const response = await axios({
                method: 'POST',
                url: `${EL_URL}/text-to-speech/${voiceId}`,
                headers: {
                    'Accept': 'audio/mpeg',
                    'Content-Type': 'application/json',
                    'xi-api-key': EL_KEY
                },
                data: { 
                    text, 
                    model_id: 'eleven_multilingual_v2', 
                    voice_settings: { stability: 0.4, similarity_boost: 0.8 },
                    optimize_streaming_latency: 0 
                },
                responseType: 'arraybuffer'
            });
            fs.writeFileSync(filePath, response.data);
        } catch (err) {
            console.error(`❌ Failed ${filename}:`, err.message);
        }
    }

    console.log('✅ Pre-caching complete.');
}

precache();
