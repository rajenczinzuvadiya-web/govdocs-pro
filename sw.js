// ઑફલાઇન: એપ ફોનમાં સેવ રહે, અને છેલ્લી ડાઉનલોડ થયેલી માહિતી નેટ વગર પણ દેખાય.
// કોડ બદલો ત્યારે VERSION વધારવું, એટલે યુઝર્સના ફોનમાં નવું વર્ઝન આવે.
const VERSION = 'v60';
const SHELL = `shell-${VERSION}`;
const DATA = 'data';

const SHELL_FILES = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/config.js',
  'js/options.js',
  'js/store.js',
  'js/match.js',
  'js/icons.js',
  'js/pages.js',
  'js/report.js',
  'js/feedback.js',
  'js/centers.js',
  'js/wa.js',
  'js/viewer.js',
  'js/analytics.js',
  'js/stats.js',
  'js/install.js',
  'js/news.js',
  'js/sathi.js',
  'js/reminders.js',
  'js/hubmerge.js',
  'js/live.js',
  'js/sudharo.js',
  'js/kapli.js',
  'js/tilt.js',
  'js/operator.js',
  'fonts/hind-vadodara-gujarati-400-normal.woff2',
  'fonts/hind-vadodara-gujarati-600-normal.woff2',
  'fonts/hind-vadodara-gujarati-700-normal.woff2',
  'fonts/hind-vadodara-latin-400-normal.woff2',
  'fonts/hind-vadodara-latin-600-normal.woff2',
  'fonts/hind-vadodara-latin-700-normal.woff2',
  'manifest.json',
  'privacy.html',
  'terms.html',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/digital-hub.webp',
  'icons/logo.webp',
  'icons/sathi.webp',
  'icons/doc-hub.webp',
];

// યોજનાનો ડેટા પણ ઇન્સ્ટોલ વખતે જ ફોનમાં (28/11/26): પહેલી વાર ખોલ્યા પછી તરત નેટ વગર ખોલો તો પણ યોજના દેખાય.
// પહેલાં ડેટા ફક્ત બીજી વાર ખોલો ત્યારે સેવ થતો. એક ફાઇલ ન મળે તો પણ ઇન્સ્ટોલ અટકે નહીં.
const DATA_FILES = ['schemes', 'updates', 'documents', 'events', 'essentials', 'dhyan', 'helplines', 'centers'].map((f) => `data/${f}.json`);

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)),
      caches.open(DATA).then((c) => Promise.all(DATA_FILES.map((f) => c.add(new Request(f, { cache: 'no-cache' })).catch(() => {})))),
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // યોજનાનો ડેટા: પહેલાં નેટ (તાજી માહિતી). નેટ ધીમું હોય તો 4 સેકન્ડ પછી ફોનમાં સેવ કરેલો બતાવવો,
  // અને નવો ડેટા પાછળથી સેવ થતો રહે (આવતી વખતે દેખાય).
  if (url.pathname.includes('/data/')) {
    const network = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(DATA).then((c) => c.put(req, copy));
      }
      return res;
    });
    event.waitUntil(network.catch(() => {}));
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (!cached) return network;
        const slow = new Promise((resolve) => setTimeout(() => resolve(cached), 4000));
        return Promise.race([network.catch(() => cached), slow]);
      })
    );
    return;
  }

  // બાકીની એપ: પહેલાં ફોનમાંથી (ઝડપી)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) => hit || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : undefined))
    )
  );
});

// છેલ્લી તારીખના નોટિફિકેશન પર ટેપ કરો એટલે એ યોજના ખુલે
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});

// ---------- છેલ્લી તારીખની યાદ, એપ ખોલ્યા વગર (01/12/26, js/reminders.js) ----------
// Chrome / Play Store એપ દિવસમાં એક-બે વાર જગાડે. સેવ કરેલી યાદી એપે `state/reminders.json` માં લખી હોય.
const STATE_URL = new URL('state/reminders.json', self.registration.scope).href;
const DAY = 24 * 60 * 60 * 1000;
const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ddmmyy = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y.slice(2)}`; };

/** તાજો ડેટા (નેટ હોય તો) — છેલ્લી તારીખ બદલાઈ હોય તો એ જ વાપરવી, અને DATA cache પણ તાજું */
async function freshDates() {
  const dates = new Map();
  const titles = new Map();
  const cache = await caches.open(DATA);
  const get = async (name) => {
    const req = new Request(`data/${name}.json`);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) {
        await cache.put(req, res.clone());
        return await res.json();
      }
    } catch { /* નેટ નથી */ }
    const hit = await cache.match(req, { ignoreSearch: true });
    return hit ? hit.json().catch(() => null) : null;
  };
  const [schemes, updates] = await Promise.all([get('schemes'), get('updates')]);
  const list = (j) => (Array.isArray(j) ? j : (j && Object.values(j).find(Array.isArray)) || []);
  for (const s of list(schemes)) {
    if (!s || !s.id || s.kind === 'doc') continue;
    titles.set(s.id, s.title);
    if (isDate(s.lastDate)) dates.set(s.id, s.lastDate);
  }
  // પોસ્ટમાં લખેલી છેલ્લી તારીખ (js/news.js જેવું: બેમાંથી મોડી)
  for (const u of list(updates)) {
    if (!u || !u.itemId || !isDate(u.lastDate) || !titles.has(u.itemId)) continue;
    if (!dates.has(u.itemId) || u.lastDate > dates.get(u.itemId)) dates.set(u.itemId, u.lastDate);
  }
  return { dates, titles };
}

async function checkDue() {
  const cache = await caches.open(DATA);
  const hit = await cache.match(STATE_URL);
  if (!hit) return;
  const st = await hit.json().catch(() => null);
  if (!st || !Array.isArray(st.saved) || !st.saved.length) return;
  const days = Number(st.days) || 7;
  const notified = st.notified || {};
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const today = localISO(now);
  const { dates, titles } = await freshDates().catch(() => ({ dates: new Map(), titles: new Map() }));
  const known = new Map((st.items || []).map((x) => [x.id, x]));
  const base = self.registration.scope;
  const due = [];
  for (const id of st.saved) {
    const old = known.get(id);
    const lastDate = dates.get(id) || (old && old.lastDate);
    if (!isDate(lastDate)) continue;
    const left = Math.round((new Date(lastDate + 'T00:00:00') - now) / DAY);
    if (left < 0 || left > days || notified[id] === today) continue;
    due.push({ id, left, lastDate, title: titles.get(id) || (old && old.title) || 'સેવ કરેલી યોજના', url: (old && old.url) || `${base}#/scheme/${encodeURIComponent(id)}` });
  }
  due.sort((a, b) => a.left - b.left);
  for (const s of due) {
    const when = s.left === 0 ? 'આજે છેલ્લો દિવસ!' : `ફક્ત ${s.left} દિવસ બાકી (છેલ્લી તારીખ ${ddmmyy(s.lastDate)})`;
    await self.registration.showNotification(s.title, {
      body: `${when} — અરજી કરવાનું ભૂલશો નહીં.`,
      icon: 'icons/icon-192.png',
      tag: 'due-' + s.id,
      data: { url: s.url },
    });
    notified[s.id] = today;
  }
  if (due.length) {
    await cache.put(STATE_URL, new Response(JSON.stringify({ ...st, notified }), { headers: { 'Content-Type': 'application/json' } }));
  }
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'due-check') event.waitUntil(checkDue().catch(() => {}));
});
