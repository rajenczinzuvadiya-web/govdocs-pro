// 🖨 કાપલી પ્રિન્ટ (#/slips) — યુઝર 06/12/26: Digital Hub ના /services/slips જેવું.
// યોજના / દસ્તાવેજ ✓ → કયા પુરાવા રાખવા (✗ કે જાતે ઉમેરો), પોતાની કાપલી, નકલ, A4 માં ગોઠવણ, પ્રિન્ટ.
// દેખાવ (યુઝરનો પોલીસ ભરતીનો ફોટો): ઉપર વાદળી પટ્ટીમાં સફેદ નામ, ઘાટા નંબર, પાછળ ત્રાંસું રેખાવાળું
// "KRUPA DIGITAL HUB" (ફરજિયાત, વિકલ્પ નહીં), નીચે દુકાન / સેન્ટર એક લીટીમાં અને નામ + નંબર બીજી લીટીમાં.
// તર્ક: js/slipsheet.js. પસંદગી ફક્ત આ ફોનમાં (gj:slips).
import {
  SLIP_COLUMNS, FIXED_COLUMNS, SLIP_SIZES, SLIP_FONT_PT, MAX_COPIES, MAX_OWN, MAX_DOCS, TEXT_MAX, TITLE_MAX,
  bestColumns, clampCopies, copiesToFillSheet, defaultSlipPrefs, makeEdit, ownId, packSlips, readSlipPrefs,
  slipDocs, slipFooter, slipQueue,
} from './slipsheet.js';

const KEY = 'gj:slips';
// A4 અને અંદરનો ભાગ (mm)
const SHEET_W = 210;
const SHEET_H = 296;
const MARGIN = 5;
const INNER_W = SHEET_W - 2 * MARGIN;
const INNER_H = SHEET_H - 2 * MARGIN;
const GAP = 2; // બે કાપલી વચ્ચે (કાતર માટે)
const colWidth = (c) => (INNER_W - GAP * (c - 1)) / c;
const SIZE_LABEL = { s: 'નાના', m: 'મધ્યમ', l: 'મોટા' };
const SCOPES = [['doc', 'દસ્તાવેજ'], ['scheme', 'યોજના'], ['picked', 'પસંદ કરેલ']];

let ctx = null; // app.js: esc, icon, items(), groups(), openModal, closeModal, toast, modal
let prefs = defaultSlipPrefs();
let scope = 'doc';
let query = '';
let heights = {}; // `${id}|${c}` → px
let mmPx = 0;
let layout = { columns: 1, queue: [], sheets: [] };
let ed = null; // પુરાવા બદલવાનું પૉપઅપ
let wired = false;

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch (e) {
    /* ફોનમાં સેવ બંધ: નવેસરથી */
  }
  prefs = readSlipPrefs(raw);
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch (e) {
    /* જગ્યા ભરેલી / બંધ: યાદ ન રહે */
  }
}

// ---------- ડેટા ----------

/** બધી કાપલી-યોગ્ય વસ્તુ, યાદીના ક્રમમાં: પોતાની, પછી દસ્તાવેજ, પછી યોજના (વિભાગ પ્રમાણે). */
function allItems() {
  const own = prefs.own.map((o) => ({ id: o.id, title: o.title, documents: o.docs, kind: 'own', group: '' }));
  const groups = ctx.groups();
  const byGroup = (list, gs) => {
    const ids = gs.map((g) => g.id);
    return gs.flatMap((g) => list.filter((s) => s.group === g.id)).concat(list.filter((s) => ids.indexOf(s.group) < 0));
  };
  const items = ctx.items();
  const docs = items.filter((s) => s.kind === 'doc');
  const schemes = items.filter((s) => s.kind !== 'doc');
  return own.concat(byGroup(docs, groups.doc), byGroup(schemes, groups.scheme));
}
const itemById = (id) => allItems().find((s) => s.id === id);
const docsOf = (s) => (s.kind === 'own' ? s.documents : slipDocs(s.documents, prefs.edits[s.id]));

// ---------- એક કાપલી ----------

function watermark(wMm, hMm) {
  // ત્રાંસું, રેખાવાળું (અંદર ખાલી) નામ — કાપલીના ખૂણેથી ખૂણે, વાંચવામાં નડે નહીં
  const diag = Math.sqrt(wMm * wMm + hMm * hMm);
  const angle = (-Math.atan2(hMm, wMm) * 180) / Math.PI;
  const len = diag * 0.78;
  const fs = Math.min(len / 9.5, hMm * 0.3, wMm * 0.16);
  const x = (wMm / 2).toFixed(2);
  const y = (hMm / 2).toFixed(2);
  return `<svg class="sl-wm" viewBox="0 0 ${wMm.toFixed(2)} ${hMm.toFixed(2)}" preserveAspectRatio="none" aria-hidden="true"><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${fs.toFixed(2)}" textLength="${len.toFixed(2)}" lengthAdjust="spacingAndGlyphs" transform="rotate(${angle.toFixed(1)} ${x} ${y})" stroke-width="${Math.max(0.12, fs * 0.035).toFixed(3)}">KRUPA DIGITAL HUB</text></svg>`;
}

function slipHtml(s, wMm, hPx) {
  const { esc } = ctx;
  const foot = slipFooter(prefs);
  const docs = docsOf(s);
  const hMm = hPx && mmPx ? hPx / mmPx : 0;
  return `<div class="sl-slip" style="font-size:${SLIP_FONT_PT[prefs.size]}pt">
    ${hMm ? watermark(wMm, hMm) : ''}
    <p class="sl-h">${esc(s.title)}</p>
    ${docs.length ? `<ol class="sl-ol">${docs.map((d, i) => `<li><b>${i + 1}.</b><span>${esc(d)}</span></li>`).join('')}</ol>` : ''}
    ${foot.shop || foot.bits.length ? `<div class="sl-foot">${foot.shop ? `<p class="sl-shop">${esc(foot.shop)}</p>` : ''}${foot.bits.length ? `<p class="sl-bits">${foot.bits.map((b) => `<span>${esc(b)}</span>`).join('')}</p>` : ''}</div>` : ''}
  </div>`;
}

// ---------- ગોઠવણ: માપો → પાનાં ----------

function pickedIds() {
  return allItems().filter((s) => prefs.picked[s.id]).map((s) => s.id);
}

function measure() {
  const box = document.getElementById('sl-measure');
  if (!box) return;
  const ids = pickedIds();
  box.innerHTML = `<div data-ruler style="width:100mm;height:1px"></div>` +
    FIXED_COLUMNS.map((c) => ids.map((id) => `<div data-m="${id}|${c}" style="width:${colWidth(c)}mm">${slipHtml(itemById(id), colWidth(c), 0)}</div>`).join('')).join('');
  const r = box.querySelector('[data-ruler]');
  mmPx = r ? r.getBoundingClientRect().width / 100 : 0;
  heights = {};
  box.querySelectorAll('[data-m]').forEach((el) => {
    heights[el.dataset.m] = el.getBoundingClientRect().height;
  });
  box.innerHTML = '';
}

function pack() {
  const queue = slipQueue(allItems().map((s) => s.id), prefs.picked);
  const colPx = INNER_H * mmPx;
  const hFor = (c) => queue.map((id) => heights[`${id}|${c}`] || 0);
  const packFor = (c) => (mmPx ? packSlips(hFor(c), colPx, c, GAP * mmPx) : []);
  const columns = prefs.columns || bestColumns((c) => packFor(c).length);
  layout = { columns, queue, sheets: packFor(columns), hFor };
}

function sheetHtml(sheet) {
  const c = layout.columns;
  const w = colWidth(c);
  const hs = layout.hFor(c);
  return `<div class="sl-page" style="width:${SHEET_W}mm;height:${SHEET_H}mm;padding:${MARGIN}mm">${sheet
    .map((col, ci) => `<div class="sl-col" style="width:${w}mm;margin-left:${ci ? GAP : 0}mm;gap:${GAP}mm">${col.map((qi) => slipHtml(itemById(layout.queue[qi]), w, hs[qi])).join('')}</div>`)
    .join('')}</div>`;
}

function renderPreview() {
  const box = document.getElementById('sl-sheets');
  if (!box) return;
  if (!layout.queue.length || !layout.sheets.length) {
    box.innerHTML = `<div class="card sl-empty">ઉપરથી યોજના કે દસ્તાવેજ ✓ કરો, અહીં A4 પાનું દેખાશે.</div>`;
    return;
  }
  const sheetPx = SHEET_W * mmPx;
  const scale = Math.min(1, (box.clientWidth || 300) / sheetPx);
  box.innerHTML = layout.sheets
    .map((sh) => `<div class="sl-sheet" style="width:${sheetPx * scale}px;height:${SHEET_H * mmPx * scale}px"><div class="sl-scale" style="transform:scale(${scale})">${sheetHtml(sh)}</div></div>`)
    .join('');
}

function renderBar() {
  const bar = document.getElementById('sl-total');
  if (!bar) return;
  const n = pickedIds().length;
  bar.textContent = `${n} પસંદ • ${layout.queue.length} કાપલી • ${layout.sheets.length} પાનાં`;
  const pb = document.getElementById('sl-print');
  if (pb) pb.disabled = !layout.sheets.length;
  const auto = document.querySelector('[data-sl="col"][data-v="0"]');
  if (auto) auto.textContent = prefs.columns === 0 && layout.sheets.length ? `આપમેળે (${layout.columns} કૉલમ)` : 'આપમેળે';
}

function relayout() {
  if (!document.getElementById('sl')) return;
  measure();
  pack();
  renderPreview();
  renderBar();
}

// ---------- ડાબી બાજુ: પસંદગી ----------

function rowHtml(s) {
  const { esc, icon } = ctx;
  const n = prefs.picked[s.id];
  const docs = docsOf(s);
  const changed = s.kind !== 'own' && prefs.edits[s.id];
  return `<li class="sl-row${n ? ' on' : ''}" data-id="${esc(s.id)}">
    <label class="sl-pick"><input type="checkbox" data-sl="pick"${n ? ' checked' : ''}><span><b>${esc(s.title)}</b><small>${docs.length} પુરાવા${changed ? ' · બદલેલ' : ''}</small></span></label>
    ${n || s.kind === 'own' ? `<div class="sl-ctl">
      <button type="button" class="btn btn-sm" data-sl="edit">${icon('edit', 'ic-sm')}${s.kind === 'own' ? 'બદલો' : 'પુરાવા બદલો'}</button>
      ${n ? `<button type="button" class="btn btn-sm" data-sl="fill">ખાલી જગ્યા ભરો</button>
      <span class="stepper sl-step"><button type="button" data-sl="minus" aria-label="એક નકલ ઓછી"${n <= 1 ? ' disabled' : ''}>${icon('minus', 'ic-sm')}</button><input data-sl="n" inputmode="numeric" aria-label="નકલ" value="${n}"><button type="button" data-sl="plus" aria-label="એક નકલ વધુ"${n >= MAX_COPIES ? ' disabled' : ''}>${icon('plus', 'ic-sm')}</button></span>` : ''}
    </div>` : ''}
  </li>`;
}

function listHtml() {
  const { esc } = ctx;
  const q = query.trim().toLowerCase();
  const all = allItems();
  const groups = ctx.groups();
  const label = (s) => {
    if (s.kind === 'own') return 'મારી કાપલી';
    const g = (s.kind === 'doc' ? groups.doc : groups.scheme).find((x) => x.id === s.group);
    return (s.kind === 'doc' ? '' : 'યોજના: ') + (g ? g.label : 'બીજી');
  };
  let shown;
  if (q) shown = all.filter((s) => (s.title + ' ' + (s.words || '')).toLowerCase().indexOf(q) >= 0);
  else if (scope === 'picked') shown = all.filter((s) => prefs.picked[s.id]);
  else shown = all.filter((s) => s.kind === 'own' || s.kind === scope);
  if (!shown.length)
    return `<p class="sl-none">${q ? `"${esc(query.trim())}" નામનું કંઈ મળ્યું નહીં. ઉપર "પોતાની કાપલી" થી જાતે બનાવો.` : scope === 'picked' ? 'હજુ કંઈ પસંદ નથી કર્યું.' : 'કંઈ નથી.'}</p>`;
  const out = [];
  let last = null;
  shown.forEach((s) => {
    const l = label(s);
    if (l !== last) {
      if (last !== null) out.push('</ul>');
      out.push(`<p class="sl-gh">${esc(l)}</p><ul class="sl-list">`);
      last = l;
    }
    out.push(rowHtml(s));
  });
  out.push('</ul>');
  return out.join('');
}

function renderList() {
  const box = document.getElementById('sl-items');
  if (box) box.innerHTML = listHtml();
  const counts = document.querySelectorAll('[data-sl="scope"]');
  counts.forEach((b) => {
    b.classList.toggle('active', !query.trim() && b.dataset.v === scope);
    if (b.dataset.v === 'picked') b.innerHTML = `પસંદ કરેલ <span class="count">${pickedIds().length}</span>`;
  });
  const clr = document.getElementById('sl-clear');
  if (clr) clr.hidden = !pickedIds().length;
}

function chips(kind, list, cur, labelOf) {
  return list.map((v) => `<button type="button" class="chip${v === cur ? ' active' : ''}" data-sl="${kind}" data-v="${v}" aria-pressed="${v === cur}">${labelOf(v)}</button>`).join('');
}

function footRow(key, label, ph, numeric) {
  const { esc } = ctx;
  const p = prefs[key];
  return `<div class="sl-frow"><label class="sl-fcheck"><input type="checkbox" data-sl="fon" data-k="${key}"${p.on ? ' checked' : ''}>${label}</label>
    <input class="sl-fin" data-sl="ftext" data-k="${key}" value="${esc(p.text)}" placeholder="${ph}" maxlength="${numeric ? 10 : 60}"${numeric ? ' inputmode="numeric"' : ''}${p.on ? '' : ' disabled'} aria-label="${label}"></div>`;
}

/** પેજ. params: ?add=<id> = યોજના / દસ્તાવેજના પેજ પરથી "કાપલી પ્રિન્ટ" → એ પસંદ. */
export function viewSlips(c, params, head) {
  ctx = c;
  load();
  const add = params && params.get('add');
  const it = add && itemById(add);
  if (it && !prefs.picked[it.id]) {
    prefs.picked[it.id] = 1;
    save();
  }
  // કંઈ પસંદ હોય તો ટૂંકી યાદી (ફોનમાં લાંબું સ્ક્રોલ નહીં); નવું ઉમેરવા "દસ્તાવેજ" / "યોજના"
  query = '';
  scope = pickedIds().length ? 'picked' : 'doc';
  const { icon } = ctx;
  return `${head}
  <div class="sl" id="sl">
    <div class="sl-side">
      <section class="card">
        <h2 class="box-title">${icon('list')}યોજના / દસ્તાવેજ પસંદ કરો</h2>
        <div class="sl-tools">
          <label class="sl-search">${icon('search', 'ic-sm')}<input type="search" data-sl="q" value="${ctx.esc(query)}" placeholder="શોધો: આવક, રેશનકાર્ડ…" aria-label="શોધો"></label>
          <button type="button" class="btn btn-primary btn-sm" data-sl="own-new">${icon('plus', 'ic-sm')}પોતાની કાપલી</button>
        </div>
        <div class="chips sl-scope">${SCOPES.map(([v, l]) => `<button type="button" class="chip${v === scope ? ' active' : ''}" data-sl="scope" data-v="${v}">${l}</button>`).join('')}
          <button type="button" class="sl-link" id="sl-clear" data-sl="clear" hidden>પસંદગી સાફ કરો</button></div>
        <div id="sl-items"></div>
      </section>
      <section class="card">
        <h2 class="box-title">${icon('user')}કાપલીની નીચે છાપો</h2>
        <div class="sl-foot-form">
          ${footRow('shop', 'સેન્ટર / દુકાનનું નામ', 'સેન્ટરનું નામ')}
          ${footRow('person', 'તમારું નામ', 'નામ')}
          ${footRow('mobile', 'મોબાઈલ નંબર', '10 આંકડાનો નંબર', true)}
        </div>
      </section>
      <section class="card">
        <h2 class="box-title">${icon('lines')}A4 પાનામાં ગોઠવણ</h2>
        <p class="sl-lab">એક પાનામાં કૉલમ</p>
        <div class="chips">${chips('col', SLIP_COLUMNS, prefs.columns, (v) => (v ? `${v} કૉલમ` : 'આપમેળે'))}</div>
        <p class="sl-lab">અક્ષર</p>
        <div class="chips">${chips('size', SLIP_SIZES, prefs.size, (v) => SIZE_LABEL[v])}</div>
      </section>
    </div>
    <div class="sl-prev">
      <h2 class="box-title">${icon('eye')}પ્રિન્ટ કેવી દેખાશે</h2>
      <div id="sl-sheets" class="sl-sheets"></div>
    </div>
    <div class="sl-bar"><b id="sl-total"></b><button type="button" class="btn btn-primary" id="sl-print" data-sl="print">${icon('print')}પ્રિન્ટ કરો</button></div>
    <div id="sl-measure" class="sl-measure" aria-hidden="true"></div>
  </div>`;
}

// ---------- ઘટનાઓ ----------

function setPicked(id, n) {
  if (n === null) delete prefs.picked[id];
  else prefs.picked[id] = clampCopies(n);
  save();
}

function refreshRow(id) {
  const li = document.querySelector(`.sl-row[data-id="${CSS.escape(id)}"]`);
  const s = itemById(id);
  if (li && s) {
    const tmp = document.createElement('ul');
    tmp.innerHTML = rowHtml(s);
    li.replaceWith(tmp.firstElementChild);
  }
}

function onClick(e) {
  const b = e.target.closest('[data-sl]');
  if (!b || b.tagName === 'INPUT') return;
  const a = b.dataset.sl;
  const row = b.closest('.sl-row');
  const id = row && row.dataset.id;
  if (a === 'col') prefs.columns = Number(b.dataset.v);
  else if (a === 'size') prefs.size = b.dataset.v;
  else if (a === 'scope') {
    scope = b.dataset.v;
    query = '';
    const q = document.querySelector('[data-sl="q"]');
    if (q) q.value = '';
    renderList();
    return;
  } else if (a === 'clear') {
    prefs.picked = {};
    save();
    renderList();
    relayout();
    return;
  } else if (a === 'minus' || a === 'plus') {
    setPicked(id, (prefs.picked[id] || 1) + (a === 'plus' ? 1 : -1));
    refreshRow(id);
    relayout();
    return;
  } else if (a === 'fill') {
    const c = layout.columns;
    const extra = copiesToFillSheet(layout.hFor(c), heights[`${id}|${c}`] || 0, INNER_H * mmPx, c, GAP * mmPx);
    if (extra > 0) {
      setPicked(id, (prefs.picked[id] || 0) + extra);
      ctx.toast(`${extra} નકલ ઉમેરી`);
    } else ctx.toast('છેલ્લું પાનું ભરેલું છે');
    refreshRow(id);
    relayout();
    return;
  } else if (a === 'edit') return openEditor(id);
  else if (a === 'own-new') return openEditor('');
  else if (a === 'print') return printSlips();
  else return;
  save();
  if (a === 'col' || a === 'size') {
    const kind = a;
    document.querySelectorAll(`[data-sl="${kind}"]`).forEach((x) => {
      const on = x.dataset.v === String(kind === 'col' ? prefs.columns : prefs.size);
      x.classList.toggle('active', on);
      x.setAttribute('aria-pressed', String(on));
    });
  }
  relayout();
}

let typing = 0;
function onInput(e) {
  const t = e.target;
  const a = t.dataset && t.dataset.sl;
  if (a === 'q') {
    query = t.value;
    renderList();
  } else if (a === 'pick') {
    const id = t.closest('.sl-row').dataset.id;
    setPicked(id, t.checked ? 1 : null);
    renderList();
    relayout();
  } else if (a === 'n') {
    const id = t.closest('.sl-row').dataset.id;
    const v = parseInt(t.value.replace(/\D/g, ''), 10);
    if (v) {
      setPicked(id, v);
      clearTimeout(typing);
      typing = setTimeout(relayout, 300);
    }
  } else if (a === 'fon') {
    const k = t.dataset.k;
    prefs[k].on = t.checked;
    const inp = document.querySelector(`[data-sl="ftext"][data-k="${k}"]`);
    if (inp) {
      inp.disabled = !t.checked;
      if (t.checked && !inp.value) inp.focus();
    }
    save();
    relayout();
  } else if (a === 'ftext') {
    const k = t.dataset.k;
    if (k === 'mobile') t.value = t.value.replace(/\D/g, '').slice(0, 10);
    prefs[k].text = t.value;
    save();
    clearTimeout(typing);
    typing = setTimeout(relayout, 250);
  }
}

// ---------- પૉપઅપ: પુરાવા બદલો / પોતાની કાપલી ----------

function editorBody() {
  const { esc, icon } = ctx;
  const base = ed.base;
  return `${base.map((d, i) => `<li><label><input type="checkbox" data-ed="keep" data-i="${i}"${ed.keep.indexOf(d) >= 0 ? ' checked' : ''}><span>${esc(d)}</span></label></li>`).join('')}
    ${ed.add.map((d, i) => `<li class="sl-added"><span>${esc(d)}</span><button type="button" class="icon-btn" data-ed="del" data-i="${i}" aria-label="કાઢો">${icon('close', 'ic-sm')}</button></li>`).join('')}
    ${!base.length && !ed.add.length ? '<li class="sl-none">નીચે પુરાવો લખી "ઉમેરો" દબાવો.</li>' : ''}`;
}

function openEditor(id) {
  const { esc, icon } = ctx;
  const s = id ? itemById(id) : null;
  if (id && !s) return;
  if (!id && prefs.own.length >= MAX_OWN) return ctx.toast(`${MAX_OWN} થી વધુ પોતાની કાપલી ન બને`);
  const own = !s || s.kind === 'own';
  const base = own ? [] : s.documents.slice();
  const cur = s ? docsOf(s) : [];
  ed = {
    id,
    own,
    title: s ? s.title : '',
    base,
    keep: own ? [] : base.filter((d) => cur.indexOf(d) >= 0),
    add: own ? cur.slice() : cur.filter((d) => base.indexOf(d) < 0),
    asked: false,
  };
  ctx.openModal(`
    <div class="dialog-head"><h2>${own ? (s ? 'કાપલી બદલો' : 'પોતાની કાપલી') : 'પુરાવા બદલો'}</h2><button type="button" class="icon-btn" data-close aria-label="બંધ કરો">${icon('close')}</button></div>
    ${own ? `<label class="field sl-ed-title">કાપલીનું નામ<input id="sl-ed-title" maxlength="${TITLE_MAX}" value="${esc(ed.title)}" placeholder="જેમ કે: પોલીસ ભરતી"></label>` : `<p class="sl-ed-name">${esc(s.title)}</p>`}
    <ul class="sl-ed" id="sl-ed-list">${editorBody()}</ul>
    <div class="sl-ed-add"><input id="sl-ed-new" maxlength="${TEXT_MAX}" placeholder="નવો પુરાવો લખો" aria-label="નવો પુરાવો"><button type="button" class="btn" data-ed="add">${icon('plus', 'ic-sm')}ઉમેરો</button></div>
    <p class="sl-ed-err" id="sl-ed-err" hidden></p>
    <div class="sl-ed-foot">
      ${own && s ? `<span id="sl-ed-ask"><button type="button" class="btn btn-ghost" data-ed="remove">${icon('trash', 'ic-sm')}કાઢી નાખો</button></span>` : ''}
      ${!own && prefs.edits[id] ? `<button type="button" class="btn" data-ed="reset">${icon('refresh', 'ic-sm')}મૂળ યાદી</button>` : ''}
      <button type="button" class="btn btn-primary" data-ed="save">${icon('published', 'ic-sm')}સેવ કરો</button>
    </div>`);
  const dlg = ctx.modal.querySelector('.dialog');
  if (dlg) dlg.classList.add('sl-dialog');
  const f = ctx.modal.querySelector(own ? '#sl-ed-title' : '#sl-ed-new');
  if (f && !s) f.focus();
}

function edErr(msg) {
  const p = document.getElementById('sl-ed-err');
  if (!p) return;
  p.textContent = msg;
  p.hidden = !msg;
}

function edAdd() {
  const inp = document.getElementById('sl-ed-new');
  const t = inp ? inp.value.replace(/\s+/g, ' ').trim() : '';
  if (!t) return inp && inp.focus();
  if (ed.keep.length + ed.add.length >= MAX_DOCS) return edErr(`એક કાપલીમાં ${MAX_DOCS} થી વધુ પુરાવા નહીં`);
  const bi = ed.base.indexOf(t);
  if (bi >= 0) {
    if (ed.keep.indexOf(t) < 0) ed.keep.push(t);
  } else if (ed.add.indexOf(t) < 0) ed.add.push(t);
  inp.value = '';
  inp.focus();
  edErr('');
  document.getElementById('sl-ed-list').innerHTML = editorBody();
}

function edSave() {
  const before = ed.id;
  if (ed.own) {
    const ti = document.getElementById('sl-ed-title');
    const title = ti ? ti.value.replace(/\s+/g, ' ').trim() : '';
    if (!title) {
      edErr('કાપલીનું નામ લખો');
      if (ti) ti.focus();
      return;
    }
    const pending = document.getElementById('sl-ed-new');
    if (pending && pending.value.trim()) edAdd();
    if (!ed.add.length) return edErr('ઓછામાં ઓછો એક પુરાવો ઉમેરો');
    if (before) {
      const o = prefs.own.find((x) => x.id === before);
      if (o) {
        o.title = title;
        o.docs = ed.add.slice();
      }
    } else {
      let id = ownId();
      while (prefs.own.some((x) => x.id === id)) id = ownId(Date.now() + Math.floor(Math.random() * 1e6));
      prefs.own.unshift({ id, title, docs: ed.add.slice() });
      prefs.picked[id] = 1;
    }
  } else {
    const pending = document.getElementById('sl-ed-new');
    if (pending && pending.value.trim()) edAdd();
    const s = itemById(before);
    const keepOrdered = ed.base.filter((d) => ed.keep.indexOf(d) >= 0);
    if (!keepOrdered.length && !ed.add.length) return edErr('ઓછામાં ઓછો એક પુરાવો રાખો');
    const e = makeEdit(s.documents, keepOrdered, ed.add);
    if (e) prefs.edits[before] = e;
    else delete prefs.edits[before];
  }
  save();
  ed = null;
  ctx.closeModal();
  ctx.toast('સેવ થયું');
  renderList();
  relayout();
}

function onModalClick(e) {
  if (!ed) return;
  const b = e.target.closest('[data-ed]');
  if (!b || b.tagName === 'INPUT') return;
  const a = b.dataset.ed;
  if (a === 'add') edAdd();
  else if (a === 'del') {
    ed.add.splice(Number(b.dataset.i), 1);
    document.getElementById('sl-ed-list').innerHTML = editorBody();
  } else if (a === 'save') edSave();
  else if (a === 'reset') {
    ed.keep = ed.base.slice();
    ed.add = [];
    document.getElementById('sl-ed-list').innerHTML = editorBody();
  } else if (a === 'remove') {
    // confirm() નહીં: એ જ જગ્યાએ "હા / ના"
    const box = document.getElementById('sl-ed-ask');
    box.innerHTML = `<span class="sl-ask">કાઢી નાખવી છે?</span><button type="button" class="btn btn-danger" data-ed="remove-yes">હા</button><button type="button" class="btn" data-ed="remove-no">ના</button>`;
  } else if (a === 'remove-no') {
    document.getElementById('sl-ed-ask').innerHTML = `<button type="button" class="btn btn-ghost" data-ed="remove">${ctx.icon('trash', 'ic-sm')}કાઢી નાખો</button>`;
  } else if (a === 'remove-yes') {
    prefs.own = prefs.own.filter((x) => x.id !== ed.id);
    delete prefs.picked[ed.id];
    save();
    ed = null;
    ctx.closeModal();
    ctx.toast('કાપલી કાઢી નાખી');
    renderList();
    relayout();
  }
}

function onModalInput(e) {
  if (!ed || e.target.dataset.ed !== 'keep') return;
  const d = ed.base[Number(e.target.dataset.i)];
  ed.keep = e.target.checked ? ed.keep.concat(d) : ed.keep.filter((x) => x !== d);
  edErr('');
}

function onModalKey(e) {
  if (ed && e.target.id === 'sl-ed-new' && e.key === 'Enter') {
    e.preventDefault();
    edAdd();
  }
}

// ---------- પ્રિન્ટ ----------

function buildPrint() {
  if (!document.getElementById('sl') || !layout.sheets.length) return false;
  let root = document.getElementById('sl-print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'sl-print-root';
    document.body.appendChild(root);
  }
  root.innerHTML = layout.sheets.map(sheetHtml).join('');
  document.documentElement.classList.add('sl-printing');
  return true;
}
function endPrint() {
  document.documentElement.classList.remove('sl-printing');
  const root = document.getElementById('sl-print-root');
  if (root) root.innerHTML = '';
}
function printSlips() {
  relayout();
  if (!buildPrint()) return;
  window.print();
}

/** render પછી (app.js): ઘટનાઓ જોડો, ગોઠવણ બતાવો. */
export function mountSlips(c) {
  ctx = c;
  const root = document.getElementById('sl');
  if (!root) return;
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', (e) => {
    if (e.target.dataset && e.target.dataset.sl === 'n') {
      e.target.value = String(prefs.picked[e.target.closest('.sl-row').dataset.id] || 1);
      refreshRow(e.target.closest('.sl-row').dataset.id);
    }
  });
  if (!wired) {
    wired = true;
    ctx.modal.addEventListener('click', onModalClick);
    ctx.modal.addEventListener('input', onModalInput);
    ctx.modal.addEventListener('keydown', onModalKey);
    addEventListener('beforeprint', () => {
      if (!document.documentElement.classList.contains('sl-printing')) buildPrint();
    });
    addEventListener('afterprint', endPrint);
    let rz = 0;
    addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => document.getElementById('sl') && renderPreview(), 150);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => relayout());
  }
  renderList();
  relayout();
}
