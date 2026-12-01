// Build Rakuten LP images + square slides for one product.
// Usage: node scripts/build.js products/<product-id>
// Reads products/<id>/manifest.json and writes JPGs to manifest.outDir.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const RAKUTEN_MAX_PX = 3840;           // R-Cabinet: 3840x3840 px max
const RAKUTEN_MAX_BYTES = 2 * 1024 * 1024; // R-Cabinet: 2MB max

(async () => {
  const dir = path.resolve(process.argv[2] || '.');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const out = path.resolve(dir, m.outDir);
  fs.mkdirSync(path.join(out, 'lp'), { recursive: true });
  fs.mkdirSync(path.join(out, 'sq'), { recursive: true });

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 });
  const problems = [];
  const check = (file, h) => {
    const size = fs.statSync(file).size;
    if (h > RAKUTEN_MAX_PX) problems.push(`${file}: height ${h}px > ${RAKUTEN_MAX_PX}`);
    if (size > RAKUTEN_MAX_BYTES) problems.push(`${file}: ${size} bytes > 2MB`);
    console.log(`${path.relative(process.cwd(), file)}  1000x${h}  ${Math.round(size / 1024)}KB`);
  };

  // Long LP: one section per image (s1.html ... sN.html)
  for (const [i, [src, name]] of m.lp.entries()) {
    await p.goto('file://' + path.join(dir, src + '.html'));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    const h = Math.ceil(await p.evaluate(() => document.querySelector('.page').getBoundingClientRect().height));
    // Short names: R-Cabinet file names must stay short and ASCII.
    const file = path.join(out, 'lp', `${m.fileBase || m.id}-lp${String(i + 1).padStart(2, '0')}.jpg`);
    await p.screenshot({ path: file, type: 'jpeg', quality: 90, fullPage: true, clip: { x: 0, y: 0, width: 1000, height: h } });
    check(file, h);
  }

  // Square slides: every <section class="sl" id="qNN"> in sq.html -> 1000x1000
  if (m.sq) {
    await p.goto('file://' + path.join(dir, m.sq));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    const ids = await p.$$eval('section.sl', els => els.map(e => e.id));
    for (const [i, id] of ids.entries()) {
      const file = path.join(out, 'sq', `${m.fileBase || m.id}-sq${String(i + 1).padStart(2, '0')}.jpg`);
      await (await p.$('#' + id)).screenshot({ path: file, type: 'jpeg', quality: 90 });
      check(file, 1000);
    }
  }
  await b.close();

  // Paste-ready description HTML, assuming the LP images are uploaded to R-Cabinet
  // (manifest.rcabinetDir) under the same file names.
  if (m.rcabinetDir) {
    const lpFiles = m.lp.map((_, i) => `${m.fileBase || m.id}-lp${String(i + 1).padStart(2, '0')}.jpg`);
    const imgs = lpFiles.map(f => `<img src="${m.rcabinetDir}${f}" width="100%"><br>`).join('\n');
    const doc = [
      `<!-- ${m.title} / ${m.rakutenUrl}`,
      `     1) R-Cabinet の ${m.rcabinetDir} と同じフォルダに lp/ と sq/ の画像を同じファイル名でアップ`,
      `     2) 下の「PC用販売説明文」「スマートフォン用商品説明文」を差し替え（クーポン等のバナーを残す場合はその前後に貼る）`,
      `     3) 商品画像は sq/ の 01〜10 をこの順で登録（01 がサムネイル） -->`,
      '', '<!-- ===== PC用販売説明文 ===== -->', imgs,
      '', '<!-- ===== スマートフォン用商品説明文 ===== -->', imgs, '',
    ].join('\n');
    fs.writeFileSync(path.join(out, 'rakuten-paste.html'), doc);
    console.log(path.relative(process.cwd(), path.join(out, 'rakuten-paste.html')));
  }

  if (problems.length) { console.error('NG:\n' + problems.join('\n')); process.exit(1); }
  console.log('OK: all images within Rakuten limits');
})();
