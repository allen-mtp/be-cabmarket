const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith('.js')) {
      let content = fs.readFileSync(full, 'utf-8');
      // Strip .js from require() and from "" imports
      content = content.replace(/require\(["'](.+?)\.js["']\)/g, "require('$1')");
      content = content.replace(/from\s+["'](.+?)\.js["']/g, "from '$1'");
      fs.writeFileSync(full, content);
    }
  }
}

walk(DIST);
console.log('[postbuild] Removed .js extensions from dist/');