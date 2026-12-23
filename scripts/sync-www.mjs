import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const items = [
  'index.html',
  'offline.html',
  'style.css',
  'script.js',
  'manifest.webmanifest',
  'version.json',
  'feed_catalog.json',
  'mv_catalog.json',
  'mv',
  'sw.js'
];

for (const item of items) {
  const src = path.join(root, item);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(out, item), { recursive: true });
}

const iconOut = path.join(out, 'icons');
fs.mkdirSync(iconOut, { recursive: true });
for (const icon of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
  const src = path.join(root, 'icons', icon);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(iconOut, icon));
}
console.log('Synced slim static web assets into www/');
