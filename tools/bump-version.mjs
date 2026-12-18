// Bump the cache-busting version across index.html, version.json, all modules and tests.
// Usage: node tools/bump-version.mjs 17 18
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = String(process.argv[2] || '').trim();
const to = String(process.argv[3] || '').trim();
if (!/^\d+$/.test(from) || !/^\d+$/.test(to) || from === to) {
  console.error('Usage: node tools/bump-version.mjs <from> <to>');
  process.exit(1);
}

const files = [
  path.join(root, 'index.html'),
  path.join(root, 'version.json'),
  ...fs.readdirSync(root).filter(f => f.endsWith('.mjs')).map(f => path.join(root, f)),
  ...fs.readdirSync(path.join(root, 'core')).filter(f => f.endsWith('.mjs')).map(f => path.join(root, 'core', f)),
  ...fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.mjs')).map(f => path.join(root, 'tests', f)),
];

let changed = 0;
let stale = 0;
for (const fp of files) {
  let src = fs.readFileSync(fp, 'utf8');
  const orig = src;
  if (fp.endsWith('version.json')) {
    src = `{"v":${to}}\n`;
  } else {
    src = src.replaceAll(`?v=${from}`, `?v=${to}`);
    src = src.replace(`var V = '${from}'`, `var V = '${to}'`);
  }
  if (src !== orig) { fs.writeFileSync(fp, src); changed++; console.log('bumped', path.relative(root, fp)); }
}
for (const fp of files) {
  const s = fs.readFileSync(fp, 'utf8');
  if (fp.endsWith('version.json')) continue;
  stale += (s.match(new RegExp(`\\?v=${from}\\b|V = '${from}'`, 'g')) || []).length;
}
console.log(`done: ${changed} files -> v${to}; remaining v${from} refs: ${stale}`);
if (stale > 0) process.exit(1);
