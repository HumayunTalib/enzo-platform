/* Applies dated wording changes from data/scheduled-swaps.json. Called at the start of build.js.
 *   node tools/scheduled-swaps.js                 apply everything due today (UTC)
 *   SWAP_DATE=2026-12-25 node tools/scheduled-swaps.js   pretend it is that date (testing)
 * Edits page files and their sources (data/, tools/, partials/, content/, queue/) so the
 * generators keep the new wording. Skips dist/, node_modules/, docs/ and .git/. */
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const today = process.env.SWAP_DATE || new Date().toISOString().slice(0, 10);
const cfgPath = path.join(root, 'data', 'scheduled-swaps.json');
if (!fs.existsSync(cfgPath)) return;
const due = JSON.parse(fs.readFileSync(cfgPath, 'utf8')).swaps.filter(s => s.date <= today);
if (due.length) {
  const SKIP = new Set(['dist', 'node_modules', 'docs', '.git', '.github', 'assets']);
  const files = [];
  (function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(e => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p); }
      else if (/\.(html|js|json)$/.test(e.name) && e.name !== 'scheduled-swaps.json') files.push(p);
    });
  })(root);
  due.forEach(s => {
    let changed = 0;
    files.forEach(f => {
      let t = fs.readFileSync(f, 'utf8'); const before = t;
      s.pairs.forEach(([a, b]) => { t = t.split(a).join(b); });
      if (t !== before) { fs.writeFileSync(f, t); changed++; }
    });
    if (changed) console.log('scheduled swap "' + s.label + '" → ' + changed + ' files');
  });
}
