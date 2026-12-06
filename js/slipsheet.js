// 🖨 કાપલી પ્રિન્ટ (યુઝર 06/12/26, Digital Hub ના /services/slips જેવું): યોજના / દસ્તાવેજનું નામ + પુરાવા = એક કાપલી,
// જોઈએ એટલી નકલ, A4 પાનામાં કૉલમમાં ઉપરથી નીચે ગોઠવાય. અહીં ફક્ત તર્ક (node થી ટેસ્ટ: scripts/test-slips.mjs);
// પેજ js/slips.js. પસંદગી ફક્ત આ ફોનમાં (localStorage), અરજદારની કોઈ માહિતી નહીં.
// Digital Hub માં એ જ તર્ક: src/lib/slips/slipSheet.ts — એકમાં બદલો તો બીજામાં પણ.

export const SLIP_COLUMNS = [0, 1, 2, 3]; // 0 = આપમેળે
export const FIXED_COLUMNS = [1, 2, 3];
export const SLIP_SIZES = ['s', 'm', 'l'];
export const SLIP_FONT_PT = { s: 9, m: 11, l: 13 };
export const MAX_COPIES = 99;
export const MAX_OWN = 30; // પોતાની કાપલી
export const MAX_DOCS = 25; // એક કાપલીમાં પુરાવા
export const TEXT_MAX = 120; // એક પુરાવાની લંબાઈ
export const TITLE_MAX = 80;

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const cleanText = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const textList = (v, max = MAX_DOCS) => {
  if (!Array.isArray(v)) return [];
  const out = [];
  v.forEach((x) => {
    const t = cleanText(x, TEXT_MAX);
    if (t && !out.includes(t) && out.length < max) out.push(t);
  });
  return out;
};

export function clampCopies(n) {
  if (typeof n !== 'number' || !isFinite(n)) return 1;
  return Math.min(MAX_COPIES, Math.max(1, Math.round(n)));
}

/** "આપમેળે": ઓછામાં ઓછાં પાનાં; સરખાં હોય તો વધુ કૉલમ (વધુ કાપલી માટે જગ્યા). */
export function bestColumns(sheetsFor) {
  let best = 1;
  let fewest = Infinity;
  FIXED_COLUMNS.forEach((c) => {
    const n = sheetsFor(c);
    if (n <= fewest) {
      fewest = n;
      best = c;
    }
  });
  return best;
}

export function defaultSlipPrefs() {
  return {
    picked: {},
    edits: {},
    own: [],
    columns: 0,
    size: 'm',
    shop: { on: false, text: '' },
    person: { on: false, text: '' },
    mobile: { on: false, text: '' },
  };
}

function part(v, fallback, max) {
  if (!isObj(v)) return fallback;
  return { on: v.on === true, text: typeof v.text === 'string' ? v.text.slice(0, max) : fallback.text };
}

/** ફોનમાં સેવ થયેલું (જૂનું, તૂટેલું કે હાથે બદલેલું) → સાચી પસંદગી. અજાણ્યું કાઢી નાખે. */
export function readSlipPrefs(raw) {
  const fb = defaultSlipPrefs();
  if (!raw) return fb;
  let v;
  try {
    v = JSON.parse(raw);
  } catch (e) {
    return fb;
  }
  if (!isObj(v)) return fb;
  const own = [];
  if (Array.isArray(v.own)) {
    v.own.forEach((o) => {
      if (!isObj(o) || typeof o.id !== 'string' || !/^own-[a-z0-9]{1,20}$/.test(o.id) || own.length >= MAX_OWN) return;
      const title = cleanText(o.title, TITLE_MAX);
      if (title && !own.some((x) => x.id === o.id)) own.push({ id: o.id, title, docs: textList(o.docs) });
    });
  }
  const picked = {};
  if (isObj(v.picked)) Object.keys(v.picked).forEach((id) => {
    const n = v.picked[id];
    if (typeof n === 'number' && n >= 1) picked[id] = clampCopies(n);
  });
  const edits = {};
  if (isObj(v.edits)) Object.keys(v.edits).forEach((id) => {
    const e = v.edits[id];
    if (!isObj(e)) return;
    const hide = textList(e.hide, 60);
    const add = textList(e.add);
    if (hide.length || add.length) edits[id] = { hide, add };
  });
  return {
    picked,
    edits,
    own,
    columns: SLIP_COLUMNS.indexOf(v.columns) >= 0 ? v.columns : fb.columns,
    size: SLIP_SIZES.indexOf(v.size) >= 0 ? v.size : fb.size,
    shop: part(v.shop, fb.shop, 60),
    person: part(v.person, fb.person, 60),
    mobile: part(v.mobile, fb.mobile, 10),
  };
}

/** કાપલી પરના પુરાવા: મૂળ યાદીમાંથી ✗ કરેલા સિવાયના, પછી જાતે ઉમેરેલા. */
export function slipDocs(documents, edit) {
  const base = Array.isArray(documents) ? documents : [];
  if (!edit) return base.slice();
  const hide = edit.hide || [];
  const add = edit.add || [];
  return base.filter((d) => hide.indexOf(d) < 0).concat(add.filter((d) => base.indexOf(d) < 0 || hide.indexOf(d) >= 0));
}

/** ફેરફાર સાચવવો: મૂળ જેવું જ હોય તો ફેરફાર કાઢી નાખો (null). */
export function makeEdit(documents, keep, add) {
  const base = Array.isArray(documents) ? documents : [];
  const hide = base.filter((d) => keep.indexOf(d) < 0);
  const extra = textList(add).filter((d) => base.indexOf(d) < 0);
  return hide.length || extra.length ? { hide, add: extra } : null;
}

/** કાપલીની નીચેનો ભાગ: પહેલી લીટી દુકાન / સેન્ટર, બીજી લીટી નામ + નંબર (દરેક ટુકડો તૂટે નહીં). */
export function slipFooter(p) {
  const shop = p.shop && p.shop.on ? p.shop.text.trim() : '';
  const bits = [];
  if (p.person && p.person.on && p.person.text.trim()) bits.push(p.person.text.trim());
  if (p.mobile && p.mobile.on && p.mobile.text.trim()) bits.push('મો. ' + p.mobile.text.trim());
  return { shop, bits };
}

export const ownId = (now = Date.now()) => 'own-' + now.toString(36);

/** પસંદ કરેલાં, યાદીના ક્રમમાં, દરેક એની નકલ જેટલી વાર → છાપવાની દરેક કાપલીનું id. */
export function slipQueue(orderedIds, picked) {
  const out = [];
  orderedIds.forEach((id) => {
    const n = picked[id];
    if (n) for (let i = 0; i < n; i++) out.push(id);
  });
  return out;
}

/**
 * કાપલીઓ (ક્રમમાં) પાનાંમાં: `columns` કૉલમ, દરેક `columnHeight` ઊંચી, બે કાપલી વચ્ચે `gap`.
 * કૉલમ ઉપરથી નીચે ભરાય, પછી બીજી કૉલમ, પછી નવું પાનું. કૉલમથી ઊંચી કાપલીને એક કૉલમ મળે.
 * પરિણામ: પાનાં → કૉલમ → કાપલીના ક્રમાંક.
 */
export function packSlips(heights, columnHeight, columns, gap = 0) {
  const sheets = [];
  let sheet = [];
  let col = [];
  let used = 0;
  const closeColumn = () => {
    sheet.push(col);
    col = [];
    used = 0;
    if (sheet.length === columns) {
      sheets.push(sheet);
      sheet = [];
    }
  };
  heights.forEach((h, i) => {
    if (col.length > 0 && used + gap + h > columnHeight) closeColumn();
    used += (col.length ? gap : 0) + h;
    col.push(i);
  });
  if (col.length) closeColumn();
  if (sheet.length) sheets.push(sheet);
  return sheets;
}

/** છેલ્લા પાનાની ખાલી જગ્યા ભરાય એટલી વધુ નકલ (પાનું વધે નહીં). */
export function copiesToFillSheet(heights, extraHeight, columnHeight, columns, gap = 0) {
  if (extraHeight <= 0 || extraHeight > columnHeight) return 0;
  const sheetsNow = Math.max(1, packSlips(heights, columnHeight, columns, gap).length);
  let n = 0;
  const list = heights.slice();
  while (n < MAX_COPIES) {
    list.push(extraHeight);
    if (packSlips(list, columnHeight, columns, gap).length > sheetsNow) break;
    n++;
  }
  return n;
}
