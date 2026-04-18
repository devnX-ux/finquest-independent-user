console.log("Connecting to websocket...");
const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:7777/realtime');

ws.on('open', () => {
  console.log("Connected. Sending pipeline.start");
  ws.send(JSON.stringify({
    type: 'pipeline.start',
    transactionData: { cashFlow: [], categories: [], totalSpent: 100 }
  }));
});

ws.on('message', (data) => {
  console.log("Received:", JSON.parse(data).type);
});

ws.on('error', (err) => {
  console.error("WS error:", err);
});
