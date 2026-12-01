// જાણકાર સાથી (યુઝર 29/11/26): ચેટ જેવો, એઆઈ વગર, ખર્ચ ₹0, નેટ વગર ચાલે.
// જવાબ ફક્ત આપણાં કાર્ડમાંથી (યોજના, દસ્તાવેજ, પ્રસંગ, ફોન નંબર, ધ્યાન રાખો) — કંઈ "બનાવતો" નથી.
// સવાલ ફોનની બહાર ક્યાંય જતો નથી (સર્વર, analytics કંઈ નહીં).
// આ ફાઇલમાં DOM કે import નથી, એટલે scripts/test-sathi.mjs સીધી ચકાસી શકે.

// ---------- અક્ષર સરખા કરવા ----------
// ગુજરાતી: ી=િ, ૂ=ુ, ં / ઁ / ્ / ઼ કાઢવા, ૦-૯ → 0-9. અંગ્રેજી લિપિ: aa=a, ee=i, oo=u, w=v, z=j, sh=s, ph=f, બેવડા અક્ષર એક.
const GU_DIGITS = '૦૧૨૩૪૫૬૭૮૯';
export function normalize(text) {
  let t = String(text || '').toLowerCase();
  t = t.replace(/[૦-૯]/g, (d) => String(GU_DIGITS.indexOf(d)));
  t = t.replace(/ી/g, 'િ').replace(/ૂ/g, 'ુ').replace(/ઈ/g, 'ઇ').replace(/ઊ/g, 'ઉ').replace(/[ંઁ઼્]/g, '').replace(/ૅ/g, 'ે').replace(/ૉ/g, 'ો');
  t = t.replace(/[‐-―]/g, ' ');
  return t;
}
const romanKey = (w) =>
  w.replace(/sh/g, 's').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1').replace(/h(?=[^aeiou]|$)/g, '');

// ગુજરાતી વિભક્તિ: "આવકના" = "આવકનો" = "આવક", "દાખલાની" = "દાખલો" (બંને બાજુ સરખું કાપવું)
const SUFFIX = ['માં', 'મા', 'થિ', 'નિ', 'નો', 'નુ', 'ના', 'ને', 'એ'];
const VOWEL_END = /[ાિુેૈોૌ]$/;
export function stem(w) {
  if (/^[a-z0-9]+$/.test(w)) return w;
  let t = w;
  for (const x of SUFFIX) if (t.length - x.length >= 3 && t.endsWith(x)) { t = t.slice(0, -x.length); break; }
  if (t.length >= 4 && VOWEL_END.test(t)) t = t.slice(0, -1);
  return t;
}

/** શબ્દો: ગુજરાતી, a-z, 0-9 (બાકી બધું ખાલી જગ્યા) */
export function tokens(text) {
  return normalize(text)
    .split(/[^઀-૿a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (/^[a-z]+$/.test(w) ? romanKey(w) : SAME[w] || stem(w)));
}
// ગુજરાતી લિપિમાં લખેલા અંગ્રેજી ટૂંકા શબ્દ
const SAME = { પિએમ: 'pm', પિ: 'p', એમ: 'm', આઇડિ: 'id', કેવાયસિ: 'kyc', ઇકેવાયસિ: 'ekyc' };

// ---------- બે લિપિ વચ્ચે ("pension" ⇄ "પેન્શન", "hapto" ⇄ "હપ્તો"): ફક્ત વ્યંજનનું હાડપિંજર ----------
const GU_CONS = { ક: 'k', ખ: 'k', ગ: 'g', ઘ: 'g', ચ: 'c', છ: 'c', જ: 'j', ઝ: 'j', ટ: 't', ઠ: 't', ડ: 'd', ઢ: 'd', ણ: 'n', ત: 't', થ: 't', દ: 'd', ધ: 'd', ન: 'n', પ: 'p', ફ: 'f', બ: 'b', ભ: 'b', મ: 'm', ય: 'y', ર: 'r', લ: 'l', ળ: 'l', વ: 'v', શ: 's', ષ: 's', સ: 's', હ: 'h', 'ૃ': 'r', ઋ: 'r' };
const skelCache = new Map();
function skeleton(w) {
  if (skelCache.has(w)) return skelCache.get(w);
  let c;
  if (/^[a-z0-9]+$/.test(w)) {
    c = w.replace(/x/g, 'ks').replace(/q/g, 'k').replace(/([kgcjtdpb])h/g, '$1').replace(/[aeiou]/g, '');
  } else {
    c = [...w].map((ch) => GU_CONS[ch] || '').join('');
  }
  c = c.replace(/[nm](?=[^nmaeiouy])/g, '').replace(/(.)\1+/g, '$1');
  skelCache.set(w, c);
  return c;
}
const ascii = (w) => /^[a-z0-9]+$/.test(w);

// ---------- સવાલનો પ્રકાર ----------
// શબ્દ normalize + tokens પછીના રૂપમાં (એટલે "પુરાવો" અને "પુરાવા" બંને prefix થી મળે)
const raw = (list) => list.map((w) => tokens(w).join(' ')).filter(Boolean);
const INTENTS = {
  docs: raw(['પુરાવા', 'પુરાવો', 'દસ્તાવેજ', 'ડોક્યુમેન્ટ', 'ડોક્યુમેન્ટસ', 'કાગળ', 'કાગળિયાં', 'જોઈએ', 'જોઇએ', 'જરૂરી', 'purava', 'puravo', 'document', 'documents', 'doc', 'docs', 'kagal', 'kagad', 'joie', 'joiye', 'joiae', 'jaruri', 'jaruri']),
  who: raw(['કોને', 'કોણ', 'લાયક', 'લાયકાત', 'પાત્રતા', 'શરત', 'શરતો', 'ઉંમર', 'આવક મર્યાદા', 'kone', 'kon', 'kaun', 'layak', 'layakat', 'eligibility', 'eligible', 'patrata', 'sarat', 'umar']),
  benefit: raw(['લાભ', 'ફાયદો', 'ફાયદા', 'કેટલા', 'કેટલી', 'કેટલું', 'રકમ', 'રૂપિયા', 'પૈસા', 'સહાય કેટલી', 'labh', 'fayda', 'fayado', 'ketla', 'ketli', 'ketlu', 'rakam', 'rupiya', 'paisa', 'amount', 'benefit']),
  fee: raw(['ફી', 'ફિ', 'ખર્ચ', 'ચાર્જ', 'fee', 'fees', 'fi', 'kharch', 'charge']),
  validity: raw(['માન્યતા', 'વેલિડિટી', 'validity', 'manyata']),
  date: raw(['તારીખ', 'ક્યારે', 'છેલ્લી', 'છેલ્લો', 'મુદત', 'tarikh', 'tarik', 'kyare', 'date', 'last', 'mudat']),
  where: raw(['ક્યાં', 'ક્યા', 'અરજી', 'ઓનલાઇન', 'વેબસાઇટ', 'સાઇટ', 'કચેરી', 'ઓફિસ', 'પોર્ટલ', 'કેવી', 'રીતે', 'કઢાવવો', 'કઢાવવું', 'કાઢવો', 'kya', 'kyan', 'kyathi', 'arji', 'online', 'website', 'site', 'office', 'kacheri', 'portal', 'apply', 'kevi', 'rite', 'kadhavvo', 'kadhvo']),
};
const FRAUD = raw(['કપાઈ', 'કપાયા', 'kapai', 'kapaya', 'ફ્રોડ', 'છેતરપિંડી', 'છેતરાયા', 'ઠગાઈ', 'otp', 'ઓટીપી', 'પિન', 'એજન્ટ', 'લાંચ', 'fraud', 'froad', 'chetarpindi', 'thagai', 'agent', 'pin', 'lanch', 'scam', 'સ્કેમ']);
const HELP_WORDS = raw(['નંબર', 'નમ્બર', 'હેલ્પલાઇન', 'ફોન', 'કોલ', 'ઇમરજન્સી', 'number', 'helpline', 'phone', 'call', 'emergency']);
// નંબર વગર પણ ઇમરજન્સી સમજાય એવા શબ્દ → હેલ્પલાઇન નંબર
const HELP_SYN = {
  112: raw(['પોલીસ', 'ફાયર', 'આગ', 'અકસ્માત', 'police', 'fire', 'aag', 'accident']),
  108: raw(['એમ્બ્યુલન્સ', 'ambulance', 'ambulans']),
  1930: raw(['સાયબર', 'cyber', 'saibar']),
  181: raw(['અભયમ', 'મહિલા હેલ્પલાઇન', 'abhayam', 'mahila']),
  1098: raw(['બાળ હેલ્પલાઇન', 'child', 'bal']),
  14567: raw(['વડીલ', 'એલ્ડર', 'vadil', 'elder']),
  104: raw(['ડૉક્ટર', 'ડોક્ટર', 'આરોગ્ય સલાહ', 'doctor', 'daktar']),
  14416: raw(['તણાવ', 'ટેન્શન', 'માનસ', 'tension', 'tanav', 'manas']),
  18001801551: raw(['કિસાન કોલ', 'ખેતી સલાહ', 'kisan call']),
  1962: raw(['પશુ', 'ઢોર', 'pashu', 'dhor']),
};
const HELP_ONLY = new Set(raw(['પોલીસ', 'ફાયર', 'આગ', 'એમ્બ્યુલન્સ', 'police', 'fire', 'ambulance', 'ambulans', 'સાયબર', 'cyber']));
const GREET = raw(['નમસ્તે', 'નમસ્કાર', 'જય', 'શ્રી', 'કૃષ્ણ', 'હાય', 'હેલો', 'કેમ', 'છો', 'hi', 'hello', 'helo', 'namaste', 'namaskar', 'jai', 'jay', 'shree', 'shri', 'krishna', 'kem', 'cho', 'hey']);
const THANKS = raw(['આભાર', 'ધન્યવાદ', 'થેંક્સ', 'થેન્ક્યુ', 'thanks', 'thank', 'thanku', 'thankyou', 'aabhar', 'abhar', 'dhanyavad', 'ok', 'okay']);
// ચોક્કસ વસ્તુ ન બતાવે એવા શબ્દ (પ્રકાર સિવાયના)
const FILLER = new Set(
  raw([
    'શું', 'છે', 'છ', 'મને', 'મારે', 'મારી', 'મારો', 'મારું', 'અમારે', 'આ', 'એ', 'એના', 'એની', 'એનો', 'એનું', 'તેના', 'તેની', 'ની', 'નો', 'નું', 'ના', 'માં', 'માટે', 'મળે', 'મળશે', 'મળી', 'શકે',
    'કઈ', 'કયા', 'કયો', 'કયું', 'કઇ', 'અને', 'કે', 'તો', 'હોય', 'છું', 'હું', 'અમે', 'કરવી', 'કરવો', 'કરવું', 'કરવા', 'કરું', 'કરાય', 'થાય', 'જાય', 'પણ', 'વિશે', 'વિષે', 'કરો', 'આપવું', 'આપવો', 'આપવી', 'કોની', 'કોનું', 'કોનો', 'માહિતી', 'જણાવો', 'બતાવો', 'કહો', 'આપો', 'કંઈ', 'કોઈ', 'બધી', 'બધા', 'યાદી', 'ફોર્મ',
    'shu', 'su', 'che', 'chhe', 'mane', 'mare', 'mari', 'maro', 'aa', 'e', 'ena', 'eni', 'eno', 'enu', 'ni', 'no', 'nu', 'na', 'ma', 'mate', 'male', 'malse', 'mali', 'sake', 'kai', 'kaya', 'kayo', 'ane', 'ke', 'to', 'hoy', 'chu', 'hu', 'ame', 'karvi', 'karvo', 'karvu', 'thay', 'vise', 'karo', 'apvu', 'apvo', 'apvi', 'koni', 'konu', 'kono', 'mahiti', 'janavo', 'batavo', 'kaho', 'apo', 'koi', 'badhi', 'badha', 'list', 'form',
    'please', 'plz', 'pls', 'what', 'how', 'is', 'the', 'for', 'of', 'me', 'my', 'i',
  ])
);
// ઘણાં કાર્ડમાં આવતા શબ્દ: ગુણ ઓછા (IDF થી પણ ઘટે છે, પણ એકલા હોય ત્યારે ચોક્કસ ન ગણવા)
const WEAK = new Set(raw(['યોજના', 'સહાય', 'કાર્ડ', 'દાખલો', 'પ્રમાણપત્ર', 'નોંધણી', 'લોન', 'yojana', 'sahay', 'card', 'dakhlo', 'pramanpatra', 'nondhani', 'loan', 'navu', 'નવું']));

// વર્ગ માટે બીજા શબ્દ (options.js ના CATEGORIES id)
const CAT_SYN = {
  samanya: raw(['સામાન્ય', 'samanya', 'common']),
  khedut: raw(['ખેડૂત', 'ખેડુત', 'ખેતી', 'કિસાન', 'khedut', 'kheti', 'kisan', 'farmer', 'farmers']),
  vidyarthi: raw(['વિદ્યાર્થી', 'વિદ્યાર્થિની', 'સ્ટુડન્ટ', 'ભણતર', 'vidyarthi', 'student', 'students', 'bhantar']),
  yuvan: raw(['બેરોજગાર', 'યુવાન', 'યુવા', 'નોકરી', 'રોજગાર', 'berojgar', 'yuvan', 'yuva', 'nokri', 'naukri', 'job', 'rojgar']),
  mata: raw(['સગર્ભા', 'ગર્ભવતી', 'માતા', 'sagarbha', 'garbhvati', 'pregnant', 'mata']),
  vali: raw(['માતાપિતા', 'વાલી', 'બાળક', 'બાળકો', 'દીકરી', 'vali', 'balak', 'bachcha', 'dikri']),
  vrudh: raw(['વૃદ્ધ', 'વડીલ', 'સિનિયર', 'vrudh', 'vrudhdh', 'vadil', 'senior']),
  vidhva: raw(['વિધવા', 'vidhva', 'vidhava', 'widow']),
  divyang: raw(['દિવ્યાંગ', 'વિકલાંગ', 'અપંગ', 'divyang', 'viklang', 'handicap', 'apang']),
  shikshak: raw(['શિક્ષક', 'ટીચર', 'shikshak', 'teacher']),
  vepari: raw(['વેપારી', 'દુકાનદાર', 'દુકાન', 'ધંધો', 'વેપાર', 'vepari', 'dukan', 'dhandho', 'vepar', 'business']),
};

// એક જ વસ્તુના બીજા શબ્દ: સવાલમાં હોય તો આ શબ્દ પણ શોધવા
const TOPIC = Object.fromEntries(
  [
    [['ઘર', 'મકાન', 'ghar', 'makan', 'house'], ['આવાસ', 'awas']],
    [['લેડીઝ', 'મહિલા', 'બહેન', 'બહેનો', 'સ્ત્રી', 'ladies', 'mahila', 'women', 'ben'], ['મહિલા', 'mahila', 'women']],
    [['ભરતી', 'bharti', 'bharati'], ['ojas', 'ભરતી']],
    [['દવાખાનું', 'હોસ્પિટલ', 'સારવાર', 'dvakhanu', 'hospital', 'sarvar', 'ilaj', 'ઇલાજ'], ['આયુષ્માન', 'ayushman', 'hospital']],
    [['લાઇટ', 'વીજળી', 'light', 'vijli', 'bijli'], ['વીજળી', 'vij', 'light']],
    [['ગાય', 'ભેંસ', 'ઢોર', 'gay', 'bhens', 'dhor'], ['પશુ', 'pashu']],
  ].flatMap(([from, to]) => raw(from).map((w) => [w, raw(to)]))
);

// ---------- શબ્દ મેળવવા ----------
function editOne(a, b) {
  // ફક્ત એક અક્ષરનો ફરક (ઉમેરો / કાઢો / બદલો)
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) (i++, j++);
    else {
      if (++diff > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else (i++, j++);
    }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}
/** 1 = સરખો, 0.8 = શરૂઆત સરખી ("ખેડૂતો", "પેન્શનમાં"), 0.7 / 0.6 = બીજી લિપિ કે એક અક્ષરની ભૂલ, 0 = નહીં */
export function wordMatch(q, w) {
  if (q === w) return 1;
  const qa = ascii(q), wa = ascii(w);
  if (qa !== wa) {
    // બીજી લિપિ: વ્યંજન સરખા (ઓછામાં ઓછા 3)
    const a = skeleton(q), b = skeleton(w);
    if (a.length >= 3 && a === b) return 0.7;
    if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.5;
    return 0;
  }
  // અંગ્રેજી લિપિમાં ટૂંકા શબ્દ ("pan", "pin", "kon") ફક્ત પૂરા સરખા — નહીં તો "pin" = "pincode"
  const minP = qa ? 4 : 3;
  // ટૂંકા શબ્દની પાછળ ઘણું લાગે તો બીજો શબ્દ ("ઝેર" ≠ "ઝેરોક્ષ")
  const short = Math.min(q.length, w.length);
  if (short >= minP && (Math.abs(q.length - w.length) <= 2 || short >= 4) && (w.startsWith(q) || q.startsWith(w))) return 0.8;
  if (q.length >= 5 && w.length >= 5 && editOne(q, w)) return 0.6;
  return 0;
}
// પ્રકાર / ફ્રોડ / નંબરના શબ્દ: સરખો, અથવા સવાલના શબ્દની શરૂઆત ("પુરાવાઓ"), ઊલટું નહીં ("vali" ≠ "validity")
const listHit = (q, w) => q === w || (q.length > w.length && w.length >= (ascii(w) ? 4 : 3) && q.startsWith(w));
const hasAny = (qt, list) => qt.some((q) => list.some((w) => w.split(' ').length === 1 && listHit(q, w)));
// બે શબ્દના શબ્દસમૂહ ("આરોગ્ય સલાહ") સવાલમાં સાથે હોય
const hasPhrase = (qt, list) => list.some((p) => {
  const ps = p.split(' ');
  if (ps.length < 2) return false;
  return ps.every((x) => qt.some((q) => listHit(q, x)));
});
const intentWord = (q) => Object.values(INTENTS).some((l) => l.some((w) => w.split(' ').length === 1 && listHit(q, w)));

// ---------- એપ વિશેના સામાન્ય સવાલ (યુઝર 29/11/26): નામ, કામ, સંપર્ક, સૂચન, માલિક… ----------
// દરેક: [id, શબ્દ / શબ્દસમૂહ, "તમે / એપ" શબ્દ સાથે જ?]. શબ્દસમૂહના બધા શબ્દ સવાલમાં હોવા જોઈએ. ક્રમ = પહેલું ચોક્કસ ("માલિક કોણ" = માલિક, નામ નહીં).
const YOU = raw(['તમે', 'તમારું', 'તમારી', 'તમારો', 'તમને', 'તમારા', 'તું', 'તારું', 'તારી', 'તને', 'આપ', 'આપનું', 'એપ', 'એપનું', 'એપની', 'એપમાં', 'એપ્લિકેશન', 'જાણકાર', 'સાથી', 'બોટ',
  'tame', 'tamaru', 'tamari', 'tamne', 'tu', 'taru', 'tane', 'aap', 'apnu', 'you', 'your', 'app', 'application', 'jankar', 'janakar', 'sathi', 'bot']);
const FAQ = [
  ['ai', ['એઆઈ', 'ai', 'રોબોટ', 'robot', 'માણસ', 'manas', 'human', 'chatgpt', 'gpt', 'ગુગલ', 'google'], false],
  ['owner', ['માલિક', 'malik', 'owner', 'બનાવી', 'બનાવનાર', 'banavi', 'banavnar', 'developer', 'કંપની', 'company', 'krupa', 'કૃપા', 'પ્રકાશક'], false],
  ['contact', ['સંપર્ક', 'sampark', 'contact', 'ઈમેલ', 'ઇમેલ', 'email', 'mail', 'gmail'], false],
  ['suggest', ['સૂચન', 'suchan', 'suggestion', 'ફરિયાદ', 'fariyad', 'complaint', 'feedback', 'ભૂલ જણાવવી', 'ભૂલ', 'bhul'], false],
  ['free', ['મફત', 'mafat', 'free', 'ચાર્જ', 'charge', 'પૈસા લાગે', 'paisa lage', 'રૂપિયા લાગે'], true],
  ['govt', ['સરકારી', 'sarkari', 'government', 'govt', 'સરકારની', 'sarkar'], true],
  ['apply', ['ભરી આપો', 'કરી આપો', 'કરી આપશો', 'ભરી આપશો', 'bhari apo', 'kari apo', 'kari apso', 'bhari apso', 'કઢાવી આપો', 'kadhavi apo', 'ક્યાં ભરાવવું', 'ક્યાં ભરાવું', 'kya bharavu', 'kya bharavvu', 'નજીક સેન્ટર', 'નજીકનું સેન્ટર', 'સેવા કેન્દ્ર', 'jan seva kendra', 'online dukan', 'ઓનલાઇન દુકાન'], false],
  ['status', ['સ્ટેટસ', 'status', 'મંજૂર', 'manjur', 'approve', 'approved', 'શું થયું', 'su thayu', 'shu thayu'], false],
  ['trust', ['સાચી', 'સાચું', 'sachi', 'sachu', 'ભરોસો', 'bharoso', 'વિશ્વાસ', 'vishvas', 'ખોટી', 'khoti', 'source'], false],
  ['privacy', ['ગોપનીયતા', 'privacy', 'ડેટા', 'data', 'સુરક્ષિત', 'safe', 'સેફ'], true],
  ['share', ['શેર', 'share', 'મોકલવી', 'મોકલું', 'moklu', 'moklvi', 'મિત્રો', 'mitro'], true],
  ['install', ['ઇન્સ્ટોલ', 'install', 'ડાઉનલોડ', 'download', 'પ્લે સ્ટોર', 'play store', 'playstore'], false],
  ['news', ['નવી યોજના', 'નવું શું', 'navi yojana', 'navu shu', 'new', 'latest', 'આજે શું નવું'], false],
  ['saved', ['સેવ', 'save', 'saved'], false],
  ['offline', ['ઇન્ટરનેટ', 'internet', 'નેટ વગર', 'net vagar', 'offline', 'ઓફલાઇન'], false],
  ['language', ['અંગ્રેજી', 'english', 'હિન્દી', 'hindi', 'ભાષા', 'bhasha', 'language'], false],
  ['look', ['અક્ષર', 'akshar', 'font', 'ઝૂમ', 'zoom', 'ડાર્ક', 'dark', 'મોટા અક્ષર', 'દેખાવ', 'dekhav'], false],
  ['operator', ['vce', 'csc', 'ઓપરેટર', 'operator', 'digital hub', 'doc hub', 'ઝેરોક્ષ', 'xerox', 'ડિજિટલ હબ'], false],
  ['work', ['કામ', 'મદદ', 'kam', 'madad', 'help', 'work', 'વાપરવી', 'વાપરવું', 'vaparvi', 'vaparvu', 'use', 'શકો', 'sako', 'pucu', 'પૂછું', 'પૂછવું', 'puchvu'], true],
  ['name', ['નામ', 'કોણ', 'nam', 'name', 'kon', 'who'], true],
  ['bye', ['બાય', 'bye', 'આવજો', 'avjo', 'ટાટા', 'tata'], false],
].map(([id, words, needYou]) => [id, words.map((w) => tokens(w)), needYou]);
const FAQ_WORDS = FAQ.flatMap(([, ws]) => ws.flat());

/** એપ વિશેનો સવાલ? → id. બીજો કોઈ ચોક્કસ શબ્દ બચે ("આવકના દાખલાની ફી") તો નહીં. */
export function faqOf(qt) {
  const you = qt.some((q) => YOU.some((w) => listHit(q, w)));
  const hits = FAQ.filter(([, ws, needYou]) => (!needYou || you) && ws.some((p) => p.length && p.every((x) => qt.some((q) => listHit(q, x)))));
  if (!hits.length) return '';
  const left = qt.filter((q) => !FILLER.has(q) && !WEAK.has(q) && !intentWord(q) && !YOU.some((w) => listHit(q, w)) && !FAQ_WORDS.some((w) => listHit(q, w)) && !GREET.includes(q));
  return left.length ? '' : hits[0][0];
}

// ---------- નવરાશના / સામાન્ય સવાલ (યુઝર 29/11/26): "કેમ?", "ઉંમર કેટલી?", "જોક કહો", "સમય?" … ----------
// [id, શબ્દ / શબ્દસમૂહ, "તમે / એપ" સાથે જ?]. faqOf ની જેમ: બીજો ચોક્કસ શબ્દ બચે તો નહીં (એટલે "વરસાદથી નુકસાન સહાય" = યોજના).
// 'care' (જીવ જોખમ) સૌથી પહેલું અને બીજા શબ્દ હોય તો પણ.
const CARE = [['આપઘાત'], ['આત્મહત્યા'], ['suicide'], ['મરી', 'જવું'], ['મરી', 'જવુ'], ['મરવું'], ['મરવુ'], ['marvu'], ['mari', 'javu'], ['જીવવું', 'નથી'], ['jivvu', 'nathi']].map((p) => p.flatMap((w) => tokens(w)));
const SMALL = [
  ['time', ['અત્યારે સમય', 'સમય', 'ટાઇમ', 'ટાઈમ', 'વાગ્યા', 'વાગ્યો', 'time', 'samay', 'vagya', 'આજે તારીખ', 'આજની તારીખ', 'aaje tarikh', 'aje tarikh', 'વાર', 'today date', 'aaj'], false],
  ['age', ['ઉંમર', 'umar', 'age', 'વર્ષ', 'varas', 'વરસ'], true],
  ['home', ['રહો', 'રહે', 'raho', 'rahe', 'ક્યાંના', 'kyana', 'gam', 'ગામ', 'live'], true],
  ['feel', ['મજામાં', 'majama', 'મજા', 'maja', 'સારું', 'saru', 'fine', 'good', 'how are'], true],
  ['love', ['પ્રેમ', 'prem', 'love', 'ગમે', 'game', 'like', 'દોસ્ત', 'dost', 'friend', 'મિત્ર'], true],
  ['joke', ['જોક', 'jok', 'joke', 'jokes', 'મજાક', 'majak', 'ટુચકો', 'હસાવો', 'hasavo', 'વાર્તા', 'varta', 'story', 'ગીત', 'git', 'song', 'શાયરી', 'shayari'], false],
  ['weather', ['હવામાન', 'havaman', 'weather', 'વરસાદ', 'varsad', 'ગરમી', 'garmi', 'ઠંડી', 'thandi', 'તાપમાન', 'temperature'], false],
  ['fun', ['ક્રિકેટ', 'cricket', 'મેચ', 'match', 'સ્કોર', 'score', 'ફિલ્મ', 'film', 'મૂવી', 'movie', 'સિરિયલ', 'serial', 'ગેમ', 'game', 'રમત', 'ramat'], false],
  ['politics', ['રાજકારણ', 'rajkaran', 'politics', 'પાર્ટી', 'party', 'નેતા', 'neta', 'ભાજપ', 'કોંગ્રેસ', 'bjp', 'congress', 'aap party'], false],
  ['god', ['ભગવાન', 'bhagvan', 'bhagwan', 'god', 'ધર્મ', 'dharm', 'મંદિર', 'mandir'], false],
  ['food', ['ભૂખ', 'bhukh', 'જમ્યા', 'jamya', 'જમવાનું', 'jamvanu', 'ખાવાનું', 'khavanu', 'ચા', 'cha', 'chai', 'નાસ્તો', 'nasto', 'રેસીપી', 'recipe'], false],
  ['sad', ['કંટાળો', 'kantalo', 'bored', 'boring', 'એકલો', 'એકલી', 'eklo', 'ekli', 'alone', 'ઉદાસ', 'udas', 'દુઃખી', 'દુખી', 'dukhi', 'sad', 'રડવું', 'radvu'], false],
  ['rude', ['ગાંડો', 'ગાંડી', 'gando', 'pagal', 'પાગલ', 'બેકાર', 'bekar', 'ફાલતુ', 'faltu', 'બકવાસ', 'bakvas', 'bakwas', 'stupid', 'useless', 'idiot', 'બુદ્ધુ', 'buddhu', 'નકામો', 'nakamo'], false],
  ['study', ['હોમવર્ક', 'homework', 'ગણિત', 'ganit', 'maths', 'math', 'અનુવાદ', 'translate', 'નિબંધ', 'nibandh', 'essay', 'જવાબ લખો'], false],
  ['test', ['ટેસ્ટ', 'test', 'testing', 'check', 'ચેક', 'ચાલુ', 'chalu'], false],
  ['nice', ['સરસ', 'saras', 'મસ્ત', 'mast', 'nice', 'super', 'સુપર', 'વાહ', 'wah', 'wow', 'great', 'best', 'jordar', 'જોરદાર'], false],
  ['ack', ['હા', 'ha', 'haa', 'ના', 'naa', 'હમ્મ', 'hmm', 'hm', 'ઠીક', 'thik', 'બસ', 'bas', 'yes', 'no', 'acha', 'અચ્છા', 'કંઈ નહીં', 'kai nai', 'kai nahi', 'nothing'], false],
  ['why', ['કેમ', 'kem', 'શા', 'sha', 'shamate', 'શામાટે', 'why', 'kyu', 'ક્યું', 'શેના', 'shena', 'કોણ', 'kon', 'શું', 'shu', 'su', 'kya'], false],
].map(([id, words, needYou]) => [id, words.map((w) => tokens(w)), needYou]);
const SMALL_WORDS = [...SMALL.flatMap(([, ws]) => ws.flat()), ...raw(['આવે', 'આવ્યો', 'આવી', 'લાગે', 'લાગ્યું', 'થયો', 'થયું', 'થયા', 'છો', 'બહુ', 'ખૂબ', 'અત્યારે', 'હમણાં', 'આજે', 'કહો', 'કહેશો', 'સંભળાવો', 'એક', 'aave', 'ave', 'lage', 'thayu', 'bahu', 'khub', 'atyare', 'hamna', 'aaje', 'aje', 'kaho', 'ek', 'tell', 'a', 'are', 'do', 'you', 'today'])];

/** નવરાશનો / સામાન્ય સવાલ? → id. ('care' = જીવ જોખમ, બીજા શબ્દ સાથે પણ) */
export function smallOf(qt) {
  if (CARE.some((p) => p.length && p.every((x) => qt.some((q) => listHit(q, x))))) return 'care';
  const you = qt.some((q) => YOU.some((w) => listHit(q, w)));
  const hits = SMALL.filter(([, ws, needYou]) => (!needYou || you) && ws.some((p) => p.length && p.every((x) => qt.some((q) => listHit(q, x)))));
  if (!hits.length) return '';
  const left = qt.filter((q) => !FILLER.has(q) && !WEAK.has(q) && !intentWord(q) && !YOU.some((w) => listHit(q, w)) && !SMALL_WORDS.some((w) => listHit(q, w)) && !FAQ_WORDS.some((w) => listHit(q, w)) && !GREET.includes(q) && !THANKS.includes(q));
  return left.length ? '' : hits[0][0];
}

// ---------- index ----------
/**
 * data = { items: [યોજના + દસ્તાવેજ], events, helplines, dhyan, categories, groups }
 * items માં પહેલાંથી `calm` કરેલાં કાર્ડ (app.js) — અહીં ફક્ત વાંચવાનું.
 */
export function buildIndex(data) {
  const cats = data.categories || [];
  const catLabel = Object.fromEntries(cats.map((c) => [c.id, c.label]));
  const groupLabel = Object.fromEntries((data.groups || []).map((g) => [g.id, g.label]));
  const docs = (data.items || []).map((s) => {
    const strong = new Set([...tokens(s.title), ...tokens(s.words)]);
    const soft = new Set([...tokens(s.summary), ...(s.categories || []).flatMap((c) => tokens(catLabel[c])), ...tokens(groupLabel[s.group])]);
    const head = [tokens(s.title).filter((w) => !WEAK.has(w)).slice(0, 2), tokens(s.words).slice(0, 2)];
    const named = [...new Set(tokens(s.title).filter((w) => !WEAK.has(w)))];
    return { s, strong: [...strong], soft: [...soft], head, named };
  });
  // IDF: ઘણાં કાર્ડમાં આવતો શબ્દ ("યોજના") ઓછો મહત્ત્વનો
  const df = new Map();
  for (const d of docs) for (const w of new Set([...d.strong, ...d.soft])) df.set(w, (df.get(w) || 0) + 1);
  const N = docs.length || 1;
  const events = (data.events || []).map((e) => ({ e, words: [...new Set([...tokens(e.title), ...tokens(e.summary)])], title: tokens(e.title) }));
  const catWords = cats.map((c) => ({ c, words: [...new Set([...tokens(c.label), ...(CAT_SYN[c.id] || [])])] }));
  return { docs, df, N, events, catWords, helplines: data.helplines || [], dhyan: data.dhyan || [] };
}

function idf(ix, q) {
  // સવાલનો શબ્દ કાર્ડના શબ્દનો prefix પણ હોઈ શકે: સૌથી નજીકનો df
  let best = ix.df.get(q);
  if (best === undefined) {
    for (const [w, n] of ix.df) if (wordMatch(q, w) >= 0.8) best = best === undefined ? n : Math.min(best, n);
  }
  return Math.log(1 + ix.N / (best || ix.N));
}

function scoreDoc(ix, d, content) {
  let score = 0, hitStrong = 0;
  for (const q of content) {
    let m = 0;
    for (const w of d.strong) m = Math.max(m, wordMatch(q, w));
    let soft = 0;
    for (const w of d.soft) soft = Math.max(soft, wordMatch(q, w));
    const weight = idf(ix, q) * (WEAK.has(q) ? 0.35 : 1);
    if (m >= 0.7) hitStrong++;
    score += Math.max(m * 3, soft * 1.2) * weight;
  }
  if (!score) return { score, hitStrong };
  // નામની શરૂઆત સવાલની શરૂઆત જેવી ("vrudh pension" → વૃદ્ધ પેન્શન, અંત્યેષ્ટિ સહાય નહીં)
  const spec = content.filter((q) => !WEAK.has(q));
  const lead = (h) => { let n = 0; for (let i = 0; i < h.length && i < spec.length && wordMatch(spec[i], h[i]) >= 0.7; i++) n++; return n; };
  score += 1.5 * Math.max(lead(d.head[0]), lead(d.head[1]));
  // નામના કેટલા ભાગ પૂછાયા ("ઇ-શ્રમ કાર્ડ" → ઇ-શ્રમ, બાંધકામ શ્રમિક નહીં)
  if (d.named.length) score += 2 * (d.named.filter((w) => content.some((q) => wordMatch(q, w) >= 0.7)).length / d.named.length);
  return { score, hitStrong };
}

/** સવાલના ચોક્કસ શબ્દ સાથે સૌથી નજીકનાં કાર્ડ */
export function rankItems(ix, content) {
  if (!content.length) return [];
  return ix.docs
    .map((d) => ({ s: d.s, ...scoreDoc(ix, d, content) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || b.hitStrong - a.hitStrong);
}

/** સવાલમાં કયા પ્રકાર પૂછ્યા (docs / who / benefit / fee / validity / date / where) */
export function detectIntents(qt) {
  const found = Object.keys(INTENTS).filter((k) => hasAny(qt, INTENTS[k]) || hasPhrase(qt, INTENTS[k]));
  // "છેલ્લી તારીખ" = date; એકલું "ક્યારે" પણ date. "કેવી રીતે" = where (પગલાં આપણે લખતા નથી, સત્તાવાર જગ્યા બતાવીએ)
  return found;
}

function helplineFor(ix, qt) {
  const byNum = (n) => ix.helplines.find((h) => String(h.number) === String(n));
  // સીધો નંબર લખ્યો ("108")
  for (const q of qt) if (/^\d{3,11}$/.test(q) && byNum(q)) return [byNum(q)];
  const hits = [];
  for (const [num, words] of Object.entries(HELP_SYN)) if ((hasAny(qt, words) || hasPhrase(qt, words)) && byNum(num)) hits.push(byNum(num));
  // "પશુ ડૉક્ટર" = પશુ સારવાર, માણસનો ડૉક્ટર નહીં
  if (hits.some((h) => String(h.number) === '1962')) return hits.filter((h) => String(h.number) !== '104');
  return hits;
}

/**
 * જવાબ. ctx = { lastId } (છેલ્લે વાત કરેલું કાર્ડ, આગળના સવાલ માટે).
 * પાછું: { type, ... }
 *  greet | thanks | empty
 *  faq   { id }                      — એપ વિશેનો સવાલ (નામ, કામ, સંપર્ક…)
 *  item  { item, intents, also }     — એક કાર્ડ, પૂછેલો ભાગ (also = નજીકનાં બીજાં)
 *  pick  { items, intents }          — "આમાંથી કયું?" (નજીકનાં 2–5)
 *  cat   { cat, items }              — વર્ગની યોજના
 *  event { event }
 *  help  { helplines }
 *  fraud { notes, helplines }
 *  none  { items }                   — ન સમજાયું, નજીકનાં 0–3
 */
export function answer(ix, question, ctx = {}) {
  const qt = tokens(question);
  if (!qt.length) return { type: 'empty' };
  const intents = detectIntents(qt);
  const content = qt.filter((q) => !FILLER.has(q) && !intentWord(q) && !HELP_WORDS.includes(q));
  // જીવ જોખમ: બધાથી પહેલાં
  const small = smallOf(qt);
  if (small === 'care') return { type: 'small', id: 'care' };

  // નમસ્તે / આભાર (બીજું કંઈ ન પૂછ્યું હોય ત્યારે)
  if (!content.filter((q) => !GREET.includes(q) && !THANKS.includes(q)).length && !intents.length && !(small === 'why' && qt.length === 1)) {
    if (qt.some((q) => THANKS.includes(q))) return { type: 'thanks' };
    if (qt.some((q) => GREET.includes(q))) return { type: 'greet' };
  }

  // એપ વિશે: નામ, કામ, સંપર્ક, માલિક…
  const faq = faqOf(qt);
  if (faq) return { type: 'faq', id: faq };
  // નવરાશના સવાલ: "ઉંમર કેટલી?", "જોક કહો", "હા", "કેમ?" — ફક્ત એટલું જ પૂછ્યું હોય ત્યારે (આગળનો સવાલ "એના પુરાવા?" નહીં)
  if (small && !(small === 'why' && ctx.lastId && intents.length)) return { type: 'small', id: small };

  // ફ્રોડ / OTP
  if (hasAny(qt, FRAUD)) {
    const notes = ix.dhyan.filter((d) => d.type === 'fraud');
    const helplines = ix.helplines.filter((h) => String(h.number) === '1930');
    return { type: 'fraud', notes, helplines };
  }

  // ફોન નંબર: "પોલીસ", "એમ્બ્યુલન્સ નંબર", "108", "ખેતી સલાહ નંબર"
  const wantsNumber = qt.some((q) => HELP_WORDS.includes(q));
  const helps = helplineFor(ix, qt);
  if (helps.length && (wantsNumber || qt.some((q) => [...HELP_ONLY].some((w) => listHit(q, w))) || qt.every((q) => /^\d+$/.test(q)))) return { type: 'help', helplines: helps };
  if (wantsNumber && !content.length) return { type: 'help', helplines: ix.helplines };

  // આગળનો સવાલ: "એના પુરાવા?" — ફક્ત પ્રકાર, વસ્તુ નહીં
  const last = ctx.lastId ? ix.docs.find((d) => d.s.id === ctx.lastId) : null;
  if (!content.length) {
    if (last && intents.length) return { type: 'item', item: last.s, intents };
    return { type: 'vague' };
  }

  const extra = [...new Set(content.flatMap((q) => TOPIC[q] || []))].filter((w) => !content.includes(w));
  const ranked = rankItems(ix, [...content, ...extra]);
  const specific = content.filter((q) => !WEAK.has(q));

  // વર્ગ: "ખેડૂત માટે યોજના", "વિદ્યાર્થી" — સવાલના બધા ચોક્કસ શબ્દ વર્ગના જ હોય
  const catHit = ix.catWords.find((c) => specific.length && specific.every((q) => c.words.some((w) => wordMatch(q, w) >= 0.8)));
  // પ્રસંગ: "લગ્ન", "મરણ", "બાળકનો જન્મ"
  const evHit = ix.events
    .map((x) => ({ x, n: specific.filter((q) => x.title.some((w) => wordMatch(q, w) >= 0.8)).length }))
    .filter((r) => r.n && r.n === specific.length)
    .sort((a, b) => b.n - a.n)[0];

  const top = ranked[0];
  const second = ranked[1];
  // કાર્ડનું નામ / words પૂરેપૂરું મળ્યું (ચોક્કસ શબ્દમાંથી ઓછામાં ઓછો એક strong)
  // પૂછેલા બધા ચોક્કસ શબ્દ નામમાં હોય તો થોડો આગળ પણ ચાલે; બાકીનાં નજીકનાં "આ પણ જુઓ" માં
  const ratio = top && second ? top.score / second.score : Infinity;
  const clear = top && top.hitStrong >= Math.max(1, Math.ceil(specific.length * 0.6)) && (ratio >= 1.25 || (ratio >= 1.08 && top.hitStrong >= specific.length));
  const also = clear ? ranked.slice(1, 3).filter((r) => r.score >= top.score * 0.6).map((r) => r.s) : [];

  if (catHit && !intents.length && !(clear && top.hitStrong > 1)) {
    const items = ix.docs.map((d) => d.s).filter((s) => (s.categories || []).includes(catHit.c.id) && s.kind !== 'doc');
    return { type: 'cat', cat: catHit.c, items };
  }
  // એકલું "લગ્ન" = પ્રસંગ (લગ્ન નોંધણી, મામેરું, સમૂહ લગ્ન બધું એમાં)
  if (evHit && !intents.length && (!clear || evHit.x.title.length === specific.length)) return { type: 'event', event: evHit.x.e };
  if (clear) return { type: 'item', item: top.s, intents, also };
  if (catHit && intents.length && !top) {
    const items = ix.docs.map((d) => d.s).filter((s) => (s.categories || []).includes(catHit.c.id) && s.kind !== 'doc');
    return { type: 'cat', cat: catHit.c, items };
  }
  if (top && top.score >= 1) {
    const near = ranked.filter((r) => r.score >= top.score * 0.5).slice(0, 5).map((r) => r.s);
    if (near.length === 1) return { type: 'item', item: near[0], intents };
    return { type: 'pick', items: near, intents };
  }
  if (evHit) return { type: 'event', event: evHit.x.e };
  return { type: 'none', items: ranked.slice(0, 3).map((r) => r.s) };
}
