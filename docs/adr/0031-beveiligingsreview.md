# Beveiligingsreview na v0.38.0: veldcontrole bij importeren en een Content-Security-Policy

**Wat van buiten komt.** De site heeft geen server. Wat van een ander komt, zijn deellinks en projectbestanden (en, minder belangrijk, Google Sheets, Excel en foto's). Een vervalste deellink is dus de voor de hand liggende aanval: iemand stuurt een link, jij opent hem en het project komt in je browser.

**Gecontroleerd en in orde.**
- Elke `v-html` krijgt HTML die de site zelf maakt. Tekst van de gebruiker wordt eerst ge-escapet (`toHtml`, de formuleweergave, de groeicurve). De rs-link naar dbSNP komt alleen bij een cel die precies `rs` plus cijfers is.
- Sleutels als `__proto__` en `constructor` worden al bij het inlezen weggehaald (`clean`). Een link die tot meer dan 50 MB uitpakt, wordt niet verder gelezen.
- Google Sheets: alleen `https://docs.google.com` met een id van letters, cijfers, `_` en `-`; zonder cookies en zonder referrer.
- De interactieve HTML-export escapet titel en bijschrift en voorkomt dat de grafiekdata het script voortijdig afsluit (bestaande test).
- `npm audit` meldt `image-size` (DoS bij JXL/HEIF/ICNS, [GHSA-5p2g-fcmc-qvqq](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq)) via pptxgenjs. In de browser staat `image-size` in pptxgenjs op `false` en wordt het alleen in Node gebruikt. Het zit dus niet in de site. De ‘oplossing’ van `npm audit fix --force` zou pptxgenjs terugzetten naar 4.0.0, en dat is niet nodig.
- Versies en de prullenbak bevatten alleen wat de site zelf bewaard heeft; een versie terugzetten gaat ook door `parseProject`.

**Gevonden: velden van het verkeerde type.** Tot nu toe werden datasets, kolommen, grafieken, tabellen en toetsen grotendeels ongezien overgenomen. Een vervalst bestand met bijvoorbeeld `"y": null` in een grafiek of `"columns": 7` in een tabel liet de site bij het openen vastlopen. Omdat het project meteen bewaard wordt, gebeurde dat ook na herladen. Een fuzz-test die elk veld om de beurt vervangt door `null`, een getal, tekst, een object of een lijst vond elf van zulke paden.

Nu controleert `src/share/sanitize.ts` elk bekend veld op type en bereik. Een fout veld krijgt de standaardwaarde van een nieuw gemaakte grafiek, tabel of toets, of vervalt als het optioneel is; onbekende velden vervallen. Kleuren mogen alleen `#rgb` tot `#rrggbbaa` zijn en lettertypen alleen eenvoudige namen, zodat er geen CSS of `url()` in de pagina komt. Berekende kolommen houden hun formule alleen als de velden voor die bewerking er zijn. Oudere bestanden waarin trendlijn en foutbalken nog los stonden, worden omgezet zoals `normalizeChart` dat deed.

Twee tests bewaken dit. De eerste neemt een project waarin elk veld gevuld is en controleert dat het ongewijzigd terugkomt, zodat de controle niets weggooit dat de site zelf maakt. De tweede is de fuzz-test, die nu nul fouten vindt. Een nieuw veld in `Chart`, `TableOut`, `TestOut` of `Dataset` moet voortaan ook in `sanitize.ts`; anders laat de eerste test zien dat het bij delen verdwijnt.

**Content-Security-Policy als tweede laag.** Bij het bouwen komt er een CSP in `index.html` (`build/pwa.ts`). Ze staat alleen scripts van de site zelf toe, plus het themascript op hash; geen inline event-handlers, geen `<object>`, geen formulieren naar buiten, en verbindingen alleen naar de site zelf en Google Sheets. Mocht er ooit toch HTML van een gebruiker in de pagina terechtkomen, dan voert de browser er geen script uit. In de test werd een ingevoegd `<script>` en een `onerror`-attribuut geblokkeerd. Tekstherkenning, alle exports (Word, PDF, PowerPoint, HTML, LaTeX, GIF), afdrukken en offline werken gaven geen CSP-meldingen.

Twee uitzonderingen zijn nodig. `'unsafe-eval'`: Vega zet expressies om met `Function` ([Vega: CSP](https://vega.github.io/vega/usage/csp/)) en Tesseract compileert WebAssembly. Daarnaast `blob:` voor de OCR-worker. De interpreter van Vega zou `'unsafe-eval'` overbodig maken, maar is trager en zou elke grafiek raken; dat is voor nu niet gedaan. GitHub Pages kan geen headers zetten. Daarom staat de CSP als `<meta>`, waarin `frame-ancestors` niet werkt ([MDN: CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)). De CSP staat alleen in de gebouwde site, niet tijdens het ontwikkelen.

**Bugs uit dezelfde ronde** (v0.38.2):
- Bij een zelf gekozen asbereik werden punten precies op de rand half afgeknipt. Punten worden nu buiten het bereik weggelaten in plaats van afgeknipt; lijnen, staven en foutbalken worden nog wel afgeknipt.
- Een groepsnaam met een regelscheider (U+2028 of U+2029, kan meekomen bij plakken) brak de as-labels van een beeswarm of viool. `JSON.stringify` laat die tekens staan, en de expressie-parser van Vega leest ze als regeleinde.
