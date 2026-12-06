// "સુધારો" (યુઝર 06/12/26: "સુધારો કરવાનો થાય ત્યારે ફક્ત સુધારો બટન હોય, જાણકારમાંથી એડમિનમાં આવતાં બંને અલગ ન લાગે").
// Digital Hub ના એડમિનમાં "જાણકાર ખોલો" = આ એપ `?sudharo=1` સાથે. એ પછી આ ફોનમાં (localStorage) દરેક પેજ પર ઉપર
// "આ પેજ સુધારો" અને દરેક યોજના / દસ્તાવેજ / પ્રસંગના કાર્ડ પર "સુધારો" — Digital Hub ના એ જ કાર્ડના એડિટરમાં.
// બીજા કોઈને કંઈ ખાસ દેખાતું નથી; કોઈ જાતે `?sudharo=1` લખે તો પણ એડિટર Digital Hub ના એડમિન લોગિન વગર ખૂલતું નથી.
// આ મોડમાં ખોલેલાં પેજ આંકડામાં ગણાતાં નથી (એડમિનની તપાસ લોકોની મુલાકાત નથી).
// જૂના ફોન (Chrome 70+): `?.`, `??` નહીં (scripts/check-js.mjs).
import { APP } from './config.js';
import { icon } from './icons.js';

const KEY = 'gj:sudharo';
// એક જ ટૅબમાં ખૂલે: દરેક "સુધારો" નવી ટૅબ ન બનાવે
const TARGET = 'krupa-admin';

function read() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch (e) {
    return false;
  }
}
let on = read();

/** URL નું `?sudharo=1` / `?sudharo=0` વાંચી યાદ રાખે, પછી સરનામામાંથી કાઢે (શેર કરેલી લિંકમાં ન જાય). */
export function initSudharo() {
  const m = /[?&]sudharo=([01])/.exec(location.search);
  if (!m) return;
  on = m[1] === '1';
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch (e) {
    // private mode: આ ટૅબ પૂરતું
  }
  const rest = location.search.replace(/[?&]sudharo=[01]/, '').replace(/^&/, '?');
  history.replaceState(null, '', location.pathname + (rest === '?' ? '' : rest) + location.hash);
}

export const sudharoOn = () => on;

export function sudharoOff() {
  on = false;
  try {
    localStorage.removeItem(KEY);
  } catch (e) {
    // કંઈ નહીં
  }
}

const hub = (path) => `${(APP.krupa && APP.krupa.digitalHub) || 'https://www.krupadigitalhub.in'}${path}`;

/** આ પેજનું Digital Hub એડિટર (જાણકારના રસ્તા પ્રમાણે). */
export function sudharoPath(name, arg) {
  const id = encodeURIComponent(arg || '');
  if (name === 'scheme' && arg) return `/admin/guides/${id}`;
  if (name === 'event' && arg) return `/admin/guides/prasang?edit=${id}`;
  const pages = {
    all: '/admin/guides?k=scheme',
    find: '/admin/guides?k=scheme',
    for: '/admin/guides?k=scheme',
    docs: '/admin/guides?k=doc',
    events: '/admin/guides/prasang',
    event: '/admin/guides/prasang',
    today: '/admin/jankar/navu',
    help: '/admin/jankar/fon',
    kendra: '/admin/jankar/kendra',
    must: '/admin/jankar/jaruri',
    dhyan: '/admin/jankar/dhyan',
    contact: '/admin/feedback?from=jankar',
  };
  return pages[name] || '/admin/jankar';
}

/** કાર્ડની લિંક (#/scheme/<id>, #/event/<id>) → એનું એડિટર, બીજું કાર્ડ = "". */
export function sudharoCardPath(href) {
  const m = /^#\/(scheme|event)\/([^/?#]+)/.exec(href || '');
  return m ? sudharoPath(m[1], decodeURIComponent(m[2])) : '';
}

const link = (path, label, cls) => `<a class="${cls}" href="${hub(path)}" target="${TARGET}" rel="noopener">${icon('fill', 'ic-sm')}<span>${label}</span></a>`;

/** દરેક render પછી: ઉપર પટ્ટી + કાર્ડ પર "સુધારો" (મોડ બંધ હોય તો કંઈ નહીં). */
export function applySudharo(root, name, arg) {
  if (!on || !root) return;
  const bar = document.createElement('div');
  bar.className = 'sd-bar';
  bar.innerHTML = `<b>સુધારા ચાલુ</b>${link(sudharoPath(name, arg), 'આ પેજ સુધારો', 'sd-page')}<button type="button" class="sd-off" data-action="sudharo-off">બંધ કરો</button>`;
  root.insertBefore(bar, root.firstChild);
  const cards = root.querySelectorAll('a.tcard');
  for (let i = 0; i < cards.length; i++) {
    const a = cards[i];
    const path = sudharoCardPath(a.getAttribute('href'));
    if (!path || !a.parentNode) continue;
    const wrap = a.parentNode;
    wrap.classList.add('sd-wrap');
    wrap.insertAdjacentHTML('beforeend', link(path, 'સુધારો', 'sd-card'));
  }
}
