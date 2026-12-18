import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'submission', 'covers');
fs.mkdirSync(outDir, { recursive: true });
const base = process.argv[2] || 'http://127.0.0.1:8196';
const sizes = [
  { layout: 'landscape', w: 1920, h: 1080, file: 'cover-landscape-1920x1080.png' },
  { layout: 'portrait', w: 800, h: 1200, file: 'cover-portrait-800x1200.png' },
  { layout: 'square', w: 800, h: 800, file: 'cover-square-800x800.png' },
];

const { cdp, close } = await launchChrome({ port: 9335 });
try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const errs = [];
  cdp.on('Runtime.exceptionThrown', e => errs.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text));
  for (const s of sizes) {
    await cdp.setViewport({ width: s.w, height: s.h, dpr: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `${base}/tools/cover.html?layout=${s.layout}` });
    await sleep(700);
    await cdp.evaluate(`document.fonts.ready.then(() => true)`);
    await sleep(350);
    const buf = await cdp.screenshot({ format: 'png' });
    const fp = path.join(outDir, s.file);
    fs.writeFileSync(fp, buf);
    console.log('cover', s.file, buf.length, 'bytes');
  }
  if (errs.length) console.log('ERRORS', errs);
} finally {
  await close();
}
