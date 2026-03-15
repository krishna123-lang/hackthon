import fs from 'node:fs';
import path from 'node:path';
import { translations } from '../frontend/src/i18n/translations.js';

const SRC_ROOT = path.resolve('frontend', 'src');

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
      continue;
    }
    if (/\.(jsx|js)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractTKeys(text) {
  const keys = new Set();
  const re = /\bt\(\s*['"]([^'"]+)['"]/g;
  let match;
  while ((match = re.exec(text))) {
    keys.add(match[1]);
  }
  return keys;
}

function main() {
  const en = translations.en || {};
  const files = walk(SRC_ROOT);
  const used = new Set();

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const key of extractTKeys(content)) {
      used.add(key);
    }
  }

  const missingInEn = [...used].filter((key) => !(key in en)).sort();
  console.log('t() keys used:', used.size);
  console.log('Missing in translations.en:', missingInEn.length);
  if (missingInEn.length) {
    console.log(missingInEn.join('\n'));
  }

  for (const lang of ['hi', 'te']) {
    const tr = translations[lang] || {};
    const missing = Object.keys(en).filter((key) => !(key in tr));
    const sameAsEn = Object.keys(en).filter((key) => key in tr && tr[key] === en[key]);
    console.log(`\n${lang} coverage:`);
    console.log('Missing keys:', missing.length);
    console.log('Same as English:', sameAsEn.length);
    if (process.argv.includes('--list')) {
      console.log('\nMissing key names:\n' + missing.join('\n'));
      console.log('\nSame-as-English key names:\n' + sameAsEn.join('\n'));
    }
  }
}

main();
