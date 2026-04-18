const fs = require('fs');
console.log("Checking server.js syntax...");
try {
  require('./server.js');
} catch (e) {
  console.log("Error loading server.js:", e.message);
}
