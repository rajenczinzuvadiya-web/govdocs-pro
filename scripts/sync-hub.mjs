// KruPa Digital Hub (એડમિન → જાણકાર એપ) માં લાઇવ યોજના, દસ્તાવેજ, પ્રસંગ, "આજે શું નવું", ફોન નંબર… જાણકારના data/ માં લાવે.
// GitHub Actions દર કલાકે + Digital Hub માં સેવ થાય ત્યારે (token હોય તો) ચલાવે (.github/workflows/sync-hub.yml). હાથથી: node scripts/sync-hub.mjs [feed.json]
// એપ પોતે ખૂલે ત્યારે પણ તરત લાવે (js/live.js); આ script ફાઇલ અને Google માટેનાં અલગ પેજ માટે. તર્ક: js/hubmerge.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { FEED_URL, merge, mergeUpdates, mergeHelplines, mergeDhyan, mergeEssentials, mergeCenters } from '../js/hubmerge.js';
export * from '../js/hubmerge.js';

// ---------- ફાઇલ સાથે ચલાવવું ----------
const same = (a, b) => JSON.stringify({ ...a, updatedOn: '' }) === JSON.stringify({ ...b, updatedOn: '' });

async function main() {
  const at = (f) => new URL('../data/' + f, import.meta.url);
  const read = (f) => JSON.parse(readFileSync(at(f)));
  const arg = process.argv[2];
  let feed;
  if (arg) feed = JSON.parse(readFileSync(arg));
  else {
    // redirect: 'manual' — લોગિન પેજ પર મોકલે (જૂનું deploy) તો એ પણ "જવાબ નહીં" ગણાય.
    // ?t= : Digital Hub નું CDN જવાબ 15 મિનિટ રાખે છે — સેવ પછી તરત ચાલે ત્યારે જૂનું ન આવે એટલે દર વખતે તાજું.
    const res = await fetch(`${FEED_URL}?t=${Date.now()}`, { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }).catch(() => null);
    feed = res && res.ok ? await res.json().catch(() => null) : null;
    if (!feed) {
      console.log(`Digital Hub એ સાચો જવાબ ન આપ્યો (${res ? res.status : 'નેટ'}). કંઈ બદલ્યું નથી.`);
      return;
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  let changed = 0;
  // "આજે શું નવું" અને ફોન નંબર પણ અલગ: યોજનાની રોક એમને ન અટકાવે.
  for (const [f, fn, key] of [['updates.json', mergeUpdates, 'updates'], ['helplines.json', mergeHelplines, 'helplines'], ['dhyan.json', mergeDhyan, 'items'], ['centers.json', mergeCenters, 'centers']]) {
    const before = read(f);
    const after = fn(feed, before);
    if (!after) continue;
    console.log(`Digital Hub: ${{ updates: 'આજે શું નવું', helplines: 'ફોન નંબર', items: 'ધ્યાન રાખો', centers: 'સેન્ટર' }[key]} ${after[key].length}`);
    if (same(after, before)) continue;
    writeFileSync(at(f), JSON.stringify({ ...after, updatedOn: today }, null, 2) + '\n');
    changed++;
  }
  const now = { schemes: read('schemes.json'), documents: read('documents.json'), events: read('events.json') };
  const out = merge(feed, now);
  // જરૂરી દસ્તાવેજ: આ વખતે જાણકારમાં રહેનારાં કાર્ડ સામે (કાર્ડ ન બદલાય તો હાલનાં).
  const cards = out.skip ? now : out;
  const cardIds = new Set([...cards.schemes.schemes, ...cards.documents.documents].map((c) => c.id));
  const esBefore = read('essentials.json');
  // Digital Hub માં સેવ ન થયું હોય ત્યારે પણ બંધ થયેલું કાર્ડ જાણકારની યાદીમાંથી જાય.
  const es =
    mergeEssentials(feed, esBefore, cardIds) ??
    mergeEssentials({ essentials: esBefore }, esBefore, cardIds);
  if (es) {
    console.log(`Digital Hub: જરૂરી દસ્તાવેજ ${es.all.length} + ${Object.keys(es.roles).length} વર્ગ`);
    if (!same(es, esBefore)) {
      writeFileSync(at('essentials.json'), JSON.stringify({ ...es, updatedOn: today }, null, 2) + '\n');
      changed++;
    }
  }
  if (out.skip) {
    console.log(out.skip, changed ? '(આજે શું નવું / ફોન નંબર / જરૂરી દસ્તાવેજ બદલાયા)' : '');
    return;
  }
  for (const f of ['schemes', 'documents', 'events']) {
    if (same(out[f], now[f])) continue;
    writeFileSync(at(f + '.json'), JSON.stringify({ ...out[f], updatedOn: today }, null, 2) + '\n');
    changed++;
  }
  out.notes.forEach((n) => console.log('•', n));
  const c = out.counts;
  console.log(`Digital Hub: યોજના ${c.schemes}, દસ્તાવેજ ${c.documents}, પ્રસંગ ${c.events} · ${changed ? `${changed} ફાઇલ બદલાઈ` : 'નવું કંઈ નથી'}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
