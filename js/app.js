import { krupaLink, OPERATOR_BUTTON, OPERATOR_HEAD, OPERATOR_LINE } from './operator.js';
import { APP } from './config.js';
import { CATEGORIES, CATEGORY_BY_ID, JATI, OCCUPATIONS, INCOME, DISTRICTS } from './options.js';
import { store } from './store.js';
import { matches, sortForProfile, isExpired, daysLeft, deadlineText, formatDate, findSchemes } from './match.js';
import { icon, tile, glyph, linePath, socialIcon } from './icons.js';
import { INFO_PAGES, INFO_LINKS, INFO_UPDATED } from './pages.js';
import { sendFeedback } from './feedback.js';
import { installWaPicker, isAndroid, readWaApp, saveWaApp } from './wa.js';
import { canInstall, setupInstall } from './install.js';
import { openViewer, closeViewer } from './viewer.js';
import { trackPage, trackEvent } from './analytics.js';
import * as stats from './stats.js';
import { fromHub } from './live.js';
import { initSudharo, sudharoOn, sudharoOff, applySudharo } from './sudharo.js';
import { initKapli, kapliOff, kapliBox } from './kapli.js';
import { initTilt } from './tilt.js';
import { NEWS_TYPES, applyPostDates, buildNews, dueItems, splitForProfile } from './news.js';
import { buildIndex, answer as sathiAnswer } from './sathi.js';
import { readState, writeState, registerDueCheck, askPermission, permission as notifyPermission } from './reminders.js';
import { CENTER_TYPES, CENTER_SERVICES, CENTER_HEARD, CENTER_REPORTS, CENTER_WA, centerHello, centerHeardSend, guOnly, guDigits, serviceFor, telOf, waOf, mapOf, placeLine, shrinkPhoto, sendCenter, sendCenterReport } from './centers.js';

// index.html: આ ન થાય તો "Chrome જૂનું છે" બતાવે (એપ ચાલુ જ ન થઈ)
window.__gjRun = 1;

const state = {
  schemes: [],
  docs: [],
  docGroups: [],
  // યોજનાના વિભાગ (Digital Hub માંથી, યુઝર 02/12/26 "વિભાગ પ્રમાણે")
  schemeGroups: [],
  events: [],
  updates: [],
  // ધ્યાન રાખો (data/dhyan.json): સૂચના, ફ્રોડ, સામાન્ય ભૂલ — હોમની ફરતી પટ્ટી
  dhyan: [],
  helplines: [],
  // ફોર્મ ક્યાં ભરાવવું? (data/centers.json, js/centers.js)
  centers: [],
  profile: store.getProfile(),
  seen: new Set(store.getSeen() || []),
  // ફરજિયાત દસ્તાવેજ (data/essentials.json): બધા માટે + વર્ગ પ્રમાણે
  essentials: { all: [], roles: {} },
  loaded: false,
  error: false,
};

const $view = document.getElementById('view');
const $toast = document.getElementById('toast');
const $modal = document.getElementById('modal');

// ---------- નાનાં સાધનો ----------

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 3200);
}

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const visible = (list) => list.filter((s) => !isExpired(s));
const allItems = () => [...state.schemes, ...state.docs];
const findItem = (id) => state.schemes.find((s) => s.id === id) || state.docs.find((s) => s.id === id);
const isDoc = (s) => s.kind === 'doc';
const isNew = (s) => !state.seen.has(s.id);
const itemHref = (s) => `#/scheme/${encodeURIComponent(s.id)}`;
const appUrl = () => location.origin + location.pathname;
// કાર્ડનું અલગ પેજ (scripts/build-pages.mjs) — શેર અને ભૂલ / સૂચનમાં આ લિંક: ખોલનારને નામ + ફોટો દેખાય, Google પણ ગણે
const canShare = () => typeof navigator.share === 'function';
const pageUrl = (s) => `${location.origin}/${isDoc(s) ? 'dastavej' : 'yojana'}/${encodeURIComponent(s.id)}/`;
const eventUrl = (e) => `${location.origin}/prasang/${encodeURIComponent(e.id)}/`;

function markSeen(id) {
  if (state.seen.has(id)) return;
  state.seen.add(id);
  store.setSeen([...state.seen]);
}

// ---------- ડેટા ----------

// "⚠️ ચકાસો" ફક્ત એડમિન માટેનું નિશાન (Digital Hub ગાઇડ મેનેજ): લોકોને ન દેખાય (યુઝર 24/11/26).
// લખાણમાંથી કાઢી નાખે; ફક્ત "⚠️ ચકાસો" હોય તે ખાનું ખાલી = દેખાય નહીં. રકમ / "મફત" નું નાનું લેબલ
// ન ચકાસાયેલી વિગત પરથી ન બને, એટલે એ જાણ `unsure` માં રહે.
const UNSURE_RE = /\s*⚠\uFE0F?(?:\s*ચકાસો)?/gu;
const calm = (v) =>
  typeof v === 'string'
    ? v.replace(UNSURE_RE, '').trim()
    : Array.isArray(v)
      ? v.map(calm).filter((x) => x !== '')
      : v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, calm(x)]))
        : v;
const calmCard = (s) => ({ ...calm(s), unsure: { benefit: /⚠/.test(s.benefit || ''), fee: /⚠/.test(s.fee || '') } });

// data/ ની ફાઇલો (અને Digital Hub નું નવું, js/live.js) → state. પહેલી વાર અને Digital Hub માં ફેરફાર આવે ત્યારે.
let rawData = null;
function useData(r) {
  rawData = r;
  const { schemes: s, updates: u } = r;
  const d = r.documents || {};
  const ev = r.events || {};
  const es = r.essentials || {};
  const dh = r.dhyan || {};
  state.dhyan = (dh.items || []).filter((x) => x && x.text && DHYAN_TYPES[x.type]);
  state.essentials = { all: es.all || [], roles: es.roles || {} };
  // પોસ્ટમાં લખેલી છેલ્લી તારીખ (itemId + lastDate) યોજના પર પણ લાગે (js/news.js, યુઝર 27/11/26)
  state.schemes = applyPostDates((s.schemes || []).map(calmCard), u.updates);
  // યુઝર 26/11/26: "આજે શું નવું" ફક્ત છેલ્લા 30 દિવસની પોસ્ટ; કંઈ ન હોય તો 🔔 દેખાય જ નહીં.
  // યુઝર 27/11/26: + છેલ્લી તારીખ હજી ન ગઈ હોય એવી પોસ્ટ + જે યોજનાનું ફોર્મ ચાલુ છે એની આપોઆપ પોસ્ટ.
  state.updates = buildNews(u.updates, state.schemes);
  state.docs = (d.documents || []).map(calmCard);
  state.docGroups = d.groups || [];
  state.schemeGroups = s.groups || [];
  state.events = (ev.events || []).map(calm);
  state.dataUpdatedOn = s.updatedOn || null;
  state.error = false;
  // નંબરનું પેજ: ન મળે તો ખાલી સંદેશ
  state.helplines = (r.helplines || {}).helplines || state.helplines || [];
  state.centers = ((r.centers || {}).centers || state.centers || []).filter((c) => c && c.id && c.name && /^[6-9]\d{9}$/.test(c.phone || ''));
}

async function loadData() {
  // index.html માં ડેટા JS ની સાથે જ મંગાવાય છે (window.__gjData, 29/11/26: Google ની સ્પીડ તપાસ). પહેલી વાર એ વાપરવો,
  // "ફરી પ્રયત્ન" માં નવો. બધી ફાઇલ એકસાથે (પહેલાં ત્રણ વારમાં એક પછી એક આવતી, એટલે હોમ મોડું દેખાતું).
  const pre = window.__gjData || {};
  window.__gjData = null;
  const get = (f) => (pre[f] || fetch('data/' + f, { cache: 'no-cache' })).then((r) => r.json());
  const helplines = get('helplines.json').catch(() => null);
  const centers = get('centers.json').catch(() => null);
  try {
    const [schemes, updates, documents, events, essentials, dhyan] = await Promise.all([
      get('schemes.json'),
      get('updates.json'),
      get('documents.json').catch(() => null),
      get('events.json').catch(() => null),
      get('essentials.json').catch(() => null),
      get('dhyan.json').catch(() => null),
    ]);
    useData({ schemes, updates, documents, events, essentials, dhyan, helplines: await helplines, centers: await centers });
    // પહેલી વાર: હાલનું બધું "જોયેલું", પછી આવે તે જ "નવું"
    if (store.getSeen() === null) {
      state.seen = new Set(allItems().map((x) => x.id));
      store.setSeen([...state.seen]);
    }
  } catch {
    state.error = true;
    state.helplines = ((await helplines) || {}).helplines || state.helplines || [];
    state.centers = (((await centers) || {}).centers || state.centers || []).filter((c) => c && c.id && c.name && /^[6-9]\d{9}$/.test(c.phone || ''));
  }
  state.loaded = true;
}

// Digital Hub માં ફેરફાર → તરત (યુઝર 05/12/26). ખૂલે ત્યારે અને પાછા આવો ત્યારે (1 મિનિટે એક વાર) js/live.js તપાસે;
// નવું હોય તો ફરી બતાવે. કંઈ લખતા હો (શોધ, સેન્ટર ફોર્મ) ત્યારે પેજ ન બદલે: નવું આગલા પેજથી દેખાય.
let hubCheckedAt = 0;
async function checkHub() {
  if (!rawData || Date.now() - hubCheckedAt < 60000) return;
  hubCheckedAt = Date.now();
  const fresh = await fromHub(rawData);
  if (!fresh) return;
  useData(fresh);
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (!typing && !kAddOpen) render(true);
}

// ---------- નાના ભાગ (બધાં પેજમાં) ----------

function pageHead(title, sub = '', ic = '', back = '') {
  return `
    <div class="page-head">
      ${back ? `<a class="back-btn" href="${back}" data-action="back" aria-label="પાછા">${icon('arrow')}</a>` : ''}
      ${ic ? `<span class="ph-icon">${icon(ic, 'ic')}</span>` : ''}
      <div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
    </div>`;
}

// રંગીન tile, અંદર line આઇકન (હોમ અને સ્વાગતનાં મોટાં બટન)
const lineTile = (name, tone) => `<span class="tile tone-${tone}" aria-hidden="true">${icon(name)}</span>`;

const catTile = (id, size = '') => {
  const c = CATEGORY_BY_ID[id];
  return c ? tile(c.icon, c.tone, size) : tile('clipboard', 'slate', size);
};
const groupOf = (id) => state.docGroups.find((g) => g.id === id) || state.schemeGroups.find((g) => g.id === id);
const groupTile = (id, size = '') => {
  const g = groupOf(id);
  return g ? tile(g.icon, g.tone, size) : tile('clipboard', 'slate', size);
};
// Digital Hub માં મૂકેલો ફોટો (https) — હોય તો રંગીન tile ને બદલે ફોટો
const pic = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : '');
function itemTile(s, profile) {
  if (pic(s.image)) return `<span class="tile pic" aria-hidden="true"><img src="${esc(pic(s.image))}" alt="" loading="lazy" decoding="async"></span>`;
  if (isDoc(s)) return groupTile(s.group);
  const cats = (profile && profile.categories) || [];
  return catTile(s.categories.find((c) => cats.includes(c)) || s.categories[0]);
}

// ---------- થંબનેલ (યુઝર 22/11/26: YouTube ની જેમ મોટો ફોટો, જેથી લોકો ક્લિક કરે) ----------
// Digital Hub નો ફોટો હોય તો ફોટો; ન હોય (કે ન ખૂલે) તો આપોઆપ થંબનેલ: રંગ + મોટો આઇકન + ટૂંકું નામ + ₹ રકમ.

// ટૂંકું નામ: "(" કે " — " પહેલાંનો ભાગ ("વૃદ્ધ પેન્શન (નિરાધાર…)" → "વૃદ્ધ પેન્શન")
const shortTitle = (t) => String(t || '').split(/\s*\(|\s+[—–-]\s+/)[0].trim() || String(t || '');
// લાભની ₹ રકમ — ફક્ત લાભ ચકાસાયેલો હોય (calmCard) અને આખા લાભમાં એક જ રકમ હોય ત્યારે
// (ઉંમર / પ્રકાર પ્રમાણે જુદી રકમ હોય તો એક રકમ મોટા અક્ષરે બતાવવી ગેરમાર્ગે દોરે, Play ની "ભ્રામક દાવા" નીતિ)
function rupee(s) {
  const b = String(s.benefit || '');
  if (!b || (s.unsure && s.unsure.benefit) || /\d\s*\/\s*\d/.test(b)) return '';
  const all = b.match(/₹\s?\d+(?:,\d+)*(?:\s*(?:લાખ|કરોડ))?/g) || [];
  return all.length === 1 ? all[0].replace(/\s+/g, ' ') : '';
}
// કાર્ડનો રંગ, આઇકન અને ઉપરનું નાનું લેબલ
function itemLook(s, profile) {
  if (isDoc(s)) {
    const g = groupOf(s.group);
    return g ? { ic: g.icon, tone: g.tone, label: g.label } : { ic: 'clipboard', tone: 'slate', label: 'દસ્તાવેજ' };
  }
  const cats = (profile && profile.categories) || [];
  const c = CATEGORY_BY_ID[s.categories.find((x) => cats.includes(x)) || s.categories[0]];
  return c ? { ic: c.icon, tone: c.tone, label: c.label } : { ic: 'clipboard', tone: 'slate', label: 'યોજના' };
}
const safeTone = (t) => (/^[a-z]+$/.test(t || '') ? t : 'blue');

/**
 * થંબનેલ (16:9). o = { img, tone, ic, emo, label, name, big, chip, badges, cls }
 * ફોટો ઉપર રહે; ફોટો ન ખૂલે તો `img` નીકળી જાય ને નીચેનું આપોઆપ થંબનેલ દેખાય (setupThumbFallback).
 */
function thumb(o) {
  const src = pic(o.img);
  return `<span class="thumb tone-${safeTone(o.tone)}${o.cls ? ' ' + o.cls : ''}">
    <span class="th-auto" aria-hidden="true">
      ${o.emo ? `<span class="th-emo">${esc(o.emo)}</span>` : glyph(o.ic, 'th-ic')}
      ${o.label ? `<span class="th-lab">${esc(o.label)}</span>` : ''}
      ${o.big ? `<b class="th-big">${esc(o.big)}</b>` : ''}
      ${o.name ? `<b class="th-name">${esc(o.name)}</b>` : ''}
      ${o.chip ? `<span class="th-chip">${esc(o.chip)}</span>` : ''}
    </span>
    ${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : ''}
    ${src && /\bhero\b/.test(o.cls || '') ? `<button type="button" class="th-zoom" data-zoom-src="${esc(src)}">${icon('expand', 'ic-sm')}મોટો જુઓ</button>` : ''}
    ${o.badges ? `<span class="th-badges">${o.badges}</span>` : ''}
  </span>`;
}

// યોજના / દસ્તાવેજનું થંબનેલ. badges = true હોય તો "નવું", તારીખ, ★ સેવ ઉપર.
function itemThumb(s, { badges = true, cls = '' } = {}) {
  const look = itemLook(s, state.profile);
  const b = [];
  if (badges) {
    if (isNew(s)) b.push(`<span class="thb thb-new">${icon('sparkle', 'ic-sm')}નવું</span>`);
    if (!isDoc(s)) {
      const d = deadlineText(s);
      // યુઝર 27/11/26: છેલ્લી તારીખ દૂર હોય ત્યારે લીલો "ફોર્મ ચાલુ" બિલ્લો (નજીક હોય તો લાલ "x દિવસ બાકી")
      if (d.tone === 'soon') b.push(`<span class="thb thb-open">${icon('forms', 'ic-sm')}ફોર્મ ચાલુ</span>`);
      else if (d.tone !== 'ok') b.push(`<span class="thb thb-${d.tone}">${icon('clock', 'ic-sm')}${esc(d.text)}</span>`);
    }
    if (store.isSaved(s.id)) b.push(`<span class="thb thb-saved">${icon('starfill', 'ic-sm')}સેવ</span>`);
  }
  let chip = '';
  if (isDoc(s)) chip = /^મફત/.test(s.fee || '') && !(s.unsure && s.unsure.fee) ? 'મફત' : '';
  else chip = rupee(s);
  return thumb({ img: s.image, tone: look.tone, ic: look.ic, label: look.label, name: shortTitle(s.title), chip, badges: b.join(''), cls });
}

// કાર્ડ: ઉપર થંબનેલ, નીચે નામ + એક લીટી + ›
function tcard(href, th, title, line, extra = '') {
  return `<li><a class="tcard" href="${href}">${th}<span class="tc-body"><span class="tc-text"><span class="tc-title">${esc(title)}</span>${line ? `<span class="tc-line">${esc(line)}</span>` : ''}${extra}</span>${icon('chev', 'ic-sm chev')}</span></a></li>`;
}

// યુઝર 26/11/26: યોજના / દસ્તાવેજ / પ્રસંગના કાર્ડમાં ફોટા નીચે ફક્ત નામ (નામ + વિગત બંને હોય તો નામ તરત ધ્યાનમાં ન આવે)
function itemCard(s) {
  return tcard(itemHref(s), itemThumb(s), s.title, '');
}

function eventCard(e, mine) {
  const badges = mine ? `<span class="thb thb-mine">તમારા માટે</span>` : '';
  return tcard(`#/event/${e.id}`, thumb({ img: e.image, tone: 'blue', emo: e.icon, name: e.title, badges }), e.title, '');
}

// યુઝર 25/11/26 (3): નંબરનું પણ ફોટો + વિગત પેજ (#/help/<નંબર>). કાર્ડ → વિગત; "ફોન કરો" સીધો ફોન.
const helpThumb = (h, cls = 'th-num') => thumb({ img: h.image, tone: h.tone || 'green', ic: 'phone', big: h.display || h.number, cls });
function helpCard(h) {
  const num = h.display || h.number;
  return `<li class="hcard"><a class="tcard" href="#/help/${esc(h.number)}">${helpThumb(h)}<span class="tc-body"><span class="tc-text"><span class="tc-title">${esc(h.title)}</span>${h.about ? `<span class="tc-line">${esc(h.about)}</span>` : ''}</span>${icon('chev', 'ic-sm chev')}</span></a>
    <a class="hc-call" href="tel:${esc(h.number)}" aria-label="${esc(num)} પર ફોન કરો">${icon('call', 'ic-sm')}ફોન કરો</a></li>`;
}

function itemList(items, empty) {
  if (!items.length) return `<div class="empty">${empty}</div>`;
  return `<ul class="tgrid">${items.map((s) => itemCard(s)).join('')}</ul>`;
}

// ફૂટર: દરેક પેજના છેલ્લે (સ્ક્રીનના તળિયે), એક જ જગ્યાએથી. KruPa Digital Hub ના ફૂટર જેવું:
// અમારી એપ · અમને ફોલો કરો · માહિતીનાં પેજ · ©
const COPY_FROM = 2026;
// ફૂટર: ફક્ત નિયમોનાં પેજ અને © (યુઝર 17/11/26: "વધારાનું કાઢી નાખો"). એપ અને ફોલો હોમ પર છે.
// યુઝર 19/11/26: એક સ્ક્રીન પર એક લિંક બે વાર નહીં, "સંપર્ક" અને "અમારા વિશે" મેનુમાં છે એટલે ફૂટરમાં નહીં.
const FOOT_SKIP = new Set(['about', 'contact']);
function renderFooter() {
  const y = new Date().getFullYear();
  document.getElementById('foot').innerHTML = `
    <nav class="foot-links" aria-label="માહિતી">${INFO_LINKS.filter((l) => !FOOT_SKIP.has(l.route)).map((l) => `<a href="#/${l.route}">${esc(l.label)}</a>`).join('')}</nav>
    <p class="fcopy">© ${y > COPY_FROM ? `${COPY_FROM}–${y}` : COPY_FROM} ${esc(APP.name)} · KruPa Digital Hub<span class="fnote">ફક્ત માહિતી · સરકારી એપ નથી · અરજી કે સેવા અમે આપતા નથી</span></p>
    ${webFooter(y)}`;
}

// 🖥 કમ્પ્યુટરનું મોટું ફૂટર (યુઝર 07/12/26, KruPa Digital Hub જેવું): લોગો + લીટી, ઝડપી લિંક, માહિતી, અમારી બીજી એપ,
// અમને ફોલો કરો, નીચે © + "ફક્ત માહિતી". ફક્ત 1024 px થી (app.css .wfoot); ફોનમાં ઉપરનું પાતળું ફૂટર જ.
function webFooter(y) {
  const k = APP.krupa || {};
  const apps = [
    k.digitalHub && { href: krupaLink('digitalHub', 'footer'), logo: 'icons/digital-hub.webp', name: 'KruPa Digital Hub', line: 'સરકારી ફોર્મ ભરો અને પ્રિન્ટ કરો' },
    k.docHub && { href: krupaLink('docHub', 'footer'), logo: 'icons/doc-hub.webp', name: 'KruPa Doc Hub', line: 'ઝેરોક્ષ / પ્રિન્ટની દુકાન માટે' },
  ].filter(Boolean);
  const quick = navItems().filter((n) => !n.group).slice(0, 6);
  const link = (href, label) => `<li><a href="${href}"><span class="wf-dash" aria-hidden="true"></span>${esc(label)}</a></li>`;
  const social = APP.social || [];
  return `<div class="wfoot" data-web-footer>
    <div class="wf-grid">
      <div class="wf-brand">
        <a class="wf-logo" href="#/"><img src="icons/logo.webp" alt="" width="44" height="44"><span>${esc(APP.name)}</span></a>
        <p>યોજના, સહાય અને દાખલાની માહિતી — ગામના દરેક માટે, સરળ ગુજરાતીમાં.</p>
      </div>
      <nav aria-label="ઝડપી લિંક"><p class="wf-h">ઝડપી લિંક</p><ul>${quick.map((n) => link(n.href, n.label)).join('')}</ul></nav>
      <nav aria-label="માહિતી"><p class="wf-h">માહિતી</p><ul>${INFO_LINKS.map((l) => link('#/' + l.route, l.label)).join('')}</ul></nav>
      ${apps.length ? `<div><p class="wf-h">અમારી બીજી એપ</p><ul class="wf-apps">${apps
        .map((a) => `<li><a href="${esc(a.href)}" target="_blank" rel="noopener"><img src="${a.logo}" alt="" width="36" height="36"><span><b>${esc(a.name)}</b><small>${esc(a.line)}</small></span></a></li>`)
        .join('')}</ul></div>` : ''}
      ${social.length ? `<div><p class="wf-h">અમને ફોલો કરો</p><ul class="wf-social">${social
        .map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener" aria-label="${esc(l.label)}" title="${esc(l.label)}" data-social="${esc(l.id)}" style="--soc:${esc(l.color)}">${socialIcon(l.id)}</a></li>`)
        .join('')}</ul></div>` : ''}
    </div>
    <p class="wf-copy"><span>© ${y > COPY_FROM ? `${COPY_FROM}–${y}` : COPY_FROM} ${esc(APP.name)} · KruPa Digital Hub</span><span>ફક્ત માહિતી · સરકારી એપ નથી · અરજી કે સેવા અમે આપતા નથી</span></p>
  </div>`;
}

// ---------- છેલ્લી તારીખની યાદ ----------

function dueSoon() {
  return store
    .getSaved()
    .map(findItem)
    .filter((s) => s && s.lastDate)
    .filter((s) => {
      const d = daysLeft(s);
      return d >= 0 && d <= APP.reminderDays;
    })
    .sort((a, b) => daysLeft(a) - daysLeft(b));
}

function reminderNote() {
  const due = dueSoon();
  if (!due.length) return '';
  return `
    <div class="note note-danger mt" role="alert">${icon('bell')}
      <div><strong>છેલ્લી તારીખ નજીક છે</strong>
        <ul>${due.map((s) => `<li><a href="${itemHref(s)}">${esc(s.title)}</a>: ${esc(deadlineText(s).text)}</li>`).join('')}</ul>
      </div>
    </div>`;
}

/** સેવ કરેલી યોજના sw.js માટે (એપ ખોલ્યા વગર યાદ, js/reminders.js) */
function writeReminders(notified = store.getNotified()) {
  const saved = store.getSaved();
  const items = saved
    .map(findItem)
    .filter((s) => s && s.lastDate && !isExpired(s))
    .map((s) => ({ id: s.id, title: s.title, lastDate: s.lastDate, url: appUrl() + itemHref(s) }));
  return writeState({ saved, items, notified, days: APP.reminderDays });
}

async function notifyDue() {
  // sw.js એ આજે બતાવ્યું હોય તો ફરી નહીં
  const st = await readState();
  const notified = { ...store.getNotified(), ...((st && st.notified) || {}) };
  store.setNotified(notified);
  await writeReminders(notified);
  if (notifyPermission() !== 'granted') return;
  registerDueCheck();
  const today = todayISO();
  const due = dueSoon().filter((s) => notified[s.id] !== today);
  if (!due.length) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    for (const s of due) {
      await reg.showNotification(s.title, {
        body: deadlineText(s).text + ' — અરજી કરવાનું ભૂલશો નહીં.',
        icon: 'icons/icon-192.png',
        tag: 'due-' + s.id,
        data: { url: appUrl() + itemHref(s) },
      });
      notified[s.id] = today;
    }
    store.setNotified(notified);
    writeReminders(notified);
  } catch {
    /* નોટિફિકેશન ન બતાવી શકાય તો હોમ પરની સૂચના તો છે જ */
  }
}

// ---------- પ્રોફાઇલ / સેટિંગ ----------

function categoryChoices(selected) {
  return CATEGORIES.map(
    (c) => `
    <label class="choice">
      <input type="checkbox" name="categories" value="${c.id}" ${selected.includes(c.id) ? 'checked' : ''}>
      <span class="choice-body">${tile(c.icon, c.tone)}<span><b>${esc(c.label)}</b><small>${esc(c.hint)}</small></span></span>
    </label>`
  ).join('');
}

// સ્વાગત પેજ નથી (યુઝર 24/11/26): અક્ષરનું કદ અને દેખાવ પ્રોફાઇલ પેજના "સેટિંગ" માં.
const TEXT_SIZES = [
  [100, 'સામાન્ય'],
  [110, 'મોટા'],
  [120, 'ખૂબ મોટા'],
];
// દેખાવ: 0 લાઇટ, 2 વચ્ચેનો (આછો રાખોડી), 3 ડાર્ક — KruPa ની પહેલી ગોઠવણી જેવું
const LOOKS = [
  [0, 'લાઇટ'],
  [2, 'વચ્ચેનો'],
  [3, 'ડાર્ક'],
];

// ---------- હોમ (KruPa Digital Hub ના હોમ જેવું) ----------

let homeQuery = '';

function shelfHead(ic, title, href, label) {
  return `<div class="shelf-head"><h2 class="box-title">${icon(ic)}${title}</h2>${href ? `<a class="shelf-link" href="${href}">${label} ${icon('chev', 'ic-sm')}</a>` : ''}</div>`;
}

function homeResults() {
  const q = homeQuery.trim().toLowerCase();
  if (!q) return '';
  const hits = [...visible(state.schemes), ...state.docs].filter((s) => searchText(s).includes(q)).slice(0, 30);
  return `
    <a class="find-cta sathi-cta" href="#/sathi" data-action="sathi-open" data-q="${esc(homeQuery.trim())}">${lineTile('chat', 'blue')}<span><b>જાણકાર સાથીને પૂછો</b><small>${esc(homeQuery.trim())}</small></span>${icon('chev', 'ic-sm chev')}</a>
    <h2 class="section-title">${icon('search')}શોધનું પરિણામ <span class="count">${hits.length}</span></h2>
    ${itemList(hits, 'કંઈ મળ્યું નહીં. બીજો શબ્દ લખી જુઓ, જેમ કે "પેન્શન" કે "aavak".')}`;
}

// યુઝર 03/12/26: શોધનું પરિણામ શોધ ખાનાની બરાબર નીચે (પહેલાં સેન્ટર / ધ્યાન પટ્ટી પછી હતું, મોબાઇલમાં દેખાતું નહીં).
// યુઝર 27/11/26: "તમારા માટે યોજના શોધો" હવે "શું જાણવું છે?" ના ખાનામાં જ, 4 કાર્ડ નીચે આખી પહોળાઈની હાર
// (5મું નાનું કાર્ડ 2-2 ની ગોઠવણ તોડે; અલગ ખાનું હોમ લાંબું કરે).
// હોમ (યુઝર 24/11/26): ટૂંકું — "શું જાણવું છે?" (શોધ + 4 ભાગ) અને "તમે કોણ છો?" (વર્ગ). પછી તરત બીજી એપ અને ફોલો.
// ફોન નંબર હોમ પર નહીં: ઉપરની પટ્ટીમાં "ઇમરજન્સી નંબર" બટન.
const schemesFor = (c) => visible(state.schemes).filter((s) => (s.categories || []).includes(c));
const essentialCount = () => state.essentials.all.filter((x) => findItem(x.id)).length;

// 4 મોટાં બટન (યુઝર 25/11/26: "સારા નથી લાગતા") — રંગીન કાર્ડ: સફેદ આઇકન, નામ, સંખ્યા, ખૂણે મોટો ઝાંખો આઇકન
function homeAsk() {
  const tiles = [
    ['#/all', 'book', 'indigo', 'યોજના', `${visible(state.schemes).length} યોજના`],
    ['#/docs', 'certificate', 'sky', 'દસ્તાવેજ', `${state.docs.length} દસ્તાવેજ`],
    ['#/events', 'calendar', 'pink', 'જીવનના પ્રસંગ', `${state.events.length} પ્રસંગ`],
    ['#/must', 'idcard', 'green', 'ફરજિયાત દસ્તાવેજ', 'દરેક પાસે હોવા જોઈએ'],
  ];
  return `<ul class="qgrid">${tiles
    .map(([href, ic, tone, t, line]) => `<li><a class="qtile tone-${tone}" href="${href}"><span class="q-ic" aria-hidden="true">${glyph(ic)}</span><span class="q-t"><b>${t}</b><small>${line}</small></span><span class="q-bg" aria-hidden="true">${glyph(ic)}</span></a></li>`)
    .join('')}</ul>`;
}

// ---------- ધ્યાન રાખો: હોમની ફરતી પટ્ટી (યુઝર 25/11/26: "ચેતવણી" ને બદલે, આપમેળે બદલાય) ----------
const DHYAN_TYPES = {
  suchna: { label: 'સૂચના', ic: 'info', tone: 'info' },
  fraud: { label: 'ફ્રોડથી સાવધાન', ic: 'shield', tone: 'danger' },
  bhool: { label: 'આ ભૂલ ન કરો', ic: 'alert', tone: 'warn' },
  jankari: { label: 'જાણકારી', ic: 'bulb', tone: 'ok' },
};
const DHYAN_MS = 6000;
let dhyanAt = 0;
let dhyanTimer = null;
// યુઝર 25/11/26: કમ્પ્યુટરમાં (Windows માં "ઍનિમેશન" બંધ હોય ત્યારે પણ) આપમેળે બદલાય અને લખાય — ફક્ત સરકવાનું ઍનિમેશન CSS માં બંધ થાય.

// યુઝર 27/11/26: "ધ્યાન રાખો" શબ્દ કાયમ નહીં — 🔔 ની બાજુમાં જે વાત ચાલે છે એનો પ્રકાર (ફ્રોડથી સાવધાન, સૂચના…),
// એ જ રંગમાં, વાત સાથે બદલાય. ‹ › ગોળ બટન કાઢ્યાં: આંગળી / માઉસથી ખસેડો કે ટપકું દબાવો.
function dhyanHead(d) {
  return `<span class="dh-bell">${icon('bell')}</span><span class="dh-kind">${DHYAN_TYPES[d.type].label}</span>`;
}
function homeDhyan() {
  if (!state.dhyan.length) return '';
  dhyanAt = dhyanAt % state.dhyan.length;
  const n = state.dhyan.length;
  const d = state.dhyan[dhyanAt];
  return `
    <section class="dhyan" data-tone="${DHYAN_TYPES[d.type].tone}" aria-label="ધ્યાન રાખો">
      <div class="dh-head">
        <h2 class="dh-title" aria-live="polite">${dhyanHead(d)}</h2>
        <a class="dh-all" href="#/dhyan">બધું જુઓ ${icon('chev', 'ic-sm')}</a>
      </div>
      <a class="dh-slide" href="#/dhyan" draggable="false"><span class="dh-text">${esc(d.text)}</span></a>
      ${n > 1 ? `<div class="dh-dots" role="group" aria-label="બીજી વાત">${state.dhyan.map((_, i) => `<button type="button" data-dhyan="${i}" aria-label="${i + 1} / ${n}"${i === dhyanAt ? ' aria-current="true"' : ''}></button>`).join('')}</div>` : ''}
    </section>`;
}
function showDhyan(i, dir = 0) {
  const box = document.querySelector('.dhyan');
  if (!box || !state.dhyan.length) return stopDhyan();
  dhyanAt = (i + state.dhyan.length) % state.dhyan.length;
  const d = state.dhyan[dhyanAt];
  const slide = box.querySelector('.dh-slide');
  const head = box.querySelector('.dh-title');
  [slide, head].forEach((el) => el.classList.remove('in', 'in-back'));
  void slide.offsetWidth;
  head.innerHTML = dhyanHead(d);
  slide.innerHTML = `<span class="dh-text">${esc(d.text)}</span>`;
  box.dataset.tone = DHYAN_TYPES[d.type].tone;
  [slide, head].forEach((el) => el.classList.add(dir < 0 ? 'in-back' : 'in'));
  box.querySelectorAll('[data-dhyan]').forEach((b, j) => (j === dhyanAt ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
}
function stopDhyan() {
  clearInterval(dhyanTimer);
  dhyanTimer = null;
}
function startDhyan() {
  stopDhyan();
  const box = document.querySelector('.dhyan');
  if (!box || state.dhyan.length < 2) return;
  dhyanTimer = setInterval(() => {
    if (!document.querySelector('.dhyan')) return stopDhyan();
    // માઉસ ઉપર હોય (કમ્પ્યુટર) કે કી-બોર્ડથી અંદર હોય તો થોભે; ફોનમાં ટપકું દબાવ્યા પછી પણ ફરતું રહે
    const hover = matchMedia('(hover: hover)').matches && box.matches(':hover');
    if (document.hidden || hover || box.querySelector(':focus-visible')) return;
    showDhyan(dhyanAt + 1);
  }, DHYAN_MS);
}

// આંગળીથી ડાબે / જમણે ખસેડો (યુઝર 25/11/26): ડાબે = આગળની, જમણે = પાછળની વાત
let dhyanTouch = null;
let dhyanSwiped = false;
$view.addEventListener('touchstart', (e) => {
  const box = e.target.closest('.dhyan');
  dhyanTouch = box && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
$view.addEventListener('touchend', (e) => {
  if (!dhyanTouch) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - dhyanTouch.x;
  const dy = t.clientY - dhyanTouch.y;
  dhyanTouch = null;
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  dhyanSwiped = true;
  setTimeout(() => (dhyanSwiped = false), 400);
  showDhyan(dhyanAt + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  startDhyan();
}, { passive: true });

// કમ્પ્યુટર: માઉસથી પકડી ડાબે / જમણે ખેંચો (યુઝર 25/11/26: "પીસીમાં સ્વીપ થતું નથી")
let dhyanDrag = null;
$view.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0 || !e.target.closest('.dhyan') || e.target.closest('button, .dh-all')) return;
  dhyanDrag = { x: e.clientX, y: e.clientY };
});
window.addEventListener('pointerup', (e) => {
  if (!dhyanDrag || e.pointerType !== 'mouse') return;
  const dx = e.clientX - dhyanDrag.x;
  const dy = e.clientY - dhyanDrag.y;
  dhyanDrag = null;
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5 || !document.querySelector('.dhyan')) return;
  dhyanSwiped = true;
  setTimeout(() => (dhyanSwiped = false), 400);
  const sel = window.getSelection && window.getSelection();
  if (sel) sel.removeAllRanges();
  showDhyan(dhyanAt + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  startDhyan();
});

function viewDhyan() {
  const order = ['fraud', 'bhool', 'suchna', 'jankari'];
  const groups = order.map((t) => [t, state.dhyan.filter((d) => d.type === t)]).filter(([, l]) => l.length);
  return `
    ${pageHead('ધ્યાન રાખો', 'ફ્રોડ, સામાન્ય ભૂલો અને જરૂરી સૂચના', 'bell', '#/')}
    ${groups.length ? groups.map(([t, list]) => `
      <h2 class="section-title">${icon(DHYAN_TYPES[t].ic)}${DHYAN_TYPES[t].label} <span class="count">${list.length}</span></h2>
      <ul class="dh-list">${list.map((d) => `<li class="dh-${DHYAN_TYPES[t].tone}"><span>${esc(d.text)}</span>${d.link ? `<a href="${esc(d.link)}" target="_blank" rel="noopener">${icon('external', 'ic-sm')}વધુ માહિતી</a>` : ''}</li>`).join('')}</ul>`).join('') : '<div class="empty">હમણાં કંઈ નથી.</div>'}`;
}

// ---------- શોધમાં આપમેળે લખાતું ઉદાહરણ (યુઝર 25/11/26) ----------
const TYPE_WORDS = ['વૃદ્ધ પેન્શન', 'આવકનો દાખલો', 'આયુષ્માન કાર્ડ', 'રેશનકાર્ડ', 'શિષ્યવૃત્તિ', 'વિધવા સહાય', 'જાતિનો દાખલો', 'ખેડૂત સહાય', 'PAN કાર્ડ', 'દીકરી યોજના'];
const TYPE_LEAD = 'શોધો: ';
const graphemes = (t) => (window.Intl && Intl.Segmenter ? [...new Intl.Segmenter('gu', { granularity: 'grapheme' }).segment(t)].map((x) => x.segment) : Array.from(t));
let typeTimer = null;
function startTyping() {
  clearTimeout(typeTimer);
  const input = document.getElementById('home-search');
  if (!input) return;
  let w = 0, n = 0, back = false;
  const step = () => {
    const el = document.getElementById('home-search');
    if (el !== input) return;
    if (input.value || document.activeElement === input) {
      input.placeholder = 'યોજના કે દાખલો શોધો…';
      typeTimer = setTimeout(step, 600);
      return;
    }
    const g = graphemes(TYPE_WORDS[w]);
    n += back ? -1 : 1;
    input.placeholder = TYPE_LEAD + g.slice(0, n).join('') + (n < g.length || back ? '|' : '');
    let wait = back ? 45 : 110;
    if (!back && n >= g.length) (back = true), (wait = 1600);
    else if (back && n <= 0) (back = false), (w = (w + 1) % TYPE_WORDS.length), (wait = 350);
    typeTimer = setTimeout(step, wait);
  };
  step();
}

function homeWho(p) {
  const mine = (p && p.categories) || [];
  return `
    <section class="who" aria-labelledby="who-h">
      <h2 class="box-title" id="who-h">${icon('users')}તમે કોણ છો?</h2>
      <ul class="rgrid">${CATEGORIES.map(
        (c) => `<li><a class="rtile${mine.includes(c.id) ? ' on' : ''}" href="#/for/${c.id}">${tile(c.icon, c.tone)}<span><b>${esc(c.label)}</b><small>${schemesFor(c.id).length} યોજના${mine.includes(c.id) ? ' · તમે' : ''}</small></span></a></li>`
      ).join('')}</ul>
    </section>`;
}

function viewHome() {
  const p = state.profile;
  return `
    ${reminderNote()}
    <section class="scard">
      <div class="scard-in">
        <h2>શું જાણવું છે?</h2>
        <label class="search-big">${icon('search')}
          <input id="home-search" type="search" placeholder="યોજના કે દાખલો શોધો…" value="${esc(homeQuery)}" aria-label="યોજના કે દાખલો શોધો" autocomplete="off">
        </label>
        <div id="home-results">${homeResults()}</div>
        ${homeAsk()}
        <a class="find-cta" href="#/find">${tile('idea', 'blue')}<span><b>તમારા માટે યોજના શોધો</b><small>તમે કોણ છો, આવક, જાતિ… પ્રમાણે</small></span>${icon('chev', 'ic-sm chev')}</a>
        <a class="only-info" href="#/kendra" aria-label="${APP.name} સરકારી એપ નથી. દાખલો કે સહાય સરકાર આપે છે. ફોર્મ ભરાવવા નજીકનું સેન્ટર શોધો.">
          <span class="oi-ic">${icon('info', 'ic-sm')}</span>
          <span class="mq" aria-hidden="true"><span><b>${APP.name} સરકારી એપ નથી.</b> દાખલો કે સહાય સરકાર આપે છે. ફોર્મ ભરાવવા <u>"ફોર્મ ક્યાં ભરાવવું?"</u> માં નજીકનું સેન્ટર શોધો.</span></span>
        </a>
      </div>
    </section>
    ${kendraStrip()}
    ${homeDhyan()}
    ${homeWho(p)}
    ${kendraAddStrip()}
    ${otherApps()}
    ${followUs()}`;
}

// ---------- વર્ગ પ્રમાણે: #/for/<વર્ગ> (હોમના "તમે કોણ છો?") ----------

// ---------- તમારા માટે યોજના શોધો: #/find (યુઝર 25/11/26) ----------
// યુઝર 25/11/26 (3): ઉંમર કાઢી, દેખાવ સુધાર્યો, પ્રોફાઇલ સાથે જોડ્યું — "તમે કોણ છો?", કામ, જાતિ, આવક
// પ્રોફાઇલમાં જ સેવ થાય (બંને પેજ પર એક જ જવાબ); લિંગ, ગામ / શહેર, BPL પ્રોફાઇલના `find` માં.
// બધું ફક્ત આ ફોનમાં; ક્યાંય મોકલાતું નથી. બધું વૈકલ્પિક — પસંદ કરેલા પર ફરી ટેપ કરો એટલે ખાલી.
const FIND_Q = [
  ['gender', 'તમે', 'user', [['m', 'પુરુષ'], ['f', 'સ્ત્રી'], ['o', 'બીજું']]],
  ['area', 'ક્યાં રહો છો?', 'home', [['village', 'ગામ'], ['city', 'શહેર']]],
  ['bpl', 'BPL કાર્ડ છે?', 'wallet', [['yes', 'હા'], ['no', 'ના']]],
];
let findShown = false;
// જવાબ: પ્રોફાઇલ (વર્ગ, કામ, જાતિ, આવક) + find (લિંગ, રહેઠાણ, BPL). જૂના જવાબ (student, divyang…) પણ ચાલે.
function findAnswers() {
  const p = state.profile || {};
  const f = p.find || {};
  return { ...f, cats: p.categories || [], occupation: p.occupation || f.occupation || '', jati: p.jati || f.jati || '', income: p.income || f.income || '', age: p.age || '' };
}
const findChips = (name, items, val, type = 'radio') =>
  `<div class="fchips">${items.map(([v, t]) => `<label class="fchip"><input type="${type}" name="${name}" value="${esc(v)}" ${(Array.isArray(val) ? val.includes(v) : val === v) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`;
const findBox = (ic, label, body, cls = '') => `<fieldset class="fbox ${cls}"><legend>${icon(ic, 'ic-sm')}${label}</legend>${body}</fieldset>`;

// યોજના શોધો: "કેમ લાગુ પડે" ની એક લીટી (યુઝર 29/11/26)
function findWhy(r, a) {
  const labels = r.why.map((c) => CATEGORY_BY_ID[c] && CATEGORY_BY_ID[c].label).filter(Boolean);
  const parts = [labels.length ? `તમે ${labels.join(', ')} છો` : 'બધા માટેની યોજના'];
  const text = `${r.s.title} ${r.s.summary || ''} ${r.s.eligibility || ''}`;
  if (a.bpl === 'yes' && /BPL|બીપીએલ/.test(text)) parts.push('BPL');
  if (a.area === 'village' && /ગ્રામ્ય|ગામ/.test(text)) parts.push('ગામમાં રહો છો');
  if (a.area === 'city' && /શહેર/.test(text)) parts.push('શહેરમાં રહો છો');
  return labels.length || parts.length > 1 ? `લાગુ પડે કારણ: ${parts.join(', ')}` : parts[0];
}
function findShareText(results) {
  const list = results.slice(0, 15).map((r, i) => `${i + 1}. ${waLine(r.s.title)}\n${pageUrl(r.s)}`);
  return waJoin([
    ['*તમને લાગુ પડી શકે એવી યોજના*'],
    list,
    results.length > 15 ? [`અને બીજી ${results.length - 15}. બધી જુઓ: ${appUrl()}#/find`] : null,
    ['આ અંદાજ છે. છેલ્લો નિર્ણય સત્તાવાર નિયમ પ્રમાણે.'],
  ]);
}

function viewFind() {
  const a = findAnswers();
  const cats = CATEGORIES.filter((c) => c.id !== 'samanya').map((c) => [c.id, c.label]);
  const results = findShown ? findSchemes(state.schemes, a) : [];
  return `
    ${pageHead('તમારા માટે યોજના શોધો', 'જેટલું ખબર હોય એટલું પસંદ કરો — બાકી ખાલી રાખો.', 'search', '#/')}
    <form id="find" class="find-card">
      <div class="fboxes">
        ${findBox('users', 'તમે કોણ છો? <small>(એક કે વધુ)</small>', findChips('categories', cats, a.cats, 'checkbox'), 'wide')}
        ${findBox('briefcase', 'શું કરો છો?', findChips('occupation', OCCUPATIONS.map((o) => [o, o]), a.occupation), 'wide')}
        ${findBox('tag', 'જાતિ', findChips('jati', JATI.map((j) => [j.id, j.label]), a.jati), 'wide-sm')}
        ${findBox('banknote', 'કુટુંબની વાર્ષિક આવક', findChips('income', INCOME.map((i) => [i.id, i.label]), a.income), 'wide-sm')}
        ${FIND_Q.map(([name, label, ic, choices], i) => findBox(ic, label, findChips(name, choices, a[name]), i === 0 ? 'wide-sm' : '')).join('')}
      </div>
      <p class="find-need" role="alert" hidden>${icon('info', 'ic-sm')}ઓછામાં ઓછો એક જવાબ પસંદ કરો, જેમ કે "તમે કોણ છો?" માં ખેડૂત કે વિદ્યાર્થી.</p>
      <div class="find-act">
        <button class="btn btn-primary btn-lg" type="submit">${icon('search')}યોજના બતાવો</button>
        <button class="btn btn-ghost" type="button" data-action="find-clear">${icon('refresh')}બધું ખાલી કરો</button>
        <small class="muted">${icon('lock', 'ic-sm')}જવાબ ફક્ત આ ફોનમાં, તમારી <a href="#/profile">પ્રોફાઇલ</a>માં રહે છે.</small>
      </div>
    </form>
    ${findShown ? `
      <h2 class="section-title" id="find-res">${icon('list')}તમને લાગુ પડી શકે <span class="count">${results.length}</span></h2>
      ${results.length ? `<div class="find-tools">
          <button type="button" class="btn" data-action="find-save-all">${icon('star')}<span>${results.every((r) => store.isSaved(r.s.id)) ? 'બધી સેવ થયેલ' : 'બધી સેવ કરો'}</span></button>
          <a class="btn btn-wa" href="https://wa.me/?text=${encodeURIComponent(findShareText(results))}" target="_blank" rel="noopener">${icon('share')}વોટ્સએપ પર યાદી મોકલો</a>
        </div>
        <ul class="tgrid">${results.map((r) => tcard(itemHref(r.s), itemThumb(r.s), r.s.title, '', `<span class="tc-line find-why">${icon('info', 'ic-sm')}${esc(findWhy(r, a))}</span>`)).join('')}</ul>
        <p class="muted find-note">આ અંદાજ છે. છેલ્લો નિર્ણય સત્તાવાર નિયમ પ્રમાણે — કાર્ડ ખોલી "કોને મળે" વાંચો.</p>
        ${kendraStrip()}` : '<div class="empty">કોઈ યોજના મળી નહીં. એક-બે જવાબ ખાલી રાખી ફરી જુઓ.</div>'}` : ''}`;
}

function essentialsFor(c) {
  const seen = new Set();
  return [...(state.essentials.roles[c] || []), ...state.essentials.all].filter((x) => findItem(x.id) && !seen.has(x.id) && seen.add(x.id));
}

function viewFor(c) {
  const cat = CATEGORY_BY_ID[c];
  if (!cat) return viewHome();
  const mine = ((state.profile && state.profile.categories) || []).includes(c);
  const schemes = sortForProfile(schemesFor(c), state.profile || {});
  const extra = (state.essentials.roles[c] || []).filter((x) => findItem(x.id));
  const events = state.events.filter((e) => (e.categories || []).includes(c));
  return `
    ${pageHead(`${cat.label} માટે`, cat.hint, '', '#/')}
    <div class="actions">
      <button class="btn" type="button" data-action="mine-cat" data-cat="${c}" aria-pressed="${mine}">${icon(mine ? 'published' : 'user')}<span>${mine ? 'મારી પ્રોફાઇલમાં છે' : 'મારી પ્રોફાઇલમાં રાખો'}</span></button>
    </div>
    <section class="shelf mt">
      ${shelfHead('book', `યોજના <span class="count">${schemes.length}</span>`, `#/all?c=${c}`, 'યાદીમાં જુઓ')}
      ${itemList(schemes, 'આ વર્ગ માટે હજુ યોજના નથી. <a href="#/all">બધી યોજના જુઓ</a>')}
    </section>
    ${extra.length ? `
    <section class="shelf mt">
      ${shelfHead('idcard', `${esc(cat.label)} માટે જરૂરી દસ્તાવેજ`, '#/must', 'બધા ફરજિયાત દસ્તાવેજ')}
      ${mustList(extra, 'must:' + c)}
    </section>` : ''}
    ${events.length ? `
    <section class="shelf mt">
      ${shelfHead('calendar', 'જીવનના પ્રસંગ', '#/events', 'બધા પ્રસંગ')}
      <ul class="tgrid compact">${events.map((e) => eventCard(e, false)).join('')}</ul>
    </section>` : ''}`;
}

// ---------- ફરજિયાત દસ્તાવેજ: #/must (યુઝર 24/11/26: "સામાન્ય માણસે આ દસ્તાવેજ કઢાવી લેવા જ જોઈએ") ----------
// ✓ = "મારી પાસે છે", ફક્ત આ ફોનમાં (store.toggleDoc, ચેકલિસ્ટ જેવું).

function mustList(list, key) {
  const have = store.getDocs(key);
  return `<ul class="must">${list
    .map((x, i) => {
      const s = findItem(x.id);
      const done = have.includes(i);
      return `<li class="${done ? 'done' : ''}">
        <button type="button" class="must-tick" data-action="must" data-id="${esc(key)}" data-i="${i}" aria-pressed="${done}" aria-label="${esc(s.title)}: મારી પાસે છે"><span class="box"></span></button>
        <a href="${itemHref(s)}"><b>${esc(shortTitle(s.title))}</b><small>${esc(x.why)}</small></a>${icon('chev', 'ic-sm chev')}
      </li>`;
    })
    .join('')}</ul>`;
}

function mustProgress(list, key) {
  const n = store.getDocs(key).filter((i) => i < list.length).length;
  return n === list.length ? '✓ બધા દસ્તાવેજ તમારી પાસે છે' : `જે તમારી પાસે હોય તેના પર ✓ કરો · ${n} / ${list.length}`;
}

function viewMust() {
  const all = state.essentials.all.filter((x) => findItem(x.id));
  const mine = ((state.profile && state.profile.categories) || []).filter((c) => (state.essentials.roles[c] || []).some((x) => findItem(x.id)));
  const others = CATEGORIES.map((c) => c.id).filter((c) => !mine.includes(c) && (state.essentials.roles[c] || []).some((x) => findItem(x.id)));
  const role = (c, open) => {
    const list = state.essentials.roles[c].filter((x) => findItem(x.id));
    return part(esc(CATEGORY_BY_ID[c].label), 'user', mustList(list, 'must:' + c), { open, n: list.length });
  };
  return `
    ${pageHead('ફરજિયાત દસ્તાવેજ', 'દરેક પાસે હોવા જ જોઈએ. સહાય કે કામ વખતે દોડાદોડી ન થાય.', 'idcard', '#/')}
    <section class="card mt">
      <h2 class="box-title">${icon('users')}દરેક માટે <span class="count">${all.length}</span></h2>
      <p class="progress" id="must-progress">${mustProgress(all, 'must:all')}</p>
      ${mustList(all, 'must:all')}
    </section>
    <h2 class="section-title mt">${icon('list')}તમારા કામ પ્રમાણે વધારાના</h2>
    <div class="parts-main">${[...mine.map((c) => role(c, true)), ...others.map((c) => role(c, false))].join('')}</div>`;
}

// "અમારી બીજી એપ" (યુઝર 17/11/26): હોમના છેલ્લે KruPa ની બીજી બે એપ — Digital Hub અને Doc Hub પણ
// પોતાના મુખ્ય પાને બાકીની બે એ જ રીતે બતાવે છે. સાદી લિંક, નવા ટૅબમાં.
// યુઝર 27/11/26: "જુઓ" બટન કાઢ્યું — આખું કાર્ડ જ લિંક, ખૂણે "અમને ફોલો કરો" જેવું ↗ આઇકન.
function otherApps() {
  const k = APP.krupa || {};
  const apps = [
    k.digitalHub && { id: 'digitalhub', href: krupaLink('digitalHub', 'home'), logo: 'icons/digital-hub.webp', name: 'KruPa Digital Hub', head: 'આપનું કામ, <em>હવે ઝડપી અને સરળ</em>', line: 'VCE / ઓપરેટર માટે: અરજી અને દાખલાનાં ફોર્મ ઝડપથી ભરી A4 પર પ્રિન્ટ.' },
    k.docHub && { id: 'dochub', href: krupaLink('docHub', 'home'), logo: 'icons/doc-hub.webp', name: 'KruPa Doc Hub', head: 'સમય બચાવો, <em>સરળ અને ઝડપી કામ</em>', line: 'ઝેરોક્ષ / પ્રિન્ટની દુકાન માટે: ફોટો → સીધો, સાફ A4 / PDF' },
  ].filter(Boolean);
  if (!apps.length) return '';
  return `
    <section class="oapps" aria-label="અમારી બીજી એપ" data-other-app>
      <p class="oapps-kick">અમારી બીજી એપ</p>
      <div class="oapps-grid">${apps.map((a) => `
        <a class="oapp" href="${esc(a.href)}" target="_blank" rel="noopener" data-other="${a.id}">
          <img src="${a.logo}" alt="" width="64" height="64">
          <b>${esc(a.name)}</b>
          <span class="oapp-head">${a.head}</span>
          <small>${esc(a.line)}</small>
          ${icon('external', 'ic-sm oapp-go')}
        </a>`).join('')}
      </div>
    </section>`;
}

// "અમને ફોલો કરો" (હોમના છેલ્લે, Digital Hub અને Doc Hub જેવું): KruPa ની ચાર ચેનલ
function followUs() {
  const links = APP.social || [];
  if (!links.length) return '';
  return `
    <section class="follow" aria-label="અમને ફોલો કરો" data-follow-us>
      <p class="oapps-kick">અમને ફોલો કરો</p>
      <p class="follow-name">KruPa Digital Hub</p>
      <div class="follow-grid">${links
        .map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener" data-social="${esc(l.id)}"><span class="fl-ic" style="background:${esc(l.color)}">${socialIcon(l.id)}</span><span class="fl-t"><b>${esc(l.label)}</b><small>${esc(l.verb || 'ફોલો કરો')}</small></span>${icon('external', 'ic-sm fl-go')}</a>`)
        .join('')}</div>
    </section>`;
}

// ---------- યાદી: યોજના અને દસ્તાવેજ ----------

// cat = "કોના માટે" (યોજના) કે વિભાગ (દસ્તાવેજ), grp = યોજનાનો વિભાગ
const filters = { all: { q: '', cat: '', grp: '' }, docs: { q: '', cat: '' } };

function searchText(s) {
  const cats = (s.categories || []).map((c) => (CATEGORY_BY_ID[c] ? CATEGORY_BY_ID[c].label : ''));
  const g = groupOf(s.group);
  return [s.title, s.summary, s.benefit, s.howToApply, s.words, ...(s.documents || []), ...cats, g && g.label]
    .join(' ')
    .toLowerCase();
}

function filtered(scope) {
  const f = filters[scope];
  const q = f.q.trim().toLowerCase();
  const items = scope === 'docs' ? state.docs : visible(state.schemes);
  return items.filter((s) => {
    if (f.cat && !(scope === 'docs' ? s.group === f.cat : s.categories.includes(f.cat))) return false;
    if (f.grp && s.group !== f.grp) return false;
    return !q || searchText(s).includes(q);
  });
}

function refreshList(scope) {
  const el = document.getElementById(scope + '-list');
  if (el) el.innerHTML = listBody(scope);
  const n = document.getElementById(scope + '-count');
  if (n) n.textContent = countLabel(scope);
}

// વિભાગ પ્રમાણે (યુઝર 02/12/26): વિભાગ પસંદ ન હોય અને શોધ ખાલી હોય ત્યારે યાદી વિભાગનાં મથાળાં સાથે
function listBody(scope) {
  const items = filtered(scope);
  const f = filters[scope];
  const groups = scope === 'docs' ? state.docGroups : state.schemeGroups;
  if (items.length && groups.length && !(scope === 'docs' ? f.cat : f.grp) && !f.q.trim()) {
    const known = new Set(groups.map((g) => g.id));
    return [...groups, { id: '', label: 'બીજી માહિતી', icon: 'clipboard', tone: 'slate' }]
      .map((g) => [g, items.filter((s) => (g.id ? s.group === g.id : !known.has(s.group)))])
      .filter(([, l]) => l.length)
      .map(([g, l]) => `<section class="grp-sec"><h2 class="section-title grp-title">${tile(g.icon, g.tone, 'sm')}${esc(g.label)}<span class="count">${l.length}</span></h2>${itemList(l, '')}</section>`)
      .join('');
  }
  return itemList(items, `કંઈ મળ્યું નહીં. <button type="button" class="btn-link" data-action="clear-filter" data-scope="${scope}" style="border:0;background:none;cursor:pointer;font:inherit">બધું બતાવો</button>`);
}

const countLabel = (scope) => `કુલ ${filtered(scope).length} ${scope === 'docs' ? 'દસ્તાવેજ' : 'યોજના'}`;

// "કોના માટે: બધા ▾" — એપનું પોતાનું નાનું લિસ્ટ, ✓ પસંદ કરેલા પર (KruPa BoxSelect #352)
function filterSelect(scope, label, chips, counts, key = 'cat') {
  const f = { cat: filters[scope][key] };
  const current = chips.find((c) => c.id === f.cat);
  const opts = [{ id: '', label: 'બધા' }, ...chips];
  return `
    <div class="dd${current ? '' : ' is-all'}" data-dd="${scope}">
      <button type="button" class="dd-btn" data-action="dd-toggle" aria-haspopup="listbox" aria-expanded="false"><span>${label}<i>:</i></span><b>${esc(current ? current.label : 'બધા')}</b>${icon('chevdown', 'ic-sm')}</button>
      <div class="dd-list" role="listbox" aria-label="${label}">${opts
        .map(
          (c) =>
            `<button type="button" role="option" data-action="filter" data-scope="${scope}" data-key="${key}" data-cat="${c.id}" aria-selected="${f.cat === c.id}"><span class="tick">${f.cat === c.id ? '✓' : ''}</span>${esc(c.label)}<span class="n">${c.id ? counts(c.id) : ''}</span></button>`
        )
        .join('')}</div>
    </div>`;
}

function listPage(scope, title, sub, ic, placeholder, chips, label) {
  const f = filters[scope];
  const counts = (id) =>
    (scope === 'docs' ? state.docs.filter((s) => s.group === id) : visible(state.schemes).filter((s) => s.categories.includes(id))).length;
  return `
    ${pageHead(title, sub, ic, '#/')}
    <div class="fbar">
      <label class="search-box">${icon('search')}
        <input class="search" data-scope="${scope}" type="search" placeholder="${placeholder}" value="${esc(f.q)}" aria-label="શોધો">
      </label>
      ${filterSelect(scope, label, chips, counts)}
      ${scope === 'all' && state.schemeGroups.length ? filterSelect(scope, 'વિભાગ', state.schemeGroups, (id) => visible(state.schemes).filter((s) => s.group === id).length, 'grp') : ''}
      <span class="fcount" id="${scope}-count">${countLabel(scope)}</span>
    </div>
    <div id="${scope}-list">${listBody(scope)}</div>`;
}

function viewAll(params) {
  if (params.get('c') !== null) filters.all.cat = params.get('c');
  if (params.get('g') !== null) filters.all.grp = params.get('g');
  if (params.get('q') !== null) filters.all.q = params.get('q');
  return listPage('all', 'યોજના ગાઇડ', 'કોને મળે, કેટલો લાભ, કયા પુરાવા અને અરજી કેવી રીતે કરવી.', 'book', 'યોજના શોધો… (જેમ કે પેન્શન, લોન)', CATEGORIES, 'કોના માટે');
}

function viewDocs(params) {
  if (params && params.get('q') !== null) filters.docs.q = params.get('q');
  return listPage('docs', 'દસ્તાવેજ ગાઇડ', 'કયો દાખલો કે કાર્ડ ક્યાંથી, કયા પુરાવાથી અને કેટલા દિવસમાં નીકળે.', 'folder', 'દાખલો કે કાર્ડ શોધો… (જેમ કે આવક, આધાર)', state.docGroups, 'વિભાગ');
}

// ---------- પ્રસંગ ----------

function viewEvents() {
  const cats = (state.profile && state.profile.categories) || [];
  const isMine = (e) => e.categories.some((c) => cats.includes(c));
  const sorted = [...state.events].sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  return `
    ${pageHead('જીવનના પ્રસંગ', 'પ્રસંગ પસંદ કરો: શું કઢાવવું અને કઈ સહાય મળી શકે તેનું લિસ્ટ.', 'calendar')}
    <ul class="tgrid compact">${sorted.map((e) => eventCard(e, isMine(e))).join('')}</ul>`;
}

function eventItemTitle(it) {
  const linked = it.itemId ? findItem(it.itemId) : null;
  return it.title || (linked ? linked.title : '');
}

// પ્રસંગનો વોટ્સએપ સંદેશ (યોજનાના સંદેશ જેવો): નામ, કામ / દસ્તાવેજ 1-2-3, સહાય, લિંક
function eventShareText(e) {
  const docs = e.items.filter((it) => it.type !== 'scheme').map(eventItemTitle).map(waLine).filter(Boolean);
  const helps = e.items.filter((it) => it.type === 'scheme').map(eventItemTitle).map(waLine).filter(Boolean);
  return waJoin([
    [`*${waLine(e.title)}*`, waLine(e.summary)].filter(Boolean),
    docs.length ? [`📄 *કરવાનાં કામ / દસ્તાવેજ (${docs.length})*`, ...docs.map((d, i) => `${i + 1}. ${d}`)] : null,
    helps.length ? [`🎁 *મળી શકે એવી સહાય (${helps.length})*`, ...helps.map((d, i) => `${i + 1}. ${d}`)] : null,
    ['📱 વધુ માહિતી ગુજરાતીમાં:', eventUrl(e)],
  ]);
}

// પ્રગતિ ફક્ત "કરવાનાં કામ" ની (સહાય પર ✓ નથી)
function eventProgress(e, ready) {
  const tasks = e.items.map((it, i) => [it, i]).filter(([it]) => it.type !== 'scheme');
  const n = tasks.filter(([, i]) => ready.includes(i)).length;
  return n === tasks.length ? '✓ બધાં કામ થઈ ગયાં' : `${n} / ${tasks.length} થઈ ગયાં`;
}

// પ્રસંગ પેજ (યુઝર 26/11/26: "કરવાનાં કામ" અને "સહાય" એક સરખાં લાગતાં, "ભૂલ / સૂચન" બરાબર ન હતું):
// ડાબે કામનું ✓ લિસ્ટ (એક ખાનામાં, 1-2-3), જમણે સહાય = લીલું tile + નામ + એક લીટી + › (✓ નહીં), નીચે "કંઈ ખોટું લાગ્યું?" ખાનું.
function viewEvent(id) {
  const e = state.events.find((x) => x.id === id);
  if (!e) return `<div class="empty">આ પ્રસંગ મળ્યો નહીં. <a href="#/events">બધા પ્રસંગ</a></div>`;
  const key = 'event:' + e.id;
  const ready = store.getDocs(key);
  const task = ([it, i], n) => {
    const linked = it.itemId ? findItem(it.itemId) : null;
    const done = ready.includes(i);
    const text = `<b>${esc(eventItemTitle(it))}</b>${it.note ? `<span class="muted">${esc(it.note)}</span>` : ''}`;
    return `
      <li class="ev-item ${done ? 'done' : ''}">
        <button type="button" class="ev-tick" data-action="event-tick" data-id="${key}" data-i="${i}" aria-pressed="${done}" aria-label="${esc(eventItemTitle(it))}: થઈ ગયું"><span class="box"></span></button>
        <span class="ev-n" aria-hidden="true">${n + 1}</span>
        ${linked
          ? `<a class="ev-body" href="${itemHref(linked)}">${text}<span class="ev-open">વિગત અને પુરાવા ${icon('chev', 'ic-sm')}</span></a>`
          : `<button type="button" class="ev-body" data-action="event-tick" data-id="${key}" data-i="${i}" tabindex="-1" aria-hidden="true">${text}</button>`}
      </li>`;
  };
  const help = ([it]) => {
    const linked = it.itemId ? findItem(it.itemId) : null;
    const line = it.note || (linked && linked.summary) || '';
    const amt = linked ? rupee(linked) : '';
    const inner = `<span class="eh-tile">${icon('gift')}</span>
      <span class="eh-text"><b>${esc(eventItemTitle(it))}</b>${line ? `<span class="muted">${esc(line)}</span>` : ''}</span>
      ${amt ? `<span class="eh-amt">${esc(amt)}</span>` : ''}${linked ? icon('chev', 'ic-sm chev') : ''}`;
    return `<li>${linked ? `<a class="ev-help" href="${itemHref(linked)}">${inner}</a>` : `<div class="ev-help">${inner}</div>`}</li>`;
  };
  const pairs = e.items.map((it, i) => [it, i]);
  const tasks = pairs.filter(([it]) => it.type !== 'scheme');
  const helps = pairs.filter(([it]) => it.type === 'scheme');
  return `
    <nav class="crumb"><a class="back-btn" href="#/events" data-action="back" aria-label="પાછા">${icon('arrow')}</a><a href="#/events">જીવનના પ્રસંગ</a></nav>
    <div class="detail-head has-pic">${thumb({ img: e.image, tone: 'blue', emo: e.icon, name: e.title, cls: 'hero' })}
      <div class="dh-main"><h1>${esc(e.title)}</h1><p class="lead">${esc(e.summary)}</p>
        <div class="actions">
          <a class="btn btn-ok" href="https://wa.me/?text=${encodeURIComponent(eventShareText(e))}" target="_blank" rel="noopener">${icon('share')}<span>વોટ્સએપ<span class="lg-only"> પર મોકલો</span></span></a>
          ${canShare() ? `<button class="btn" type="button" data-action="share-event" data-id="${esc(e.id)}">${icon('external')}<span>બીજે મોકલો</span></button>` : ''}
        </div>
      </div>
    </div>
    <div class="ev-grid">
      ${tasks.length ? `<section class="card ev-box ev-tasks">
        <h2 class="ev-h"><span class="sq">${icon('list')}</span><span>કરવાનાં કામ / દસ્તાવેજ<small>થઈ જાય એટલે ☐ પર ટેપ કરો</small></span><span class="ev-prog" id="event-progress">${eventProgress(e, ready)}</span></h2>
        <ul class="ev-list">${tasks.map(task).join('')}</ul>
      </section>` : ''}
      <div class="ev-side">
        ${helps.length ? `<section class="card ev-box ev-helps">
          <h2 class="ev-h"><span class="sq">${icon('gift')}</span><span>મળી શકે એવી સહાય<small>નામ પર ટેપ કરો: કોને મળે, લાભ અને પુરાવા</small></span></h2>
          <ul class="ev-hlist">${helps.map(help).join('')}</ul>
        </section>` : ''}
        <div class="card side-box fb-box">
          <h3>${icon('message')}કંઈ ખોટું કે ખૂટતું લાગ્યું?</h3>
          <p class="small muted">આ પ્રસંગમાં કોઈ કામ, દસ્તાવેજ કે સહાય ખૂટતી હોય કે ખોટી હોય — અમને જણાવો. ચકાસીને સુધારીશું.</p>
          <a class="btn btn-primary btn-block" href="#/contact?event=${encodeURIComponent(e.id)}">${icon('message')}ભૂલ / સૂચન જણાવો</a>
        </div>
      </div>
    </div>`;
}

// વોટ્સએપ સંદેશ (યુઝર 20/11/26: ગોઠવણી બરાબર ન હતી): એક ખાનું એક લીટી, ખાલી ખાનું નહીં,
// એપની લિંક પહેલી (વોટ્સએપ પહેલી લિંકનું કાર્ડ બતાવે), સત્તાવાર લિંક છેલ્લે.
const waLine = (t) => String(t || '').replace(/\s+/g, ' ').replace(/\*/g, '').trim();
const waJoin = (blocks) => blocks.filter((b) => b && b.length).map((b) => b.join('\n')).join('\n\n');

// ---------- વિગતનું પેજ ----------

const KIND_TEXT = {
  scheme: { benefit: 'લાભ', who: 'કોને મળે', list: 'યોજના ગાઈડ', listHref: '#/all' },
  doc: { benefit: 'ક્યાં કામ આવે', who: 'કોણ કઢાવી શકે', list: 'દસ્તાવેજ ગાઈડ', listHref: '#/docs' },
};
const kindText = (s) => KIND_TEXT[isDoc(s) ? 'doc' : 'scheme'];

function shareText(s) {
  const k = kindText(s);
  const docs = (s.documents || []).map(waLine).filter(Boolean);
  const facts = [
    s.fee && `💰 ફી: ${waLine(s.fee)}`,
    !isDoc(s) && `📅 ${s.lastDate ? 'છેલ્લી તારીખ: ' + formatDate(s.lastDate) : 'ચાલુ યોજના'}`,
  ].filter(Boolean);
  // યુઝર 24/11/26: પગલાં અને અરજીની લિંક નહીં — લાભ, પુરાવા અને એપની લિંક પૂરતાં.
  return waJoin([
    [`*${waLine(s.title)}*`, waLine(s.summary)].filter(Boolean),
    s.benefit ? [`✅ *${k.benefit}*`, waLine(s.benefit)] : null,
    docs.length ? [`📄 *પુરાવા (${docs.length})*`, ...docs.map((d, i) => `${i + 1}. ${d}`)] : null,
    facts,
    ['📱 વધુ માહિતી ગુજરાતીમાં:', pageUrl(s)],
  ]);
}

const dots = (arr) => `<ul class="dots">${arr.map((t) => `<li><span>${esc(t)}</span></li>`).join('')}</ul>`;
// ખૂલતો-બંધ થતો વિભાગ (યુઝર 17/11/26: બધા ખુલ્લા હોય તો જગ્યા રોકે). પહેલો ખુલ્લો, બાકીના નામ + ગણતરી સાથે બંધ.
const part = (title, ic, body, { cls = '', open = false, n = 0 } = {}) => `
  <details class="part ${cls}"${open ? ' open' : ''}><summary><h2><span class="sq">${icon(ic)}</span>${title}${n ? `<span class="n">${n}</span>` : ''}</h2>${icon('chevdown', 'ic chev')}</summary><div class="part-body">${body}</div></details>`;

function docProgress(s, ready) {
  const n = ready.filter((i) => i < s.documents.length).length;
  return n === s.documents.length ? '✓ બધા પુરાવા તૈયાર છે' : `તૈયાર હોય તેના પર ટેપ કરો · ${n} / ${s.documents.length} તૈયાર`;
}

function docChecklist(s) {
  const ready = store.getDocs(s.id);
  return `
    <p class="progress" id="doc-progress">${docProgress(s, ready)}</p>
    <ul class="checks">${s.documents
      .map(
        (d, i) => `
      <li><button type="button" class="check ${ready.includes(i) ? 'done' : ''}" data-action="doc" data-id="${esc(s.id)}" data-i="${i}" aria-pressed="${ready.includes(i)}">
        <span class="box"></span><span>${esc(d)}</span></button></li>`
      )
      .join('')}</ul>`;
}

function viewItem(id) {
  const s = findItem(id);
  if (!s) return `<div class="empty">આ માહિતી મળી નહીં. <a href="#/">હોમ પર જાઓ</a></div>`;
  const k = kindText(s);
  const wasNew = isNew(s);
  markSeen(s.id);
  const saved = store.isSaved(s.id);
  const wa = 'https://wa.me/?text=' + encodeURIComponent(shareText(s));
  const events = state.events.filter((e) => e.items.some((it) => it.itemId === s.id));
  // યુઝર 24/11/26: ફક્ત યોજના + જરૂરી પુરાવા. પગલાં, અરજીની લિંક, અરજી પછી, કેટલા દિવસ, ભૂલો નહીં.
  const small = [
    ['banknote', 'ફી', s.fee],
    ['hourglass', 'માન્યતા', s.validity],
    ['calendar', 'છેલ્લી તારીખ', s.lastDate ? formatDate(s.lastDate) : ''],
  ].filter(([, , v]) => v);
  const sources = (s.sources && s.sources.length ? s.sources : [{ label: s.source, url: s.officialLink }])
    .map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>`)
    .join('');
  return `
    <nav class="crumb">
      <a class="back-btn" href="${k.listHref}" data-action="back" aria-label="પાછા">${icon('arrow')}</a>
      <a href="${k.listHref}">${k.list}</a>${groupOf(s.group) ? ` › <span>${esc(groupOf(s.group).label)}</span>` : ''}
    </nav>
    <div class="detail-head has-pic">
      ${itemThumb(s, { badges: false, cls: 'hero' })}
      <div class="dh-main">
        <h1>${esc(s.title)}</h1>
        <p class="lead">${esc(s.summary)}</p>
        <div class="actions">
          <button class="btn" data-action="save" data-id="${esc(s.id)}" aria-pressed="${saved}">${icon('star', saved ? 'ic filled' : 'ic')}<span>${saved ? 'સેવ થયેલ' : 'સેવ કરો'}</span></button>
          <a class="btn btn-ok" href="${wa}" target="_blank" rel="noopener">${icon('share')}<span>વોટ્સએપ<span class="lg-only"> પર મોકલો</span></span></a>
          ${canShare() ? `<button class="btn" type="button" data-action="share-sheet" data-id="${esc(s.id)}">${icon('external')}<span>બીજે મોકલો</span></button>` : ''}
        </div>
      </div>
    </div>
    ${events.length ? `<div class="related"><span>${icon('calendar', 'ic-sm')}આ પ્રસંગમાં કામ આવે:</span>${events.map((e) => `<a class="chip" href="#/event/${e.id}"><span aria-hidden="true">${e.icon}</span>${esc(e.title)}</a>`).join('')}</div>` : ''}
    <div class="facts-main">
      ${s.eligibility.length ? `<div class="fact"><span class="sq">${icon('users')}</span><div><div class="k">${k.who}</div><div class="v">${s.eligibility.map(esc).join('<br>')}</div></div></div>` : ''}
      ${s.benefit ? `<div class="fact good"><span class="sq">${icon('gift')}</span><div><div class="k">${k.benefit}</div><div class="v">${esc(s.benefit)}</div></div></div>` : ''}
    </div>
    ${small.length ? `<div class="facts-small">${small.map(([ic, kk, v]) => `<div class="fact">${icon(ic)}<div><div class="k">${kk}</div><div class="v">${esc(v)}</div></div></div>`).join('')}</div>` : ''}
    ${kendraStrip(serviceFor(s), isDoc(s) ? 'આ કામ નજીકમાં ક્યાં થાય?' : 'આ ફોર્મ નજીકમાં ક્યાં ભરાવવું?', s.id)}
    <div class="parts">
      <div class="parts-main">
        ${(s.documents || []).length ? `<section class="card docs-card"><h2 class="box-title">${icon('list')}કયા પુરાવા જોઈએ <span class="count">${s.documents.length}</span></h2>${docChecklist(s)}</section>` : ''}
        ${(s.notes || []).length ? `<section class="card notes-card"><h2 class="box-title">${icon('info')}વધુ માહિતી</h2>${dots(s.notes)}</section>` : ''}
      </div>
      <aside class="parts-side">
        ${APP.krupa && APP.krupa.digitalHub ? `<div class="card side-box op-box" data-operator>
          <h3>${icon('forms')}${OPERATOR_HEAD}</h3>
          <p class="small muted">${OPERATOR_LINE}</p>
          <a class="btn btn-kesari btn-block" href="${esc(krupaLink('digitalHub', isDoc(s) ? 'app-dastavej' : 'app-yojana'))}" target="_blank" rel="noopener">${OPERATOR_BUTTON}${icon('external', 'ic-sm')}</a>
        </div>` : ''}
        <div class="card side-box fb-box">
          <h3>${icon('message')}કંઈ ખોટું કે જૂનું લાગ્યું?</h3>
          <p class="small muted">ફી, તારીખ, નિયમ કે પુરાવામાં ફેરફાર હોય, કે કંઈ ખૂટતું હોય — અમને જણાવો. ચકાસીને સુધારીશું.</p>
          <a class="btn btn-primary btn-block" href="#/contact?about=${encodeURIComponent(s.id)}">${icon('message')}ભૂલ / સૂચન જણાવો</a>
        </div>
        <div class="card side-box">
          <h3>${icon('book')}સ્રોત અને અરજી</h3>
          <p class="small muted">અરજી નીચેની સત્તાવાર સાઇટ પર કે કચેરીમાં જ થાય. ${APP.name} ફક્ત માહિતી આપે છે, અરજી કે સેવા નહીં.</p>
          <div class="sources">${sources}<span>છેલ્લે અપડેટ: ${esc(formatDate(s.updatedOn))}</span></div>
        </div>
      </aside>
    </div>`;
}

// ---------- સેવ, આજનું, ફોન નંબર, પ્રોફાઇલ, એપ વિશે ----------

/** "સેવ કરેલ" માં: ફોનમાં નોટિફિકેશનથી યાદ (ચાલુ / બંધ / ચાલુ કરો) */
function notifyBox() {
  const p = notifyPermission();
  if (p === 'unsupported' || !store.getSaved().length) return '';
  const days = APP.reminderDays;
  if (p === 'granted') {
    return `<p class="note note-ok mt">${icon('bell')}<span>યાદ ચાલુ છે: છેલ્લી તારીખના ${days} દિવસ પહેલાંથી ફોનમાં નોટિફિકેશન આવશે.</span></p>`;
  }
  if (p === 'denied') {
    return `<div class="note note-warn mt">${icon('bell')}<div><strong>ફોનમાં નોટિફિકેશન બંધ છે</strong>
      <p>ફોનમાં: સેટિંગ → Apps → ${esc(APP.name)} (કે Chrome) → Notifications → ચાલુ.</p>
      <p>કમ્પ્યુટરમાં: સરનામાની ડાબે તાળાનું નિશાન → Notifications → Allow.</p>
      <p>ત્યાં સુધી એપ ખોલો ત્યારે અહીં યાદ દેખાશે.</p></div></div>`;
  }
  return `<div class="notify-card mt">${tile('bell', 'blue')}
    <span><b>છેલ્લી તારીખની યાદ</b><small>${days} દિવસ પહેલાંથી ફોનમાં નોટિફિકેશન, એપ ખોલ્યા વગર પણ.</small></span>
    <button type="button" class="btn btn-primary" data-action="notify-on">${icon('bell', 'ic-sm')}યાદ ચાલુ કરો</button>
  </div>`;
}

function viewSaved() {
  const saved = store.getSaved().map(findItem).filter(Boolean);
  return `
    ${pageHead('સેવ કરેલ', 'સેવ કરેલી યોજનાની છેલ્લી તારીખ પહેલાં યાદ કરાવીશું.', 'star')}
    ${reminderNote()}
    ${notifyBox()}
    <div class="mt">${itemList(saved, 'હજુ કંઈ સેવ નથી કર્યું. યોજના કે દાખલો ખોલીને "સેવ કરો" દબાવો.')}</div>`;
}

// ---------- આજે શું નવું (યુઝર 27/11/26: છેલ્લી તારીખ નજીક, પ્રકાર પ્રમાણે, યોજનાનું પેજ, વોટ્સએપ) ----------
let newsType = '';

function newsShareText(u, s) {
  const t = NEWS_TYPES[u.type] || NEWS_TYPES.jankari;
  return waJoin([
    [`*${u.type === 'form' || u.type === 'result' ? t.label + ': ' : ''}${waLine(u.title)}*`, waLine(u.summary)],
    u.lastDate ? [`📅 છેલ્લી તારીખ: ${formatDate(u.lastDate)}`] : null,
    ['📱 વધુ માહિતી ગુજરાતીમાં:', s ? pageUrl(s) : `${appUrl()}#/today`],
  ]);
}

function newsCard(u) {
  const t = NEWS_TYPES[u.type] || NEWS_TYPES.jankari;
  const s = u.itemId ? findItem(u.itemId) : null;
  const img = pic(u.image);
  const d = u.lastDate ? deadlineText({ lastDate: u.lastDate }) : null;
  const wa = 'https://wa.me/?text=' + encodeURIComponent(newsShareText(u, s));
  return `
      <article class="card news-${t.tone}">
        ${img ? `<img class="news-pic" src="${esc(img)}" alt="" loading="lazy" decoding="async">` : ''}
        <span class="when">${icon(t.icon, 'ic-sm')}<b>${t.label}</b> · ${esc(formatDate(u.date))}</span>
        <h3>${esc(u.title)}</h3>
        <p class="muted">${esc(u.summary)}</p>
        ${d && d.tone !== 'over' ? `<p class="news-due due-${d.tone}">${icon('clock', 'ic-sm')}${d.tone === 'soon' ? `છેલ્લી તારીખ: ${esc(formatDate(u.lastDate))}` : `${esc(d.text)} · છેલ્લી તારીખ ${esc(formatDate(u.lastDate))}`}</p>` : ''}
        <div class="row">
          ${s ? `<a class="btn btn-primary" href="${itemHref(s)}">${icon('list')}પૂરી માહિતી જુઓ</a>` : ''}
          ${u.link ? `<a class="btn" href="${esc(u.link)}" target="_blank" rel="noopener">${icon('external')}મૂળ સ્રોત</a>` : ''}
          <a class="btn btn-ok" href="${wa}" target="_blank" rel="noopener">${icon('share')}વોટ્સએપ પર મોકલો</a>
        </div>
      </article>`;
}

function viewToday() {
  const all = state.updates;
  const due = dueItems(state.schemes);
  // પ્રકારનાં બટન: ફક્ત જે પ્રકારની પોસ્ટ હોય તે, અને બે કે વધુ પ્રકાર હોય ત્યારે જ
  const types = Object.keys(NEWS_TYPES).filter((k) => all.some((u) => u.type === k));
  if (!types.includes(newsType)) newsType = '';
  const items = newsType ? all.filter((u) => u.type === newsType) : all;
  const chip = (k, label, n) =>
    `<button type="button" class="chip${newsType === k ? ' active' : ''}" data-action="news-type" data-type="${k}" aria-pressed="${newsType === k}">${label}<span class="count">${n}</span></button>`;
  return `
    ${pageHead('આજે શું નવું આવ્યું?', 'નવી માહિતી, ચાલુ ફોર્મ અને જરૂરી ચેતવણી', 'bell', '#/')}
    ${
      due.length
        ? `<section class="due-box" aria-label="છેલ્લી તારીખ નજીક">
      <h2 class="section-title">${icon('clock')}છેલ્લી તારીખ નજીક<span class="count">${due.length}</span></h2>
      <ul class="due-list">${due
        .map(
          (s) => `<li><a class="due-card" href="${itemHref(s)}">${tile('forms', 'red')}<span><b>${esc(s.title)}</b><small>${esc(deadlineText(s).text)} · છેલ્લી તારીખ ${esc(formatDate(s.lastDate))}</small></span>${icon('chev', 'ic-sm chev')}</a></li>`
        )
        .join('')}</ul>
    </section>`
        : ''
    }
    ${types.length > 1 ? `<div class="chips news-chips" role="group" aria-label="પ્રકાર">${chip('', 'બધું', all.length)}${types.map((k) => chip(k, NEWS_TYPES[k].label, all.filter((u) => u.type === k).length)).join('')}</div>` : ''}
    ${newsList(items)}`;
}

// "તમે કોણ છો" પ્રમાણે: પોતાના વર્ગની પોસ્ટ "તમારા માટે" માં ઉપર, બાકીની "બીજી માહિતી" માં (યુઝર, આગળનું કામ 1)
function newsList(items) {
  if (!items.length) return '<div class="news mt"><div class="empty">હમણાં કોઈ નવી માહિતી નથી.</div></div>';
  const cats = (state.profile && state.profile.categories) || [];
  const { mine, rest } = splitForProfile(items, cats);
  const list = (arr, mt = ' mt') => `<div class="news${mt}">${arr.map(newsCard).join('')}</div>`;
  if (!cats.length) return `<p class="muted small mt news-hint">${icon('user', 'ic-sm')}<a href="#/profile">તમે કોણ છો? પસંદ કરો</a>, એટલે તમારા કામની માહિતી ઉપર આવશે.</p>${list(items)}`;
  if (!mine.length) return list(items);
  const who = cats.map((c) => CATEGORY_BY_ID[c] && CATEGORY_BY_ID[c].label).filter(Boolean).join(', ');
  return `
    <h2 class="section-title">${icon('user')}તમારા માટે<small class="muted news-who">${esc(who)}</small><span class="count">${mine.length}</span></h2>${list(mine, '')}
    ${rest.length ? `<h2 class="section-title">${icon('list')}બીજી માહિતી<span class="count">${rest.length}</span></h2>${list(rest, '')}` : ''}`;
}

function helpShareText(h) {
  return waJoin([
    [`*📞 ${waLine(h.display || h.number)} — ${waLine(h.title)}*`, waLine(h.about)].filter(Boolean),
    h.points && h.points.length ? ['*ક્યારે ફોન કરવો*', ...h.points.map((t) => `• ${waLine(t)}`)] : null,
    ['📱 બીજા જરૂરી નંબર:', `${appUrl()}#/help`],
  ]);
}

function viewHelpOne(num) {
  const h = state.helplines.find((x) => x.number === num);
  if (!h) return viewHelp();
  const shown = h.display || h.number;
  return `
    <nav class="crumb"><a class="back-btn" href="#/help" data-action="back" aria-label="પાછા">${icon('arrow')}</a><a href="#/help">જરૂરી ફોન નંબર</a></nav>
    <div class="detail-head has-pic">${helpThumb(h, 'th-num hero')}
      <div class="dh-main"><h1>${esc(h.title)}</h1>${h.about ? `<p class="lead">${esc(h.about)}</p>` : ''}
        <div class="act2">
          <a class="btn btn-danger" href="tel:${esc(h.number)}">${icon('call')}${esc(shown)} પર ફોન કરો</a>
          <a class="btn btn-ok" href="https://wa.me/?text=${encodeURIComponent(helpShareText(h))}" target="_blank" rel="noopener">${icon('share')}વોટ્સએપ પર મોકલો</a>
        </div>
      </div>
    </div>
    ${h.points && h.points.length ? `<section class="card mt"><h2 class="box-title">${icon('list')}ક્યારે ફોન કરવો</h2>${dots(h.points)}</section>` : ''}
    <p class="muted small mt">નંબર બદલાયો હોય કે લાગે નહીં તો <a href="#/contact">અમને જણાવો</a>. જીવ જોખમમાં હોય તો 112.</p>
    <h2 class="section-title mt">${icon('call')}બીજા જરૂરી નંબર</h2>
    <ul class="tgrid compact">${state.helplines.filter((x) => x !== h).map(helpCard).join('')}</ul>`;
}

function viewHelp() {
  return `
    ${pageHead('જરૂરી ફોન નંબર', '', 'phone', '#/')}
    ${state.helplines.length ? `<ul class="tgrid compact">${state.helplines.map(helpCard).join('')}</ul>` : '<div class="empty">નંબર લોડ ન થયા.</div>'}`;
}

// ---------- ફોર્મ ક્યાં ભરાવવું?: #/kendra, #/kendra/<id>, #/kendra/add (યુઝર 01/12/26) ----------
// ફોર્મ ભરી આપતાં સેન્ટર (js/centers.js). સેન્ટર પોતે નોંધણી કરે, KruPa Digital Hub એડમિન ચકાસીને ચાલુ કરે ત્યારે જ અહીં.
// જિલ્લો / તાલુકો પ્રોફાઇલમાંથી આપોઆપ; બધું ફક્ત આ ફોનમાં (ક્યાંય મોકલાતું નથી).
// service = યાદીનું કામ (CENTER_SERVICES), work = જાતે લખેલું કામ, from = જે યોજના / દસ્તાવેજ પરથી આવ્યા (વોટ્સએપ મેસેજમાં)
const kendraFilter = { district: null, taluka: null, q: '', service: '', work: '', from: '' };
const centerById = (id) => state.centers.find((c) => c.id === id);
const centerTypeOf = (c) => CENTER_TYPES[c.type] || CENTER_TYPES.other;
const centerServices = (c) => [...(c.services || []).map((s) => CENTER_SERVICES[s]).filter(Boolean), ...(c.otherService ? [c.otherService] : [])];
const centerUrl = (c) => `${appUrl()}#/kendra/${encodeURIComponent(c.id)}`;

/** લાંબી વાદળી પટ્ટી (હોમ, યોજના, દસ્તાવેજ, યોજના શોધો, સાથી). service = એ કામનાં સેન્ટર જ. */
function kendraStrip(service = '', title = 'ફોર્મ ક્યાં ભરાવવું?', from = '') {
  const p = state.profile || {};
  const near = p.district ? state.centers.filter((c) => c.district === p.district && (!p.taluka || c.taluka === p.taluka) && (!service || (c.services || []).includes(service))) : [];
  const line = near.length ? `${p.taluka ? `${p.taluka} તાલુકામાં` : `${p.district} જિલ્લામાં`} ${near.length} દુકાન અને કેન્દ્ર` : 'તમારા ગામ અને તાલુકાની નજીકની દુકાન અને કેન્દ્ર';
  const q = [service && `s=${service}`, from && `from=${encodeURIComponent(from)}`].filter(Boolean).join('&');
  return `<a class="kstrip" href="#/kendra${q ? `?${q}` : ''}">${icon('pin', 'ic ks-ic')}<span class="ks-t"><b>${esc(title)}</b><small>${esc(line)}</small></span><span class="ks-go">શોધો ${icon('chev', 'ic-sm')}</span></a>`;
}
/** નાની કેસરી પટ્ટી: સેન્ટર માટે નોંધણી */
function kendraAddStrip() {
  return `<a class="kstrip-add" href="#/kendra/add">${icon('plus', 'ic ks-ic')}<span class="ks-t"><b>તમારું સેન્ટર ઉમેરો</b><small>ઓનલાઇન દુકાન, VCE કે ઓફિસ છે? નોંધણી મફત છે</small></span>${icon('chev', 'ic-sm chev')}</a>`;
}

function centerCard(c) {
  // ફોટો ફક્ત અમારી ચકાસણી માટે, એપમાં ક્યારેય નહીં (યુઝર 01/12/26). પ્રકાર (VCE / દુકાન…) પણ જાહેર નહીં (04/12/26)
  const th = tile('store', 'blue');
  const sv = centerServices(c);
  const line = [placeLine(c), sv.slice(0, 2).join(', ') + (sv.length > 2 ? ` +${sv.length - 2}` : '')].filter(Boolean).join(' · ');
  return `<li><a class="rtile kcard" href="#/kendra/${encodeURIComponent(c.id)}">${th}<span><b>${esc(c.name)}</b><small>${esc(line)}</small></span>${icon('chev', 'ic-sm chev')}</a></li>`;
}

// જાતે લખેલું કામ: સેવાનું નામ કે સેન્ટરે લખેલી "બીજી સેવા" માં શબ્દ
const workText = (c) => `${centerServices(c).join(' ')} ${c.name}`.toLowerCase();
function kendraList() {
  const f = kendraFilter;
  const q = f.q.trim().toLowerCase();
  const w = f.work.trim().toLowerCase();
  // યુઝર 01/12/26: જિલ્લો પસંદ કર્યા પછી જ, એ જ જિલ્લા / તાલુકામાં નોંધાયેલાં સેન્ટર
  if (!f.district) return [];
  return state.centers.filter(
    (c) =>
      c.district === f.district &&
      (!f.taluka || c.taluka === f.taluka) &&
      (!f.service || (c.services || []).includes(f.service)) &&
      (!w || w.split(/\s+/).every((t) => workText(c).includes(t))) &&
      (!q || `${c.name} ${c.village} ${c.address} ${c.taluka}`.toLowerCase().includes(q))
  );
}

function kendraResults() {
  const f = kendraFilter;
  if (!f.district) return `<div class="empty kempty">${icon('pin')}<p><b>ઉપર તમારો જિલ્લો પસંદ કરો.</b><br>જે જિલ્લામાં સેન્ટર નોંધાયાં છે એ જ યાદીમાં છે.</p></div>`;
  const list = kendraList();
  const where = f.taluka ? `${f.taluka} તાલુકામાં` : `${f.district} જિલ્લામાં`;
  if (!list.length) {
    const other = f.district && state.centers.filter((c) => c.district === f.district).length;
    if (f.service || f.work) return `<div class="empty kempty">${icon('pin')}<p><b>${esc(where)} આ કામ કરતું કોઈ સેન્ટર હજી નોંધાયું નથી.</b><br><button type="button" class="linkish" data-action="kendra-work-clear">બધાં સેન્ટર જુઓ</button></p></div>`;
    return `<div class="empty kempty">${icon('pin')}<p><b>${esc(where)} હજી કોઈ સેન્ટરની નોંધણી નથી.</b><br>${other && f.taluka ? `<button type="button" class="linkish" data-action="kendra-all-taluka">આખા ${esc(f.district)} જિલ્લાનાં જુઓ</button><br>` : ''}તમારું સેન્ટર હોય તો નીચેથી ઉમેરો.</p></div>`;
  }
  return `<h2 class="section-title">${icon('list')}${esc(where)} <span class="count">${list.length}</span></h2><ul class="rgrid kgrid">${list.map(centerCard).join('')}</ul>`;
}

// "શું કામ છે?" ખાનું (યુઝર 01/12/26: મોબાઇલમાં ખસેડવાનાં બટનને બદલે): દબાવો એટલે વચ્ચે પૉપઅપ — લખો કે યાદીમાંથી પસંદ કરો
function kendraWorkLabel() {
  const f = kendraFilter;
  return f.service ? CENTER_SERVICES[f.service] : f.work;
}
function kendraWorkButton() {
  const l = kendraWorkLabel();
  return `<span class="kwork"><button type="button" class="kwork-btn${l ? ' on' : ''}" data-action="kendra-work">${icon('search')}<span>${esc(l || 'લખો કે પસંદ કરો: આધાર, આવકનો દાખલો…')}</span></button>${l ? `<button type="button" class="kwork-x" data-action="kendra-work-clear" aria-label="કામ ખાલી કરો">${icon('close', 'ic-sm')}</button>` : ''}</span>`;
}
function kendraWorkRows(q = '') {
  const t = q.trim().toLowerCase();
  const rows = Object.entries(CENTER_SERVICES).filter(([, l]) => !t || l.toLowerCase().includes(t));
  return `${t ? `<button type="button" class="kw-row kw-free" data-kendra-text="${esc(q.trim())}">${icon('search')}<span>“${esc(q.trim())}” કામ શોધો</span></button>` : ''}
    ${rows.map(([k, l]) => `<button type="button" class="kw-row${kendraFilter.service === k ? ' on' : ''}" data-kendra-pick="${k}">${icon('published', 'ic-sm')}<span>${esc(l)}</span></button>`).join('')}`;
}
function openKendraWork() {
  openModal(`<div class="dialog-head"><h2>શું કામ છે?</h2><button class="top-btn" type="button" data-close="1" aria-label="બંધ કરો">${icon('close')}</button></div>
    <label class="search-big kw-search">${icon('search')}<input id="kw-q" type="search" placeholder="કામ લખો, જેમ કે આધાર" value="${esc(kendraFilter.work)}" autocomplete="off" enterkeyhint="search"></label>
    <div class="kw-list" id="kw-list">${kendraWorkRows(kendraFilter.work)}</div>`);
  const inp = document.getElementById('kw-q');
  if (inp) inp.focus();
}
function setKendraWork(service, work) {
  kendraFilter.service = service;
  kendraFilter.work = work;
  kendraFilter.from = '';
  closeModal();
  render(true);
}

function viewKendra(params) {
  const p = state.profile || {};
  const f = kendraFilter;
  // યુઝર 01/12/26: જે જિલ્લામાં સેન્ટર નોંધાયું હોય એ જ જિલ્લા યાદીમાં
  const count = {};
  state.centers.forEach((c) => (count[c.district] = (count[c.district] || 0) + 1));
  const districts = DISTRICTS.filter((d) => count[d]);
  if (f.district === null) f.district = districts.includes(p.district) ? p.district : districts.length === 1 ? districts[0] : '';
  if (f.district && !districts.includes(f.district)) f.district = '';
  if (!districts.length)
    return `
    ${pageHead('ફોર્મ ક્યાં ભરાવવું?', 'તમારા ગામ અને તાલુકાની નજીકની દુકાન અને કેન્દ્ર', 'pin', '#/')}
    <div class="empty kempty">${icon('pin')}<p><b>હજી કોઈ સેન્ટરની નોંધણી નથી.</b><br>થોડા દિવસમાં અહીં તમારા જિલ્લાનાં સેન્ટર દેખાશે.</p></div>
    ${kendraAddStrip()}`;
  const talukas = [...new Set(state.centers.filter((c) => c.district === f.district).map((c) => c.taluka))].sort((a, b) => a.localeCompare(b, 'gu'));
  if (f.taluka === null) f.taluka = talukas.includes(p.taluka) ? p.taluka : '';
  if (f.taluka && !talukas.includes(f.taluka)) f.taluka = '';
  const s = params && params.get('s');
  if (s !== null && s !== undefined) {
    f.service = CENTER_SERVICES[s] ? s : '';
    f.work = '';
  }
  if (params && params.has('from')) f.from = findItem(params.get('from')) ? params.get('from') : '';
  else if (params && params.has('s')) f.from = '';
  const opts = (list, val, all, n = {}) => `<option value="">${all}</option>${list.map((x) => `<option value="${esc(x)}" ${x === val ? 'selected' : ''}>${esc(x)}${n[x] ? ` (${n[x]})` : ''}</option>`).join('')}`;
  return `
    ${pageHead('ફોર્મ ક્યાં ભરાવવું?', 'તમારા ગામ અને તાલુકાની નજીકની દુકાન અને કેન્દ્ર', 'pin', '#/')}
    <form class="card kfilter" id="kendra-filter" role="search">
      <label class="field">જિલ્લો<select name="district" data-kendra="district">${opts(districts, f.district, '— જિલ્લો પસંદ કરો —', count)}</select></label>
      <label class="field">તાલુકો<select name="taluka" data-kendra="taluka" ${talukas.length ? '' : 'disabled'}>${opts(talukas, f.taluka, f.district ? 'બધા તાલુકા' : 'પહેલાં જિલ્લો પસંદ કરો')}</select></label>
      <label class="field">ગામ કે દુકાનનું નામ<input type="search" data-kendra="q" value="${esc(f.q)}" placeholder="ગામનું નામ લખો" autocomplete="off"></label>
      <div class="field kwork-field">શું કામ છે?${kendraWorkButton()}</div>
    </form>
    <div id="kendra-results">${kendraResults()}</div>
    ${kendraAddStrip()}
    <aside class="knote" role="note">${tile('bell', 'orange')}<p><b>${APP.name} ફક્ત માહિતી આપે છે.</b><span>આ સેન્ટર અમારાં નથી. તેમના કામ અને ચાર્જની જવાબદારી સેન્ટરની પોતાની છે.</span></p></aside>`;
}

function centerShareText(c) {
  return waJoin([
    [`*📍 ${waLine(c.name)}*`, waLine([placeLine(c), c.district && `જિ. ${c.district}`].filter(Boolean).join(', '))],
    centerServices(c).length ? ['*અહીં થતાં કામ*', ...centerServices(c).map((t) => `• ${waLine(t)}`)] : null,
    [`📞 ${c.phone}`, centerUrl(c)],
  ]);
}

// સેન્ટરને વોટ્સએપ: યોજના / દસ્તાવેજ પરથી કે કામ પસંદ કરીને આવ્યા હોય તો "તમે આ કામ કરો છો?" (યુઝર 01/12/26)
function kendraHello() {
  const it = kendraFilter.from && findItem(kendraFilter.from);
  const work = it ? it.title : kendraWorkLabel();
  return work ? `નમસ્તે 🙏 જાણકાર એપમાંથી તમારો નંબર મળ્યો. તમે "${work}" નું કામ કરો છો?` : 'નમસ્તે 🙏 જાણકાર એપમાંથી તમારો નંબર મળ્યો.';
}

function viewKendraOne(id) {
  const c = centerById(id);
  if (!c) return `<div class="empty">આ સેન્ટર હવે યાદીમાં નથી. <a href="#/kendra">બીજાં સેન્ટર જુઓ</a></div>`;
  const sv = centerServices(c);
  // યુઝર 04/12/26: ફોટો નથી એટલે મોટું કાર્ડ નહીં; પ્રકાર જાહેર નહીં; ચાર સરખાં બટન; સરનામું નામની નીચે
  const addr = [c.address, placeLine(c), c.district && `જિ. ${c.district}`].filter(Boolean).join(', ');
  const others = state.centers.filter((x) => x !== c && x.taluka === c.taluka && x.district === c.district).slice(0, 6);
  return `
    <nav class="crumb"><a class="back-btn" href="#/kendra" data-action="back" aria-label="પાછા">${icon('arrow')}</a><a href="#/kendra">ફોર્મ ક્યાં ભરાવવું?</a></nav>
    <section class="card khead">
      <div class="kh-top">${tile('store', 'blue')}<h1>${esc(c.name)}</h1></div>
      <p class="kh-row">${icon('pin', 'ic-sm')}<span>${esc(addr)}</span></p>
      ${c.hours ? `<p class="kh-row">${icon('clock', 'ic-sm')}<span>${esc(c.hours)}</span></p>` : ''}
      <div class="kact">
        <a class="btn btn-primary" href="${telOf(c)}">${icon('call')}ફોન કરો</a>
        <a class="btn btn-ok" href="${waOf(c, kendraHello())}" target="_blank" rel="noopener">${socialIcon('whatsapp')}વોટ્સએપ</a>
        <a class="btn" href="${esc(mapOf(c))}" target="_blank" rel="noopener">${icon('pin')}રસ્તો જુઓ</a>
        <a class="btn" href="https://wa.me/?text=${encodeURIComponent(centerShareText(c))}" target="_blank" rel="noopener">${icon('share')}બીજે મોકલો</a>
      </div>
    </section>
    <div class="parts">
      <div class="parts-main">
        ${sv.length ? `<section class="card"><h2 class="box-title">${icon('list')}અહીં થતાં કામ <span class="count">${sv.length}</span></h2><ul class="kdo">${sv.map((x) => `<li>${icon('published', 'ic-sm')}${esc(x)}</li>`).join('')}</ul></section>` : ''}
      </div>
      <aside class="parts-side">
        <div class="card side-box fb-box" id="kendra-report">
          <h3>${icon('message')}કંઈ ખોટું લાગ્યું?</h3>
          <p class="small muted">સેન્ટર કાયમ બંધ હોય કે નંબર / સરનામું ખોટું હોય તો જણાવો. અમે ચકાસીશું.</p>
          <div class="kreport">${Object.entries(CENTER_REPORTS).map(([k, l]) => `<button type="button" class="btn" data-action="kendra-report" data-id="${esc(c.id)}" data-reason="${k}">${esc(l)}</button>`).join('')}</div>
          <p class="small report-msg" role="status" hidden></p>
        </div>
        <div class="card side-box">
          <h3>${icon('info')}ધ્યાન રાખો</h3>
          <p class="small muted">આધાર નંબર કે OTP ફક્ત ફોર્મ ભરતી વખતે, સામે બેસીને જ આપો. ${APP.name} ફક્ત માહિતી આપે છે, આ સેન્ટર અમારું નથી.</p>
        </div>
        <div class="card side-box">
          <h3>${icon('store')}આ તમારું સેન્ટર છે?</h3>
          <p class="small muted">બીજાં કામ ઉમેરવાં હોય કે સમય, નંબર, સરનામું બદલવું હોય તો અમને વોટ્સએપ કરો.</p>
          <a class="btn btn-ok btn-block" href="https://wa.me/${CENTER_WA}?text=${encodeURIComponent(`નમસ્તે 🙏 જાણકાર એપમાં મારા સેન્ટર "${c.name}" (${c.phone}) માં ફેરફાર કરવો છે:\n`)}" target="_blank" rel="noopener">${socialIcon('whatsapp')}ફેરફાર માટે વોટ્સએપ કરો</a>
        </div>
      </aside>
    </div>
    ${others.length ? `<h2 class="section-title mt">${icon('pin')}${esc(c.taluka)} તાલુકાનાં બીજાં સેન્ટર</h2><ul class="rgrid kgrid">${others.map(centerCard).join('')}</ul>` : ''}`;
}

// નોંધણી: મોકલ્યા પછી વોટ્સએપનું પગલું (નંબર ફક્ત આ ટૅબની મેમરીમાં)
const kendraAdd = { sent: '', photo: '' };
const MAP_RE = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+\/maps)\b/i;
function viewKendraAdd() {
  const p = state.profile || {};
  if (kendraAdd.sent) {
    const wa = `https://wa.me/${CENTER_WA}?text=${encodeURIComponent(centerHello(kendraAdd.sent))}`;
    return `
      ${pageHead('તમારું સેન્ટર ઉમેરો', '', 'plus', '#/kendra')}
      <section class="card kdone">
        ${tile('helping', 'green')}
        <h2>તમારી વિગત અમને મળી ગઈ છે 🙏</h2>
        <p>હવે છેલ્લું પગલું: નીચેનું બટન દબાવો અને વોટ્સએપ પર મેસેજ મોકલો.</p>
        <a class="btn btn-ok btn-lg" href="${wa}" target="_blank" rel="noopener" data-action="kendra-wa">${socialIcon('whatsapp')}વોટ્સએપ પર મોકલો</a>
        <p class="kdone-after" hidden><b>આભાર 🙏</b><br>અમે તમારી વિગત જોઈને 2–3 દિવસમાં તમારું સેન્ટર એપમાં ઉમેરીશું.</p>
        <p class="small muted">તમારો નંબર: <b>${esc(kendraAdd.sent)}</b></p>
      </section>`;
  }
  const chips = (name, items, type = 'checkbox') => `<div class="fchips">${items.map(([v, t]) => `<label class="fchip"><input type="${type}" name="${name}" value="${esc(v)}"><span>${esc(t)}</span></label>`).join('')}</div>`;
  // યુઝર 04/12/26: બધું ગુજરાતીમાં (data-gu: અંગ્રેજી અક્ષર નહીં, અંક 0-9), પ્રકાર ડ્રોપડાઉન, બીજી સેવા "+" થી
  const gu = (name, max, extra = '') => `<input name="${name}" maxlength="${max}" data-gu lang="gu" ${extra}><small class="gu-warn" hidden>ગુજરાતીમાં લખો. અંક 0-9 ચાલે.</small>`;
  return `
    ${pageHead('તમારું સેન્ટર ઉમેરો', 'ઓનલાઇન ફોર્મ ભરી આપો છો? તમારું સેન્ટર જાણકારમાં મફત ઉમેરો, જેથી નજીકના લોકો તમારી પાસે આવે.', 'plus', '#/kendra')}
    <form id="kendra-form" class="card stack kform" novalidate>
      <div class="kgu-note">${icon('info', 'ic-sm')}<p><b>બધી વિગત ગુજરાતીમાં લખો.</b><span>મોબાઇલ નંબર અને અંક અંગ્રેજીમાં (0-9). ફોનના કીબોર્ડમાં ગુજરાતી ભાષા ચાલુ કરો.</span></p></div>
      <p class="small muted kdraft-note">${icon('published', 'ic-sm')}તમે લખો તે આ ફોનમાં સચવાય છે. ભૂલથી બહાર જાઓ તો પણ પાછા આવો ત્યારે મળી જશે.</p>
      <div class="form-grid">
        <label class="field">સેન્ટરનું નામ${gu('name', 80, 'required placeholder="જેમ કે: કૃપા ઓનલાઇન સેન્ટર"')}</label>
        <label class="field">તમારું નામ${gu('owner', 60, 'required')}</label>
        <label class="field">મોબાઇલ નંબર (વોટ્સએપ)<input name="phone" type="tel" inputmode="numeric" maxlength="16" required autocomplete="tel" placeholder="10 આંકડા" data-digits></label>
        <label class="field">જિલ્લો<select name="district" required><option value="">— પસંદ કરો —</option>${DISTRICTS.map((d) => `<option ${d === p.district ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
        <label class="field">તાલુકો${gu('taluka', 40, `required value="${esc(p.taluka || '')}"`)}</label>
        <label class="field">ગામ કે વિસ્તાર${gu('village', 60, 'required')}</label>
      </div>
      <label class="field"><span>સરનામું <small>(ન ભરો તો ચાલે)</small></span>${gu('address', 160, 'placeholder="જેમ કે: બસ સ્ટેન્ડ પાસે, પંચાયત ઘરમાં"')}</label>
      <div class="form-grid">
        <label class="field"><span>પ્રકાર <small>(એપમાં દેખાશે નહીં)</small></span><select name="type" required><option value="">— પસંદ કરો —</option>${Object.entries(CENTER_TYPES).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>
        <label class="field"><span>ખુલવાનો સમય <small>(ન ભરો તો ચાલે)</small></span>${gu('hours', 60, 'placeholder="જેમ કે: સવારે 9 થી સાંજે 7"')}</label>
      </div>
      <div class="field kchoose"><span>કઈ સેવા આપો છો? <small>(જેટલી હોય તેટલી પસંદ કરો)</small></span>
        <div class="fchips" id="ksv">${Object.entries(CENTER_SERVICES).map(([v, t]) => `<label class="fchip"><input type="checkbox" name="services" value="${esc(v)}"><span>${esc(t)}</span></label>`).join('')}<button type="button" class="fchip-add" data-action="ksv-open">${icon('plus', 'ic-sm')}બીજી સેવા</button></div>
        <div class="ksv-new" hidden><input data-gu lang="gu" maxlength="40" placeholder="સેવાનું નામ, જેમ કે: પાસપોર્ટ" aria-label="બીજી સેવાનું નામ" data-ksv-input><button type="button" class="btn btn-primary" data-action="ksv-add">${icon('plus', 'ic-sm')}ઉમેરો</button><small class="gu-warn" hidden>ગુજરાતીમાં લખો. અંક 0-9 ચાલે.</small></div>
      </div>
      <label class="field"><span>ગૂગલ મેપની લિંક <small>(ન ભરો તો ચાલે)</small></span><input name="map" type="url" inputmode="url" maxlength="300" placeholder="https://maps.app.goo.gl/…"><small class="muted">સેન્ટર પર ઊભા રહી ગૂગલ મેપ ખોલો → વાદળી ટપકું દબાવો → શેર → લિંક કૉપી કરી અહીં ચોંટાડો.</small></label>
      <div class="kphoto">
        <span class="kp-label">તમારા સેન્ટર કે દુકાનનો ફોટો</span>
        <small class="kp-help muted">બોર્ડ, કાઉન્ટર કે કમ્પ્યુટર પર કામ કરતા હો એવો ફોટો. ફક્ત અમારી ચકાસણી માટે છે, એપમાં કોઈને દેખાશે નહીં.</small>
        <label class="btn kp-pick">${icon('camera')}<span>${kendraAdd.photo ? 'ફોટો બદલો' : 'ફોટો પસંદ કરો'}</span><input type="file" name="photo" accept="image/*" hidden data-action="kendra-photo"></label>
        <img class="kp-prev" alt="" ${kendraAdd.photo ? `src="${kendraAdd.photo}"` : 'hidden'}>
      </div>
      <div class="field kchoose"><span>જાણકાર વિશે ક્યાંથી જાણ્યું? <small>(ન ભરો તો ચાલે)</small></span>${chips('heard', Object.entries(CENTER_HEARD), 'radio')}
        <div class="kheard-other" hidden>${gu('heardOther', 60, 'placeholder="ક્યાંથી? અહીં લખો" aria-label="બીજે ક્યાંથી જાણ્યું"')}</div>
      </div>
      <label class="kconsent"><input type="checkbox" name="consent"><span>મારા સેન્ટરનું નામ, સરનામું અને મોબાઇલ નંબર જાણકાર એપમાં બતાવવાની મંજૂરી આપું છું.</span></label>
      <p class="small muted">આધાર, પાન કે કોઈ કાર્ડનો ફોટો ન મોકલો. અમે ક્યારેય માંગતા નથી. <a href="#/privacy">ગોપનીયતા નીતિ</a></p>
      <p class="small report-msg" role="status" hidden></p>
      <button class="btn btn-primary btn-block btn-lg" type="submit">${icon('published')}મોકલો</button>
    </form>`;
}

// અધૂરું ફોર્મ (યુઝર 01/12/26): લખો તેમ ફોનમાં સચવાય; બહાર જાય તો વચ્ચે પૉપઅપ, refresh / બંધ કરે તો બ્રાઉઝરની ચેતવણી
const KDRAFT_TEXT = ['name', 'owner', 'phone', 'village', 'address', 'map', 'hours', 'heardOther'];
const KDRAFT_ALL = [...KDRAFT_TEXT, 'district', 'taluka', 'type', 'heard'];
const KSV_MAX = 120; // Digital Hub માં otherService ની મર્યાદા
const ksvChip = (t) => `<label class="fchip"><input type="checkbox" name="extra" value="${esc(t)}" checked><span>${esc(t)}</span></label>`;
function ksvAdd(form) {
  const inp = form.querySelector('[data-ksv-input]');
  const t = guOnly(inp.value).text.replace(/\s+/g, ' ').trim();
  if (t.length < 2) return inp.focus();
  const have = new FormData(form).getAll('extra').map(String);
  if (!have.includes(t)) {
    if ([...have, t].join(', ').length > KSV_MAX) return toast('હવે વધુ સેવા ઉમેરી શકાય નહીં');
    form.querySelector('[data-action="ksv-open"]').insertAdjacentHTML('beforebegin', ksvChip(t));
  }
  inp.value = '';
  form.querySelector('.ksv-new').hidden = true;
  kendraDraftSave(form);
}
function kheardSync(form) {
  const other = form.querySelector('input[name="heard"]:checked');
  form.querySelector('.kheard-other').hidden = !(other && other.value === 'other');
}
let kAddOpen = false;
function kendraDraftSave(form) {
  const fd = new FormData(form);
  const d = { services: fd.getAll('services').map(String), extra: fd.getAll('extra').map(String), photo: kendraAdd.photo, consent: Boolean(fd.get('consent')) };
  KDRAFT_ALL.forEach((k) => (d[k] = String(fd.get(k) || '')));
  store.setCenterDraft(d);
}
function kendraDirty() {
  const d = store.getCenterDraft();
  return Boolean(d && !kendraAdd.sent && (d.photo || d.type || (d.services || []).length || (d.extra || []).length || KDRAFT_TEXT.some((k) => String(d[k] || '').trim())));
}
function kendraDraftFill(form) {
  const d = store.getCenterDraft();
  if (!d) return;
  KDRAFT_ALL.forEach((k) => {
    const el = form.elements[k];
    if (!el || !d[k]) return;
    if (el instanceof RadioNodeList) el.forEach((r) => (r.checked = r.value === d[k]));
    else el.value = d[k];
  });
  form.querySelectorAll('input[name="services"]').forEach((i) => (i.checked = (d.services || []).includes(i.value)));
  // જૂના ફોર્મનું "બીજી સેવા" લખાણ પણ ચિપ બને
  const extra = [...(d.extra || []), ...String(d.otherService || '').split(',').map((x) => x.trim()).filter(Boolean)];
  [...new Set(extra)].forEach((t) => form.querySelector('[data-action="ksv-open"]').insertAdjacentHTML('beforebegin', ksvChip(t)));
  kheardSync(form);
  form.elements.consent.checked = Boolean(d.consent);
  if (!kendraAdd.photo && d.photo) kendraAdd.photo = d.photo;
  if (kendraAdd.photo) {
    const prev = form.querySelector('.kp-prev');
    prev.src = kendraAdd.photo;
    prev.hidden = false;
    form.querySelector('.kp-pick span').textContent = 'ફોટો બદલો';
  }
}
// યુઝર 04/12/26: બીજે દબાવે ત્યારે પહેલાં પૂછવું (પેજ બદલાયા પછી નહીં). to = જ્યાં જવું હતું; ન હોય = પાછા બટનથી નીકળ્યા.
let kLeaveOk = false;
function kendraLeaveAsk(to = '') {
  openModal(`<div class="dialog-head"><h2>ફોર્મ હજી મોકલ્યું નથી</h2><button class="top-btn" type="button" data-close="1" aria-label="બંધ કરો">${icon('close')}</button></div>
    <p>તમે ભરેલી વિગત આ ફોનમાં સચવાયેલી છે. પછી પાછા આવશો તો ત્યાંથી જ આગળ ભરી શકશો.</p>
    <div class="row">
      ${to
        ? `<a class="btn" href="${esc(to)}" data-kleave>પછી ભરીશ</a><button class="btn btn-primary" type="button" data-close="1">ફોર્મ પૂરું કરો</button>`
        : `<button class="btn" type="button" data-close="1">પછી ભરીશ</button><a class="btn btn-primary" href="#/kendra/add">ફોર્મ પૂરું કરો</a>`}
    </div>
    <div class="kclear">
      <button type="button" class="btn kclear-btn" data-action="kendra-draft-ask">${icon('trash')}ભરેલું બધું કાઢી નાખો</button>
      <div class="kclear-ask" hidden>
        <p><b>ભરેલી બધી વિગત અને ફોટો કાઢી નાખીએ?</b><br>પછી ફોર્મ ફરીથી ભરવું પડશે.</p>
        <div class="row">
          <button type="button" class="btn" data-action="kendra-draft-keep">ના, રાખો</button>
          <button type="button" class="btn btn-danger" data-action="kendra-draft-clear">${icon('trash')}હા, કાઢી નાખો</button>
        </div>
      </div>
    </div>`);
}
document.addEventListener('click', (e) => {
  if (!kAddOpen || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || a.target === '_blank' || $modal.contains(a)) return;
  const to = a.getAttribute('href');
  if (to === '#/kendra/add' || to === location.hash || !kendraDirty()) return;
  e.preventDefault();
  e.stopPropagation();
  closeDrawer();
  closePm();
  kendraLeaveAsk(to);
}, true);
window.addEventListener('beforeunload', (e) => {
  if (!kAddOpen || !kendraDirty()) return;
  e.preventDefault();
  e.returnValue = '';
});

async function sendKendra(form) {
  const msg = form.querySelector('.report-msg');
  const say = (html) => {
    msg.hidden = false;
    msg.innerHTML = html;
    msg.scrollIntoView({ block: 'center' });
  };
  const fd = new FormData(form);
  const v = (k) => String(fd.get(k) || '').trim();
  const phone = v('phone').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  const services = fd.getAll('services').map(String);
  const otherService = fd.getAll('extra').map(String).join(', ').slice(0, KSV_MAX);
  if (v('name').length < 3) return say('સેન્ટરનું નામ લખો.');
  if (v('owner').length < 2) return say('તમારું નામ લખો.');
  if (!MOBILE_RE.test(phone)) return say('મોબાઇલ નંબર 10 આંકડાનો લખો.');
  if (!v('district') || !v('taluka') || v('village').length < 2) return say('જિલ્લો, તાલુકો અને ગામ લખો.');
  if (!v('type')) return say('પ્રકાર પસંદ કરો: ગ્રામ પંચાયત, CSC, દુકાન…');
  if (!services.length && !otherService) return say('ઓછામાં ઓછી એક સેવા પસંદ કરો.');
  if (v('map') && !MAP_RE.test(v('map'))) return say('ગૂગલ મેપની લિંક બરાબર નથી. ગૂગલ મેપમાંથી શેર → કૉપી કરી ચોંટાડો, કે ખાનું ખાલી રાખો.');
  if (!kendraAdd.photo) return say('તમારા સેન્ટર કે દુકાનનો ફોટો ઉમેરો.');
  if (!fd.get('consent')) return say('નીચે મંજૂરીનું ખાનું ✓ કરો.');
  const code = String(1000 + Math.floor(Math.random() * 9000));
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  btn.lastChild.textContent = 'મોકલાય છે…';
  const r = await sendCenter({
    name: v('name'), owner: v('owner'), phone, type: v('type'), district: v('district'), taluka: v('taluka'), village: v('village'),
    address: v('address'), services, otherService, hours: v('hours'), map: v('map'), cscId: '', ...centerHeardSend(v('heard'), v('heardOther')),
    code, consent: true, photo: kendraAdd.photo,
  });
  btn.disabled = false;
  btn.lastChild.textContent = 'મોકલો';
  if (r === 'ok') {
    trackEvent('center_added');
    kendraAdd.sent = code;
    kendraAdd.photo = '';
    store.setCenterDraft(null);
    render();
    return;
  }
  if (r === 'limit') return say('આજે આ ફોનમાંથી ઘણી નોંધણી થઈ છે. કાલે ફરી પ્રયત્ન કરો.');
  if (r === 'bad') return say('વિગત બરાબર ન લાગી. ફોટો ફરી પસંદ કરી મોકલો.');
  say('હાલ મોકલી શકાયું નહીં. ઇન્ટરનેટ તપાસી ફરી મોકલો.');
}

function viewProfile() {
  const p = state.profile || { categories: [] };
  const z = store.getZoom();
  const lv = lookLevel();
  const opt = (items, val) =>
    items
      .map((i) => {
        const id = typeof i === 'string' ? i : i.id;
        const label = typeof i === 'string' ? i : i.label;
        return `<option value="${esc(id)}" ${val === id ? 'selected' : ''}>${esc(label)}</option>`;
      })
      .join('');
  return `
    ${pageHead('પ્રોફાઇલ અને સેટિંગ', 'બધું વૈકલ્પિક છે, ફક્ત આ ફોનમાં રહે છે.', 'user', '#/')}
    <form id="profile" class="stack">
      <fieldset class="card">
        <legend>તમે કોણ છો? (એક કે વધુ)</legend>
        <div class="choice-grid">${categoryChoices(p.categories || [])}</div>
      </fieldset>
      <div class="card form-grid">
        <label class="field">ઉંમર (વર્ષ)<input name="age" type="number" inputmode="numeric" min="0" max="120" value="${esc(p.age || '')}"></label>
        <label class="field">જાતિ<select name="jati"><option value="">— પસંદ કરો —</option>${opt(JATI, p.jati)}</select></label>
        <label class="field">જિલ્લો<select name="district"><option value="">— પસંદ કરો —</option>${opt(DISTRICTS, p.district)}</select></label>
        <label class="field">તાલુકો<input name="taluka" type="text" value="${esc(p.taluka || '')}" autocomplete="off"></label>
        <label class="field">વ્યવસાય<select name="occupation"><option value="">— પસંદ કરો —</option>${opt(OCCUPATIONS, p.occupation)}</select></label>
        <label class="field">કુટુંબની વાર્ષિક આવક<select name="income"><option value="">— પસંદ કરો —</option>${opt(INCOME, p.income)}</select></label>
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('published')}સેવ કરો</button>
      <a class="find-cta" href="#/find">${tile('idea', 'blue')}<span><b>તમારા માટે યોજના શોધો</b><small>આ જ જવાબ પરથી — સેવ કર્યા પછી ખોલો</small></span>${icon('chev', 'ic-sm chev')}</a>
      ${isAndroid() ? `<div class="card stack"><h2 class="h2">${icon('share')}વોટ્સએપ</h2>
        <label class="field">વોટ્સએપમાં મોકલો ત્યારે ખોલવું<select data-action="wa-app">${[['auto', 'દર વખતે પૂછે (એકથી વધુ વોટ્સએપ હોય તો)'], ['whatsapp', 'WhatsApp'], ['business', 'WhatsApp Business']].map(([v, l]) => `<option value="${v}"${readWaApp() === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>` : ''}
      <div class="card stack" id="settings">
        <h2 class="h2">${icon('eye')}અક્ષરનું કદ</h2>
        <div class="size-pick">${TEXT_SIZES.map(([v, label]) => `<button type="button" data-action="text-size" data-size="${v}" aria-pressed="${z === v}">અ<span>${label}</span></button>`).join('')}</div>
        <h2 class="h2">${icon('sun')}દેખાવ અને રંગ</h2>
        <div class="look-pick">${LOOKS.map(([v, label]) => `<button type="button" class="l${v}" data-action="look" data-level="${v}" aria-pressed="${lv === v}"><i></i>${label}</button>`).join('')}</div>
      </div>
      ${state.profile ? `<button class="btn btn-ghost btn-block" type="button" data-action="reset">${icon('trash')}મારી બધી માહિતી ફોનમાંથી કાઢી નાખો</button>` : ''}
    </form>`;
}

// માહિતીનાં પેજ (js/pages.js): અમારા વિશે, ગોપનીયતા નીતિ, નિયમો અને શરતો, ડિસ્ક્લેમર, કોપીરાઇટ નીતિ
function contactHtml() {
  const c = APP.contact || {};
  const parts = [
    c.whatsapp && `વોટ્સએપ <a href="https://wa.me/${esc(c.whatsapp)}" target="_blank" rel="noopener">${esc(c.whatsapp.replace(/^91/, ''))}</a>`,
    c.email && `ઈમેલ <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'એપના મેનુમાં "સંપર્ક અને સૂચન" જુઓ.';
}

// સંપર્કનાં કાર્ડ (યુઝર 25/11/26 (3): નંબર અને ઈમેલનો દેખાવ) — સંપર્ક પેજ અને "અમારા વિશે" બંનેમાં
const prettyPhone = (w) => String(w || '').replace(/^91(?=\d{10}$)/, '').replace(/^(\d{5})(\d{5})$/, '$1 $2');
function contactCards(waText = '', mailSubject = APP.name, mailBody = '') {
  const c = APP.contact || {};
  const cards = [
    c.whatsapp && `
      <div class="ccard cc-wa">
        <span class="cc-ic">${socialIcon('whatsapp')}</span>
        <div class="cc-body"><span class="cc-k">વોટ્સએપ</span><b class="cc-v">${esc(prettyPhone(c.whatsapp))}</b><small>ફક્ત મેસેજ — ભૂલ, સૂચન કે સવાલ</small></div>
        <div class="cc-act">
          <a class="btn btn-ok" href="https://wa.me/${esc(c.whatsapp)}${waText ? `?text=${encodeURIComponent(waText)}` : ''}" target="_blank" rel="noopener">${icon('chat')}મેસેજ કરો</a>
          <button class="btn btn-ghost" type="button" data-action="copy" data-text="${esc(prettyPhone(c.whatsapp).replace(' ', ''))}" aria-label="નંબર કૉપી કરો">${icon('copy')}કૉપી</button>
        </div>
      </div>`,
    c.email && `
      <div class="ccard cc-mail">
        <span class="cc-ic">${icon('mail')}</span>
        <div class="cc-body"><span class="cc-k">ઈમેલ</span><b class="cc-v">${esc(c.email)}</b><small>વિગતે લખવું હોય કે ફોટો મોકલવો હોય</small></div>
        <div class="cc-act">
          <a class="btn btn-primary" href="mailto:${esc(c.email)}?subject=${encodeURIComponent(mailSubject)}${mailBody ? `&body=${encodeURIComponent(mailBody)}` : ''}">${icon('mail')}ઈમેલ લખો</a>
          <button class="btn btn-ghost" type="button" data-action="copy" data-text="${esc(c.email)}" aria-label="ઈમેલ કૉપી કરો">${icon('copy')}કૉપી</button>
        </div>
      </div>`,
  ].filter(Boolean);
  return cards.length ? `<div class="ccards">${cards.join('')}</div>` : '';
}

// "અમારા વિશે" (યુઝર 25/11/26 (3): દેખાવ સુધાર્યો) — ઉપર ઓળખ + આંકડા, વચ્ચે માહિતી, નીચે સંપર્કનાં કાર્ડ
function viewAbout() {
  const pg = INFO_PAGES.about;
  const fill = (t) => esc(t).replace(/\{APP\}/g, esc(APP.name));
  const stats = [
    ['book', visible(state.schemes).length, 'યોજના'],
    ['folder', state.docs.length, 'દસ્તાવેજ'],
    ['calendar', state.events.length, 'જીવનના પ્રસંગ'],
    ['call', state.helplines.length, 'જરૂરી ફોન નંબર'],
  ].filter(([, n]) => n);
  const parts = pg.parts.filter((x) => !x.contact);
  return `
    ${pageHead(pg.title, '', 'info', '#/')}
    <section class="about-hero">
      <img src="icons/logo.webp" alt="" width="72" height="72">
      <div class="ah-t"><h2 class="wordmark">${esc(APP.name)}</h2><p>${esc(pg.sub)}</p>
        <p class="ah-tags"><span>${icon('published', 'ic-sm')}મફત</span><span>${icon('lock', 'ic-sm')}લોગિન વગર</span><span>${icon('book', 'ic-sm')}સરળ ગુજરાતી</span></p>
      </div>
      ${stats.length ? `<ul class="ah-stats">${stats.map(([ic, n, t]) => `<li>${icon(ic)}<b>${n}</b><span>${t}</span></li>`).join('')}</ul>` : ''}
    </section>
    <p class="note note-info mt">${icon('info')}<span>${APP.name} ખાનગી માહિતી એપ છે — સરકારી એપ નથી. અમે ફક્ત માહિતી આપીએ છીએ: અરજી, દાખલો, સહાય કે કોઈ સરકારી સેવા આપતા નથી. અરજી હંમેશાં સત્તાવાર સાઇટ પર કે કચેરીમાં જ કરો.</span></p>
    <article class="card info-doc mt">${parts
      .filter((x) => x.title !== 'સરકારી એપ નથી')
      .map((x, i) => `
      <section>
        <h2><span class="n">${i + 1}</span>${fill(x.title)}</h2>
        ${x.text ? `<p>${fill(x.text)}</p>` : ''}
        ${x.points ? `<ul>${x.points.map((t) => `<li>${fill(t)}</li>`).join('')}</ul>` : ''}
      </section>`)
      .join('')}
    </article>
    <h2 class="section-title mt">${icon('message')}સંપર્ક</h2>
    ${contactCards(`${APP.name} વિશે:\n`, `${APP.name} — સંપર્ક`).replace('class="ccards"', 'class="ccards two"')}
    <p class="mt"><a class="btn" href="#/contact">${icon('message')}ભૂલ / સૂચન ફોર્મ ખોલો</a></p>`;
}

function viewInfo(route) {
  if (route === 'about') return viewAbout();
  const pg = INFO_PAGES[route];
  const link = INFO_LINKS.find((l) => l.route === route);
  const fill = (t) => esc(t).replace(/\{APP\}/g, esc(APP.name)).replace(/\{CONTACT\}/g, contactHtml());
  return `
    ${pageHead(pg.title, pg.sub ? esc(pg.sub) : `અમલ તારીખ: ${INFO_UPDATED}`, link.ic, '#/')}
    <article class="card info-doc">${pg.parts
      .map(
        (x, i) => `
      <section>
        <h2><span class="n">${i + 1}</span>${fill(x.title)}</h2>
        ${x.text ? `<p>${fill(x.text)}</p>` : ''}
        ${x.points ? `<ul>${x.points.map((t) => `<li>${fill(t)}</li>`).join('')}</ul>` : ''}
        ${x.after ? `<p>${fill(x.after)}</p>` : ''}
      </section>`
      )
      .join('')}
    </article>`;
}

// ---------- સંપર્ક ----------

const hasContact = () => Boolean(APP.contact && (APP.contact.whatsapp || APP.contact.email));

function contactLink(text, subject = APP.name) {
  const c = APP.contact || {};
  if (c.whatsapp) return `https://wa.me/${encodeURIComponent(c.whatsapp)}?text=${encodeURIComponent(text)}`;
  if (c.email) return `mailto:${c.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  return '';
}

function viewContact(params) {
  const item = params && params.get('about') ? findItem(params.get('about')) : null;
  const ev = params && params.get('event') ? state.events.find((x) => x.id === params.get('event')) : null;
  const title = item ? item.title : ev ? ev.title : '';
  // જાણકાર સાથીમાં જવાબ ન મળ્યો ("અમને જણાવો"): વ્યક્તિએ પોતે લખેલો સવાલ, મોકલે ત્યારે જ જાય
  const asked = String(sathi.contact || '').slice(0, 200);
  const page = item ? itemHref(item) : ev ? `#/event/${ev.id}` : asked ? '#/sathi' : '#/contact';
  // યુઝર 25/11/26: વોટ્સએપ / ઈમેલમાં પણ "શેના વિશે" આપોઆપ — કાર્ડનું નામ અને લિંક, પછી વ્યક્તિ પોતાનું લખે
  const link = item ? pageUrl(item) : ev ? eventUrl(ev) : '';
  const about = title ? `${APP.name}: "${title}" વિશે ભૂલ / સૂચન\n${link}\n\n` : `${APP.name} વિશે:\n`;
  const subject = title ? `${APP.name}: ${title} — ભૂલ / સૂચન` : `${APP.name} — સંપર્ક`;
  return `
    ${pageHead('સંપર્ક અને સૂચન', 'ભૂલ દેખાય, તકલીફ હોય કે સૂચન હોય તો લખો.', 'message', '#/')}
    <div class="contact-grid">
      <aside class="contact-side">
        <h2 class="box-title">${icon('call')}સીધો સંપર્ક</h2>
        ${contactCards(about, subject, about)}
        <p class="small muted">${icon('info', 'ic-sm')}અમે ફક્ત માહિતી આપીએ છીએ. અરજી, દાખલો કાઢવો કે સહાય મંજૂર કરવી એ અમારું કામ નથી, એ માટે સત્તાવાર કચેરી કે સાઇટ.</p>
        <p class="small muted">${icon('lock', 'ic-sm')}આધાર, બેંક નંબર કે OTP ક્યારેય ન મોકલો. અમે ક્યારેય માંગતા નથી.</p>
      </aside>
      <form id="contact-form" class="card stack" data-title="${esc(title)}" data-page="${esc(page)}" data-link="${esc(link)}" novalidate>
        <h2 class="box-title">${icon('forms')}અહીં જ લખીને મોકલો</h2>
        ${title ? `<p class="subject">${icon('info', 'ic-sm')}વિષય: <b>${esc(title)}</b></p>` : ''}
        <div class="seg" role="radiogroup" aria-label="પ્રકાર">
          <label><input type="radio" name="kind" value="problem" checked><span>${icon('alert', 'ic-sm')}ભૂલ / તકલીફ</span></label>
          <label><input type="radio" name="kind" value="suggestion"><span>${icon('bulb', 'ic-sm')}સૂચન</span></label>
        </div>
        <div class="form-grid">
          <label class="field">નામ<input name="name" type="text" maxlength="60" autocomplete="name"></label>
          <label class="field">મોબાઇલ નંબર<input name="phone" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel" placeholder="જવાબ જોઈએ તો"></label>
        </div>
        <label class="field">શું લખવું છે?<textarea name="message" rows="5" maxlength="1000" placeholder="દા.ત. ફી બદલાઈ છે, નવી યોજના ઉમેરો">${asked ? esc(`જાણકાર સાથીને પૂછ્યું, જવાબ ન મળ્યો: "${asked}"\n`) : ''}</textarea></label>
        <p class="small muted">આધાર કે બેંક નંબર ન લખો. <a href="#/privacy">ગોપનીયતા નીતિ</a></p>
        <p class="small report-msg" role="status" hidden></p>
        <button class="btn btn-primary btn-block btn-lg" type="submit">${icon('published')}મોકલો</button>
      </form>
    </div>`;
}

// ---------- જાણકાર સાથી: #/sathi (યુઝર 29/11/26) ----------
// ચેટ જેવો દેખાવ, જવાબ js/sathi.js માંથી (એઆઈ નહીં, સર્વર નહીં). ચેટ ફક્ત આ ટૅબની મેમરીમાં:
// એપ બંધ કરો કે ફરી ખોલો એટલે સાફ. સવાલ analytics માં પણ નહીં.

// pending: હોમની શોધમાંથી આવેલો સવાલ; contact: "અમને જણાવો" નો સવાલ — સરનામામાં (#/…?q=) નહીં, જેથી ક્યાંય ન નોંધાય
const sathi = { log: [], lastId: '', ix: null, ixFor: null, pending: '', contact: '' };

function sathiIndex() {
  if (!sathi.ix || sathi.ixFor !== state.schemes) {
    sathi.ix = buildIndex({ items: [...visible(state.schemes), ...state.docs], events: state.events, helplines: state.helplines, dhyan: state.dhyan, categories: CATEGORIES, groups: state.docGroups });
    sathi.ixFor = state.schemes;
  }
  return sathi.ix;
}

// નમૂનાના સવાલ: "તમે કોણ છો" પ્રમાણે પહેલાં, પછી બધા માટેના
const SATHI_FOR = {
  khedut: 'PM કિસાનમાં શું પુરાવા જોઈએ?',
  vidyarthi: 'શિષ્યવૃત્તિ કોને મળે?',
  vrudh: 'વૃદ્ધ પેન્શન કોને મળે?',
  vidhva: 'ગંગા સ્વરૂપા સહાયનો લાભ',
  mata: 'સગર્ભા માતા માટે યોજના',
  yuvan: 'ધંધો શરૂ કરવા લોન',
  vepari: 'દુકાન નોંધણી ક્યાં કરવી?',
  divyang: 'દિવ્યાંગ સહાય કોને મળે?',
};
const SATHI_ANY = ['આવકનો દાખલો ક્યાં કઢાવવો?', 'આયુષ્માન કાર્ડમાં શું પુરાવા જોઈએ?', 'વૃદ્ધ પેન્શન કોને મળે?', 'ખેડૂત માટે કઈ યોજના છે?', 'એમ્બ્યુલન્સ નંબર'];
function sathiSamples() {
  const mine = ((state.profile && state.profile.categories) || []).map((c) => SATHI_FOR[c]).filter(Boolean);
  return [...new Set([...mine.slice(0, 2), ...SATHI_ANY])].slice(0, 5);
}
const sampleChips = () => `<div class="sb-chips">${sathiSamples().map((q) => `<button type="button" class="chip" data-action="sathi-ask" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;

// પૂછેલો ભાગ: [મથાળું, આઇકન, અંદરનું]. કાર્ડમાં વિગત ન હોય તો સાચું કહેવું ("આ વિગત નથી").
const SATHI_PART_LABEL = { who: 'કોને મળે', benefit: 'લાભ', docs: 'પુરાવા', fee: 'ફી', validity: 'માન્યતા', date: 'છેલ્લી તારીખ', where: 'ક્યાં અરજી' };
function sathiPart(s, part) {
  const k = kindText(s);
  const p = (t) => `<p>${esc(t)}</p>`;
  switch (part) {
    case 'who':
      return [k.who, 'users', s.eligibility && s.eligibility.length ? dots(s.eligibility) : p('આ વિગત હજુ લખી નથી. પૂરું પેજ કે સત્તાવાર સાઇટ જુઓ.')];
    case 'benefit':
      return [k.benefit, 'gift', s.benefit ? p(s.benefit) : p('આ વિગત હજુ લખી નથી.')];
    case 'docs':
      return [`જરૂરી પુરાવા${s.documents && s.documents.length ? ` (${s.documents.length})` : ''}`, 'list', s.documents && s.documents.length ? dots(s.documents) : p('પુરાવાની યાદી હજુ લખી નથી.')];
    case 'fee':
      return ['ફી', 'banknote', p(s.fee || (isDoc(s) ? 'ફીની વિગત હજુ લખી નથી. કચેરી કે સત્તાવાર સાઇટ પર પૂછો.' : 'યોજનામાં અરજીની ફી લખેલી નથી. સરકારી યોજનામાં સામાન્ય રીતે ફી હોતી નથી.'))];
    case 'validity':
      return ['માન્યતા', 'hourglass', p(s.validity || 'માન્યતાની વિગત લખેલી નથી.')];
    case 'date':
      return ['છેલ્લી તારીખ', 'calendar', p(isDoc(s) ? 'દસ્તાવેજ માટે છેલ્લી તારીખ નથી, જરૂર પડે ત્યારે કઢાવી શકાય.' : s.lastDate ? `${formatDate(s.lastDate)} — ${deadlineText(s).text}` : 'ચાલુ યોજના: હાલ છેલ્લી તારીખ જાહેર નથી.')];
    case 'where': {
      const src = (s.sources && s.sources.length ? s.sources : [{ label: s.source, url: s.officialLink }]).filter((x) => x && x.url && pic(x.url) === x.url);
      return ['ક્યાં અરજી', 'external', `<p>અરજી સત્તાવાર સાઇટ પર કે કચેરીમાં જ થાય. ${APP.name} ફક્ત માહિતી આપે છે.</p>${src.length ? `<div class="sb-links">${src.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${icon('external', 'ic-sm')}${esc(x.label || x.url)}</a>`).join('')}</div>` : ''}`];
    }
  }
  return null;
}
const partBlock = (t) => (t ? `<div class="sb-part"><h3>${icon(t[1], 'ic-sm')}${esc(t[0])}</h3>${t[2]}</div>` : '');

// કાર્ડની હાર: રંગીન tile + નામ + એક લીટી + ›
const sbRow = (s) => `<a class="sb-row" href="${itemHref(s)}">${itemTile(s, state.profile)}<span class="sb-rt"><b>${esc(s.title)}</b>${s.summary ? `<small>${esc(s.summary)}</small>` : ''}</span>${icon('chev', 'ic-sm chev')}</a>`;

function sathiItem(s, intents, also = []) {
  const parts = intents.filter((x) => SATHI_PART_LABEL[x]);
  const shown = parts.length ? parts : ['benefit', 'docs'];
  const body = parts.length
    ? parts.map((x) => partBlock(sathiPart(s, x))).join('')
    : `${s.summary ? `<p>${esc(s.summary)}</p>` : ''}${s.benefit ? partBlock(sathiPart(s, 'benefit')) : ''}${s.documents && s.documents.length ? `<p class="sb-muted">${icon('list', 'ic-sm')}${s.documents.length} પુરાવા જોઈએ — નીચે "પુરાવા" દબાવો.</p>` : ''}`;
  const more = ['who', 'benefit', 'docs', 'fee', 'where'].filter((x) => !(parts.length ? parts : ['benefit']).includes(x));
  const wa = 'https://wa.me/?text=' + encodeURIComponent(shareText(s));
  return `
    ${sbRow(s)}
    ${body}
    <div class="sb-chips">
      ${more.map((x) => `<button type="button" class="chip" data-action="sathi-part" data-id="${esc(s.id)}" data-part="${x}">${SATHI_PART_LABEL[x]}</button>`).join('')}
      <a class="chip" href="${itemHref(s)}">${icon('book', 'ic-sm')}પૂરું પેજ</a>
      <a class="chip chip-wa" href="${wa}" target="_blank" rel="noopener">${icon('share', 'ic-sm')}વોટ્સએપ પર મોકલો</a>
    </div>
    ${also.length ? `<p class="sb-muted">આ પણ જુઓ:</p><div class="sb-chips">${also.map((x) => `<button type="button" class="chip" data-action="sathi-pick" data-id="${esc(x.id)}" data-parts="${esc(shown.join(','))}">${esc(shortTitle(x.title))}</button>`).join('')}</div>` : ''}`;
}

function helpRow(h) {
  const num = h.display || h.number;
  return `<div class="sb-help"><a class="sb-row" href="#/help/${esc(h.number)}">${lineTile('call', safeTone(h.tone || 'green'))}<span class="sb-rt"><b>${esc(num)} · ${esc(h.title)}</b>${h.about ? `<small>${esc(h.about)}</small>` : ''}</span>${icon('chev', 'ic-sm chev')}</a><a class="chip chip-call" href="tel:${esc(h.number)}">${icon('call', 'ic-sm')}ફોન કરો</a></div>`;
}

// એપ વિશેના સવાલ (યુઝર 29/11/26): નામ, કામ, સંપર્ક, સૂચન, માલિક… — js/sathi.js → faqOf
// માલિકનું વ્યક્તિગત નામ ચેટમાં નહીં (નિયમ: ફક્ત "અમારા વિશે" માં પ્રકાશક), અહીં KruPa Digital Hub.
const chipLink = (href, ic, label, ext = false) => `<a class="chip" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${icon(ic, 'ic-sm')}${esc(label)}</a>`;
const chipRow = (...c) => `<div class="sb-chips">${c.filter(Boolean).join('')}</div>`;
function sathiFaq(id) {
  const c = APP.contact || {};
  const k = APP.krupa || {};
  const P = (t) => `<p>${t}</p>`;
  switch (id) {
    case 'name':
      return P(`🙏 હું <b>જાણકાર સાથી</b> છું, ${esc(APP.name)} એપનો મદદગાર. યોજના, દાખલા, પુરાવા કે ફોન નંબર વિશે પૂછો.`) + sampleChips();
    case 'ai':
      return P('ના, હું એઆઈ નથી. હું ફક્ત જાણકારમાં લખેલી માહિતીમાંથી જવાબ આપું છું, જે સત્તાવાર સાઇટ પરથી તૈયાર થઈ છે. કંઈ મનથી બનાવતો નથી; જે માહિતી ન હોય તે સાચું કહી દઉં છું.');
    case 'work':
      return P('હું આમાં મદદ કરું છું:') + dots(['યોજના કોને મળે, કેટલો લાભ, કયા પુરાવા જોઈએ', 'આવક, જાતિ, આધાર જેવા દાખલા ક્યાં કઢાવવા', 'જન્મ, લગ્ન, અવસાન જેવા પ્રસંગે શું કરવું', 'જરૂરી ફોન નંબર અને ફ્રોડથી બચવું', 'એપ કેવી રીતે વાપરવી']) + P(`<span class="sb-muted">અરજી, દાખલો કે સહાય અમે આપતા નથી.</span>`) + sampleChips();
    case 'owner':
      return P(`${esc(APP.name)} <b>KruPa Digital Hub</b> ની એપ છે. વધુ માહિતી "અમારા વિશે" માં.`) + chipRow(chipLink('#/about', 'info', 'અમારા વિશે'), chipLink('#/contact', 'message', 'સંપર્ક અને સૂચન'));
    case 'contact':
      return P('અમારો સંપર્ક:') + chipRow(c.email && chipLink(`mailto:${c.email}`, 'mail', c.email), c.whatsapp && chipLink(`https://wa.me/${c.whatsapp}`, 'chat', 'વોટ્સએપ', true), chipLink('#/contact', 'message', 'અહીં જ લખીને મોકલો')) + P('<span class="sb-muted">આધાર, બેંક નંબર કે OTP ક્યારેય ન મોકલો. અમે ક્યારેય માંગતા નથી.</span>');
    case 'suggest':
      return P('ભૂલ દેખાય, કંઈ ખૂટતું હોય કે સૂચન હોય તો લખીને મોકલો. ચકાસીને સુધારીશું.') + chipRow(chipLink('#/contact', 'message', 'સંપર્ક અને સૂચન'));
    case 'free':
      return P(`હા, ${esc(APP.name)} સંપૂર્ણ મફત છે, લોગિન પણ નથી. માહિતી માટે કોઈ પૈસા માંગે તો આપશો નહીં.`);
    case 'govt':
      return P(`ના, ${esc(APP.name)} ખાનગી માહિતી એપ છે, સરકારી એપ નથી અને સરકાર સાથે જોડાયેલી નથી. અરજી સત્તાવાર સાઇટ પર કે કચેરીમાં જ થાય.`) + chipRow(chipLink('#/disclaimer', 'alert', 'ડિસ્ક્લેમર'));
    case 'apply':
      return P('અમે અરજી કે ફોર્મ ભરતા નથી, ફક્ત માહિતી આપીએ છીએ. અરજી સત્તાવાર સાઇટ પર જાતે, અથવા ગ્રામ પંચાયતના VCE, CSC કે જન સેવા કેન્દ્ર પર થાય.') + P('<span class="sb-muted">યોજના કે દાખલાનું નામ લખો, તો પુરાવા અને સત્તાવાર લિંક બતાવું.</span>') + kendraStrip();
    case 'status':
      return P('તમારી અરજીનું સ્ટેટસ અમે જોઈ શકતા નથી; અમારી પાસે કોઈની અરજી નથી. જે સત્તાવાર સાઇટ પર અરજી કરી ત્યાં, કે અરજીની પહોંચ લઈ કચેરીમાં પૂછો.') + P('<span class="sb-muted">યોજનાનું નામ લખો, તો સત્તાવાર લિંક બતાવું.</span>');
    case 'trust':
      return P('માહિતી સરકારી વેબસાઇટ, ઠરાવ અને સત્તાવાર જાહેરાત વાંચીને સરળ શબ્દોમાં લખી છે. દરેક કાર્ડમાં સ્રોતની લિંક અને "છેલ્લે અપડેટ" તારીખ છે. નિયમ બદલાતા રહે છે, એટલે અરજી પહેલાં સત્તાવાર સાઇટ પર ચકાસો.') + chipRow(chipLink('#/contact', 'message', 'ભૂલ જણાવો'), chipLink('#/disclaimer', 'alert', 'ડિસ્ક્લેમર'));
    case 'privacy':
      return P('તમારી પ્રોફાઇલ, સેવ કરેલું અને આ ચેટ ફક્ત તમારા ફોનમાં રહે છે. અમે આધાર, બેંક વિગત કે OTP ક્યારેય માંગતા નથી.') + chipRow(chipLink('#/privacy', 'lock', 'ગોપનીયતા નીતિ'));
    case 'share':
      return P('એપ મિત્રો અને કુટુંબને મોકલો, એક ટેપમાં:') + `<div class="sb-chips"><a class="chip chip-wa" href="${shareAppLink()}" target="_blank" rel="noopener">${icon('share', 'ic-sm')}વોટ્સએપ પર એપ મોકલો</a></div>`;
    case 'install':
      return APP.playStore && APP.playStore.live
        ? P('Play Store પરથી ઇન્સ્ટોલ કરો:') + chipRow(chipLink(`https://play.google.com/store/apps/details?id=${APP.playStore.id}`, 'download', 'Play Store', true))
        : P('Play Store પર જલદી આવશે. હાલ ફોનમાં: Chrome → ઉપર જમણે ⋮ → "Add to Home screen" કે "Install app".') + (canInstall() ? `<div class="sb-chips"><button type="button" class="chip" data-install>${icon('download', 'ic-sm')}એપ ઇન્સ્ટોલ કરો</button></div>` : '');
    case 'news':
      return P('નવી માહિતી, ચાલુ ફોર્મ અને જરૂરી ચેતવણી "આજે શું નવું" માં.') + chipRow(chipLink('#/today', 'bell', 'આજે શું નવું'), chipLink('#/all', 'book', 'બધી યોજના'));
    case 'saved':
      return P('યોજના ખોલી "સેવ કરો" દબાવો. સેવ કરેલી યોજના "સેવ કરેલ" માં મળે, અને છેલ્લી તારીખ પહેલાં યાદ આવે.') + chipRow(chipLink('#/saved', 'star', 'સેવ કરેલ'));
    case 'offline':
      return P('હા, એક વાર ખોલ્યા પછી યોજના, દાખલા અને હું (સાથી) નેટ વગર પણ ચાલીએ છીએ. ફક્ત ફોટા અને સત્તાવાર લિંક માટે નેટ જોઈએ.');
    case 'language':
      return P(`હાલ ${esc(APP.name)} ગુજરાતીમાં છે. અંગ્રેજી અક્ષરમાં ગુજરાતી લખો તો પણ સમજું, જેમ કે "aavak no dakhlo".`);
    case 'look':
      return P('અક્ષર મોટા-નાના અને ડાર્ક દેખાવ "પ્રોફાઇલ અને સેટિંગ" માં.') + chipRow(chipLink('#/profile', 'user', 'પ્રોફાઇલ અને સેટિંગ'));
    case 'operator':
      return P('ઓપરેટર માટે KruPa ની બીજી બે એપ:') + chipRow(k.digitalHub && chipLink(k.digitalHub, 'forms', 'KruPa Digital Hub: VCE ફોર્મ ભરો અને પ્રિન્ટ', true), k.docHub && chipLink(k.docHub, 'copy', 'KruPa Doc Hub: ઝેરોક્ષ દુકાન, ફોટો પરથી A4', true), chipLink('#/kendra/add', 'plus', 'તમારું સેન્ટર જાણકારમાં ઉમેરો'));
    case 'bye':
      return P('🙏 આવજો! જરૂર પડે ત્યારે ફરી પૂછજો.');
  }
  return '';
}

/** નવરાશના / સામાન્ય સવાલ (29/11/26): સાચું કહે, પછી શું પૂછી શકાય એ બતાવે */
function sathiSmall(id) {
  const P = (t) => `<p>${t}</p>`;
  const tel = (n, label) => chipLink(`tel:${n}`, 'call', label);
  const more = P('<span class="sb-muted">યોજના, દાખલા, પુરાવા કે ફોન નંબર વિશે પૂછો:</span>') + sampleChips();
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  switch (id) {
    case 'care':
      return `<div class="sb-part sb-warn"><h3>${icon('call', 'ic-sm')}તમે એકલા નથી</h3>${P('મન બહુ ભારે હોય તો હમણાં જ કોઈ સાથે વાત કરો. ટેલી-માનસ પર મફત, 24 કલાક, નામ જણાવ્યા વગર વાત થાય.')}</div>`
        + chipRow(tel('14416', 'ટેલી-માનસ 14416'), tel('112', 'તરત મદદ 112'))
        + P('<span class="sb-muted">ઘરના કે ભરોસાના કોઈ એક વ્યક્તિને પણ અત્યારે જ જણાવો.</span>');
    case 'time': {
      const days = ['રવિવાર', 'સોમવાર', 'મંગળવાર', 'બુધવાર', 'ગુરુવાર', 'શુક્રવાર', 'શનિવાર'];
      return P(`આ ફોન પ્રમાણે અત્યારે <b>${two(d.getHours())}:${two(d.getMinutes())}</b>, આજે <b>${two(d.getDate())}/${two(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}</b> (${days[d.getDay()]}).`)
        + P('<span class="sb-muted">યોજનાની છેલ્લી તારીખ જોવી હોય તો યોજનાનું નામ લખો.</span>');
    }
    case 'age':
      return P(`હું ${esc(APP.name)} એપનો સાથી છું, માણસ નથી, એટલે ઉંમર નથી. પણ યોજનામાં ઉંમરની શરત પૂછી શકો, જેમ કે "વૃદ્ધ પેન્શન કોને મળે".`);
    case 'home':
      return P('હું તમારા ફોનમાં જ રહું છું, એટલે નેટ વગર પણ જવાબ આપું છું.') + more;
    case 'feel':
      return P('🙏 હું મજામાં છું, આભાર. તમારે શું જાણવું છે?') + more;
    case 'love':
      return P('🙏 આભાર! તમને કામ આવું એ જ મારો આનંદ. મિત્રોને પણ એપ મોકલો.') + `<div class="sb-chips"><a class="chip chip-wa" href="${shareAppLink()}" target="_blank" rel="noopener">${icon('share', 'ic-sm')}વોટ્સએપ પર એપ મોકલો</a></div>`;
    case 'joke':
      return P('મને જોક, વાર્તા કે ગીત નથી આવડતાં. હું ફક્ત સરકારી યોજના અને દાખલાની સાચી માહિતી આપું છું.') + more;
    case 'weather':
      return P('હવામાન અને વરસાદની આગાહી મારી પાસે નથી. ખેતી માટે સલાહ જોઈએ તો કિસાન કોલ સેન્ટર પર મફત ફોન કરો.') + chipRow(tel('18001801551', 'કિસાન કોલ સેન્ટર 1800-180-1551')) + P('<span class="sb-muted">વરસાદથી પાકને નુકસાન થયું હોય તો "પાક નુકસાન સહાય" લખો.</span>');
    case 'fun':
      return P('ક્રિકેટ, ફિલ્મ કે રમતની વાત મને નથી આવડતી. હું ફક્ત યોજના અને દાખલાની માહિતી આપું છું.') + more;
    case 'politics':
      return P('હું રાજકારણ કે કોઈ પક્ષની વાત નથી કરતો. યોજના કોઈ પણ હોય, એની સાચી માહિતી આપું.') + more;
    case 'god':
      return P('🙏 એ તમારી શ્રદ્ધાની વાત છે. હું તો યોજના અને દાખલામાં મદદ કરું છું.') + more;
    case 'food':
      return P('હું તો એપ છું, જમતો નથી. અનાજ માટે રેશનકાર્ડની માહિતી જોઈએ તો "રેશનકાર્ડ" લખો.') + chipRow(`<button type="button" class="chip" data-action="sathi-ask" data-q="રેશનકાર્ડ">${icon('search', 'ic-sm')}રેશનકાર્ડ</button>`);
    case 'sad':
      return P('આવું થાય ત્યારે ગમતા માણસ સાથે વાત કરો. મન બહુ ભારે લાગે તો ટેલી-માનસ પર મફત, 24 કલાક વાત થાય.') + chipRow(tel('14416', 'ટેલી-માનસ 14416'));
    case 'rude':
      return P('માફ કરશો, કદાચ હું બરાબર મદદ ન કરી શક્યો. યોજના કે દાખલાનું નામ લખો, ફરી પ્રયત્ન કરું. કંઈ ખૂટતું હોય તો અમને જણાવો.') + chipRow(chipLink('#/contact', 'message', 'અમને જણાવો'));
    case 'study':
      return P('હોમવર્ક, ગણિત કે અનુવાદ હું નથી કરતો. વિદ્યાર્થી માટે શિષ્યવૃત્તિ અને સહાય બતાવી શકું.') + chipRow(`<button type="button" class="chip" data-action="sathi-ask" data-q="વિદ્યાર્થી">${icon('search', 'ic-sm')}વિદ્યાર્થી માટે યોજના</button>`);
    case 'test':
      return P('હા, હું ચાલુ છું. કંઈ પણ પૂછો:') + sampleChips();
    case 'nice':
      return P('🙏 આભાર! બીજું કંઈ પૂછવું હોય તો લખો.');
    case 'ack':
      return P('ઠીક છે. બીજું કંઈ જાણવું હોય તો લખો, અથવા આમાંથી દબાવો:') + sampleChips();
    case 'why':
      return P('શેના વિશે પૂછો છો? સવાલ સાથે યોજના કે દાખલાનું નામ લખો, જેમ કે "આવકનો દાખલો કેમ જોઈએ" કે "વૃદ્ધ પેન્શન કોને મળે".') + sampleChips();
  }
  return '';
}

/** સવાલ → બોટના પરપોટાનું લખાણ (HTML) + છેલ્લું કાર્ડ */
function sathiReply(q) {
  const a = sathiAnswer(sathiIndex(), q, { lastId: sathi.lastId });
  switch (a.type) {
    case 'greet':
      return `<p>🙏 નમસ્તે! યોજના, દાખલા, પુરાવા કે ફોન નંબર વિશે પૂછો.</p>${sampleChips()}`;
    case 'thanks':
      return '<p>🙏 આભાર. બીજું કંઈ પૂછવું હોય તો લખો.</p>';
    case 'faq':
      return sathiFaq(a.id);
    case 'small':
      return sathiSmall(a.id);
    case 'vague':
      return sathiSmall('why');
    case 'item':
      sathi.lastId = a.item.id;
      return sathiItem(a.item, a.intents, a.also || []);
    case 'pick':
      return `<p>કઈ ${a.items.every(isDoc) ? 'વસ્તુ' : 'યોજના'} વિશે પૂછો છો?</p><div class="sb-list">${a.items
        .map((s) => `<button type="button" class="sb-row" data-action="sathi-pick" data-id="${esc(s.id)}" data-parts="${esc((a.intents || []).join(','))}">${itemTile(s, state.profile)}<span class="sb-rt"><b>${esc(s.title)}</b>${s.summary ? `<small>${esc(s.summary)}</small>` : ''}</span>${icon('chev', 'ic-sm chev')}</button>`)
        .join('')}</div>`;
    case 'cat': {
      const list = sortForProfile(a.items, state.profile);
      return `<p><b>${esc(a.cat.label)}</b> માટે ${list.length} યોજના છે. થોડી અહીં:</p><div class="sb-list">${list.slice(0, 5).map(sbRow).join('')}</div>
        <div class="sb-chips"><a class="chip" href="#/for/${esc(a.cat.id)}">${icon('list', 'ic-sm')}બધી ${list.length} યોજના</a><a class="chip" href="#/find">${icon('search', 'ic-sm')}તમારા માટે યોજના શોધો</a></div>`;
    }
    case 'event': {
      const e = a.event;
      const items = [...new Set(e.items.map((it) => it.itemId).filter(Boolean))].map(findItem).filter(Boolean);
      return `<a class="sb-row" href="#/event/${esc(e.id)}"><span class="tile tone-blue" aria-hidden="true">${esc(e.icon || '')}</span><span class="sb-rt"><b>${esc(e.title)}</b>${e.summary ? `<small>${esc(e.summary)}</small>` : ''}</span>${icon('chev', 'ic-sm chev')}</a>
        ${items.length ? `<p class="sb-muted">આ પ્રસંગમાં કામ આવે:</p><div class="sb-list">${items.slice(0, 5).map(sbRow).join('')}</div>` : ''}`;
    }
    case 'help':
      return `<p>${a.helplines.length > 1 ? 'જરૂરી ફોન નંબર:' : 'આ નંબર પર ફોન કરો:'}</p><div class="sb-list">${a.helplines.slice(0, 11).map(helpRow).join('')}</div>${a.helplines.length === 1 ? '<p class="sb-muted">જીવ જોખમમાં હોય તો 112.</p>' : ''}`;
    case 'fraud':
      return `<div class="sb-part sb-warn"><h3>${icon('alert', 'ic-sm')}ધ્યાન રાખો</h3>${dots(a.notes.map((n) => n.text))}</div>
        ${a.helplines.length ? `<div class="sb-list">${a.helplines.map(helpRow).join('')}</div>` : ''}
        <div class="sb-chips"><a class="chip" href="#/dhyan">${icon('bell', 'ic-sm')}બધી સૂચના</a></div>`;
    case 'empty':
      return '';
    default:
      return `<p>આ વાત મને ખબર નથી. હું સરકારી યોજના, દાખલા, પુરાવા, ફોન નંબર અને આ એપ વિશે જાણું છું.</p>
        ${a.items && a.items.length ? `<p class="sb-muted">કદાચ આ:</p><div class="sb-list">${a.items.map(sbRow).join('')}</div>` : `<p class="sb-muted">આવું પૂછી જુઓ:</p>${sampleChips()}`}
        <div class="sb-chips"><a class="chip" href="#/find">${icon('search', 'ic-sm')}તમારા માટે યોજના શોધો</a><a class="chip" href="#/contact" data-action="sathi-contact" data-q="${esc(q)}">${icon('message', 'ic-sm')}અમને જણાવો</a></div>`;
  }
}

const bubble = (who, html) => `<div class="sb ${who}"><div class="sb-in">${html}</div></div>`;

function sathiWelcome() {
  return bubble('bot', `<p>🙏 નમસ્તે! હું <b>જાણકાર સાથી</b>. યોજના, દાખલા, પુરાવા કે ફોન નંબર વિશે પૂછો.</p>
    <p class="sb-muted">${icon('lock', 'ic-sm')}<span>જવાબ ${APP.name}ની માહિતીમાંથી. સવાલ ફક્ત આ ફોનમાં રહે છે, ક્યાંય મોકલાતો નથી.</span></p>
    <div class="sathi-phone-only">${sampleChips()}</div>`);
}

// યુઝર 29/11/26: "ચેટ અને પેજ ભેગાં લાગે" → વોટ્સએપ જેવી અલગ ચેટ સ્ક્રીન: પોતાની ઉપરની પટ્ટી (← + નામ),
// વચ્ચે ફક્ત ચેટ (અંદર જ સ્ક્રોલ), નીચે ખાનું. ફોનમાં આખી સ્ક્રીન; કમ્પ્યુટર પર ડાબું મેનુ રહે, ચેટ અલગ બારીમાં.
function viewSathi() {
  return `
    <div class="sathi">
      <section class="sathi-win" aria-label="જાણકાર સાથી ચેટ">
        <header class="sathi-bar">
          <a class="sathi-back" href="#/" data-action="back" aria-label="પાછા">${icon('arrow')}</a>
          <span class="sathi-av" aria-hidden="true"><img src="icons/sathi.webp" alt="" width="40" height="40"></span>
          <div class="sathi-who"><h1>જાણકાર સાથી</h1><p>યોજના, દાખલા અને ફોન નંબરની માહિતી</p></div>
          <button type="button" class="sathi-new" data-action="sathi-clear" aria-label="ચેટ સાફ કરો" title="ચેટ સાફ કરો"${sathi.log.length ? '' : ' hidden'}>${icon('trash')}</button>
        </header>
        <div class="sathi-log" id="sathi-log" aria-live="polite">${sathiWelcome()}${sathi.log.map((m) => bubble(m.who, m.html)).join('')}</div>
        <form class="sathi-form" id="sathi-form" autocomplete="off">
          <input id="sathi-q" type="text" maxlength="200" enterkeyhint="send" placeholder="અહીં સવાલ લખો…" aria-label="સવાલ લખો">
          <button class="btn btn-primary sathi-send" type="submit" aria-label="મોકલો">${icon('send')}</button>
        </form>
      </section>
      <aside class="sathi-side">
        <div class="card side-box">
          <h3>${icon('idea')}આવું પૂછો</h3>
          ${sampleChips()}
        </div>
        <div class="card side-box">
          <h3>${icon('message')}જવાબ ન મળ્યો?</h3>
          <p class="small muted">ભૂલ દેખાય કે કંઈ ખૂટતું હોય તો અમને જણાવો.</p>
          <a class="btn btn-block" href="#/contact">${icon('message')}સંપર્ક અને સૂચન</a>
        </div>
      </aside>
    </div>`;
}

// ફોનમાં કીબોર્ડ ખૂલે ત્યારે ચેટની ઊંચાઈ દેખાતા ભાગ જેટલી (નહીં તો ખાનું કીબોર્ડ પાછળ જાય)
function sathiViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv || !root.classList.contains('on-sathi')) return root.style.removeProperty('--sathi-h');
  root.style.setProperty('--sathi-h', `${Math.round(vv.height)}px`);
  root.style.setProperty('--sathi-top', `${Math.round(vv.offsetTop)}px`);
}
if (window.visualViewport) {
  visualViewport.addEventListener('resize', sathiViewport);
  visualViewport.addEventListener('scroll', sathiViewport);
}

const coarse = () => matchMedia('(pointer: coarse)').matches;

/** મારો પરપોટો + બોટનો જવાબ ઉમેરો (આખું પેજ ફરી દોર્યા વગર) */
function sathiPush(meText, botHtml) {
  const items = [{ who: 'me', html: esc(meText) }, ...(botHtml ? [{ who: 'bot', html: botHtml }] : [])];
  sathi.log.push(...items);
  // ઘણી લાંબી ચેટ મેમરી ન રોકે
  if (sathi.log.length > 80) sathi.log.splice(0, sathi.log.length - 80);
  const log = document.getElementById('sathi-log');
  if (!log) return;
  log.insertAdjacentHTML('beforeend', items.map((m) => bubble(m.who, m.html)).join(''));
  const fresh = $view.querySelector('.sathi-new');
  if (fresh) fresh.hidden = false;
  const mine = log.querySelectorAll('.sb.me');
  const last = mine[mine.length - 1];
  // જવાબની શરૂઆત દેખાય (મારો સવાલ ઉપર), આખી ચેટના તળિયે નહીં — ચેટની અંદર જ સ્ક્રોલ
  if (last) log.scrollTo({ top: last.offsetTop - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function sathiAsk(q) {
  q = String(q || '').trim().slice(0, 200);
  if (!q) return;
  sathiPush(q, sathiReply(q));
}

function sathiAfterRender(params) {
  const q = sathi.pending || (params && params.get('q'));
  sathi.pending = '';
  if (q) {
    if (params && params.get('q')) history.replaceState(history.state, '', '#/sathi');
    sathiAsk(q);
  } else if (sathi.log.length) {
    const log = document.getElementById('sathi-log');
    if (log) log.scrollTop = log.scrollHeight;
  }
  if (!coarse()) {
    const inp = document.getElementById('sathi-q');
    if (inp) inp.focus({ preventScroll: true });
  }
}


// ---------- ખોખું: બાજુનું મેનુ, નીચેનાં ટેબ, "વધુ", 👤 મેનુ, ઝૂમ, દેખાવ, શોધ (KruPa Digital Hub જેવું) ----------

const NAV = [
  { route: 'home', href: '#/', ic: 'home', label: 'હોમ' },
  { route: 'all', href: '#/all', ic: 'book', label: 'યોજના ગાઇડ', short: 'યોજના' },
  { route: 'docs', href: '#/docs', ic: 'folder', label: 'દસ્તાવેજ ગાઇડ', short: 'દસ્તાવેજ' },
  { route: 'events', href: '#/events', ic: 'calendar', label: 'જીવનના પ્રસંગ', short: 'પ્રસંગ' },
  { route: 'find', href: '#/find', ic: 'search', label: 'તમારા માટે યોજના' },
  { route: 'sathi', href: '#/sathi', ic: 'chat', label: 'જાણકાર સાથી' },
  { route: 'saved', href: '#/saved', ic: 'star', label: 'સેવ કરેલ' },
  { route: 'help', href: '#/help', ic: 'call', label: 'જરૂરી ફોન નંબર' },
  { route: 'kendra', href: '#/kendra', ic: 'pin', label: 'ફોર્મ ક્યાં ભરાવવું' },
  { group: 'મદદ' },
  { route: 'contact', href: '#/contact', ic: 'message', label: 'સંપર્ક અને સૂચન' },
  { route: 'about', href: '#/about', ic: 'info', label: 'અમારા વિશે' },
];
const tabRoutes = () => ['home', 'all', 'docs', 'events'];
const navItems = () => NAV;

function navLinks() {
  const k = APP.krupa || {};
  const op = [
    `<a class="nl" href="#/kendra/add" data-route="kendra-add">${icon('plus')}<span>તમારું સેન્ટર ઉમેરો<small>ફોર્મ ભરી આપો છો? મફત નોંધણી</small></span></a>`,
    k.digitalHub && `<a class="nl" href="${esc(krupaLink('digitalHub', 'menu'))}" target="_blank" rel="noopener">${icon('forms')}<span>KruPa Digital Hub<small>VCE: ફોર્મ ભરો અને પ્રિન્ટ</small></span>${icon('external', 'ext')}</a>`,
    k.docHub && `<a class="nl" href="${esc(krupaLink('docHub', 'menu'))}" target="_blank" rel="noopener">${icon('copy')}<span>KruPa Doc Hub<small>ઝેરોક્ષ દુકાન: ફોટો પરથી A4</small></span>${icon('external', 'ext')}</a>`,
  ].filter(Boolean);
  return (
    navItems().map((n) => (n.group ? `<p class="group">${n.group}</p>` : `<a class="nl" href="${n.href}" data-route="${n.route}">${icon(n.ic)}<span>${n.label}</span></a>`)).join('') +
    (op.length ? `<p class="group">ઓપરેટર માટે</p>${op.join('')}` : '') +
    // યુઝર 25/11/26: ફોનમાં ફૂટરમાં ફક્ત ©, એટલે નિયમોનાં પેજ મેનુમાં (કમ્પ્યુટરના ફૂટરમાં પણ રહે)
    `<div class="nav-rules"><p class="group">નિયમો</p>${INFO_LINKS.filter((l) => !FOOT_SKIP.has(l.route)).map((l) => `<a class="nl" href="#/${l.route}" data-route="${l.route}">${icon(l.ic)}<span>${esc(l.label)}</span></a>`).join('')}</div>`
  );
}

function renderChrome() {
  document.getElementById('side-nav').innerHTML = navLinks();
  document.getElementById('tabs').innerHTML = `<div class="tabs-in">${navItems().filter((n) => tabRoutes().includes(n.route))
    .map((n) => `<a class="tab" href="${n.href}" data-route="${n.route}"><span class="pill">${icon(n.ic)}</span><span>${n.short || n.label}</span></a>`)
    .join('')}<button type="button" class="tab" id="more-btn" data-route="more" aria-haspopup="dialog"><span class="pill">${icon('menu')}</span><span>વધુ</span></button></div>`;
  renderFooter();
  renderTopZoom();
}

function setActiveNav(tab) {
  const inTabs = tabRoutes().includes(tab);
  document.querySelectorAll('[data-route]').forEach((a) => {
    const on = a.dataset.route === tab || (a.dataset.route === 'more' && !inTabs && tab !== 'scheme');
    a.classList.toggle('active', on);
    if (on && a.tagName === 'A') a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

const $drawer = document.getElementById('drawer');
function openDrawer() {
  $drawer.innerHTML = `
    <div class="drawer" role="dialog" aria-modal="true" aria-label="મેનુ">
      <button class="drawer-bg" type="button" data-drawer-close aria-label="બંધ કરો"></button>
      <aside>
        <div class="drawer-head"><a class="side-brand" href="#/"><img src="icons/logo.webp" alt="" width="32" height="32"><span class="wordmark">${esc(APP.name)}</span></a>
          <button type="button" data-drawer-close aria-label="બંધ કરો">${icon('close')}</button></div>
        <nav class="side-nav">${navLinks()}</nav>
      </aside>
    </div>`;
  setActiveNav(currentTab());
  const c = $drawer.querySelector('aside button');
  if (c) c.focus();
}
const closeDrawer = () => ($drawer.innerHTML = '');
$drawer.addEventListener('click', (e) => {
  if (e.target.closest('[data-drawer-close]') || e.target.closest('a')) closeDrawer();
});
document.getElementById('tabs').addEventListener('click', (e) => {
  if (e.target.closest('#more-btn')) openDrawer();
});

// ઝૂમ − 100% + (કમ્પ્યુટર: ઉપરની પટ્ટીમાં, ફોન: 👤 મેનુમાં)
const ZOOMS = [80, 90, 100, 110, 120];
function zoomStepper() {
  const z = store.getZoom();
  return `<span class="stepper">
      <button type="button" data-zoom="-1" aria-label="નાનું" ${z <= ZOOMS[0] ? 'disabled' : ''}>${icon('minus', 'ic-sm')}</button>
      <span>${z}%</span>
      <button type="button" data-zoom="1" aria-label="મોટું" ${z >= ZOOMS[ZOOMS.length - 1] ? 'disabled' : ''}>${icon('plus', 'ic-sm')}</button>
    </span>`;
}
function renderTopZoom() {
  document.getElementById('top-zoom').innerHTML = zoomStepper();
}
function stepZoom(d) {
  const i = ZOOMS.indexOf(store.getZoom()) + d;
  if (ZOOMS[i]) store.setZoom(ZOOMS[i]);
  applyLook();
  renderTopZoom();
  if (pmOpen()) renderPm();
}
document.getElementById('top-zoom').addEventListener('click', (e) => {
  const z = e.target.closest('[data-zoom]');
  if (z) stepZoom(Number(z.dataset.zoom));
});

// દેખાવ: 0 લાઇટ · 1 આછો · 2 વચ્ચેનો · 3 ડાર્ક · 4 કાળો (KruPa #246)
const SHADE_NAMES = ['લાઇટ', 'આછો', 'વચ્ચેનો', 'ડાર્ક', 'કાળો'];
function systemDark() {
  return matchMedia('(prefers-color-scheme: dark)').matches;
}
function lookLevel() {
  const t = store.getTheme();
  const dark = t === 'dark' || (t === 'auto' && systemDark());
  const sh = store.getShade();
  if (dark) return sh === 'black' ? 4 : 3;
  return sh === 'softer' ? 2 : sh === 'soft' ? 1 : 0;
}
function setLookLevel(l) {
  store.setTheme(l >= 3 ? 'dark' : 'light');
  store.setShade(['', 'soft', 'softer', '', 'black'][l] || '');
  applyLook();
}

function applyLook() {
  const z = store.getZoom();
  const root = document.documentElement;
  if (z === 100) delete root.dataset.zoom;
  else root.dataset.zoom = String(z);
  const t = store.getTheme();
  if (t === 'auto') delete root.dataset.theme;
  else root.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && systemDark());
  const sh = store.getShade();
  const shade = dark ? (sh === 'black' ? 'black' : '') : sh === 'soft' || sh === 'softer' ? sh : '';
  if (shade) root.dataset.shade = shade;
  else delete root.dataset.shade;
  document.querySelector('meta[name=theme-color]').setAttribute('content', dark ? '#0a0f1c' : '#ffffff');
}

let lastFocus = null;
function openModal(html) {
  lastFocus = document.activeElement;
  $modal.innerHTML = `<div class="overlay" data-close="1"><div class="dialog" role="dialog" aria-modal="true">${html}</div></div>`;
  const first = $modal.querySelector('button, a, input');
  if (first) first.focus();
}
function closeModal() {
  $modal.innerHTML = '';
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}

// 👤 ▾ મેનુ: ઉપર જમણે નીચે ખૂલે (KruPa ProfileMenu). પેજની લિંક બાજુના મેનુમાં છે.
const $pm = document.getElementById('pm-panel');
const $pmBtn = document.getElementById('menu-btn');
const pmOpen = () => !$pm.hidden;
function pmHtml() {
  const p = state.profile;
  const cats = p && p.categories ? p.categories.map((c) => (CATEGORY_BY_ID[c] ? CATEGORY_BY_ID[c].label : '')).filter(Boolean).join(', ') : '';
  const lv = lookLevel();
  return `
    <div class="pm-head"><b>મારી પ્રોફાઇલ</b><small>${cats ? esc(cats) : 'હજુ પસંદ નથી કર્યું'}</small></div>
    <div class="menu-list">
      <a href="#/profile">${icon('user')}પ્રોફાઇલ બદલો</a>
      <a href="#/saved">${icon('star')}સેવ કરેલ</a>
      <a href="${shareAppLink()}" target="_blank" rel="noopener">${icon('share')}એપ વોટ્સએપ પર મોકલો</a>
      ${canInstall() ? `<button type="button" class="mi" data-install>${icon('download')}એપ ઇન્સ્ટોલ કરો</button>` : ''}
      <div class="menu-sep"></div>
      <div class="menu-setting only-phone">ઝૂમ ${zoomStepper()}</div>
      <label class="shade"><span class="shade-top">દેખાવ <small>${SHADE_NAMES[lv]}</small></span>
        <input type="range" min="0" max="4" step="1" value="${lv}" data-shade-range aria-label="દેખાવ: લાઇટથી કાળો">
        <span class="shade-ends"><span>લાઇટ</span><span>કાળો</span></span>
      </label>
    </div>`;
}
function renderPm() {
  $pm.innerHTML = pmHtml();
}
function openPm() {
  renderPm();
  $pm.hidden = false;
  $pmBtn.setAttribute('aria-expanded', 'true');
}
function closePm() {
  if (!pmOpen()) return;
  $pm.hidden = true;
  $pmBtn.setAttribute('aria-expanded', 'false');
}
$pmBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (pmOpen()) closePm();
  else openPm();
});
$pm.addEventListener('click', (e) => {
  const z = e.target.closest('[data-zoom]');
  if (z) {
    e.stopPropagation();
    stepZoom(Number(z.dataset.zoom));
    return;
  }
  if (e.target.closest('a, [data-install]')) closePm();
});
$pm.addEventListener('input', (e) => {
  if (!e.target.matches('[data-shade-range]')) return;
  setLookLevel(Number(e.target.value));
  $pm.querySelector('.shade-top small').textContent = SHADE_NAMES[Number(e.target.value)];
});

// આખી એપમાં શોધ (ઉપરની પટ્ટી): યોજના, દસ્તાવેજ, પ્રસંગ
const $topbar = document.querySelector('.topbar');
const $gs = document.getElementById('gsearch');
const $gr = document.getElementById('gresults');
let gsHits = [];
let gsOn = -1;
function gsearchHits(q) {
  const events = state.events
    .filter((e) => [e.title, e.summary].join(' ').toLowerCase().includes(q))
    .map((e) => ({ href: `#/event/${e.id}`, html: `<span class="emo" aria-hidden="true" style="font-size:1.2rem">${e.icon}</span><span><b>${esc(e.title)}</b><small>જીવનનો પ્રસંગ</small></span>` }));
  const items = [...visible(state.schemes), ...state.docs]
    .filter((s) => searchText(s).includes(q))
    .map((s) => ({ href: itemHref(s), html: `${itemTile(s, state.profile).replace('class="tile', 'class="tile sm')}<span><b>${esc(s.title)}</b><small>${isDoc(s) ? 'દસ્તાવેજ' : 'યોજના'}</small></span>` }));
  return [...items, ...events];
}
// Digital Hub ના આંકડા: શોધેલો શબ્દ એપમાં ક્યાંય મળ્યો? (ન મળે = "શું ન મળ્યું" યાદી)
const searchFound = (q) =>
  [...visible(state.schemes), ...state.docs].some((s) => searchText(s).includes(q)) || state.events.some((e) => [e.title, e.summary].join(' ').toLowerCase().includes(q));

function renderGs() {
  const q = $gs.value.trim().toLowerCase();
  if (!q) {
    $gr.hidden = true;
    return;
  }
  const all = gsearchHits(q);
  gsHits = all.slice(0, 8);
  gsOn = gsHits.length ? 0 : -1;
  $gr.innerHTML = gsHits.length
    ? gsHits.map((h, i) => `<a href="${h.href}" class="${i === gsOn ? 'on' : ''}">${h.html}</a>`).join('') +
      (all.length > gsHits.length ? `<a class="all" href="#/all?q=${encodeURIComponent($gs.value.trim())}">બધાં ${all.length} પરિણામ જુઓ</a>` : '')
    : `<p>કંઈ મળ્યું નહીં. બીજો શબ્દ લખી જુઓ, જેમ કે "પેન્શન" કે "aavak".</p>`;
  $gr.hidden = false;
}
function closeGs(clear) {
  $gr.hidden = true;
  if (clear) $gs.value = '';
  $topbar.classList.remove('searching');
}
$gs.addEventListener('input', () => {
  renderGs();
  stats.search($gs.value, searchFound);
});
$gs.addEventListener('focus', () => $gs.value && renderGs());
$gs.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeGs(true);
    $gs.blur();
  } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && gsHits.length) {
    e.preventDefault();
    gsOn = (gsOn + (e.key === 'ArrowDown' ? 1 : -1) + gsHits.length) % gsHits.length;
    $gr.querySelectorAll('a').forEach((a, i) => a.classList.toggle('on', i === gsOn));
  } else if (e.key === 'Enter' && gsHits[gsOn]) {
    e.preventDefault();
    location.hash = gsHits[gsOn].href;
    closeGs(true);
    $gs.blur();
  }
});
$gr.addEventListener('click', (e) => {
  if (e.target.closest('a')) closeGs(true);
});
document.getElementById('search-open').addEventListener('click', () => {
  $topbar.classList.add('searching');
  $gs.focus();
});
document.getElementById('search-close').addEventListener('click', () => closeGs(true));
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
    if (document.body.classList.contains('bare')) return;
    e.preventDefault();
    if (getComputedStyle(document.getElementById('top-search')).display === 'none') $topbar.classList.add('searching');
    $gs.focus();
    $gs.select();
  }
});

// બહાર ક્લિક = ખુલ્લાં મેનુ / લિસ્ટ બંધ
document.addEventListener('click', (e) => {
  if (!e.target.closest('.pm')) closePm();
  if (!e.target.closest('.top-search') && !e.target.closest('#search-open')) $gr.hidden = true;
  if (!e.target.closest('.dd')) document.querySelectorAll('.dd.open').forEach(closeDd);
});

// 🔔 આજે શું નવું: નહીં જોયેલી પોસ્ટનો નંબર
function renderBell() {
  const seen = store.getSeenUpdates();
  const n = seen ? state.updates.filter((u) => !seen.includes(u.id)).length : state.updates.length;
  const b = document.getElementById('bell-badge');
  b.textContent = n > 9 ? '9+' : String(n);
  b.hidden = !n;
  document.getElementById('bell').hidden = !state.updates.length;
  document.getElementById('bell').setAttribute('aria-label', n ? `આજે શું નવું: ${n}` : 'આજે શું નવું');
}

// 📞 ઇમરજન્સી નંબર (યુઝર 24/11/26): હોમ પર નહીં, ઉપરની પટ્ટીના બટનથી પૉપઅપ.
// યુઝર 03/12/26: દરેક નંબરમાં બે બટન — નામ દબાવો = વિગત જુઓ, લીલું ગોળ ફોન = ફોન લાગે.
// યુઝર 04/12/26: મોટો નંબર અને "ફોન કરો" લખાણ કાઢ્યાં; નામ + એક લીટી + › અને ફક્ત ફોનનો આઇકન.
function openHelplines() {
  const list = state.helplines;
  openModal(`
    <div class="dialog-head"><h2>ઇમરજન્સી નંબર</h2><button class="top-btn" type="button" data-close="1" aria-label="બંધ કરો">${icon('close')}</button></div>
    ${list.length
      ? `<div class="help-list one mt">${list.map((h) => `<div class="hl-item"><a class="hl-view" href="#/help/${esc(h.number)}">${lineTile('call', safeTone(h.tone || 'green'))}<span class="hl-t"><b>${esc(h.title)}</b>${h.about ? `<small>${esc(h.about)}</small>` : ''}</span>${icon('chev', 'ic-sm chev')}</a><a class="hl-call" href="tel:${esc(h.number)}" aria-label="${esc(h.title)}: ${esc(h.display || h.number)} પર ફોન કરો">${icon('call')}</a></div>`).join('')}</div>`
      : '<p>નંબર લોડ ન થયા. ઇન્ટરનેટ ચાલુ કરીને ફરી ખોલો.</p>'}
    ${list.length ? `<p class="mt"><a class="btn btn-block" href="#/help">${icon('info')}દરેક નંબરની વિગત જુઓ</a></p>` : ''}`);
}
const $sos = document.getElementById('sos-btn');
if ($sos) $sos.addEventListener('click', openHelplines);

// ⬆ ઉપર જાઓ (1.2 સ્ક્રીન નીચે ગયા પછી)
const $totop = document.getElementById('totop');
window.addEventListener('scroll', () => ($totop.hidden = window.scrollY < innerHeight * 1.2), { passive: true });
$totop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));

function closeDd(dd) {
  dd.classList.remove('open');
  const b = dd.querySelector('.dd-btn');
  if (b) b.setAttribute('aria-expanded', 'false');
}

function appConfirm(msg, okLabel, danger = false) {
  return new Promise((resolve) => {
    openModal(`
      <h2>ખાતરી કરો</h2>
      <p>${esc(msg)}</p>
      <div class="row">
        <button class="btn" data-confirm="0">ના</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm="1">${esc(okLabel)}</button>
      </div>`);
    confirmResolve = resolve;
  });
}
let confirmResolve = null;

// યુઝર 25/11/26 (3): એપ મોકલો ત્યારે પણ યોજનાના સંદેશ જેવું — શું છે, શેમાં કામ આવે, લિંક (વોટ્સએપ ફોટો સાથે બતાવે)
function shareAppText() {
  const n = (x) => (x ? `${x} ` : '');
  return waJoin([
    [`*📱 ${APP.name} — ${APP.about}*`],
    [
      `✅ ${n(visible(state.schemes).length)}યોજના: કોને મળે, કેટલો લાભ`,
      `📄 ${n(state.docs.length)}દસ્તાવેજ: કયા પુરાવા જોઈએ`,
      `📅 ${n(state.events.length)}જીવનના પ્રસંગ: શું કઢાવવું, કઈ સહાય`,
      '🔎 તમારા માટે કઈ યોજના — થોડા જવાબ આપો',
      '📞 જરૂરી ફોન નંબર અને ફ્રોડથી સાવધાન',
    ],
    ['🆓 મફત · લોગિન વગર · સરળ ગુજરાતી'],
    ['👇 ખોલો:', appUrl()],
  ]);
}
function shareAppLink() {
  return 'https://wa.me/?text=' + encodeURIComponent(shareAppText());
}

$modal.addEventListener('click', (e) => {
  const c = e.target.closest('[data-confirm]');
  if (c) {
    const r = confirmResolve;
    confirmResolve = null;
    closeModal();
    if (r) r(c.dataset.confirm === '1');
    return;
  }
  const kAsk = e.target.closest('[data-action="kendra-draft-ask"], [data-action="kendra-draft-keep"]');
  if (kAsk) {
    const box = kAsk.closest('.kclear');
    const ask = kAsk.dataset.action === 'kendra-draft-ask';
    box.querySelector('.kclear-btn').hidden = ask;
    box.querySelector('.kclear-ask').hidden = !ask;
    box.querySelector(ask ? '[data-action="kendra-draft-keep"]' : '.kclear-btn').focus();
    return;
  }
  if (e.target.closest('[data-kleave]')) kLeaveOk = true;
  if (e.target.closest('[data-action="kendra-draft-clear"]')) {
    store.setCenterDraft(null);
    kendraAdd.photo = '';
    closeModal();
    toast('ભરેલું ફોર્મ કાઢી નાખ્યું');
    if (kAddOpen) render();
    return;
  }
  const kp = e.target.closest('[data-kendra-pick]');
  if (kp) return setKendraWork(kp.dataset.kendraPick, '');
  const kt = e.target.closest('[data-kendra-text]');
  if (kt) return setKendraWork('', kt.dataset.kendraText);
  const close = e.target.closest('[data-close]');
  if (close && (close !== e.currentTarget.firstElementChild || e.target === close)) {
    if (confirmResolve) {
      confirmResolve(false);
      confirmResolve = null;
    }
    closeModal();
  }
});
// "શું કામ છે?" પૉપઅપ: લખો તેમ યાદી, Enter = લખેલું કામ
$modal.addEventListener('input', (e) => {
  if (e.target.id === 'kw-q') document.getElementById('kw-list').innerHTML = kendraWorkRows(e.target.value);
});
$modal.addEventListener('keydown', (e) => {
  if (e.target.id !== 'kw-q' || e.key !== 'Enter') return;
  e.preventDefault();
  const v = e.target.value.trim();
  const exact = Object.entries(CENTER_SERVICES).find(([, l]) => l === v);
  setKendraWork(exact ? exact[0] : '', exact ? '' : v);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($modal.innerHTML) {
    if (confirmResolve) {
      confirmResolve(false);
      confirmResolve = null;
    }
    closeModal();
  }
  if ($drawer.innerHTML) closeDrawer();
  if (pmOpen()) {
    closePm();
    $pmBtn.focus();
  }
  document.querySelectorAll('.dd.open').forEach(closeDd);
});

// ---------- રૂટિંગ ----------

function currentRoute() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/');
  return { name: parts[0] || 'home', arg: decodeURIComponent(parts[1] || ''), params: new URLSearchParams(query) };
}

const VIEW_NAMES = ['home', 'all', 'docs', 'events', 'event', 'scheme', 'saved', 'today', 'help', 'profile', 'contact', 'for', 'must', 'dhyan', 'find', 'sathi', 'kendra', ...Object.keys(INFO_PAGES)];
const views_known = (n) => VIEW_NAMES.includes(n);

function currentTab() {
  const { name, arg } = currentRoute();
  const item = name === 'scheme' ? findItem(arg) : null;
  return { event: 'events', scheme: item && isDoc(item) ? 'docs' : 'all', for: 'home', must: 'docs', dhyan: 'home' }[name] || (views_known(name) ? name : 'home');
}

// keep = true: એ જ પેજ ફરી દોરવું, જ્યાં હતા ત્યાં જ રહેવું (યુઝર 25/11/26: અક્ષર / દેખાવ દબાવતાં ઉપર જતું)
function render(keep = false) {
  const y = window.scrollY;
  const { name, arg, params } = currentRoute();
  let html;
  // લોડ થાય ત્યાં સુધી ફૂટર છુપું: નહીં તો ઉપર દેખાઈ પછી નીચે કૂદે (Google તપાસમાં "layout shift", 29/11/26)
  document.documentElement.classList.toggle('gj-wait', !state.loaded);
  if (!state.loaded) html = '<div class="empty">લોડ થાય છે…</div>';
  else if (state.error && !state.schemes.length)
    html = `<div class="empty">માહિતી લોડ ન થઈ. ઇન્ટરનેટ ચાલુ કરીને ફરી પ્રયત્ન કરો.<br><br><button class="btn btn-primary" data-action="retry">ફરી પ્રયત્ન કરો</button></div>`;
  else {
    const views = {
      home: viewHome,
      all: () => viewAll(params),
      docs: () => viewDocs(params),
      events: viewEvents,
      event: () => viewEvent(arg),
      scheme: () => viewItem(arg),
      saved: viewSaved,
      today: viewToday,
      help: () => (arg ? viewHelpOne(arg) : viewHelp()),
      profile: viewProfile,
      contact: () => viewContact(params),
      for: () => viewFor(arg),
      must: viewMust,
      dhyan: viewDhyan,
      find: () => viewFind(params),
      sathi: viewSathi,
      kendra: () => (arg === 'add' ? viewKendraAdd() : arg ? viewKendraOne(arg) : viewKendra(params)),
    };
    html = INFO_PAGES[name] ? viewInfo(name) : (views[name] || viewHome)();
  }
  stopDhyan();
  $view.innerHTML = html;
  // એડમિન: દરેક કાર્ડ પર "સુધારો" → Digital Hub (js/sudharo.js)
  if (state.loaded) applySudharo($view, name, arg);
  // પુરાવાની કાપલીના QR પરથી આવ્યા: ઉપર કાપલી આપનાર સેન્ટર (js/kapli.js)
  if (state.loaded) {
    const it = name === 'scheme' ? findItem(arg) : null;
    const box = kapliBox(it ? it.title : '', esc);
    if (box) $view.insertAdjacentHTML('afterbegin', box);
  }
  const kform = $view.querySelector('#kendra-form');
  if (kform) kendraDraftFill(kform);
  kAddOpen = Boolean(kform);
  // ચેટમાં નીચેનું ખાનું: જમણે નીચેનું "જાણકાર સાથી" બટન અને "ઉપર જાઓ" ન જોઈએ
  document.documentElement.classList.toggle('on-sathi', name === 'sathi' && state.loaded);
  if (name === 'home' || !views_known(name)) startDhyan(), startTyping();
  // ટૅબ / શોધનું નામ: પેજનું મથાળું + એપનું નામ (હોમ પર લાંબું, index.html જેવું) — યુઝર 25/11/26
  const h1 = $view.querySelector('h1');
  document.title = h1 && name !== 'home' ? `${h1.textContent.trim()} — ${APP.name} એપ` : `${APP.name} એપ — યોજના, સહાય અને દાખલાની માહિતી ગુજરાતીમાં`;
  setActiveNav(currentTab());
  if (name === 'today' && state.loaded) store.setSeenUpdates(state.updates.map((u) => u.id));
  renderBell();
  window.scrollTo(0, keep ? y : 0);
  sathiViewport();
  if (name === 'sathi' && state.loaded && !state.error) sathiAfterRender(params);
  // સુધારા મોડ (એડમિનની તપાસ) આંકડામાં ન ગણાય
  if (state.loaded && !sudharoOn()) trackPage(document.title);
}

// ---------- ઘટનાઓ ----------

const readCategories = (form) => [...form.querySelectorAll('input[name="categories"]:checked')].map((i) => i.value);

$view.addEventListener('submit', (e) => {
  const form = e.target;
  e.preventDefault();
  if (form.id === 'contact-form') return sendContact(form);
  if (form.id === 'kendra-form') return sendKendra(form);
  if (form.id === 'kendra-filter') return;
  if (form.id === 'sathi-form') {
    const inp = form.querySelector('#sathi-q');
    const q = inp.value;
    inp.value = '';
    // ફોનમાં કીબોર્ડ બંધ, એટલે જવાબ દેખાય
    if (coarse()) inp.blur();
    return sathiAsk(q);
  }
  if (form.id === 'find') {
    const fd = new FormData(form);
    const one = (k) => String(fd.get(k) || '').trim();
    const find = {};
    for (const [k] of FIND_Q) if (one(k)) find[k] = one(k);
    const cats = fd.getAll('categories').map(String).filter((c) => CATEGORY_BY_ID[c]);
    // કંઈ પસંદ ન કર્યું હોય તો બધી યોજના ન બતાવવી (યુઝર 29/11/26)
    const hint = form.querySelector('.find-need');
    if (!cats.length && !Object.keys(find).length && !one('occupation') && !one('jati') && !one('income')) {
      if (hint) {
        hint.hidden = false;
        hint.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      return;
    }
    if (hint) hint.hidden = true;
    // "તમે કોણ છો?", કામ, જાતિ, આવક = પ્રોફાઇલના જ જવાબ (બંને પેજ પર એક સરખું)
    state.profile = { ...(state.profile || {}), categories: cats, occupation: one('occupation'), jati: one('jati'), income: one('income'), find };
    store.setProfile(state.profile);
    findShown = true;
    render();
    const r = document.getElementById('find-res');
    if (r) r.scrollIntoView({ block: 'start' });
    return;
  }
  const categories = readCategories(form);
  if (form.id === 'profile') {
    const fd = new FormData(form);
    state.profile = {
      ...(state.profile || {}),
      categories,
      age: fd.get('age') || '',
      jati: fd.get('jati') || '',
      district: fd.get('district') || '',
      taluka: (fd.get('taluka') || '').trim(),
      occupation: fd.get('occupation') || '',
      income: fd.get('income') || '',
    };
    store.setProfile(state.profile);
    toast('પ્રોફાઇલ સેવ થઈ ✓');
    location.hash = '#/';
  }
});

$view.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches && t.matches('[data-gu]')) {
    const r = guOnly(t.value);
    if (r.text !== t.value) {
      const at = Math.max(0, (t.selectionStart || r.text.length) - (t.value.length - r.text.length));
      t.value = r.text;
      try { t.setSelectionRange(at, at); } catch { /* */ }
    }
    const w = t.parentElement.querySelector('.gu-warn');
    if (w && r.removed) w.hidden = false;
  } else if (t.matches && t.matches('[data-digits]')) {
    let clean = guDigits(t.value).replace(/\D/g, '');
    if (clean.length > 10) clean = clean.replace(/^(?:91|0)/, '').slice(0, 10);
    if (clean !== t.value) t.value = clean;
  }
  if (t.form && t.form.id === 'kendra-form' && t.name !== 'photo') kendraDraftSave(t.form);
});
$view.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-ksv-input]')) {
    e.preventDefault();
    ksvAdd(e.target.form);
  }
});
$view.addEventListener('change', async (e) => {
  if (e.target.form && e.target.form.id === 'kendra-form' && e.target.name !== 'photo') {
    if (e.target.name === 'extra' && !e.target.checked) e.target.closest('.fchip').remove();
    if (e.target.name === 'heard') kheardSync(e.target.form);
    kendraDraftSave(e.target.form);
  }
  const kf = e.target.dataset && e.target.dataset.kendra;
  if (kf === 'district' || kf === 'taluka') {
    kendraFilter[kf] = e.target.value;
    if (kf === 'district') kendraFilter.taluka = '';
    render(true);
    return;
  }
  if (e.target.matches('[data-action="kendra-photo"]')) {
    const form = e.target.closest('form');
    const label = form.querySelector('.kp-pick span');
    label.textContent = 'ફોટો તૈયાર થાય છે…';
    kendraAdd.photo = await shrinkPhoto(e.target.files && e.target.files[0]);
    const prev = form.querySelector('.kp-prev');
    if (kendraAdd.photo) {
      prev.src = kendraAdd.photo;
      prev.hidden = false;
    } else prev.hidden = true;
    label.textContent = kendraAdd.photo ? 'ફોટો બદલો' : 'ફોટો ન ખૂલ્યો, બીજો પસંદ કરો';
    kendraDraftSave(form);
    return;
  }
  const need = e.target.closest && e.target.closest('#find') && document.querySelector('#find .find-need');
  if (need) need.hidden = true;
  if (e.target.matches('[data-action="wa-app"]')) {
    saveWaApp(e.target.value);
    toast('સેવ થયું ✓');
    return;
  }
});

$view.addEventListener('input', (e) => {
  if (e.target.id === 'home-search') {
    homeQuery = e.target.value;
    stats.search(homeQuery, searchFound);
    document.getElementById('home-results').innerHTML = homeResults();
    return;
  }
  if (e.target.dataset && e.target.dataset.kendra === 'q') {
    kendraFilter.q = e.target.value;
    document.getElementById('kendra-results').innerHTML = kendraResults();
    return;
  }
  const scope = e.target.dataset && e.target.dataset.scope;
  if (scope && filters[scope]) {
    filters[scope].q = e.target.value;
    stats.search(e.target.value, searchFound);
    refreshList(scope);
  }
});

// ---------- ભૂલ / સૂચન (js/feedback.js): "સંપર્ક અને સૂચન" પેજનું ફોર્મ ----------
// યુઝર 24/11/26: પૉપઅપ નહીં, એક જ પેજ — નામ, મોબાઇલ નંબર (જવાબ માટે, વૈકલ્પિક), ભૂલ / સૂચન અને લખાણ.
// કાર્ડ પરનું "ભૂલ / સૂચન જણાવો" આ પેજ ખોલે છે (?about=<કાર્ડ> થી વિષય ભરાઈ જાય).
const MOBILE_RE = /^[6-9]\d{9}$/;

async function sendContact(form) {
  const msg = form.querySelector('.report-msg');
  const say = (html) => {
    msg.hidden = false;
    msg.innerHTML = html;
  };
  const message = form.message.value.trim();
  const name = form.name.value.trim();
  const phone = form.phone.value.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  const kind = form.kind.value === 'suggestion' ? 'suggestion' : 'problem';
  if (phone && !MOBILE_RE.test(phone)) return say('મોબાઇલ નંબર 10 આંકડાનો લખો (અથવા ખાલી રાખો).');
  if (message.length < 5) return say('થોડું વિગતે લખો.');
  const title = form.dataset.title || '';
  const page = form.dataset.page || '#/contact';
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  const r = await sendFeedback({ kind, message, title, page, name, phone });
  btn.disabled = false;
  if (r === 'ok') {
    sathi.contact = '';
    form.reset();
    say(`✓ આભાર, મોકલ્યું.${phone ? ' જરૂર હશે તો વોટ્સએપ પર જવાબ આપીશું.' : ''}`);
    toast('આભાર, એડમિનને મોકલ્યું.');
    return;
  }
  const wa = contactLink(`${APP.name}: ${title ? `"${title}" ` : ''}${kind === 'problem' ? 'ભૂલ' : 'સૂચન'}\n${message}${name ? `\n\nનામ: ${name}` : ''}\n\nપેજ: ${form.dataset.link || appUrl() + page}`);
  say(`${r === 'limit' ? 'આજે ઘણા સંદેશ ગયા છે.' : 'હાલ મોકલી શકાયું નહીં.'}${wa ? ` <a href="${wa}" target="_blank" rel="noopener">વોટ્સએપ પર મોકલો</a>` : ' થોડી વાર પછી ફરી પ્રયત્ન કરો.'}`);
}

let inAppNavigations = 0;

// યોજના શોધો: પસંદ કરેલા પર ફરી ટેપ = ખાલી (બધા જવાબ વૈકલ્પિક)
$view.addEventListener('pointerdown', (e) => {
  const l = e.target.closest('.fchip');
  if (l) l.dataset.was = String(l.querySelector('input').checked);
});
$view.addEventListener('click', (e) => {
  const ks = e.target.closest('[data-action="ksv-open"], [data-action="ksv-add"]');
  if (ks) {
    const form = ks.closest('form');
    if (ks.dataset.action === 'ksv-add') return ksvAdd(form);
    const box = form.querySelector('.ksv-new');
    box.hidden = false;
    box.querySelector('input').focus();
    return;
  }
  const inp = e.target.closest('.fchip input[type=radio]');
  if (!inp) return;
  const l = inp.closest('.fchip');
  if (l.dataset.was === 'true') inp.checked = false;
  l.dataset.was = String(inp.checked);
  if (inp.form && inp.form.id === 'kendra-form') {
    kheardSync(inp.form);
    kendraDraftSave(inp.form);
  }
});

$view.addEventListener('click', async (e) => {
  const dot = e.target.closest('[data-dhyan]');
  if (dot) {
    const to = Number(dot.dataset.dhyan);
    showDhyan(to, to < dhyanAt ? -1 : 1);
    startDhyan();
    return;
  }
  // આંગળી ખસેડ્યા પછીનું ક્લિક (swipe) લિંક ન ખોલે
  if (dhyanSwiped && e.target.closest('.dh-slide')) {
    e.preventDefault();
    dhyanSwiped = false;
    return;
  }
  // ફોટો મોટો જુઓ: "મોટો જુઓ" બટન, વિગતનો મોટો ફોટો કે સમાચારનો ફોટો
  const zb = e.target.closest('[data-zoom-src]');
  const zi = e.target.closest('.thumb.hero img, .news-pic');
  if (zb || zi) {
    openViewer(zb ? zb.dataset.zoomSrc : zi.currentSrc || zi.src);
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, id } = el.dataset;

  if (action === 'kapli-off') {
    kapliOff();
    const b = el.closest('.kapli-box');
    if (b) b.remove();
    return;
  }
  if (action === 'sudharo-off') {
    sudharoOff();
    render(true);
    return;
  }
  if (action === 'kendra-work') return openKendraWork();
  if (action === 'kendra-work-clear') return setKendraWork('', '');
  if (action === 'kendra-all-taluka') {
    kendraFilter.taluka = '';
    render(true);
    return;
  }
  if (action === 'kendra-wa') {
    const after = $view.querySelector('.kdone-after');
    if (after) after.hidden = false;
    return;
  }
  if (action === 'kendra-report') {
    const box = el.closest('#kendra-report');
    const msg = box.querySelector('.report-msg');
    box.querySelectorAll('button').forEach((b) => (b.disabled = true));
    const r = await sendCenterReport(id, el.dataset.reason);
    msg.hidden = false;
    msg.textContent = r === 'ok' ? '✓ આભાર, જણાવ્યું. અમે ચકાસીશું.' : 'હાલ મોકલી શકાયું નહીં. ઇન્ટરનેટ તપાસી ફરી દબાવો.';
    if (r !== 'ok') box.querySelectorAll('button').forEach((b) => (b.disabled = false));
    return;
  }

  if (action === 'back') {
    e.preventDefault();
    if (inAppNavigations > 0) history.back();
    else location.hash = el.getAttribute('href') || '#/';
  }

  // જાણકાર સાથી: નમૂનાનો સવાલ, "પુરાવા / લાભ…" ચિપ, "કઈ યોજના?" માંથી પસંદ, નવી ચેટ
  if (action === 'sathi-ask') return sathiAsk(el.dataset.q);
  // લિંક એમ જ ખૂલે; સવાલ ફક્ત મેમરીમાં
  if (action === 'sathi-open') sathi.pending = el.dataset.q || '';
  if (action === 'sathi-contact') sathi.contact = el.dataset.q || '';
  if (action === 'sathi-part' || action === 'sathi-pick') {
    const s = findItem(id);
    if (!s) return;
    sathi.lastId = s.id;
    const parts = action === 'sathi-part' ? [el.dataset.part] : (el.dataset.parts || '').split(',').filter(Boolean);
    const me = action === 'sathi-part' ? `${shortTitle(s.title)}: ${SATHI_PART_LABEL[el.dataset.part] || ''}` : s.title;
    return sathiPush(me, sathiItem(s, parts));
  }
  if (action === 'sathi-clear') {
    sathi.log = [];
    sathi.lastId = '';
    render();
    toast('ચેટ સાફ થઈ');
    return;
  }

  if (action === 'share-sheet') {
    // ફોનનું "શેર" લિસ્ટ: બધાં વોટ્સએપ (Business, Dual), Telegram, SMS… જેમાં મોકલવું હોય તે
    const s = findItem(id);
    if (s) navigator.share({ title: s.title, text: shareText(s) }).catch(() => {});
    return;
  }
  if (action === 'copy') {
    const t = el.dataset.text || '';
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject())
      .then(() => toast('કૉપી થયું ✓'))
      .catch(() => toast(t));
    return;
  }
  if (action === 'share-event') {
    const ev = state.events.find((x) => x.id === id);
    if (ev) navigator.share({ title: ev.title, text: eventShareText(ev) }).catch(() => {});
    return;
  }
  if (action === 'find-clear') {
    // ફક્ત ફોર્મ ખાલી; "યોજના બતાવો" દબાવો ત્યારે જ પ્રોફાઇલમાં સેવ
    el.closest('form').querySelectorAll('input').forEach((i) => (i.checked = false));
    findShown = false;
    const f = el.closest('form');
    while (f.nextElementSibling) f.nextElementSibling.remove();
    return;
  }
  if (action === 'mine-cat') {
    const c = el.dataset.cat;
    const cats = (state.profile && state.profile.categories) || [];
    const on = !cats.includes(c);
    state.profile = { ...(state.profile || {}), categories: on ? [...cats, c] : cats.filter((x) => x !== c) };
    store.setProfile(state.profile);
    toast(on ? 'પ્રોફાઇલમાં ઉમેર્યું ✓' : 'પ્રોફાઇલમાંથી કાઢ્યું');
    render(true);
  }
  if (action === 'must') {
    const i = Number(el.dataset.i);
    const ready = store.toggleDoc(id, i);
    const done = ready.includes(i);
    el.setAttribute('aria-pressed', String(done));
    el.closest('li').classList.toggle('done', done);
    const prog = document.getElementById('must-progress');
    if (prog && id === 'must:all') prog.textContent = mustProgress(state.essentials.all.filter((x) => findItem(x.id)), id);
  }
  if (action === 'text-size') {
    store.setZoom(Number(el.dataset.size));
    applyLook();
    render(true);
  }
  if (action === 'find-save-all') {
    const ids = findSchemes(state.schemes, findAnswers()).map((r) => r.s.id);
    const saved = store.getSaved();
    const add = ids.filter((x) => !saved.includes(x));
    store.setSaved([...saved, ...add]);
    el.innerHTML = `${icon('star', 'ic filled')}<span>બધી સેવ થયેલ</span>`;
    toast(add.length ? `${add.length} યોજના સેવ થઈ ✓ "સેવ કરેલ" માં મળશે.` : 'બધી પહેલેથી સેવ છે ✓');
    return;
  }
  if (action === 'save') {
    const s = findItem(id);
    const now = store.toggleSaved(id);
    el.setAttribute('aria-pressed', String(now));
    el.innerHTML = `${icon('star', now ? 'ic filled' : 'ic')}<span>${now ? 'સેવ થયેલ' : 'સેવ કરો'}</span>`;
    toast(now ? (s.lastDate ? 'સેવ થયું. છેલ્લી તારીખ પહેલાં યાદ કરાવીશું.' : 'સેવ થયું ✓') : 'સેવમાંથી કાઢ્યું');
    writeReminders();
    if (now && s.lastDate && notifyPermission() === 'default') {
      askPermission().then(() => writeReminders());
    }
  }

  if (action === 'doc') {
    const i = Number(el.dataset.i);
    const ready = store.toggleDoc(id, i);
    const done = ready.includes(i);
    el.classList.toggle('done', done);
    el.setAttribute('aria-pressed', String(done));
    const prog = document.getElementById('doc-progress');
    if (prog) prog.textContent = docProgress(findItem(id), ready);
  }

  if (action === 'event-tick') {
    const i = Number(el.dataset.i);
    const ready = store.toggleDoc(id, i);
    const done = ready.includes(i);
    const row = el.closest('.ev-item');
    row.querySelector('.ev-tick').setAttribute('aria-pressed', String(done));
    row.classList.toggle('done', done);
    const ev = state.events.find((x) => 'event:' + x.id === id);
    const prog = document.getElementById('event-progress');
    if (ev && prog) prog.textContent = eventProgress(ev, ready);
  }

  if (action === 'news-type') {
    newsType = el.dataset.type || '';
    render(true);
    return;
  }

  if (action === 'filter') {
    const scope = el.dataset.scope;
    filters[scope][el.dataset.key || 'cat'] = el.dataset.cat;
    const dd = el.closest('.dd');
    if (dd) {
      dd.querySelectorAll('[role=option]').forEach((o) => {
        const on = o === el;
        o.setAttribute('aria-selected', String(on));
        o.querySelector('.tick').textContent = on ? '✓' : '';
      });
      dd.querySelector('.dd-btn b').textContent = el.dataset.cat ? el.childNodes[1].textContent : 'બધા';
      // ફોનમાં "બધા" ને બદલે ખાનાનું નામ (બે ખાનાં હોય ત્યારે ગૂંચવણ નહીં)
      dd.classList.toggle('is-all', !el.dataset.cat);
      closeDd(dd);
      dd.querySelector('.dd-btn').focus();
    }
    refreshList(scope);
  }

  if (action === 'dd-toggle') {
    const dd = el.closest('.dd');
    const open = !dd.classList.contains('open');
    document.querySelectorAll('.dd.open').forEach(closeDd);
    if (open) {
      dd.classList.add('open');
      el.setAttribute('aria-expanded', 'true');
      const sel = dd.querySelector('[aria-selected=true]');
      if (sel) sel.focus();
    }
  }

  if (action === 'look') {
    setLookLevel(Number(el.dataset.level));
    render(true);
  }

  if (action === 'clear-filter') {
    const scope = el.dataset.scope;
    filters[scope] = { q: '', cat: '', grp: '' };
    render();
  }

  if (action === 'notify-on') {
    const r = await askPermission();
    await writeReminders();
    toast(r === 'granted' ? 'યાદ ચાલુ થઈ ✓' : r === 'denied' ? 'નોટિફિકેશનની ના પાડી. ફોનના સેટિંગમાંથી ચાલુ કરી શકાય.' : 'યાદ હજી બંધ છે.');
    render();
    return;
  }

  if (action === 'reset') {
    const ok = await appConfirm('તમારી પ્રોફાઇલ, સેવ કરેલું અને ✓ ચેકલિસ્ટ આ ફોનમાંથી કાઢી નાખીએ?', 'હા, કાઢી નાખો', true);
    if (!ok) return;
    store.clearAll();
    writeReminders({});
    state.profile = null;
    state.seen = new Set(allItems().map((x) => x.id));
    store.setSeen([...state.seen]);
    location.hash = '#/';
    render();
  }

  if (action === 'retry') {
    state.loaded = false;
    render();
    await loadData();
    render();
  }
});

// ગણતરી (Analytics ચાલુ હોય તો): વોટ્સએપ પર મોકલ્યું, ફોન કર્યો — ફક્ત પેજ / નંબર
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a) return;
  const h = a.getAttribute('href');
  const page = location.hash.split('?')[0] || '#/';
  const center = (phone) => (state.centers.find((c) => c.phone === phone) || {}).id || '';
  if (/^https:\/\/wa\.me\/\?text=/.test(h)) {
    trackEvent('share', { method: 'whatsapp', page });
    stats.count('share', page.replace(/^#\/?/, '') || 'home');
  } else if (h.startsWith('tel:+91')) {
    // સેન્ટરનો નંબર (tel:+91…) Analytics માં નહીં, ફક્ત ગણતરી; Digital Hub ને ફક્ત સેન્ટરનું id
    trackEvent('center_call');
    stats.count('ccall', center(h.slice(7)));
  } else if (h.startsWith('tel:')) {
    trackEvent('call', { number: h.slice(4) });
    stats.count('call', h.slice(4).replace(/\D/g, '').slice(0, 15));
  } else if (/^https:\/\/wa\.me\/91\d{10}/.test(h)) stats.count('cwa', center(h.slice(16, 26)));
}, true);

// થંબનેલનો ફોટો ન ખૂલે (ખોટી લિંક, નેટ નથી) તો ફોટો કાઢો: નીચેનું આપોઆપ થંબનેલ દેખાય.
document.addEventListener(
  'error',
  (e) => {
    const t = e.target;
    if (t instanceof HTMLImageElement && t.parentElement && t.parentElement.classList.contains('thumb')) {
      const z = t.parentElement.querySelector('.th-zoom');
      if (z) z.remove();
      t.remove();
    }
  },
  true
);

// ---------- પાછા બટન + લાંબા સમય પછી ફરી ખોલો (યુઝર 29/11/26) ----------
// દરેક પેજને ક્રમ (history.state.gi): 0 = એપ ખૂલી ત્યારનું પેજ. ઇન્સ્ટોલ કરેલી એપ 30 મિનિટ કે વધુ બંધ (પાછળ)
// રહી હોય તો ફરી ખોલતાં હોમ, અને જૂનાં પેજ પાછા બટનમાં નહીં (હોમ પર પાછા = એપ બંધ), બીજી એપ જેવું.
const IDLE_HOME_MS = 30 * 60 * 1000;
const histIdx = () => (history.state && Number.isInteger(history.state.gi) ? history.state.gi : null);
if (histIdx() === null) history.replaceState({ ...(history.state || {}), gi: 0 }, '');
let lastIdx = histIdx() || 0;
let hiddenAt = 0;
let idleReset = false;
let replacing = false;
const homeInPlace = () => {
  replacing = true;
  location.replace('#/');
};
const installedApp = () => matchMedia('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://');
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  const away = hiddenAt ? Date.now() - hiddenAt : 0;
  hiddenAt = 0;
  if (away < IDLE_HOME_MS || !installedApp()) return;
  const i = histIdx() || 0;
  if (i > 0) {
    idleReset = true;
    history.go(-i);
  } else if (currentRoute().name !== 'home') homeInPlace();
});

window.addEventListener('hashchange', () => {
  // નવું પેજ = આગળનો ક્રમ; પાછા / આગળ = પોતાનો જૂનો ક્રમ
  if (histIdx() === null) history.replaceState({ ...(history.state || {}), gi: replacing ? lastIdx : lastIdx + 1 }, '');
  replacing = false;
  lastIdx = histIdx();
  if (idleReset && lastIdx === 0) {
    idleReset = false;
    if (currentRoute().name !== 'home') {
      homeInPlace();
      return;
    }
  }
  inAppNavigations++;
  // "અમને જણાવો" નો સવાલ ફક્ત એ જ વખતના સંપર્ક પેજ માટે
  if (currentRoute().name !== 'contact') sathi.contact = '';
  closeViewer();
  closeModal();
  closeDrawer();
  closePm();
  closeGs(false);
  const wasForm = kAddOpen;
  render();
  if (wasForm && !kAddOpen && !kLeaveOk && kendraDirty()) kendraLeaveAsk();
  kLeaveOk = false;
});

window.addEventListener('appinstalled', () => toast('એપ ઇન્સ્ટોલ થઈ ગઈ ✓'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  applyLook();
  if (pmOpen()) renderPm();
});

// ---------- શરૂઆત ----------

initSudharo();
initKapli();
initTilt();
applyLook();
renderChrome();
installWaPicker();
setupInstall();
document.querySelectorAll('path[data-i]').forEach((p) => p.setAttribute('d', linePath(p.dataset.i)));
render();
loadData().then(() => {
  render();
  notifyDue();
  checkHub();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkHub();
});

if ('serviceWorker' in navigator) {
  // નવું વર્ઝન આવે એટલે એક વાર આપોઆપ ફરી ખોલવું (પહેલી વાર ઇન્સ્ટોલ વખતે નહીં)
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    kAddOpen = false;
    location.reload();
  });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
