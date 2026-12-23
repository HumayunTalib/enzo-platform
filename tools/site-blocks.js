/* Applies content published in the ENZO admin (Website section) to the pages.
   content/site-blocks.json is written only by the "Website content" workflow, which takes it from the admin.
   Run by build.js after the partials are synced, so it runs on every build.

   Blocks:
     announcement      { text, link, link_text }      a slim bar at the bottom of every page; empty text = no bar
     hero              { kicker, headline, lead }     the home page banner; headline lines split on new lines
     meta:<page path>  { title, description }         search title and description of one page
     menu              { items: [{ label, link, hidden }], cta_text, cta_link, cta_off }
                                                      the top menu, the phone menu and the header button on every page
     switches          { hide: [home section ids] }   home page sections switched off (they stay in the page, hidden)

   Turning a block off puts back what the page had before. content/site-originals.json keeps, for each page we changed,
   the page's own text and what we put in; if the page has since been edited or regenerated, its new text is kept. */
const fs = require('fs'), path = require('path');
const BLOCKS = 'content/site-blocks.json', ORIG = 'content/site-originals.json';

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeLink = u => /^(\/[a-z0-9\-./?=&#%_]*|https:\/\/[^\s"<>]+)$/i.test(String(u || '')) ? String(u) : '';

function fileFor(p) {
  if (!/^\/(([a-z0-9-]+\/)*([a-z0-9-]+\.html)?)?$/.test(p) || p.includes('..')) return null;
  const f = p === '/' ? 'index.html' : p.endsWith('/') ? p.slice(1) + 'index.html' : p.slice(1);
  return fs.existsSync(f) ? f : null;
}

// the meta fields we manage, each as [find regex, replacement builder]
const META = {
  title: [/<title>([\s\S]*?)<\/title>/, v => '<title>' + v + '</title>'],
  description: [/<meta name="description" content="([^"]*)">/, v => '<meta name="description" content="' + v + '">'],
  og_title: [/<meta property="og:title" content="([^"]*)">/, v => '<meta property="og:title" content="' + v + '">'],
  og_description: [/<meta property="og:description" content="([^"]*)">/, v => '<meta property="og:description" content="' + v + '">'],
  tw_title: [/<meta name="twitter:title" content="([^"]*)">/, v => '<meta name="twitter:title" content="' + v + '">'],
  tw_description: [/<meta name="twitter:description" content="([^"]*)">/, v => '<meta name="twitter:description" content="' + v + '">']
};
const readFields = (html, keys) => Object.fromEntries(keys.map(k => [k, ((html.match(META[k][0]) || [])[1])]));
function writeFields(html, vals) {
  for (const [k, v] of Object.entries(vals)) if (v !== undefined && META[k][0].test(html)) html = html.replace(META[k][0], () => META[k][1](v));
  return html;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* The menu and the home switches. The ENZO admin (worker/src/site-render.js in enzo-shop) has the same two functions
   for its preview: keep them the same. */
const HOME_SECTIONS = ['qualities', 'products', 'orders', 'stock', 'model', 'story', 'contact'];
function menuParts(m) {
  const items = (m && m.items || []).filter(i => i && !i.hidden && i.label && safeLink(i.link));
  if (!items.length) return null;   // no menu set: the page keeps the partial's own
  const a = (i, cls) => '<a href="' + esc(safeLink(i.link)) + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(i.label) + '</a>';
  const cta = !m.cta_off && m.cta_text && safeLink(m.cta_link) ? { label: m.cta_text, link: m.cta_link } : null;
  return {
    menu: '\n' + items.map(i => '      ' + a(i) + '\n').join('') + '    ',
    'menu-mobile': '\n' + items.map(i => '  ' + a(i) + '\n').join('') + (cta ? '  ' + a(cta, 'btn btn-primary btn-block') + '\n' : ''),
    'menu-cta': cta ? a(cta, 'btn btn-primary header-cta') : ''
  };
}
function switchesStyle(s) {
  const ids = HOME_SECTIONS.filter(x => s && Array.isArray(s.hide) && s.hide.includes(x));
  return ids.length ? '<style>' + ids.map(x => '#' + x).join(',') + '{display:none!important}</style>' : '';
}
function applyMenu(html, parts) {
  if (!parts) return html;
  for (const k of Object.keys(parts)) {
    const re = new RegExp('(<!--#' + k + '-->)[\\s\\S]*?(<!--/#' + k + '-->)');
    if (re.test(html)) html = html.replace(re, (x, o, c) => o + parts[k] + c);
  }
  return html;
}

// one managed spot in one file: put `want` in (or the original back when want is null), remembering the original
function manage(orig, id, current, want, write) {
  const rec = orig[id];
  if (want) {
    const original = rec && same(current, rec.applied) ? rec.original : current;   // page changed since? its text is the new original
    orig[id] = { original, applied: want };
    if (!same(current, want)) write(want);
  } else if (rec) {
    if (same(current, rec.applied)) write(rec.original);   // only undo our own text
    delete orig[id];
  }
}

function apply() {
  let blocks = {};
  try { blocks = JSON.parse(fs.readFileSync(BLOCKS, 'utf8')).blocks || {}; } catch (e) { /* nothing published yet */ }
  let orig = {};
  try { orig = JSON.parse(fs.readFileSync(ORIG, 'utf8')); } catch (e) {}
  const before = JSON.stringify(orig);
  const pending = {};   // file -> html
  const get = f => pending[f] !== undefined ? pending[f] : (pending[f] = fs.readFileSync(f, 'utf8'));
  const changed = new Set();

  // page titles and descriptions
  const metaPages = new Set([...Object.keys(blocks).filter(k => k.startsWith('meta:')), ...Object.keys(orig).filter(k => k.startsWith('meta:'))].map(k => k.slice(5)));
  for (const p of metaPages) {
    const f = fileFor(p); if (!f) continue;
    const b = blocks['meta:' + p], html = get(f);
    const keys = Object.keys(META).filter(k => META[k][0].test(html));
    const current = readFields(html, keys);
    let want = null;
    if (b && (b.title || b.description)) {
      want = { ...current };
      if (b.title) { const t = esc(b.title); for (const k of ['title', 'og_title', 'tw_title']) if (k in want) want[k] = t; }
      if (b.description) { const d = esc(b.description); for (const k of ['description', 'og_description', 'tw_description']) if (k in want) want[k] = d; }
    }
    manage(orig, 'meta:' + p, current, want, v => { pending[f] = writeFields(get(f), v); changed.add(f); });
  }

  // home page banner, between <!--#hero-x--> markers in index.html
  if (fs.existsSync('index.html')) {
    const h = blocks.hero || {}, parts = {
      kicker: h.kicker ? '<span class="hx-dot" aria-hidden="true"></span>' + esc(h.kicker) : null,
      headline: h.headline ? String(h.headline).split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => '<span class="hx-l">' + esc(l) + '</span>').join(' ') : null,
      lead: h.lead ? esc(h.lead) : null
    };
    for (const k of Object.keys(parts)) {
      const re = new RegExp('(<!--#hero-' + k + '-->)([\\s\\S]*?)(<!--/#hero-' + k + '-->)');
      const m = get('index.html').match(re); if (!m) continue;
      manage(orig, 'hero:' + k, m[2], parts[k], v => { pending['index.html'] = get('index.html').replace(re, (a, x, y, z) => x + v + z); changed.add('index.html'); });
    }
  }

  // home page switches
  if (fs.existsSync('index.html')) {
    const re = /<!--#home-switches-->[\s\S]*?<!--\/#home-switches-->/, html = get('index.html');
    if (re.test(html)) {
      const next = html.replace(re, '<!--#home-switches-->' + switchesStyle(blocks.switches) + '<!--/#home-switches-->');
      if (next !== html) { pending['index.html'] = next; changed.add('index.html'); }
    }
  }
  const menu = menuParts(blocks.menu);

  // announcement bar, between <!--#announcement--> markers that the footer partial puts on every page
  const a = blocks.announcement || {};
  const link = safeLink(a.link);
  const bar = a.text ? '<style>body{padding-bottom:48px}</style><div class="enzo-announce" role="region" aria-label="Announcement" style="position:fixed;left:0;right:0;bottom:0;z-index:90;background:#1E3585;color:#fff;font-size:14px;line-height:1.4;padding:12px 16px;text-align:center">' +
    esc(a.text) + (link ? ' <a href="' + esc(link) + '" style="color:#fff;font-weight:600;text-decoration:underline">' + esc(a.link_text || 'Read more') + '</a>' : '') + '</div>' : '';
  const SKIP = ['node_modules', 'dist', 'queue', 'assets', 'content', 'docs', 'data', 'css', 'js'];
  (function walk(dir) {
    for (const n of fs.readdirSync(dir)) {
      const p = dir === '.' ? n : path.join(dir, n), st = fs.statSync(p);
      if (st.isDirectory()) { if (!SKIP.includes(n) && n[0] !== '.') walk(p); continue; }
      if (!n.endsWith('.html')) continue;
      const html = get(p), re = /<!--#announcement-->[\s\S]*?<!--\/#announcement-->/;
      if (!re.test(html)) { delete pending[p]; continue; }
      const next = applyMenu(html.replace(re, '<!--#announcement-->' + bar + '<!--/#announcement-->'), menu);
      if (next !== html) { pending[p] = next; changed.add(p); } else if (!changed.has(p)) delete pending[p];
    }
  })('.');

  for (const f of changed) fs.writeFileSync(f, pending[f]);
  if (JSON.stringify(orig) !== before) fs.writeFileSync(ORIG, JSON.stringify(orig, null, 2) + '\n');
  console.log('site content → ' + changed.size + ' page(s) changed' + (Object.keys(blocks).length ? '' : ' (nothing published)'));
}

module.exports = { apply, fileFor, esc, safeLink, menuParts, switchesStyle, applyMenu, HOME_SECTIONS };
if (require.main === module) apply();
