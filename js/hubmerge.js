// Digital Hub ની ફીડ (/api/jankar) → જાણકારનો ડેટા. બે જગ્યાએ એક જ તર્ક (05/12/26, યુઝર: "Digital Hub માં ફેરફાર તરત જાણકારમાં"):
// - એપ પોતે (js/live.js): ખૂલે ત્યારે Digital Hub માં નવું હોય તો data/ ઉપર લગાવી તરત બતાવે.
// - scripts/sync-hub.mjs (GitHub Actions): data/ ફાઇલ અને અલગ પેજ (Google માટે) બદલે.
//
// નિયમો:
// - Digital Hub નું કાર્ડ = મુખ્ય. એ જ id નું જાણકારનું કાર્ડ બદલાઈ જાય (`from: "hub"`).
// - Digital Hub માં વર્ગ (categories) કે છેલ્લી તારીખ ન ભરી હોય તો જાણકારનું જૂનું જ રહે.
// - Digital Hub માંથી આવેલું કાર્ડ ત્યાં બંધ / કાઢી નાખ્યું હોય તો અહીંથી પણ જાય. જાણકારનાં પોતાનાં કાર્ડ રહે.
// - સલામતી: Digital Hub થોડાં જ કાર્ડ આપે (ભૂલ, બંધ સાઇટ) તો કંઈ બદલાતું નથી.
import { CATEGORIES, SCHEME_GROUP_LOOK } from './options.js';
import { NEWS_TYPE_IDS } from './news.js';
import { CENTER_TYPES, CENTER_SERVICES } from './centers.js';

export const FEED_URL = 'https://www.krupadigitalhub.in/api/jankar';
const MIN_CARDS = 20;

const CATS = new Set(CATEGORIES.map((c) => c.id));
// Digital Hub નો વિભાગ → જાણકારનો વર્ગ (એડમિને વર્ગ ન પસંદ કર્યો હોય અને જાણકારમાં જૂનું કાર્ડ ન હોય ત્યારે)
const GROUP_CATS = {
  pension: ['vrudh', 'vidhva', 'divyang'],
  women: ['mata', 'vali'],
  health: ['samanya'],
  farmer: ['khedut'],
  home: ['samanya'],
  work: ['yuvan', 'vepari'],
  student: ['vidyarthi'],
  other: ['samanya'],
};

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const strs = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : []);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
// ફોટો: ફક્ત https સરનામું (Digital Hub ના guide-shots ના જાહેર ફોટા). ખોટું હોય તો ''.
const link = (v) => (str(v).startsWith('https://') ? str(v) : '');
const img = (v) => (/^https:\/\/[^\s"'<>]+$/.test(str(v)) ? str(v) : '');

/** Digital Hub નું એક કાર્ડ → જાણકારનું કાર્ડ (ખોટું હોય તો null). */
function card(raw, kind, local, groupIds, schemeGroupIds = new Set()) {
  if (!raw || typeof raw.id !== 'string' || !/^[a-z0-9-]{2,80}$/.test(raw.id)) return null;
  const cats = strs(raw.categories).filter((c) => CATS.has(c));
  const localCats = strs((local || {}).categories).filter((c) => CATS.has(c));
  const categories = cats.length ? cats : localCats.length ? localCats : kind === 'scheme' ? GROUP_CATS[raw.hubGroup] || ['samanya'] : [];
  const sources = (Array.isArray(raw.sources) ? raw.sources : [])
    .filter((x) => x && str(x.url).startsWith('https://'))
    .map((x) => ({ label: str(x.label) || str(x.url), url: str(x.url) }));
  // યુઝર 24/11/26: પગલાં, અરજીની લિંક, અરજી પછી, કેટલા દિવસ, ભૂલો — હવે રાખતા નથી (ફીડમાં આવે તો પણ નહીં).
  const officialLink = str(raw.officialLink).startsWith('https://') ? str(raw.officialLink) : (sources[0] || {}).url || (local || {}).officialLink || '';
  const out = {
    id: raw.id,
    kind,
    title: str(raw.title),
    summary: str(raw.summary),
    categories,
    // વિભાગ: દસ્તાવેજ = group, યોજના = Digital Hub નો વિભાગ (hubGroup, યુઝર 02/12/26 "વિભાગ પ્રમાણે")
    group: kind === 'doc' ? str(raw.group) : schemeGroupIds.has(str(raw.hubGroup)) ? str(raw.hubGroup) : schemeGroupIds.has((local || {}).group) ? local.group : 'other',
    benefit: str(raw.benefit),
    eligibility: strs(raw.eligibility),
    fee: str(raw.fee),
    validity: str(raw.validity),
    documents: strs(raw.documents),
    // "વધુ માહિતી" (Digital Hub માં પહેલાં ફક્ત લોગિન પછી; યુઝર 02/12/26: હવે બધાને)
    ...(strs(raw.notes).length ? { notes: strs(raw.notes).map((x) => x.trim()) } : {}),
    lastDate: isDate(raw.lastDate) ? raw.lastDate : isDate((local || {}).lastDate) ? local.lastDate : null,
    officialLink,
    source: str(raw.source) || (sources[0] || {}).label || (local || {}).source || '',
    sources,
    words: str(raw.words),
    ...(str(raw.video).startsWith('https://') ? { video: str(raw.video) } : {}),
    // Digital Hub માં મૂકેલો યોજનાનો ફોટો
    ...(img(raw.image) ? { image: img(raw.image) } : {}),
    from: 'hub',
    updatedOn: isDate(raw.updatedOn) ? raw.updatedOn : (local || {}).updatedOn || new Date().toISOString().slice(0, 10),
    verified: raw.verified === true,
  };
  if ((local || {}).rules) out.rules = local.rules;
  const ok =
    out.title && out.summary && out.benefit && out.officialLink && out.source &&
    // "પુરાવા" જોઈએ જ (યોજના + જરૂરી પુરાવા, યુઝર 24/11/26).
    out.eligibility.length && out.documents.length &&
    (kind === 'doc' ? groupIds.has(out.group) : out.categories.length);
  return ok ? out : null;
}

/** ફીડ + જાણકારનો હાલનો ડેટા → નવો ડેટા અને નોંધ. ફક્ત તર્ક (ફાઇલ નહીં), એટલે ચકાસી શકાય. */
export function merge(feed, { schemes: S, documents: D, events: E }) {
  const notes = [];
  const groupIds = new Set(D.groups.map((g) => g.id));
  // યોજનાના વિભાગ: ફીડના `groups` (kind scheme) માંથી, આઇકન / રંગ js/options.js; ફીડમાં ન હોય તો હાલના
  const feedGroups = (Array.isArray((feed || {}).groups) ? feed.groups : [])
    .filter((g) => g && g.kind === 'scheme' && /^[a-z0-9-]{2,40}$/.test(str(g.id)) && str(g.label))
    .map((g) => ({ id: g.id, label: str(g.label), ...(SCHEME_GROUP_LOOK[g.id] || SCHEME_GROUP_LOOK.other) }));
  const schemeGroups = feedGroups.length ? feedGroups : S.groups || [];
  const schemeGroupIds = new Set(schemeGroups.map((g) => g.id));
  const renamed = { ...(S.renamed || {}) };
  const localById = new Map([...S.schemes, ...D.documents].map((c) => [c.id, c]));
  const feedS = Array.isArray((feed || {}).schemes) ? feed.schemes : [];
  const feedD = Array.isArray((feed || {}).documents) ? feed.documents : [];
  const feedE = Array.isArray((feed || {}).events) ? feed.events : [];
  const hubBefore = [...S.schemes, ...D.documents].filter((c) => c.from === 'hub').length;
  const total = feedS.length + feedD.length;
  if (total < MIN_CARDS || total < hubBefore / 2) {
    return { skip: `Digital Hub માંથી ફક્ત ${total} કાર્ડ આવ્યાં (પહેલાં ${hubBefore}). કંઈ બદલ્યું નથી.` };
  }

  const take = (list, kind) => {
    const got = new Map();
    for (const raw of list) {
      const local = localById.get((raw || {}).id) || localById.get(renamed[(raw || {}).id]);
      const c = card(raw, kind, local, groupIds, schemeGroupIds);
      if (c && !got.has(c.id)) got.set(c.id, c);
      else if ((raw || {}).id) notes.push(`અધૂરું કાર્ડ છોડ્યું: ${raw.id}`);
    }
    return got;
  };
  const hubS = take(feedS, 'scheme');
  const hubD = take(feedD, 'doc');
  const hubIds = new Set([...hubS.keys(), ...hubD.keys()]);

  // જાણકારનું કાર્ડ રહે: Digital Hub માં એ id ન હોય અને એ પહેલાં Digital Hub માંથી આવ્યું ન હોય.
  const keep = (c) => !hubIds.has(c.id) && c.from !== 'hub';
  const gone = [...S.schemes, ...D.documents].filter((c) => !keep(c) && !hubIds.has(c.id));
  gone.forEach((c) => notes.push(`Digital Hub માં બંધ, અહીંથી કાઢ્યું: ${c.id}`));
  const schemes = [...S.schemes.filter(keep), ...hubS.values()];
  const documents = [...D.documents.filter(keep), ...hubD.values()];
  const all = new Map([...schemes, ...documents].map((c) => [c.id, c]));
  for (const [from, to] of Object.entries(renamed)) if (!all.has(to)) delete renamed[from];

  // પ્રસંગ: કામની લિંક એવા કાર્ડ પર જે હવે નથી → નામ સાથેની સાદી લીટી
  const oldById = new Map([...S.schemes, ...D.documents].map((c) => [c.id, c]));
  const fixItems = (items) =>
    items
      .map((it) => {
        const id = it.itemId && (all.has(it.itemId) ? it.itemId : all.has(renamed[it.itemId]) ? renamed[it.itemId] : '');
        if (id) return { ...it, itemId: id };
        const title = str(it.title) || (oldById.get(it.itemId) || {}).title || '';
        return title ? { title, itemId: '', type: it.type === 'scheme' ? 'scheme' : 'doc', note: str(it.note) } : null;
      })
      .filter(Boolean);
  const localEv = new Map(E.events.map((e) => [e.id, e]));
  const hubEv = new Map();
  for (const raw of feedE) {
    if (!raw || typeof raw.id !== 'string' || !str(raw.title) || hubEv.has(raw.id)) continue;
    const local = localEv.get(raw.id);
    const cats = strs(raw.categories).filter((c) => CATS.has(c));
    const items = fixItems(
      (Array.isArray(raw.items) ? raw.items : []).map((i) => ({ title: str((i || {}).title), itemId: str((i || {}).itemId), type: (i || {}).type, note: str((i || {}).note) }))
    );
    if (!items.length) continue;
    hubEv.set(raw.id, {
      id: raw.id,
      title: str(raw.title),
      icon: str(raw.icon) || (local || {}).icon || '',
      summary: str(raw.summary),
      categories: cats.length ? cats : strs((local || {}).categories),
      items,
      ...(img(raw.image) ? { image: img(raw.image) } : {}),
      from: 'hub',
      verified: raw.verified === true,
    });
  }
  const events = [
    ...E.events.filter((e) => !hubEv.has(e.id) && e.from !== 'hub').map((e) => ({ ...e, items: fixItems(e.items) })),
    ...hubEv.values(),
  ];

  return {
    schemes: { ...S, groups: schemeGroups, schemes, renamed },
    documents: { ...D, documents },
    events: { ...E, events },
    notes,
    counts: { schemes: hubS.size, documents: hubD.size, events: hubEv.size },
  };
}

// ---------- "આજે શું નવું" અને જરૂરી ફોન નંબર ----------
// form = ફોર્મ ચાલુ, result = પરિણામ / હપ્તો (યુઝર 27/11/26, js/news.js)
const UPDATE_TYPES = new Set(NEWS_TYPE_IDS);
const MAX_UPDATES = 40;
export const TONES = new Set(['green', 'lime', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'pink', 'rose', 'orange', 'amber', 'brown', 'slate', 'red']);

/**
 * Digital Hub ની પોસ્ટ (feed.updates) → data/updates.json. ફીડમાં `updates` ન હોય તો null = કંઈ ન બદલવું.
 * Digital Hub ની (`from: "hub"`) બધી બદલાય; જાણકારની પોતાની (ફ્રોડની ચેતવણી) રહે. નવી ઉપર, વધુમાં વધુ 40.
 */
export function mergeUpdates(feed, U) {
  if (!Array.isArray((feed || {}).updates)) return null;
  const got = new Map();
  for (const r of feed.updates) {
    if (!r || typeof r.id !== 'string' || !/^[a-z0-9-]{2,80}$/.test(r.id) || got.has(r.id)) continue;
    const u = {
      id: r.id,
      date: isDate(r.date) ? r.date : '',
      type: UPDATE_TYPES.has(r.type) ? r.type : 'jankari',
      title: str(r.title),
      summary: str(r.summary),
      categories: strs(r.categories).filter((c) => CATS.has(c)),
      link: link(r.link),
      source: str(r.source),
      ...(img(r.image) ? { image: img(r.image) } : {}),
      // યોજનાની લિંક અને ફોર્મની છેલ્લી તારીખ (Digital Hub મોકલે ત્યારે)
      ...(/^[a-z0-9-]{2,80}$/.test(str(r.itemId)) ? { itemId: str(r.itemId) } : {}),
      ...(isDate(r.lastDate) && str(r.itemId) ? { lastDate: r.lastDate } : {}),
      from: 'hub',
      verified: r.verified === true,
    };
    if (!u.categories.length) u.categories = ['samanya'];
    if (u.date && u.title && u.summary) got.set(u.id, u);
  }
  const updates = [...U.updates.filter((u) => u.from !== 'hub' && !got.has(u.id)), ...got.values()]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, MAX_UPDATES);
  return { ...U, updates };
}

/**
 * Digital Hub ના ફોન નંબર (feed.helplines) → data/helplines.json. આખી યાદી બદલાય (ક્રમ પણ Digital Hub નો).
 * ફીડમાં ન હોય કે 5 થી ઓછા સાચા નંબર હોય (ભૂલ) તો null = જૂની યાદી રહે.
 */
export function mergeHelplines(feed, H) {
  if (!Array.isArray((feed || {}).helplines)) return null;
  const seen = new Set();
  const helplines = [];
  // વિગત (about, points): Digital Hub માં હોય તો ત્યાંની, નહીં તો જાણકારમાં લખેલી રહે. ફોટો ફક્ત Digital Hub નો.
  const old = new Map(((H && H.helplines) || []).map((h) => [h.number, h]));
  for (const r of feed.helplines) {
    const number = str((r || {}).number).replace(/[\s-]/g, '');
    if (!/^[0-9]{3,12}$/.test(number) || !str(r.title) || seen.has(number)) continue;
    seen.add(number);
    helplines.push({
      number,
      title: str(r.title),
      tone: TONES.has(r.tone) ? r.tone : 'blue',
      ...(() => {
        const o = old.get(number) || {};
        const about = str(r.about) || o.about;
        const points = Array.isArray(r.points) ? r.points.map(str).filter(Boolean) : o.points;
        // ફોટો ફક્ત Digital Hub નો (યુઝર 28/11/26): ત્યાં કાઢ્યો તો અહીંથી પણ જાય
        const image = /^https:\/\/[^\s"'<>]+$/.test(str(r.image)) ? str(r.image) : '';
        return { ...(about ? { about } : {}), ...(points && points.length ? { points } : {}), ...(image ? { image } : {}) };
      })(),
      // દેખાવ: Digital Hub માં લખ્યું હોય તેમ (1800-180-1551), ફોન ફક્ત આંકડાથી.
      ...((str(r.display) || str(r.number)) !== number ? { display: str(r.display) || str(r.number) } : {}),
    });
  }
  return helplines.length >= 5 ? { ...H, helplines } : null;
}

export const DHYAN_TYPES = new Set(['suchna', 'fraud', 'bhool', 'jankari']);
const MAX_DHYAN = 40;
/**
 * Digital Hub નું "ધ્યાન રાખો" (feed.tips) → data/dhyan.json (હોમની ફરતી પટ્ટી). યુઝર 25/11/26.
 * Digital Hub માં એક પણ સાચી લીટી હોય તો આખી યાદી Digital Hub ની (ક્રમ પણ); ખાલી / ન હોય તો null = જાણકારની રહે.
 */
export function mergeDhyan(feed, D) {
  if (!Array.isArray((feed || {}).tips)) return null;
  const seen = new Set();
  const items = [];
  for (const r of feed.tips) {
    if (!r || typeof r.id !== 'string' || !/^[a-z0-9-]{2,80}$/.test(r.id) || seen.has(r.id)) continue;
    const text = str(r.text).replace(/\s+/g, ' ').slice(0, 220);
    if (!text) continue;
    seen.add(r.id);
    items.push({ id: r.id, type: DHYAN_TYPES.has(r.type) ? r.type : 'suchna', text, ...(link(r.link) ? { link: link(r.link) } : {}), from: 'hub' });
    if (items.length >= MAX_DHYAN) break;
  }
  return items.length ? { ...D, items } : null;
}

// ---------- જરૂરી દસ્તાવેજ ----------
/**
 * Digital Hub નું "જરૂરી દસ્તાવેજ" (feed.essentials) → data/essentials.json (યુઝર 27/11/26). આખી યાદી Digital Hub ની
 * (ક્રમ પણ). `cardIds` = આ વખતે જાણકારમાં રહેલાં કાર્ડ: બીજું id છૂટે (check-data ભૂલ ન આપે). ફીડમાં ન હોય કે
 * "બધા માટે" ખાલી થાય તો null = જાણકારની યાદી રહે.
 */
export function mergeEssentials(feed, E, cardIds) {
  const raw = (feed || {}).essentials;
  if (!raw || typeof raw !== 'object') return null;
  const list = (l) => {
    const seen = new Set();
    const out = [];
    for (const x of Array.isArray(l) ? l : []) {
      const id = str((x || {}).id);
      const why = str((x || {}).why).replace(/\s+/g, ' ');
      if (!cardIds.has(id) || !why || why.length > 120 || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, why });
    }
    return out;
  };
  const all = list(raw.all);
  if (!all.length) return null;
  const roles = {};
  for (const [c, l] of Object.entries(raw.roles && typeof raw.roles === 'object' ? raw.roles : {})) {
    if (!CATS.has(c)) continue;
    const got = list(l);
    if (got.length) roles[c] = got;
  }
  return { ...E, all, roles };
}

/**
 * ફોર્મ ક્યાં ભરાવવું? (યુઝર 01/12/26): Digital Hub એડમિને ચાલુ કરેલાં સેન્ટર. ફીડમાં `centers` ન હોય (જૂનું deploy કે
 * Storage ન ખૂલ્યું) તો null = જાણકારની યાદી એમ જ. ખાલી યાદી = બધાં બંધ (સાચું).
 */
export function mergeCenters(feed, C) {
  if (!Array.isArray((feed || {}).centers)) return null;
  const seen = new Set();
  const centers = [];
  for (const raw of feed.centers) {
    const c = {
      id: str((raw || {}).id),
      name: str((raw || {}).name),
      type: CENTER_TYPES[(raw || {}).type] ? raw.type : 'other',
      district: str((raw || {}).district),
      taluka: str((raw || {}).taluka),
      village: str((raw || {}).village),
      address: str((raw || {}).address),
      services: strs((raw || {}).services).filter((x) => CENTER_SERVICES[x]),
      otherService: str((raw || {}).otherService),
      hours: str((raw || {}).hours),
      map: link((raw || {}).map),
      phone: str((raw || {}).phone),
      csc: (raw || {}).csc === true,
      // ફોટો ફક્ત ચકાસણી માટે (યુઝર 01/12/26): જાહેર data/centers.json માં ક્યારેય નહીં
      updatedOn: isDate((raw || {}).updatedOn) ? raw.updatedOn : new Date().toISOString().slice(0, 10),
    };
    if (!/^\d{8}-[0-9a-f]{6}$/.test(c.id) || seen.has(c.id) || !c.name || !c.district || !c.taluka || !c.village || !/^[6-9]\d{9}$/.test(c.phone)) continue;
    seen.add(c.id);
    for (const k of ['address', 'otherService', 'hours', 'map']) if (!c[k]) delete c[k];
    centers.push(c);
  }
  return { ...C, centers };
}


/**
 * એપ માટે (js/live.js): આખી ફીડ એકસાથે હાલના ડેટા પર. `base` = data/ ની ફાઇલો { schemes, documents, events, updates,
 * helplines, dhyan, essentials, centers } (ન મળેલી = null). Digital Hub નો જે ભાગ ખોટો / ખાલી હોય તે જૂનો જ રહે.
 */
export function applyFeed(feed, base) {
  const out = { ...base };
  if (base.updates) out.updates = mergeUpdates(feed, base.updates) || base.updates;
  if (base.helplines) out.helplines = mergeHelplines(feed, base.helplines) || base.helplines;
  if (base.dhyan) out.dhyan = mergeDhyan(feed, base.dhyan) || base.dhyan;
  if (base.centers) out.centers = mergeCenters(feed, base.centers) || base.centers;
  if (base.schemes && base.documents) {
    const m = merge(feed, {
      schemes: base.schemes,
      // ક્રમ એ જ રાખવો (નહીં તો "બદલાયું" ગણાય)
      documents: { ...base.documents, groups: base.documents.groups || [], documents: base.documents.documents || [] },
      events: { ...base.events, events: (base.events && base.events.events) || [] },
    });
    if (!m.skip) Object.assign(out, { schemes: m.schemes, documents: m.documents, events: m.events });
  }
  if (base.essentials) {
    const ids = new Set([...((out.schemes || {}).schemes || []), ...((out.documents || {}).documents || [])].map((c) => c.id));
    out.essentials = mergeEssentials(feed, base.essentials, ids) || mergeEssentials({ essentials: base.essentials }, base.essentials, ids) || base.essentials;
  }
  return out;
}
