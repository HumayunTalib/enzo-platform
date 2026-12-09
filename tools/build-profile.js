/* Renders assets/enzo-company-profile.pdf from docs/company-profile/*.html
   Usage:  node tools/build-profile.js
   Fonts:  set FONTS_DIR to a folder holding @fontsource/inter and @fontsource/cormorant-garamond
           (npm i @fontsource/inter @fontsource/cormorant-garamond) to embed them; otherwise Google Fonts is used.
   Render: uses puppeteer if installed, else a local Chrome (CHROME env or google-chrome) in headless mode. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const src  = path.join(root, 'docs', 'company-profile');
const out  = path.join(root, 'assets', 'enzo-company-profile.pdf');

function fontFaces(dir) {
  const faces = [
    ['Inter', 'inter', 'normal', [400, 500, 600]],
    ['Cormorant Garamond', 'cormorant-garamond', 'normal', [300, 400, 500, 600]],
    ['Cormorant Garamond', 'cormorant-garamond', 'italic', [400]]
  ];
  let css = '';
  faces.forEach(([fam, pkg, style, weights]) => weights.forEach(w => {
    const f = path.join(dir, '@fontsource', pkg, 'files', `${pkg}-latin-${w}-${style}.woff2`);
    if (fs.existsSync(f)) css += `@font-face{font-family:'${fam}';font-style:${style};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2');}\n`;
  }));
  return css;
}

(async () => {
  const logo = 'data:image/png;base64,' +
    fs.readFileSync(path.join(root, 'assets/logo/enzo-textiles-white.png')).toString('base64');
  let html = (fs.readFileSync(path.join(src, 'profile.head.html'), 'utf8') +
              fs.readFileSync(path.join(src, 'profile.body.html'), 'utf8'))
              .replace(/LOGO_SRC/g, logo);
  if (process.env.FONTS_DIR) {
    html = html.replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\n?/g, '')
               .replace('</head>', '<style>' + fontFaces(process.env.FONTS_DIR) + '</style></head>');
  }
  const tmp = path.join(src, '.build.html');
  fs.writeFileSync(tmp, html);

  let puppeteer = null; try { puppeteer = require('puppeteer'); } catch (e) {}
  if (puppeteer) {
    const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const p = await b.newPage();
    await p.goto('file://' + tmp, { waitUntil: 'networkidle0', timeout: 60000 });
    try { await p.evaluate(() => document.fonts.ready); } catch (e) {}
    await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true,
                  margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    await b.close();
  } else {
    execFileSync(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
      '--no-pdf-header-footer', '--virtual-time-budget=5000', '--print-to-pdf=' + out, 'file://' + tmp], { stdio: 'ignore' });
  }
  fs.unlinkSync(tmp);
  console.log('rendered →', path.relative(root, out), (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
})();
