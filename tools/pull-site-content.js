/* Run by the "Website content" workflow: takes what was published in the ENZO admin (Website section) and writes
   content/site-blocks.json. Exits quietly and changes nothing if the admin cannot be reached or nothing changed. */
const fs = require('fs');
const url = process.env.SITE_CONTENT_URL || 'https://shop.enzolhr.com/api/site-content';
(async () => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (typeof d.version !== 'number' || !d.blocks || typeof d.blocks !== 'object') throw new Error('unexpected answer');
    const next = JSON.stringify({ version: d.version, blocks: d.blocks }, null, 2) + '\n';
    let now = ''; try { now = fs.readFileSync('content/site-blocks.json', 'utf8'); } catch (e) {}
    if (now === next) { console.log('Website content unchanged (version ' + d.version + ').'); return; }
    fs.writeFileSync('content/site-blocks.json', next);
    console.log('Website content updated to version ' + d.version + '.');
  } catch (e) { console.log('ENZO admin not reachable (' + e.message + '); keeping the current content.'); }
})();
