// Play Store માટેના ફોટા બનાવે: store/feature-graphic.png (1024x500) અને store/screenshots/*.png (1080x2160 = 2:1, Play ની મહત્તમ લંબાઈ).
// ચલાવો:  node scripts/store-images.mjs   (server ની જરૂર નથી: ફાઇલો સીધી browser ને અપાય છે)
// ચાલુ server પરથી લેવું હોય તો:  APP_URL=http://localhost:8099/ node scripts/store-images.mjs
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = new URL('../', import.meta.url).pathname;
const LOCAL = 'http://jankar.local/';
const U = process.env.APP_URL || LOCAL;
const OUT = new URL('../store/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
// APP_URL ન હોય તો jankar.local ની દરેક માંગ repo ની ફાઇલમાંથી
async function serveLocal(ctx) {
  if (U !== LOCAL) return;
  await ctx.route(LOCAL + '**', (route) => {
    let path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path.endsWith('/')) path += 'index.html';
    const f = join(ROOT, path);
    if (!f.startsWith(ROOT) || !existsSync(f)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
  });
}
const profile = JSON.stringify({ categories: ['khedut', 'vrudh', 'samanya'], age: '', district: 'રાજકોટ' });

// યાદી + કાર્ડ દબાવ્યા પછીનું પેજ (Play: ફોનના 2–8 ફોટા)
const shots = [
  ['1-home', '#/'],
  ['2-yojana', '#/all'],
  ['3-vigat', '#/scheme/ganga-swarupa-sahay'],
  ['4-dastavej', '#/docs'],
  ['5-dastavej-vigat', '#/scheme/aadhaar-card'],
  ['6-prasang', '#/events'],
  ['7-prasang-vigat', '#/event/balak-no-janm'],
  ['8-farajiyat', '#/must'],
];

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 824 }, deviceScaleFactor: 1080 / 412, // ફોન જેટલું લખાણ (30/11/26: 360×640 માં બહુ મોટું લાગતું)
  serviceWorkers: 'block' });
await serveLocal(ctx);
const p = await ctx.newPage();
await p.goto(U, { waitUntil: 'networkidle' });
for (const [name, route] of process.env.FG_ONLY ? [] : shots) {
  await p.evaluate(([prof, welcome]) => {
    localStorage.setItem('gj:theme', '"light"');
    localStorage.setItem('gj:seen', '[]');
    if (welcome) localStorage.removeItem('gj:profile');
    else localStorage.setItem('gj:profile', prof);
  }, [profile, route === 'welcome']);
  await p.goto(U + (route === 'welcome' ? '#/' : route), { waitUntil: 'networkidle' });
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {});
  const broken = await p.evaluate(() => [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.width > 0 && r.top < innerHeight; }).filter((i) => i.complete && !i.naturalWidth).length);
  if (broken) console.log(`FAIL: ${name} માં ${broken} ફોટો ખૂલ્યો નથી`);
  // હોમના ફોટામાં "સૂચન" બટન "ફક્ત માહિતી" લીટી પર ચડી ભૂલ જેવું લાગે (28/11/26) — ફક્ત આ ફોટામાં છુપાવો
  if (name === '1-home') await p.addStyleTag({ content: '.fab { visibility: hidden; }' });
  await p.screenshot({ path: `${OUT}screenshots/${name}.png` });
}

// Feature graphic (યુઝર 01/12/26: દેખાવ A): વાદળી પાછળ, ડાબે આઇકન + નામ + એક લીટી, જમણે ફોનમાં હોમનો ફોટો (1-home.png)
// ફક્ત આ ફોટો ફરી બનાવવો હોય તો:  FG_ONLY=1 node scripts/store-images.mjs
const fgCtx = await b.newContext({ viewport: { width: 1024, height: 500 }, serviceWorkers: 'block' });
await serveLocal(fgCtx);
const fg = await fgCtx.newPage();
await fg.goto(U, { waitUntil: 'networkidle' });
await fg.evaluate(() => {
  document.body.innerHTML = `
    <div style="position:fixed;inset:0;overflow:hidden;background:radial-gradient(circle at 80% 30%,#3a54b4 0,#1e2f6b 55%,#16224f 100%);font-family:'Hind Vadodara',sans-serif;color:#fff">
      <div style="position:absolute;left:64px;top:0;bottom:0;width:520px;display:flex;flex-direction:column;justify-content:center">
        <div style="display:flex;align-items:center;gap:22px">
          <img src="icons/icon-512.png" alt="" style="width:104px;height:104px;border-radius:22%;box-shadow:0 8px 24px rgba(0,0,0,.3)">
          <div style="font-size:104px;font-weight:700;line-height:1">જાણકાર</div>
        </div>
        <div style="margin-top:30px;font-size:38px;font-weight:600;line-height:1.35">યોજના, સહાય અને દાખલાની<br>માહિતી, <span style="color:#f4b56a">સરળ ગુજરાતીમાં</span></div>
        <div style="margin-top:22px;font-size:22px;font-weight:600;color:#c9d3f2">KruPa Digital Hub</div>
      </div>
      <div style="position:absolute;right:70px;top:46px;width:270px;height:540px;border-radius:38px;background:#0b1233;padding:10px;box-shadow:0 20px 50px rgba(0,0,0,.45);transform:rotate(-6deg)">
        <img src="store/screenshots/1-home.png" alt="" style="width:100%;height:100%;object-fit:cover;object-position:top;border-radius:30px;display:block">
      </div>
    </div>`;
});
await fg.waitForFunction(() => document.fonts.ready.then(() => [...document.images].every((i) => i.complete && i.naturalWidth)), null, { timeout: 15000 });
await fg.waitForTimeout(300);
await fg.screenshot({ path: `${OUT}feature-graphic.png` });
await b.close();
console.log('PASS: store/ માં ફોટા બન્યા');
