// છેલ્લી તારીખની યાદ — એપ ખોલ્યા વગર પણ (01/12/26, આગળનું કામ 1).
// એપ સેવ કરેલી યોજનાની યાદી ફોનના cache માં લખે (`state/reminders.json`, `sw.js` ના DATA cache માં),
// અને Chrome / Play Store એપ દિવસમાં એક-બે વાર `sw.js` ને જગાડે (Periodic Background Sync).
// `sw.js` તાજો ડેટા લાવી, 7 દિવસમાં છેલ્લી તારીખ હોય તો નોટિફિકેશન બતાવે. દિવસમાં એક યોજનાનું એક જ વાર.
// Periodic Sync ન ચાલે (iPhone, Firefox, ઇન્સ્ટોલ નથી) તો એપ ખૂલે ત્યારે યાદ આવે — પહેલાં જેવું.

export const STATE_CACHE = 'data';
export const STATE_URL = 'state/reminders.json';
const TAG = 'due-check';
const EVERY = 12 * 60 * 60 * 1000; // 12 કલાક (Chrome પોતે નક્કી કરે, ઓછામાં ઓછું આટલું)

const stateReq = () => new Request(new URL(STATE_URL, location.href).href);

/** ફોનમાં સાચવેલી સ્થિતિ (sw.js એ લખેલું notified પણ) */
export async function readState() {
  try {
    const c = await caches.open(STATE_CACHE);
    const r = await c.match(stateReq());
    return r ? await r.json() : null;
  } catch {
    return null;
  }
}

/**
 * સેવ કરેલી યોજના sw.js માટે લખવી.
 * items: [{ id, title, lastDate, url }], notified: { id: 'YYYY-MM-DD' }
 */
export async function writeState({ saved, items, notified, days }) {
  if (!('caches' in window)) return;
  try {
    const c = await caches.open(STATE_CACHE);
    const body = JSON.stringify({ saved, items, notified, days, at: Date.now() });
    await c.put(stateReq(), new Response(body, { headers: { 'Content-Type': 'application/json' } }));
  } catch {
    /* cache ન ચાલે તો એપ ખૂલે ત્યારે યાદ તો આવે જ */
  }
}

export const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;
export const permission = () => (canNotify() ? Notification.permission : 'unsupported');

/** રોજની તપાસ ચાલુ (પરવાનગી હોય ત્યારે જ). ન ચાલે તો ચૂપચાપ. */
export async function registerDueCheck() {
  if (permission() !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.periodicSync) return false;
    if (navigator.permissions) {
      const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => null);
      if (st && st.state === 'denied') return false;
    }
    await reg.periodicSync.register(TAG, { minInterval: EVERY });
    return true;
  } catch {
    return false;
  }
}

/** "યાદ ચાલુ કરો" — ફોન પૂછે. પરિણામ: 'granted' / 'denied' / 'default' / 'unsupported' */
export async function askPermission() {
  if (!canNotify()) return 'unsupported';
  try {
    const r = await Notification.requestPermission();
    if (r === 'granted') await registerDueCheck();
    return r;
  } catch {
    return Notification.permission;
  }
}
