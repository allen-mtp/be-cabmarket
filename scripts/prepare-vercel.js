const fs = require('fs');
const path = require('path');

const API_DIR = path.join(__dirname, '..', 'api');

// Clean and recreate api directory
if (fs.existsSync(API_DIR)) {
  fs.rmSync(API_DIR, { recursive: true, force: true });
}
fs.mkdirSync(API_DIR, { recursive: true });

// Copy dist into api/dist
const distDir = path.join(__dirname, '..', 'dist');
const apiDistDir = path.join(API_DIR, 'dist');
fs.cpSync(distDir, apiDistDir, { recursive: true });

// Create serverless handler: api/index.js
const handlerContent = `const { createApp } = require('./dist/app.js');
const { connectDB } = require('./dist/config/db.js');

const app = createApp();
let isConnected = false;

module.exports = async function handler(req, res) {
  if (!isConnected) {
    await connectDB();
    isConnected = true;
  }

  return new Promise((resolve, reject) => {
    app(req, res, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
};`;

fs.writeFileSync(path.join(API_DIR, 'index.js'), handlerContent);

// Create .vc-config.json to prevent api/dist/** from being treated as functions
// Vercel treats every .js file in api/ as a separate function.
// We need only api/index.js to be the function.
// Solution: place dist files NOT in api/, but Vercel won't bundle them if they're outside.
// Alternative: use a vercel.json function config with "maxDuration" on non-handler files (doesn't exclude them).

// Actually, the right approach: mark api/dist/** as static with .vc-config.json
// Create static config for dist files
const vcConfig = { static: true };
fs.writeFileSync(path.join(apiDistDir, '.vc-config.json'), JSON.stringify(vcConfig, null, 2));

console.log('[Vercel] Prepared api/ directory for serverless deployment');