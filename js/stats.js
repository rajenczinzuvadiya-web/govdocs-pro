// જાણકારના પોતાના આંકડા (યુઝર 05/12/26): KruPa Digital Hub → એડમિન → જાણકાર એપ → આંકડા માં જ દેખાય, જાણકારમાં નહીં.
// ફક્ત ગણતરી જાય: "આજે 1 મુલાકાત", "આ કાર્ડ 1 વાર જોયું", "આ શબ્દ શોધ્યો". નામ, નંબર, ફોનની ઓળખ કે પ્રોફાઇલ ક્યારેય નહીં
// (જિલ્લો ફક્ત પ્રોફાઇલમાં પસંદ કર્યો હોય તો, દિવસમાં એક વાર). શોધના શબ્દમાં 3+ આંકડા કે @ હોય તો એ શબ્દ ન જાય.
// ફોનમાં ભેગું થાય અને એપ બંધ / બીજે જાય ત્યારે એક સાથે એક વાર મોકલે (sendBeacon) — સર્વર પર ભાર ઓછો.
import { APP } from './config.js';

const LIVE = location.hostname === 'jankar.krupadigitalhub.in';
const on = () => {
  try {
    return LIVE || localStorage.getItem('gj:stats') === 'test';
  } catch {
    return LIVE;
  }
};
const URL_ = APP.krupa.digitalHub + '/api/jankar/stats';
const QKEY = 'gj:stq';
const MAX_ROWS = 60;

/** આજની તારીખ (ભારતનો સમય) YYYY-MM-DD */
export function todayIST(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** શોધનો શબ્દ: નાનો, ટૂંકો; 3+ આંકડા કે @ હોય (નંબર, ઈમેલ) તો '' */
export function cleanQuery(q) {
  const s = String(q || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (s.length < 2 || /@/.test(s) || (s.match(/[0-9૦-૯]/g) || []).length >= 3) return '';
  return s.replace(/[^a-z0-9 ઀-૿]/g, '').trim().slice(0, 30);
}

/** પેજનો રસ્તો → જોયેલું કાર્ડ: "<id>" (યોજના / દસ્તાવેજ) કે "e:<id>" (પ્રસંગ); બાકી '' */
export function viewKey(path) {
  const m = /^\/?#?\/?(scheme|event)\/([^/?#]+)/.exec(path) || /^\/(yojana|dastavej|prasang)\/([^/?#]+)\/?/.exec(path);
  if (!m) return '';
  let id = '';
  try {
    id = decodeURIComponent(m[2]);
  } catch {
    return '';
  }
  if (!/^[a-z0-9-]{1,60}$/.test(id)) return '';
  return m[1] === 'event' || m[1] === 'prasang' ? 'e:' + id : id;
}

function readQ() {
  try {
    const q = JSON.parse(localStorage.getItem(QKEY) || 'null');
    return q && typeof q.day === 'string' && q.c && typeof q.c === 'object' ? q : null;
  } catch {
    return null;
  }
}
let mem = null; // storage બંધ હોય ત્યારે
function getQ() {
  return readQ() || mem || { day: todayIST(), c: {} };
}
function setQ(q) {
  mem = q;
  try {
    localStorage.setItem(QKEY, JSON.stringify(q));
  } catch {
    /* memory માં */
  }
}

function send(q) {
  const rows = Object.entries(q.c).slice(0, MAX_ROWS).map(([k, n]) => {
    const i = k.indexOf('\t');
    return [k.slice(0, i), k.slice(i + 1), n];
  });
  if (!rows.length) return true;
  const body = JSON.stringify({ day: q.day, rows });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(URL_, new Blob([body], { type: 'text/plain' }))) return true;
    fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, mode: 'no-cors', credentials: 'omit', keepalive: true }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/** ભેગું થયેલું મોકલો (એપ બંધ / બીજે જાય ત્યારે). */
export function flush() {
  if (!on()) return;
  const q = getQ();
  if (!Object.keys(q.c).length) return;
  if (send(q)) setQ({ day: todayIST(), c: {} });
}

/** +1: kind = visit, new, district, view, search, miss, share, call, ccall, cwa */
export function count(kind, key = '') {
  if (!on()) return;
  let q = getQ();
  const day = todayIST();
  if (q.day !== day) {
    if (Object.keys(q.c).length) send(q);
    q = { day, c: {} };
  }
  const k = kind + '\t' + String(key).slice(0, 60);
  if (!(k in q.c) && Object.keys(q.c).length >= MAX_ROWS) {
    send(q);
    q = { day, c: {} };
  }
  q.c[k] = Math.min((q.c[k] || 0) + 1, 20);
  setQ(q);
}

/** દિવસમાં એક વાર: મુલાકાત (+ પહેલી વાર = નવા લોકો, + જિલ્લો) */
export function visit(district = '') {
  if (!on()) return;
  const day = todayIST();
  let last = '';
  try {
    last = localStorage.getItem('gj:stday') || '';
    localStorage.setItem('gj:stday', day);
  } catch {
    /* storage બંધ: દર વખતે ગણાય, ચાલે */
  }
  if (last === day) return;
  count('visit');
  if (!last) count('new');
  count('district', district || '');
}

let lastView = '';
/** પેજ બદલાય ત્યારે: કાર્ડ ખોલ્યું હોય તો ગણો */
export function page(path) {
  const v = viewKey(path);
  if (!v || v === lastView) return;
  lastView = v;
  count('view', v);
}

let timer = 0;
let lastQ = '';
/** શોધ: લખવાનું 2 સેકન્ડ અટકે ત્યારે એક વાર. found(q) = કેટલાં પરિણામ */
export function search(q, found) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const s = cleanQuery(q);
    if (!s || s === lastQ) return;
    lastQ = s;
    count(found(s) ? 'search' : 'miss', s);
  }, 2000);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  window.addEventListener('pagehide', flush);
}
