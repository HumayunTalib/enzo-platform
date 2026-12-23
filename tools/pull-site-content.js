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
    await photos(d.photos);
    const next = JSON.stringify({ version: d.version, blocks: d.blocks }, null, 2) + '\n';
    let now = ''; try { now = fs.readFileSync('content/site-blocks.json', 'utf8'); } catch (e) {}
    if (now === next) { console.log('Website content unchanged (version ' + d.version + ').'); return; }
    fs.writeFileSync('content/site-blocks.json', next);
    console.log('Website content updated to version ' + d.version + '.');
  } catch (e) { console.log('ENZO admin not reachable (' + e.message + '); keeping the current content.'); }
})();

/* Home photos chosen in the admin's photo library: kept here as assets/cms/site-<id>.webp so the site never loads
   anything from the admin. A photo that cannot be fetched is skipped, and the page keeps its own photo in that spot;
   photos no longer used are removed. */
async function photos(ids) {
  const dir = 'assets/cms', want = new Set((Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0));
  fs.mkdirSync(dir, { recursive: true });
  for (const id of want) {
    const f = dir + '/site-' + id + '.webp';
    if (fs.existsSync(f)) continue;
    try {
      const r = await fetch(new URL('/api/img/' + id + '.webp', url), { signal: AbortSignal.timeout(20000) });
      const b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || b.length > 3000000 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') throw new Error('HTTP ' + r.status);
      fs.writeFileSync(f, b);
      console.log('photo ' + id + ' saved');
    } catch (e) { console.log('photo ' + id + ' not fetched (' + e.message + '); the page keeps its own photo there.'); }
  }
  for (const n of fs.readdirSync(dir)) {
    const m = n.match(/^site-(\d+)\.webp$/);
    if (m && !want.has(Number(m[1]))) fs.rmSync(dir + '/' + n);
  }
}
