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
fs.mkdirSync(path.join(tmp, 'assets/cms'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'assets/cms/site-7.webp'), 'RIFF....WEBP');
const publish = blocks => { fs.writeFileSync(path.join(tmp, 'content/site-blocks.json'), JSON.stringify({ version: 1, blocks })); sh('node build.js'); };

console.log('\nPublishing');
publish({
  announcement: { text: 'Eid stock <list> is out', link: '/quote/', link_text: 'Ask for prices' },
  hero: { kicker: 'Weaving since 1996', headline: 'Suiting fabric\nfrom Lahore & Faisalabad', lead: 'Bulk suiting.' },
  'meta:/about.html': { title: 'About "ENZO"', description: 'New description' },
  'meta:/products/yarn/': { title: 'Yarn title', description: '' },
  'meta:/../secret': { title: 'should be ignored' },
  menu: { items: [{ label: 'Fabrics & yarn', link: '/products/' }, { label: 'Hidden one', link: '/about.html', hidden: true }, { label: 'Bad', link: 'javascript:alert(1)' }, { label: 'Wholesale', link: '/international-buyers/' }], cta_text: 'Get prices', cta_link: '/quote/' },
  switches: { hide: ['stock', 'model', 'not-a-section'] },
  board: { items: [{ kind: 'greige', name: 'Cotton greige 96×72 & <b>', spec: '96 × 72 over 40s', stock: '5,000 m in stock', price: '270', banner: true, short: '40s × 40s' }, { kind: 'finished', name: 'Finished PV 112×84', spec: '', stock: '', price: '480' }] },
  facts: { items: [{ figure: '30,000 m', label: 'Greige in stock' }] },
  photos: { hero: { id: 7, w: 1600, h: 900, alt: 'Navy "fabric"' }, board: { id: 8, w: 1200, h: 900, alt: 'Missing file' } },
  headings: { qualities: 'Today’s prices & stock', bogus: 'ignored' }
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
const home = read('index.html');
ok(home.includes('<h3>Cotton greige 96×72 &amp; &lt;b&gt;</h3>') && home.includes('<b>Rs 480</b>') && !home.includes('Cotton greige 90&times;76</h3>'), 'price board replaced, escaped');
ok(home.includes('<span class="hq-tag hq-tag-f">Finished</span></div>'), 'finished card with no stock line');
ok(home.includes('<!--#home-form-items--><option>Cotton greige 96×72 &amp; &lt;b&gt;</option><option>Finished PV 112×84</option><!--/#home-form-items-->'), 'quick-enquiry items follow the board');
ok((home.split('<!--#home-banner-rows-->')[1] || '').split('<!--/#home-banner-rows-->')[0].match(/class="hx-row"/g).length === 1 && home.includes('<small>40s × 40s</small></span><em>270</em>'), 'banner rows: only the ticked card');
ok(home.includes('<div><b>30,000 m</b><span>Greige in stock</span></div>') && !home.includes('25,800 m'), 'figures replaced');
ok(home.includes('<!--#home-photo-hero--><img src="assets/cms/site-7.webp" alt="Navy &quot;fabric&quot;" width="1600" height="900" fetchpriority="high"><!--/#home-photo-hero-->'), 'hero photo from the library');
ok(home.includes('eid-112x84-photo.webp'), 'board photo kept when its file did not download');
ok(home.includes('<!--#home-h-qualities-->Today’s prices &amp; stock<!--/#home-h-qualities-->') && home.includes('<!--#home-h-stock-->Finished fabric, in stock in Lahore<!--/#home-h-stock-->'), 'one heading changed, others kept');
publish({ menu: { items: [{ label: 'Fabrics', link: '/products/' }], cta_off: true, cta_text: 'x', cta_link: '/quote/' } });
ok(read('about.html').includes('<!--#menu-cta--><!--/#menu-cta-->') && !/btn-block/.test(read('about.html').split('<!--#menu-mobile-->')[1].split('<!--/#menu-mobile-->')[0]), 'header button switched off on both menus');
ok(read('index.html').includes('<!--#home-switches--><!--/#home-switches-->'), 'switches cleared');

console.log('\nTurning everything off');
publish({});
const status = sh('git status --porcelain -- . ":!content/site-blocks.json" ":!content/site-originals.json" ":!assets/cms"').trim();
ok(status === '', 'every page is exactly as it was', status);

console.log('\nA page edited by hand while its title is changed keeps the hand edit when the title is turned off');
publish({ 'meta:/about.html': { title: 'Temporary', description: '' } });
fs.writeFileSync(path.join(tmp, 'about.html'), read('about.html').replace('<title>Temporary</title>', '<title>Edited by hand</title>'));
publish({});
ok(/<title>Edited by hand<\/title>/.test(read('about.html')), 'hand edit kept');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
