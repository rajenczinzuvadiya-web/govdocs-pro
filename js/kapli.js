// "પુરાવાની કાપલી" નો QR (યુઝર 06/12/26): KruPa Digital Hub માં ઓપરેટર કાપલી છાપે, એના QR માં આ એપની લિંક
// `?k=<ઓપરેટરનો 10 અંકનો મોબાઈલ>#/scheme/<id>`. ગ્રાહક સ્કેન કરે એટલે એ સેવાનું પેજ ખૂલે અને ઉપર
// "ચિઠ્ઠી આપનાર સેન્ટર" + વોટ્સએપ / ફોન બટન. નંબર ફક્ત આ ટૅબમાં (sessionStorage), સરનામામાંથી તરત કાઢે.
// નંબર કાપલી પર છપાયેલો જ છે; આંકડામાં ફક્ત "કાપલીથી આવ્યા" + કાર્ડ, નંબર ક્યારેય નહીં.
// જૂના ફોન (Chrome 70+): `?.`, `??` નહીં (scripts/check-js.mjs).
import { icon, socialIcon } from './icons.js';
import * as stats from './stats.js';

const KEY = 'gj:kapli';
const OK = /^[6-9]\d{9}$/;
let mobile = '';
let hidden = false;

function remember(m) {
  try {
    if (m) sessionStorage.setItem(KEY, m);
    else sessionStorage.removeItem(KEY);
  } catch (e) {
    // private mode: આ પેજ પૂરતું
  }
}

/** URL નું `?k=` વાંચે, યાદ રાખે, ગણે અને સરનામામાંથી કાઢે (શેર કરેલી લિંકમાં નંબર ન જાય). */
export function initKapli() {
  const m = /[?&]k=([^&#]*)/.exec(location.search);
  if (m) {
    const n = decodeURIComponent(m[1]).replace(/\D/g, '');
    const id = (/^#\/scheme\/([a-z0-9-]{1,60})/.exec(location.hash) || [])[1] || 'home';
    stats.count('view', 'k:' + id);
    mobile = OK.test(n) ? n : '';
    remember(mobile);
    const rest = location.search.replace(/[?&]k=[^&#]*/, '').replace(/^&/, '?');
    history.replaceState(null, '', location.pathname + (rest === '?' ? '' : rest) + location.hash);
    return;
  }
  try {
    const s = sessionStorage.getItem(KEY) || '';
    mobile = OK.test(s) ? s : '';
  } catch (e) {
    mobile = '';
  }
}

export const kapliOn = () => Boolean(mobile) && !hidden;

export function kapliOff() {
  hidden = true;
  remember('');
}

/** પેજની ઉપરનું બોક્સ. `title` = ખુલ્લી સેવાનું નામ (વોટ્સએપ મેસેજમાં), નહીં તો ''. */
export function kapliBox(title, esc) {
  if (!kapliOn()) return '';
  const text = title ? `નમસ્તે 🙏 મારે "${title}" નું કામ કરાવવું છે.` : 'નમસ્તે 🙏 મારે કામ કરાવવું છે.';
  const shown = mobile.slice(0, 5) + ' ' + mobile.slice(5);
  return `<section class="kapli-box" aria-label="ચિઠ્ઠી આપનાર સેન્ટર">
    <div class="kapli-t"><b>ચિઠ્ઠી આપનાર સેન્ટર</b><span>મો. ${esc(shown)}</span></div>
    <div class="kapli-a">
      <a class="btn btn-ok" href="https://wa.me/91${mobile}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">${socialIcon('whatsapp')}વોટ્સએપ કરો</a>
      <a class="btn" href="tel:+91${mobile}">${icon('call')}ફોન કરો</a>
    </div>
    <button type="button" class="kapli-x" data-action="kapli-off" aria-label="બંધ કરો">${icon('close')}</button>
  </section>`;
}
