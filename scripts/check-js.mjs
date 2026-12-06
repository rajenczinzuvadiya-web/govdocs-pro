// જૂના Chrome (Android ના જૂના ફોન, Play Store નો ટેસ્ટ) માં એપ ચાલે તેની તપાસ (🐞 30/11/26 "Unexpected token ?").
// js/*.js અને sw.js માં ES2019 થી નવું લખાણ (?. ?? 1_000 ||= #private …) ન ચાલે; import('./x.js') ચાલે (Chrome 63).
// ચલાવો: node scripts/check-js.mjs  (પહેલી વાર acorn નેટ પરથી આવે)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const files = [...readdirSync(join(root, 'js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`), 'sw.js'];
const dir = mkdtempSync(join(tmpdir(), 'jankar-js-'));
let bad = 0;
for (const f of files) {
  const tmp = join(dir, f.replace('/', '_'));
  writeFileSync(tmp, readFileSync(join(root, f), 'utf8').replace(/\bimport\(/g, '__imp('));
  try {
    const args = ['--yes', 'acorn@8', '--ecma2019', '--silent', ...(f === 'sw.js' ? [] : ['--module']), tmp];
    execFileSync('npx', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (e) {
    bad++;
    console.log(`✗ ${f}: ${String(e.stderr || e.message).trim().split('\n')[0]}`);
  }
}
console.log(bad ? `${bad} ફાઇલ જૂના Chrome માં નહીં ચાલે` : `✓ ${files.length} ફાઇલ: જૂના Chrome માં ચાલે`);
process.exit(bad ? 1 : 0);
