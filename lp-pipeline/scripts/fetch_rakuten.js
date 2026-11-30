// Fetch a Rakuten item page (text + image URLs) and download the item's own images.
// Usage: node scripts/fetch_rakuten.js <item-url> <out-dir>
// Plain curl gets a bot-block page from item.rakuten.co.jp, so the page is opened in Chromium.
// Images on image.rakuten.co.jp download fine with curl -L (tshop.r10s.jp redirects there).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

(async () => {
  const [url, outDir] = process.argv.slice(2);
  if (!url || !outDir) { console.error('usage: fetch_rakuten.js <item-url> <out-dir>'); process.exit(1); }
  fs.mkdirSync(path.join(outDir, 'img'), { recursive: true });
  const b = await chromium.launch();
  const p = await (await b.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    locale: 'ja-JP',
  })).newPage();
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(3000);
  const html = await p.content();
  fs.writeFileSync(path.join(outDir, 'page.html'), html);
  fs.writeFileSync(path.join(outDir, 'page.txt'), await p.evaluate(() => document.body.innerText));
  await b.close();

  // Item images live under /<shop>/cabinet/...; keep only this shop's files.
  const shop = new URL(url).pathname.split('/')[1];
  const re = new RegExp(`https?://(?:image\\.rakuten\\.co\\.jp|tshop\\.r10s\\.jp)/${shop}/cabinet/[^"'\\s)<>?\\\\]+\\.(?:jpg|jpeg|png|gif)`, 'gi');
  const urls = [...new Set(html.match(re) || [])];
  fs.writeFileSync(path.join(outDir, 'images.txt'), urls.join('\n'));
  for (const u of urls) {
    const name = path.basename(u);
    const direct = u.replace('tshop.r10s.jp', 'image.rakuten.co.jp');
    try { execFileSync('curl', ['-sSL', '-o', path.join(outDir, 'img', name), direct]); console.log(name); }
    catch (e) { console.error('failed', u); }
  }
})();
