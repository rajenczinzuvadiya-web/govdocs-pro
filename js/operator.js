// 🔗 જાણકારથી KruPa Digital Hub / Doc Hub ની લિંક (યુઝર 08/12/26, "UTM"): ત્યાંની એપ જોઈ શકે કે નવો સભ્ય જાણકારથી આવ્યો,
// અને કયા ભાગથી (place = yojana / dastavej / home / menu / footer). એપ અને અલગ પેજ (scripts/build-pages.mjs) બંને વાપરે.
import { APP } from './config.js';

export function krupaLink(app, place) {
  const base = (APP.krupa && APP.krupa[app]) || '';
  if (!base) return '';
  const u = new URL(base);
  u.searchParams.set('utm_source', 'jankar');
  u.searchParams.set('utm_medium', 'app');
  u.searchParams.set('utm_campaign', String(place || 'app').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'app');
  return u.toString();
}

// યોજના / દસ્તાવેજના પાના પર ઓપરેટર માટે એક પટ્ટી: આ કામનાં ફોર્મ Digital Hub માં.
export const OPERATOR_HEAD = 'VCE કે ઓપરેટર છો?';
export const OPERATOR_LINE = 'આ કામનાં ફોર્મ KruPa Digital Hub માં ભરીને A4 પર પ્રિન્ટ કરો.';
export const OPERATOR_BUTTON = 'KruPa Digital Hub ખોલો';
