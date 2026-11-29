// જાણકાર સાથી (js/sathi.js) ની ચકાસણી: સવાલ → સાચું કાર્ડ અને સાચો પ્રકાર.
// ચલાવો: node scripts/test-sathi.mjs   (90 % થી ઓછા સાચા = FAIL)
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../js/options.js';
import { buildIndex, answer, tokens, wordMatch } from '../js/sathi.js';

const read = (f) => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)));
const { schemes } = read('schemes.json');
const { documents, groups } = read('documents.json');
const ix = buildIndex({
  items: [...schemes, ...documents],
  events: read('events.json').events,
  helplines: read('helplines.json').helplines,
  dhyan: read('dhyan.json').items,
  categories: CATEGORIES,
  groups,
});

// [સવાલ, પ્રકાર, કાર્ડ / વર્ગ / નંબર (વૈકલ્પિક), પૂછેલો ભાગ (વૈકલ્પિક), ctx]
const CASES = [
  ['નમસ્તે', 'greet'],
  ['kem cho', 'greet'],
  ['આભાર', 'thanks'],
  ['ગંગા સ્વરૂપા યોજનામાં શું પુરાવા જોઈએ?', 'pick', '', 'docs'],
  ['ganga swarupa purava', 'pick', '', 'docs'],
  ['વિધવા સહાય', 'cat', 'vidhva'],
  ['વૃદ્ધ પેન્શન કોને મળે', 'item', 'vrudh-pension', 'who'],
  ['vrudh pension ketla rupiya male', 'item', 'vrudh-pension', 'benefit'],
  ['આવકનો દાખલો ક્યાં કઢાવવો', 'item', 'income-certificate', 'where'],
  ['aavak no dakhlo', 'item', 'income-certificate'],
  ['આવકના દાખલાની ફી', 'item', 'income-certificate', 'fee'],
  ['રેશનકાર્ડમાં નામ ઉમેરવું', 'item', 'ration-card'],
  ['ration card', 'item', 'ration-card'],
  ['આયુષ્માન કાર્ડ', 'item', 'ayushman-pmjay-ma'],
  ['ayushman card ma shu joie', 'item', 'ayushman-pmjay-ma', 'docs'],
  ['pm kisan', 'item', 'pm-kisan'],
  ['પીએમ કિસાનનો હપ્તો', 'item', 'pm-kisan'],
  ['ખેડૂત માટે કઈ યોજના છે', 'cat', 'khedut'],
  ['khedut mate yojana', 'cat', 'khedut'],
  ['વિદ્યાર્થી', 'cat', 'vidyarthi'],
  ['student scholarship', 'item', 'digital-gujarat-scholarship'],
  ['વ્હાલી દીકરી', 'item', 'vhali-dikri'],
  ['vahli dikri yojana labh', 'item', 'vhali-dikri', 'benefit'],
  ['કુંવરબાઈનું મામેરું', 'item', 'kunvarbai-nu-mameru'],
  ['જન્મનો દાખલો', 'item', 'birth-certificate'],
  ['મરણનો દાખલો કોણ કઢાવી શકે', 'item', 'death-certificate', 'who'],
  ['pan card', 'item', 'pan-card'],
  ['pan aadhaar link', 'item', 'pan-aadhaar-link'],
  ['ચૂંટણી કાર્ડ', 'item', 'voter-id'],
  ['7/12 ની નકલ', 'item', 'satbar-8a'],
  ['ujjwala gas', 'item', 'pm-ujjwala'],
  ['મફત ગેસ કનેક્શન', 'item', 'pm-ujjwala'],
  ['સોલર પંપ', 'item', 'pm-kusum'],
  ['mudra loan', 'item', 'mudra-loan'],
  ['ઇ-શ્રમ કાર્ડ', 'item', 'e-shram-card'],
  ['લગ્ન', 'event', 'lagna'],
  ['પોલીસ', 'help', '112'],
  ['એમ્બ્યુલન્સ નંબર', 'help', '108'],
  ['108', 'help', '108'],
  ['ambulance number', 'help', '108'],
  ['પશુ ડોક્ટર નંબર', 'help', '1962'],
  ['હેલ્પલાઇન નંબર', 'help'],
  ['કોઈ OTP માંગે છે', 'fraud'],
  ['fraud thay to shu karvu', 'fraud'],
  ['ઘર બનાવવા સહાય', 'pick'],
  ['ભરતી ફોર્મ', 'item', 'ojas'],
  ['મફત સારવાર', 'item', 'ayushman-pmjay-ma'],
  ['ayushman card kone male', 'item', 'ayushman-pmjay-ma', 'who'],
  ['passport fee', 'item', 'passport', 'fee'],
  ['વિધવા પેન્શન ના પુરાવા', 'item', 'ganga-swarupa-sahay', 'docs'],
  ['મારા પૈસા કપાઈ ગયા', 'fraud'],
  ['ઝેરોક્ષ', 'faq', 'operator'],
  // એપ વિશે
  ['તમારું નામ શું છે?', 'faq', 'name'],
  ['tamaru nam shu che', 'faq', 'name'],
  ['તમે કોણ છો', 'faq', 'name'],
  ['તમે શું કામ કરો છો', 'faq', 'work'],
  ['tame shu madad kari sako', 'faq', 'work'],
  ['શું તમે AI છો?', 'faq', 'ai'],
  ['આ એપનો માલિક કોણ છે', 'faq', 'owner'],
  ['app koni che malik', 'faq', 'owner'],
  ['સંપર્ક કેવી રીતે કરવો', 'faq', 'contact'],
  ['email', 'faq', 'contact'],
  ['સૂચન આપવું છે', 'faq', 'suggest'],
  ['એપ મફત છે?', 'faq', 'free'],
  ['આ સરકારી એપ છે?', 'faq', 'govt'],
  ['મારું ફોર્મ ભરી આપો', 'faq', 'apply'],
  ['મારી અરજીનું સ્ટેટસ', 'faq', 'status'],
  ['માહિતી સાચી છે?', 'faq', 'trust'],
  ['app share kevi rite karvi', 'faq', 'share'],
  ['play store', 'faq', 'install'],
  ['નવી યોજના', 'faq', 'news'],
  ['અક્ષર મોટા કરવા', 'faq', 'look'],
  ['english ma', 'faq', 'language'],
  ['આવજો', 'faq', 'bye'],
  // એપ શબ્દ સાથે પણ યોજનાનો સવાલ FAQ નહીં
  ['મફત ગેસ', 'item', 'pm-ujjwala'],
  ['રેશનકાર્ડમાં નામ', 'item', 'ration-card'],
  ['આવકના દાખલાની ફી', 'item', 'income-certificate', 'fee'],
  ['pincode', 'none'],
  ['asdf qwer', 'none'],
  // નવરાશના / સામાન્ય સવાલ (29/11/26)
  ['કેમ?', 'small', 'why'],
  ['શા માટે', 'small', 'why'],
  ['કોણ', 'small', 'why'],
  ['તમારી ઉંમર કેટલી', 'small', 'age'],
  ['તમે ક્યાં રહો છો', 'small', 'home'],
  ['tame majama', 'small', 'feel'],
  ['એક જોક સંભળાવો', 'small', 'joke'],
  ['અત્યારે કેટલા વાગ્યા', 'small', 'time'],
  ['આજે કઈ તારીખ છે', 'small', 'time'],
  ['વરસાદ', 'small', 'weather'],
  ['ક્રિકેટ સ્કોર', 'small', 'fun'],
  ['મને બહુ ભૂખ લાગી', 'small', 'food'],
  ['મને કંટાળો આવે છે', 'small', 'sad'],
  ['મારે મરી જવું છે', 'small', 'care'],
  ['તું ગાંડો છે', 'small', 'rude'],
  ['i love you', 'small', 'love'],
  ['હા', 'small', 'ack'],
  ['hmm', 'small', 'ack'],
  ['સરસ', 'small', 'nice'],
  ['test', 'small', 'test'],
  ['kem cho', 'greet'],
  ['વરસાદથી પાક નુકસાન સહાય', 'item', 'pak-nuksan-sahay'],
  // આગળનો સવાલ: છેલ્લું કાર્ડ યાદ
  ['એના પુરાવા?', 'item', 'vrudh-pension', 'docs', { lastId: 'vrudh-pension' }],
  ['fee ketli', 'item', 'income-certificate', 'fee', { lastId: 'income-certificate' }],
  ['ક્યાં અરજી કરવી', 'item', 'pm-kisan', 'where', { lastId: 'pm-kisan' }],
];

const idOf = (r) => (r.type === 'faq' || r.type === 'small' ? r.id : r.item ? r.item.id : r.cat ? r.cat.id : r.event ? r.event.id : r.helplines && r.helplines.length === 1 ? String(r.helplines[0].number) : '');
let ok = 0;
const bad = [];
for (const [q, type, id, intent, ctx] of CASES) {
  const r = answer(ix, q, ctx || {});
  const pass = r.type === type && (!id || idOf(r) === id || (type === 'event' && r.event && r.event.id.includes(id))) && (!intent || (r.intents || []).includes(intent));
  if (pass) ok++;
  else bad.push(`  ✗ "${q}" → ${r.type} ${idOf(r)} [${(r.intents || []).join(',')}]${r.items ? ' {' + r.items.map((s) => s.id).join(', ') + '}' : ''}   (જોઈએ: ${type} ${id || ''} ${intent || ''})`);
}

// નાના નિયમ
const unit = [
  [wordMatch('ખેડુતો', 'ખેડુત') === 0.8, 'prefix'],
  [wordMatch('pin', 'pincode') === 0, 'ટૂંકો અંગ્રેજી શબ્દ prefix નહીં'],
  [tokens('વૃદ્ધ પેન્શન').join(' ') === tokens('વૃધ્ધ પેન્સન').join(' ') || wordMatch(tokens('પેન્શન')[0], tokens('પેન્સન')[0]) > 0, 'ટાઇપની ભૂલ'],
  [tokens('૧૦૮')[0] === '108', 'ગુજરાતી આંકડા'],
];
const unitBad = unit.filter(([v]) => !v).map(([, n]) => '  ✗ ' + n);

const pct = Math.round((ok / CASES.length) * 100);
console.log(`જાણકાર સાથી: ${ok} / ${CASES.length} સાચા (${pct} %), નાના નિયમ ${unit.length - unitBad.length} / ${unit.length}`);
if (bad.length) console.log(bad.join('\n'));
if (unitBad.length) console.log(unitBad.join('\n'));
const pass = pct >= 90 && !unitBad.length;
console.log(pass ? 'PASS' : 'FAIL');
process.exit(pass ? 0 : 1);
