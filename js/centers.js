// "ફોર્મ ક્યાં ભરાવવું?" (યુઝર 01/12/26): ફોર્મ ભરી આપતાં સેન્ટર (ગ્રામ પંચાયત VCE, CSC, ઓનલાઇન દુકાન, ઓફિસ).
// સેન્ટર પોતે "તમારું સેન્ટર ઉમેરો" થી નોંધણી કરે → KruPa Digital Hub એડમિન → જાણકાર એપ → સેવા કેન્દ્ર માં ચકાસીને
// "ચાલુ" → દર કલાકે data/centers.json માં (scripts/sync-hub.mjs). નોંધણીમાં સેન્ટર પોતે લખે એટલું જ + એની ✓ કે નંબર
// એપમાં બતાવી શકાય. આધાર / કાર્ડનો ફોટો ક્યારેય નહીં. યાદી Digital Hub src/lib/jankarCenters.ts જેવી જ રાખવી.
import { APP } from './config.js';

export const CENTER_TYPES = {
  vce: { label: 'ગ્રામ પંચાયત (VCE)', ic: 'bank', tone: 'green' },
  csc: { label: 'CSC', ic: 'certificate', tone: 'indigo' },
  shop: { label: 'ઓનલાઇન દુકાન', ic: 'store', tone: 'orange' },
  office: { label: 'ઓફિસ', ic: 'clipboard', tone: 'sky' },
  other: { label: 'બીજું', ic: 'helping', tone: 'slate' },
};

export const CENTER_SERVICES = {
  aadhaar: 'આધાર કાર્ડ',
  pan: 'પાન કાર્ડ',
  ration: 'રેશનકાર્ડ',
  income: 'આવકનો દાખલો',
  caste: 'જાતિનો દાખલો',
  ayushman: 'આયુષ્માન કાર્ડ',
  eshram: 'ઈ-શ્રમ કાર્ડ',
  khedut: 'ખેડૂતનાં ફોર્મ',
  scholarship: 'શિષ્યવૃત્તિ',
  pension: 'પેન્શન / સહાયનાં ફોર્મ',
  bharti: 'ભરતીનાં ફોર્મ',
  bill: 'બિલ અને રિચાર્જ',
  print: 'ઝેરોક્ષ / પ્રિન્ટ',
};

// યુઝર 04/12/26: વધુ વિકલ્પ. Digital Hub હાલ group / friend / other જ ઓળખે, એટલે મોકલતી વખતે
// heard = HEARD_SEND (બાકીનાં = other) અને આખું નામ heardText માં (centerHeardSend).
export const CENTER_HEARD = {
  group: 'વોટ્સએપ ગ્રુપ',
  channel: 'વોટ્સએપ ચેનલ',
  youtube: 'YouTube',
  facebook: 'Facebook',
  instagram: 'Instagram',
  google: 'Google પર શોધ્યું',
  digitalhub: 'KruPa Digital Hub',
  friend: 'મિત્ર કે ઓળખીતા',
  other: 'બીજું',
};
const HEARD_SEND = new Set(['group', 'friend', 'other']);
export function centerHeardSend(key, otherText = '') {
  if (!CENTER_HEARD[key]) return { heard: '', heardText: '' };
  const text = key === 'other' ? otherText.trim() : CENTER_HEARD[key];
  return { heard: HEARD_SEND.has(key) ? key : 'other', heardText: text.slice(0, 80) };
}

// ગુજરાતી લખાણ (યુઝર 04/12/26): અંગ્રેજી અક્ષર નહીં, અંક અંગ્રેજીમાં (૦-૯ → 0-9)
export const guDigits = (t) => String(t).replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - 0x0ae6));
export function guOnly(t) {
  const clean = guDigits(t).replace(/[A-Za-z]/g, '');
  return { text: clean, removed: clean.length !== guDigits(t).length };
}

// યુઝર 01/12/26: ફક્ત સેન્ટર છે કે નહીં અને માહિતી સાચી છે કે નહીં. ચાર્જ સેન્ટરનો પોતાનો નિર્ણય, આપણે જોતા નથી.
export const CENTER_REPORTS = { closed: 'કાયમ બંધ છે', wrong: 'નંબર કે માહિતી ખોટી છે' };

// એડમિન સેન્ટર ચાલુ કરે ત્યારે વોટ્સએપ પર જવાબ આ નંબર પર (યુઝર 01/12/26)
export const CENTER_WA = '917777919128';
export const centerHello = (code) => `નમસ્તે 🙏 મારે જાણકાર એપમાં મારું સેન્ટર ઉમેરવું છે. નંબર: ${code}`;

// યોજના / દસ્તાવેજના પેજ પરથી: એ કામ કરતાં સેન્ટર જ (નામના શબ્દ પરથી). ન ઓળખાય તો બધાં.
const SERVICE_WORDS = [
  ['aadhaar', /આધાર/],
  ['pan', /પાન\s*કાર્ડ|PAN/i],
  ['ration', /રેશન/],
  ['income', /આવક/],
  ['caste', /જાતિ|ક્રીમી/],
  ['ayushman', /આયુષ્માન|PMJAY|મા\s*કાર્ડ/i],
  ['eshram', /ઈ-?શ્રમ|e-?shram/i],
  ['scholarship', /શિષ્યવૃત્તિ|સ્કોલરશિપ/],
  ['pension', /પેન્શન|સહાય/],
  ['bharti', /ભરતી|OJAS/i],
  ['khedut', /ખેડૂત|કિસાન|ખેતી|iKhedut/i],
];
export function serviceFor(item) {
  const text = `${item.title || ''} ${item.summary || ''}`;
  const hit = SERVICE_WORDS.find(([, re]) => re.test(item.title || ''));
  if (hit) return hit[0];
  if ((item.categories || []).includes('khedut')) return 'khedut';
  const any = SERVICE_WORDS.find(([, re]) => re.test(text));
  return any ? any[0] : '';
}

export const telOf = (c) => `tel:+91${c.phone}`;
export const waOf = (c, text = '') => `https://wa.me/91${c.phone}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const mapOf = (c) => c.map || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.name, c.village, c.taluka, c.district, 'Gujarat'].filter(Boolean).join(', '))}`;
export const placeLine = (c) => [c.village, c.taluka && `તા. ${c.taluka}`].filter(Boolean).join(', ');

/** ફોટો ફોનમાં જ નાનો (લાંબી બાજુ 1000 px, JPEG ≈100 KB) → data URL. ન બને તો ''. */
export async function shrinkPhoto(file, max = 1000, target = 160_000) {
  if (!file || !/^image\//.test(file.type)) return '';
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fff';
    cx.fillRect(0, 0, w, h);
    cx.drawImage(img, 0, 0, w, h);
    let q = 0.8;
    let out = cv.toDataURL('image/jpeg', q);
    while (out.length * 0.75 > target && q > 0.4) {
      q -= 0.1;
      out = cv.toDataURL('image/jpeg', q);
    }
    return out;
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}

const post = async (path, body) => {
  if (!navigator.onLine) return 'fail';
  try {
    // report.js બ્રાઉઝરનું જ છે (scripts/check-data આ ફાઇલની યાદી વાપરે), એટલે અહીં જરૂર પડે ત્યારે
    const { phoneId } = await import('./report.js');
    const res = await fetch(APP.krupa.digitalHub + path, {
      method: 'POST',
      // text/plain: બ્રાઉઝરને પહેલાં પરવાનગી પૂછવી ન પડે
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ ...body, id: phoneId() }),
      mode: 'cors',
      credentials: 'omit',
    });
    if (res.status === 204 || res.ok) return 'ok';
    if (res.status === 429) return 'limit';
    return res.status === 400 ? 'bad' : 'fail';
  } catch {
    return 'fail';
  }
};

/** 'ok' | 'limit' (આજની મર્યાદા) | 'bad' (વિગત અધૂરી) | 'fail' (નેટ / સર્વર) */
export const sendCenter = (form) => post('/api/jankar/center', form);
export const sendCenterReport = (center, reason) => post('/api/jankar/center-report', { center, reason });
