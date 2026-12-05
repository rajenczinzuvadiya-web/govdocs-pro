// Digital Hub માં ફેરફાર → જાણકારમાં તરત (યુઝર 05/12/26). GitHub ની રાહ (દર કલાકે, ઘણી વાર મોડું) વગર.
// 1. Digital Hub `/api/jankar/version`: નાનો જવાબ, ફેરફારનો નંબર (Digital Hub નું CDN 15 સેકન્ડ રાખે).
// 2. નંબર નવો હોય ત્યારે જ `/api/jankar?v=…` (આખી માહિતી). એ જ નંબર ફરી = ફોનમાં સેવ થયેલો (નેટ વગર, Digital Hub પર ભાર નહીં).
// 3. js/hubmerge.js (GitHub Action જેવો જ તર્ક) થી data/ ઉપર લગાવે. ભૂલ / નેટ નહીં / કંઈ નવું નહીં = null (data/ જ રહે).
// કંઈ મોકલતું નથી: ફક્ત માહિતી લાવે, લોગિન / કૂકી નહીં.
import { APP } from './config.js';
import { applyFeed } from './hubmerge.js';

const HUB = APP.krupa.digitalHub + '/api/jankar';
const PARTS = ['schemes', 'documents', 'events', 'updates', 'helplines', 'dhyan', 'essentials', 'centers'];

const getJson = async (url, opts, ms) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { credentials: 'omit', signal: ctrl.signal, ...opts });
    return r.ok ? await r.json() : null;
  } finally {
    clearTimeout(t);
  }
};

/** Digital Hub નું નવું `base` (data/ ની ફાઇલો) પર લગાવીને. કંઈ નવું ન હોય કે ન મળે તો null. */
export async function fromHub(base) {
  try {
    const ver = await getJson(HUB + '/version', { cache: 'no-cache' }, 6000);
    const v = ver && typeof ver.v === 'string' && /^[0-9a-f]{8,64}$/.test(ver.v) ? ver.v : '';
    if (!v) return null;
    const feed = await getJson(`${HUB}?v=${v}`, {}, 20000);
    if (!feed || !Array.isArray(feed.schemes)) return null;
    const out = applyFeed(feed, base);
    return changed(out, base) ? out : null;
  } catch {
    return null;
  }
}

/** કોઈ ભાગ બદલાયો? (ફાઇલની તારીખ `updatedOn` સિવાય.) */
export function changed(a, b) {
  const key = (x) => JSON.stringify(x ? { ...x, updatedOn: '' } : null);
  return PARTS.some((p) => key(a[p]) !== key(b[p]));
}
