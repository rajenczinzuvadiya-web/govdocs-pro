# Play Store પર એપ મૂકવાની રીત (ક્લિક-બાય-ક્લિક)

એપ વેબસાઇટ છે, અને Play Store ની એપ એ વેબસાઇટને જ ખોલે છે (TWA).
એટલે **નવી યોજના કે સુધારો વેબસાઇટ પર જાય એટલે Play Store વાળી એપમાં પણ આપોઆપ આવે**.
Play Store પર ફરી અપલોડ ફક્ત નામ કે આઇકન બદલાય ત્યારે જ કરવું પડે.

## પગલું 0: પહેલાં આટલું નક્કી કરો

1. Play Store માં "જાણકાર" શોધીને જુઓ કે એ નામની બીજી એપ નથી.
2. સંપર્ક: ફક્ત krupadigitalhub@gmail.com (વોટ્સએપ નંબર 26/11/26 એ કાઢ્યો). `js/config.js` માં છે, એટલે "ભૂલ જણાવો" બટન અને "સંપર્ક" પેજ ચાલુ છે.
3. નીચેનું "પગલું 1" પૂરું કરો, પછી ફોનમાં `https://jankar.krupadigitalhub.in` ખોલીને જુઓ કે એપ ખૂલે છે.

## પગલું 1: પોતાનું સરનામું `jankar.krupadigitalhub.in` (10 મિનિટ, મફત)

`krupadigitalhub.in` નું DNS Vercel માં છે, એટલે ત્યાં એક લીટી ઉમેરવાની છે.

**ભાગ A: Vercel માં**

1. `https://vercel.com` ખોલીને લોગિન કરો.
2. ઉપર "Domains" દબાવો (ન દેખાય તો ટીમના નામ પર ક્લિક કરો, પછી "Domains").
3. `krupadigitalhub.in` પર ક્લિક કરો.
4. "DNS Records" વિભાગમાં "Add Record" દબાવો.
5. Name માં લખો: `jankar`
6. Type માં પસંદ કરો: `CNAME`
7. Value માં લખો: `rajenczinzuvadiya-web.github.io`
8. "Add" દબાવો.

**ભાગ B: GitHub માં**

1. `https://github.com/rajenczinzuvadiya-web/govdocs-pro/settings/pages` ખોલો.
2. "Custom domain" ના ખાનામાં લખો: `jankar.krupadigitalhub.in`
3. "Save" દબાવો.
4. 5 થી 30 મિનિટ રાહ જુઓ. "DNS check successful" લખાઈ આવશે.
5. "Enforce HTTPS" પર ✓ કરો (તરત ન થાય તો 1 કલાક પછી ફરી પ્રયત્ન કરો).
6. ફોનમાં `https://jankar.krupadigitalhub.in` ખોલીને જુઓ.

જૂની github.io વાળી લિંક પણ આપોઆપ નવા સરનામા પર જશે.

## પગલું 2: Play Console એકાઉન્ટ (એક જ વાર, $25)

1. કમ્પ્યુટરમાં `https://play.google.com/console` ખોલો.
2. તમારા Gmail થી લોગિન કરો.
3. "Yourself" (વ્યક્તિગત એકાઉન્ટ) પસંદ કરો.
4. નામ, સરનામું અને ફોન નંબર ભરો.
5. Developer name માં લખો: `KruPa Digital Hub`
6. $25 ની ફી કાર્ડથી ભરો.
7. ઓળખ માટે આધાર કે PAN નો ફોટો અપલોડ કરો. ચકાસણીમાં 1 થી 3 દિવસ લાગે.

## પગલું 3: Android ફાઇલ બનાવો (PWABuilder, મફત)

1. `https://www.pwabuilder.com` ખોલો.
2. ખાનામાં `https://jankar.krupadigitalhub.in` પેસ્ટ કરો, પછી "Start" દબાવો.
3. "Package For Stores" દબાવો.
4. "Android" માં "Generate Package" દબાવો.
5. Package ID માં લખો: `in.krupadigitalhub.jankar` (પછી ક્યારેય બદલાશે નહીં).
6. **Splash (એપ ખૂલે ત્યારની પહેલી સ્ક્રીન):** "All Settings" ખોલો →
   - "Splash screen color" / "Background color": `#FFFFFF`
   - "Splash screen fade out duration": `300`
   - "Icon" એમ જ રહેવા દો (વેબસાઇટનો જ આઇકન આવે છે).
   - "Notification delegation": **Enabled** (✓) રહેવા દો — સેવ કરેલી યોજનાની છેલ્લી તારીખની યાદ એનાથી આવે.
   - "Location delegation", "Google Play billing": બંધ (✗).
   ફોન પહેલાં સફેદ પાછળ આઇકન બતાવશે, પછી એપ પોતાનું splash (આઇકન + "જાણકાર" + લીટી) બતાવી હોમ ખોલશે. Play Store પર splash અલગ અપલોડ કરવાનું નથી.
7. "Download" દબાવો. એક zip ફાઇલ આવશે.
8. **zip માંની `signing.keystore` અને `signing-key-info.txt` Google Drive માં સાચવી રાખો.** આ ખોવાય તો એપ ક્યારેય અપડેટ નહીં થાય.
9. zip માંની `assetlinks.json` Claude ને આપો. Claude તેને વેબસાઇટ પર મૂકશે, એટલે એપ ઉપર બ્રાઉઝરની પટ્ટી વગર ખૂલશે. ✓ 30/11/26 (`.well-known/assetlinks.json`, PWABuilder ની ચાવી).

## પગલું 4: Play Console માં એપ બનાવો

1. Play Console માં "Create app" દબાવો.
2. App name: `store/listing.md` માંથી કોપી કરો.
3. Default language: "Gujarati – gu" પસંદ કરો.
4. "App" અને "Free" પસંદ કરો.
5. નીચેનાં બધાં ✓ કરીને "Create app" દબાવો.

## પગલું 5: "Set up your app" નાં ખાનાં

Dashboard માં દરેક કામ પર ક્લિક કરો. જવાબ `store/listing.md` માં લખેલા છે.

1. Privacy policy: privacy.html ની લિંક.
2. App access: "All functionality is available without special access".
3. Ads: "No".
4. Content rating: ઈમેલ લખો, Category "Reference, News, or Educational", બધા પ્રશ્નમાં "No".
5. Target audience: "18 and over".
6. News app: "No".
7. Data safety: `listing.md` ના જવાબ.
8. Government apps: "No".
9. Store listing: ટૂંકું અને પૂરું વર્ણન, આઇકન, feature graphic અને screenshot અપલોડ કરો.

## પગલું 6: 12 લોકો સાથે 14 દિવસનો ટેસ્ટ (ફરજિયાત)

નવા વ્યક્તિગત એકાઉન્ટ માટે Google નો નિયમ છે. **12 થી વધુ (15–20) લોકો રાખો**, કોઈ વચ્ચે એપ કાઢી નાખે તો પણ 12 રહે.

**A. ટેસ્ટરનાં Gmail ભેગાં કરો**
1. 15–20 ઓળખીતા (VCE, વિદ્યાર્થી, મિત્રો, ઘરના) — દરેક પાસે **Android ફોન** અને એ ફોનમાં ચાલતું **Gmail** હોવું જોઈએ (iPhone નહીં).
2. વોટ્સએપ પર પૂછો: "તમારા ફોનમાં Play Store કયા Gmail થી ચાલે છે?" — એ જ Gmail લખી લો.

**B. Play Console માં ટેસ્ટ બનાવો**
1. ડાબી બાજુ "Test and release" → "Testing" → "Closed testing" → "Create track" (કે હાજર "Alpha" → "Manage track").
2. "Testers" ટૅબ → "Create email list" → નામ `Jankar testers` → બધાં Gmail પેસ્ટ કરો (અલ્પવિરામ `,` થી અલગ) → "Save changes".
3. "Feedback URL or email address" માં: krupadigitalhub@gmail.com → "Save".
4. "Countries / regions" ટૅબ → "Add countries / regions" → India ✓ → "Save".
5. "Create new release" → zip માંની `.aab` ફાઇલ ખેંચીને મૂકો → Release name એમ જ → Release notes: `પહેલું ટેસ્ટ વર્ઝન` → "Next" → "Save" → "Send for review" (પહેલી વાર Google 1–3 દિવસ ચકાસે).
5b. **Google ની ચાવી (જરૂરી, એક જ વાર):** `.aab` અપલોડ થાય પછી Google એપને પોતાની ચાવીથી ફરી સહી કરે છે. ડાબી બાજુ "Test and release" → "App integrity" (કે "Setup" → "App signing") → "Play app signing" → "Settings" → "App signing key certificate" નીચેની **SHA-256** લીટી (AA:40:… જેવી) કોપી કરી Claude ને મોકલો. Claude તેને `assetlinks.json` માં ઉમેરશે; ન ઉમેરાય તો Play Store વાળી એપમાં ઉપર બ્રાઉઝરની પટ્ટી દેખાય.
6. મંજૂર થાય એટલે "Testers" ટૅબમાં નીચે "Join on Android" ની લિંક → "Copy link".

**C. ટેસ્ટરને વોટ્સએપ પર મોકલો** (નીચેનો મેસેજ, લિંક બદલીને)

> 🙏 નમસ્તે, મારી "જાણકાર" એપ Play Store પર મૂકવા માટે 14 દિવસનો ટેસ્ટ છે. મદદ કરશો?
> 1. આ લિંક ફોનમાં ખોલો (એ જ Gmail થી જે મને આપ્યું): LINK
> 2. "Become a tester" દબાવો.
> 3. પછી "Download it on Google Play" → "Install".
> 4. **14 દિવસ સુધી એપ ફોનમાંથી કાઢશો નહીં**, અને બની શકે તો રોજ એક વાર ખોલો.
> કંઈ ભૂલ દેખાય તો એપમાં "સૂચન" બટનથી જણાવો. આભાર 🙏

**D. 14 દિવસ દરમ્યાન**
1. Play Console → "Closed testing" → "Testers" માં જુઓ કે 12 થી વધુ લોકો "opted in" છે. ઓછા હોય તો નવા Gmail ઉમેરી લિંક મોકલો (14 દિવસ ફરી ગણાય નહીં, પણ 12 પૂરા થાય ત્યારથી ગણાય).
2. ટેસ્ટરનાં સૂચન Claude ને આપો. સુધારા વેબસાઇટ પર જાય એટલે એપમાં આપોઆપ આવે.
3. 7–10 દિવસે એક નવું `.aab` (Version code 2) "Create new release" થી મૂકો — Google "ટેસ્ટ દરમ્યાન સુધારા કર્યા?" પૂછે છે.

## પગલું 7: બધા લોકો માટે ચાલુ કરો

1. 14 દિવસ પછી Dashboard માં "Apply for production" દબાવો.
2. ટેસ્ટ વિશેના પ્રશ્નોના જવાબ ગુજરાતી કે અંગ્રેજીમાં લખો.
3. મંજૂરી આવે એટલે "Production" → "Create new release" → એ જ `.aab` અપલોડ કરો.
4. Google ની ચકાસણીમાં 2 થી 7 દિવસ લાગે.

## એપનાં કાર્ડના ફોટા (થંબનેલ) — Play Store ના નિયમ
Digital Hub → ગાઇડ મેનેજમાં યોજના / દસ્તાવેજનો "ફોટો" મૂકો ત્યારે:
- માપ 1280 × 720 (આડો, YouTube થંબનેલ જેવો). ન હોય તો એપ જાતે રંગીન થંબનેલ બનાવે છે.
- સરકારી લોગો, અશોક સ્તંભ, સરકારી મહોર કે નેતાના ફોટા **નહીં**: Google એને "સરકારની નકલ" ગણી એપ રોકી શકે.
- બીજી એપ, વેબસાઇટ કે YouTube ના ફોટા **નહીં** (કોપીરાઇટ). ફક્ત તમે બનાવેલા કે મફત વાપરવાની છૂટવાળા ફોટા.
- ફોટામાં "₹ મળશે જ", "100% મંજૂર" જેવું ખોટું વચન નહીં.
