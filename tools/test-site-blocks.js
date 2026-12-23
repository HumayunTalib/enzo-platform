/* Test for tools/site-blocks.js: on a throw-away copy of the site, publish an announcement, a home banner and a page
   title, check the pages, then turn them all off and check every page is exactly as before.
     node tools/test-site-blocks.js */
const fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
const src = path.resolve(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'enzo-site-'));
let pass = 0, failed = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { failed++; console.log('  FAIL ' + n + (x !== undefined ? '  → ' + String(x).slice(0, 200) : '')); } };
const sh = cmd => execSync(cmd, { cwd: tmp, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
for (const f of execSync('git ls-files', { cwd: src }).toString().split('\n').filter(Boolean)) {
  fs.mkdirSync(path.join(tmp, path.dirname(f)), { recursive: true }); fs.copyFileSync(path.join(src, f), path.join(tmp, f));
}
sh('git init -q && git add -A && git -c user.name=t -c user.email=t@t commit -qm base');
const read = f => fs.readFileSync(path.join(tmp, f), 'utf8');
const publish = blocks => { fs.writeFileSync(path.join(tmp, 'content/site-blocks.json'), JSON.stringify({ version: 1, blocks })); sh('node build.js'); };

console.log('\nPublishing');
publish({
  announcement: { text: 'Eid stock <list> is out', link: '/quote/', link_text: 'Ask for prices' },
  hero: { kicker: 'Weaving since 1996', headline: 'Suiting fabric\nfrom Lahore & Faisalabad', lead: 'Bulk suiting.' },
  'meta:/about.html': { title: 'About "ENZO"', description: 'New description' },
  'meta:/products/yarn/': { title: 'Yarn title', description: '' },
  'meta:/../secret': { title: 'should be ignored' },
  menu: { items: [{ label: 'Fabrics & yarn', link: '/products/' }, { label: 'Hidden one', link: '/about.html', hidden: true }, { label: 'Bad', link: 'javascript:alert(1)' }, { label: 'Wholesale', link: '/international-buyers/' }], cta_text: 'Get prices', cta_link: '/quote/' },
  switches: { hide: ['stock', 'model', 'not-a-section'] }
});
ok(/<title>About &quot;ENZO&quot;<\/title>/.test(read('about.html')), 'page title changed and escaped');
ok(/og:description" content="New description"/.test(read('about.html')), 'social description changed too');
ok(/<title>Yarn title<\/title>/.test(read('products/yarn/index.html')), 'title on a generated page');
ok(read('index.html').includes('<span class="hx-l">Suiting fabric</span> <span class="hx-l">from Lahore &amp; Faisalabad</span>'), 'home headline, one line per row');
ok(read('index.html').includes('Weaving since 1996'), 'home small line');
ok(read('journal/what-is-gsm.html').includes('Eid stock &lt;list&gt; is out <a href="/quote/"'), 'announcement on a journal page, escaped');
ok(read('tools/gsm-calculator/index.html').includes('enzo-announce'), 'announcement on a deep page');
ok(read('about.html').includes('<!--#menu-->\n      <a href="/products/">Fabrics &amp; yarn</a>\n      <a href="/international-buyers/">Wholesale</a>\n    <!--/#menu-->'), 'menu: shown items in order, escaped');
ok(!read('about.html').includes('Hidden one') && !read('about.html').includes('javascript:'), 'menu: hidden items and unsafe links left out');
ok(read('journal/what-is-gsm.html').includes('<!--#menu-cta--><a href="/quote/" class="btn btn-primary header-cta">Get prices</a><!--/#menu-cta-->'), 'header button on a journal page');
ok(read('products/yarn/index.html').includes('<a href="/quote/" class="btn btn-primary btn-block">Get prices</a>'), 'phone menu has the button');
ok(read('index.html').includes('<!--#home-switches--><style>#stock,#model{display:none!important}</style><!--/#home-switches-->'), 'home sections switched off, unknown ones ignored');
publish({ menu: { items: [{ label: 'Fabrics', link: '/products/' }], cta_off: true, cta_text: 'x', cta_link: '/quote/' } });
ok(read('about.html').includes('<!--#menu-cta--><!--/#menu-cta-->') && !/btn-block/.test(read('about.html').split('<!--#menu-mobile-->')[1].split('<!--/#menu-mobile-->')[0]), 'header button switched off on both menus');
ok(read('index.html').includes('<!--#home-switches--><!--/#home-switches-->'), 'switches cleared');

console.log('\nTurning everything off');
publish({});
const status = sh('git status --porcelain -- . ":!content/site-blocks.json" ":!content/site-originals.json"').trim();
ok(status === '', 'every page is exactly as it was', status);

console.log('\nA page edited by hand while its title is changed keeps the hand edit when the title is turned off');
publish({ 'meta:/about.html': { title: 'Temporary', description: '' } });
fs.writeFileSync(path.join(tmp, 'about.html'), read('about.html').replace('<title>Temporary</title>', '<title>Edited by hand</title>'));
publish({});
ok(/<title>Edited by hand<\/title>/.test(read('about.html')), 'hand edit kept');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
