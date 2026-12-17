/* Tells Bing, Yandex and other IndexNow search engines which pages changed.
 * Usage: node tools/indexnow.js <from-commit> <to-commit>
 * Only URLs listed in sitemap.xml are sent. The key file sits at the site root. */
var cp = require('child_process'), fs = require('fs');
var KEY = '57037333fb72e7f67e49ad4c93b3b472', HOST = 'enzolhr.com', BASE = 'https://' + HOST;
var from = process.argv[2], to = process.argv[3] || 'HEAD';
var files;
try {
  files = cp.execSync('git diff --name-only ' + (from && !/^0+$/.test(from) ? from + ' ' : 'HEAD~1 ') + to).toString().split('\n').filter(Boolean);
} catch (e) { console.log('IndexNow: could not read changed files'); process.exit(0); }
var inMap = {};
[...fs.readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].forEach(function (m) { inMap[m[1]] = 1; });
var all = process.env.ALL === '1' || files.some(function (f) { return /^(partials\/|css\/|output\.css)/.test(f); });
var urls = all ? Object.keys(inMap) : files.map(function (f) {
  if (f === 'index.html') return BASE + '/';
  if (/\/index\.html$/.test(f)) return BASE + '/' + f.replace(/index\.html$/, '');
  if (/\.html$/.test(f)) return BASE + '/' + f;
  return null;
}).filter(function (u) { return u && inMap[u]; });
if (!urls.length) { console.log('IndexNow: no sitemap pages changed'); process.exit(0); }
fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: BASE + '/' + KEY + '.txt', urlList: urls.slice(0, 10000) })
}).then(function (r) { console.log('IndexNow', r.status, urls.length + ' URL(s)'); })
  .catch(function (e) { console.log('IndexNow failed:', e.message); });
