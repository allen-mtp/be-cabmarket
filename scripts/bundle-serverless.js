const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const API_DIR = path.join(ROOT, 'api');

if (!fs.existsSync(API_DIR)) fs.mkdirSync(API_DIR, { recursive: true });

esbuild.buildSync({
  entryPoints: [path.join(ROOT, 'src', 'serverless.ts')],
  bundle: true,
  platform: 'node',
  target: 'node24',
  outfile: path.join(API_DIR, 'index.js'),
  external: [],
  format: 'cjs',
  minify: false,
  sourcemap: false,
});

// Read the bundled file and find the handler function
let bundle = fs.readFileSync(path.join(API_DIR, 'index.js'), 'utf-8');

// esbuild wraps ESM default export via __export({ default: () => handler })
// and sets module.exports = __toCommonJS(serverless_exports)
// Find the handler function and expose it directly as module.exports
const handlerMatch = bundle.match(/async function handler\d*\(req,\s*res\)\s*\{([\s\S]*?)\n\}/);
if (handlerMatch) {
  const handlerFunc = handlerMatch[0];
  // Remove the ESM wrapping and directly export the handler
  bundle = bundle.replace(
    /module\.exports = __toCommonJS\(serverless_exports\);/,
    `module.exports = ${handlerFunc};`
  );
}

fs.writeFileSync(path.join(API_DIR, 'index.js'), bundle);
console.log('[esbuild] Bundled serverless handler → api/index.js');
console.log('[esbuild] Size:', (fs.statSync(path.join(API_DIR, 'index.js')).size / 1024 / 1024).toFixed(1), 'MB');