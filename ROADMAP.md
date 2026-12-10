# Roadmap

De volgorde waarin StatiViewer gebouwd wordt. Wat elke versie inhoudt staat in [docs/SPEC.md](docs/SPEC.md); de versieregels staan in [CLAUDE.md](CLAUDE.md). Elke Y-versie hieronder kan onderweg Z-versies krijgen voor kleine fixes (bijvoorbeeld v0.3.1).

Een versie is af als alles onder **Klaar als** klopt.

## Op weg naar v1.0.0

Toetsen en figuren stonden eerst na v1.0.0. Ze zijn naar voren gehaald, zodat de testronde de hele site omvat. Na de eerste testronde (december 2026) is de roadmap vanaf v0.11.0 opnieuw ingedeeld.

### v0.1.0: UI-ontwerp
Het ontwerp van de site als design artifact: de indeling van projecten, datasets, tabellen en grafieken, de plek van de vakjes en de taalknop.

**Klaar als**: jij het ontwerp hebt goedgekeurd. Er is nog geen code.

**Klaar**: ontwerp 2, het gesplitste werkblad, is goedgekeurd. Zie [docs/ONTWERP.md](docs/ONTWERP.md).

### v0.2.0: Basis
- Vue 3, TypeScript en Vite opgezet volgens het goedgekeurde ontwerp
- Een GitHub Actions-workflow bouwt en publiceert de site op GitHub Pages
- Projecten aanmaken, hernoemen, verwijderen en automatisch bewaren in de browser
- Vertaalstructuur opgezet (teksten in het Nederlands, Engels volgt in v0.8.0)
- Vitest opgezet
- Versienummer zichtbaar in de site

**Klaar als**: je op https://svgbml.github.io/StatiViewer/ een project kunt maken dat er na herladen nog is.

**Klaar**: projecten maken, hernoemen en verwijderen werkt en wordt bewaard in IndexedDB. De taalknop staat er, maar Engels is nog uitgeschakeld.

### v0.3.0: Datasets
- Invoer: plakken uit Excel of Google Sheets, CSV openen, Excelbestand openen (met tabbladkeuze), zelf typen
- Meerdere datasets per project
- Kolommen met naam en eenheid, met herkenning van `naam (eenheid)`
- Herhalingen aanwijzen
- Decimale komma en punt bij invoer
- Lege en foute cellen worden overgeslagen
- Export als CSV en Excel

**Klaar als**: de tests voor de datasetinvoer slagen en je een echte dataset uit Excel kunt plakken, aanpassen en weer exporteren.

**Klaar**: plakken, CSV, Excel met tabbladkeuze en zelf typen werken. Genummerde kolommen als `Meting 1`, `Meting 2` worden voorgesteld als herhalingen. Plakken in een cel vult de tabel aan zoals in Excel.

### v0.4.0: Statistiek
- Gemiddelde, SD, mediaan, minimum, maximum en n, per kolom en per groep herhalingen
- Lineaire regressie met vergelijking en R²
- Open punten over regressie (door de oorsprong, terugrekenen) beslist

**Klaar als**: alle berekeningen getest zijn tegen referentiewaarden uit SciPy, Excel of R.

**Klaar**: beschrijvende statistiek en regressie (ook door de oorsprong, met terugrekenen) zijn getest tegen SciPy 1.18. De open punten zijn beslist in [ADR 0002](docs/adr/0002-regressie-en-terugrekenen.md).

### v0.5.0: Grafieken
- De startset: spreidingsdiagram met trendlijn, lijngrafiek, staafdiagram met foutbalken, histogram, boxplot
- Kolommen kiezen per as
- Astitels met eenheid, aanpasbare titel en bijschrift
- Live gekoppeld aan de dataset
- Open punten over foutbalken en histogramklassen beslist

**Klaar als**: alle vijf de grafieksoorten werken met een echte dataset en de tests voor de grafiekbouwer slagen.

**Klaar**: spreiding, lijn, staaf, histogram en boxplot werken met meerdere reeksen, foutbalken (SD of SEM), trendlijn met vergelijking en decimale komma op de assen. Open punten beslist in [ADR 0003](docs/adr/0003-foutbalken-en-histogramklassen.md).

### v0.6.0: Stijlen en vakjes
- Stijlen: verslag, presentatie, scherm
- Vakjes voor rasterlijnen, legenda, astitels, eenheden, foutbalken, datalabels, trendlijn en vergelijking
- Asinstellingen (begin, eind, logaritmisch)
- Kleuren die in zwart-wit en voor kleurenblinden te onderscheiden zijn

**Klaar als**: elke stijl een bruikbare grafiek geeft en elk vakje doet wat het zegt.

**Klaar**: drie stijlen, acht vakjes (alleen de vakjes die bij de grafieksoort horen worden getoond), begin, eind en logaritmisch per as. Meerdere reeksen krijgen Okabe-Ito-kleuren én verschillende vormen en streepjes, zodat ze ook in zwart-wit te onderscheiden zijn.

### v0.7.0: Tabellen en export
- Opgemaakte tabellen van datasets en statistiekuitkomsten, met decimalen per kolom
- Tabellen kopiëren naar Word, exporteren als CSV en Excel
- Grafieken exporteren als PNG (met dpi en afmeting) en SVG

**Klaar als**: een tabel als echte tabel in Word terechtkomt en een geëxporteerde grafiek scherp is in Word en PowerPoint.

**Gebouwd**: tabellen (gemiddelde en SD per rij, dataset, samenvatting) met decimalen per kolom, kopiëren als HTML-tabel, CSV en Excel; grafieken als PNG met resolutie in het bestand (150, 300 of 600 dpi) en als SVG in centimeters. Nog te controleren: plakken en invoegen in Word en PowerPoint zelf.

### v0.8.0: Nederlands en Engels
- Engelse vertaling van de hele site, met taalknop
- Uitvoertaal per tabel en grafiek, standaard gelijk aan de taal van de site
- Decimaalteken volgt de uitvoertaal en is te overschrijven

**Klaar als**: de hele site in beide talen werkt en een Engelse grafiek een decimale punt heeft terwijl de site Nederlands is.

**Klaar**: de site is volledig in het Engels vertaald (een test controleert dat geen tekst ontbreekt), de taalknop onthoudt de keuze, en elke grafiek en tabel heeft een eigen uitvoertaal en decimaalteken.

### v0.9.0: Toetsen
- t-toets (onafhankelijk en gepaard), one-way ANOVA, chi-kwadraattoets
- Uitkomst (toetsgrootheid, vrijheidsgraden, p-waarde) in een tabel
- Significantiesterretjes in staafdiagrammen, aan of uit met een vakje
- Foutbalken met een 95%-betrouwbaarheidsinterval (uitgesteld in [ADR 0003](docs/adr/0003-foutbalken-en-histogramklassen.md))

**Klaar als**: alle toetsen getest zijn tegen referentiewaarden uit SciPy of R.

**Klaar**: t-toets (Welch of Student), gepaarde t-toets, one-way ANOVA en chi-kwadraattoets, getest tegen SciPy 1.18. Elke toets geeft een tabel en een zin voor het verslag, in de uitvoertaal. Sterretjes in staafdiagrammen en foutbalken met een 95%-betrouwbaarheidsinterval. Keuzes in [ADR 0004](docs/adr/0004-toetsen.md).

### v0.10.0: Figuren
- Meerdere grafieken als panelen in één figuur, met letters A, B, C
- Panelen uit verschillende datasets
- Export als PNG en SVG

**Klaar als**: je een figuur met panelen uit twee datasets kunt exporteren voor een verslag.

**Klaar**: figuren staan als eigen tabblad naast de datasets. Panelen komen uit alle grafieken van het project, met letters A, B, C, een volgorde die je kunt aanpassen, 1 tot 3 naast elkaar, een eigen uitvoertaal, en export als PNG (met resolutie) of SVG.

### v0.11.0: Eerste feedback
De eerste testronde leverde een lange lijst op. De kleine punten komen eerst:
- Klikken op een kolomkop opent het kolomvenster (hernoemen, eenheid, type)
- Een kolom die je als x-as kiest, verdwijnt uit de y-reeksen
- Een +-kolom rechts van de tabel, net als de +-rij onderaan
- Grafieken en figuren kopiëren als afbeelding, zonder te downloaden
- Ongedaan maken en opnieuw (Ctrl+Z en Ctrl+Y)
- Rijen sorteren op een kolom

**Klaar als**: elk punt werkt in de browser en de tests slagen.

**Klaar**: de hele kolomkop opent het kolomvenster (met sorteren erbij), een +-kolom en typen in de lege kolom rechts voegen kolommen toe, Ctrl+Z en Ctrl+Y (en twee knoppen in de kop) werken voor het hele project, en Kopiëren zet een grafiek of figuur als PNG op het klembord. Nog te controleren in Word: hoe groot een gekopieerde grafiek binnenkomt.

### v0.12.0: Grootheden
- Elke kolom krijgt een grootheid (concentratie, tijd, absorbantie, OD, pH, temperatuur, golflengte, volume, dosis, ...)
- Herkenning uit de naam, de eenheid en de waarden, altijd zelf aan te passen
- De onafhankelijke grootheid gaat op de x-as (concentratie standaard op x), de gemeten op de y-as, met eenheden in de astitels
- Automatisch aanvullen: `Meting 3` na `Meting 1` en `Meting 2`, reeksen als 0, 50, 100 of 1000, 500, 250
- Sjablonen bij een nieuw project: standaardreeks, groeicurve, twee groepen vergelijken

**Klaar als**: een geplakte standaardreeks zonder instellen de juiste assen en astitels krijgt.

**Klaar**: 20 grootheden, herkend uit naam en eenheid (Nederlands en Engels, t is tijd en T temperatuur). Een kolom zonder naam die netjes op- of afloopt met ronde getallen telt als reeks die je instelt, zoals in de testronde. Nieuwe grafieken zetten wat je instelt op x en wat je meet op y. In het kolomvenster kies je de grootheid zelf. Na drie getallen in een reeks stelt de volgende lege cel het vervolg voor (Enter neemt het over), en rechts van Meting 2 komt Meting 3. Drie sjablonen met een passende grafiek. Zonder kopregel worden Kolom 1, Kolom 2 niet meer als herhalingen gezien.

### v0.13.0: Berekende kolommen
- Kolommen met een formule: gemiddelde, SD, min de blanco, log, maal de verdunningsfactor, procent van de controle
- Voorstellen op basis van de kolomnaam (`Gemiddelde`, `Abs - blanco`, ...), pas na Toepassen
- De blanco is standaard de rij met concentratie 0 of de naam blanco (gemiddeld als er meer zijn), anders een kolom `Blanco`
- Onnauwkeurigheid doorrekenen en afronden op significante cijfers
- Eenheden omrekenen (mg/L, µg/mL, mmol/L met molaire massa)

**Klaar als**: `Abs - blanco` en `Gemiddelde` bij een echte standaardreeks vanzelf goed worden voorgesteld en berekend.

**Klaar**: tien soorten berekeningen, voorgesteld op basis van de kolomnaam (Gemiddelde, SD, Abs - blanco, log(...), Onverdund (x10), % van controle, u(...)) of zelf te kiezen in het kolomvenster. Onzekerheid wordt doorgerekend en bepaalt de afronding per kolom. Omrekenen tussen mg/L, µg/mL, mM, µmol/L en meer, met molaire massa tussen massa en mol. Keuzes in [ADR 0005](docs/adr/0005-berekende-kolommen.md).

### v0.14.0: Trendlijnen en formules
- Lineair, exponentieel (ook met verschuiving), logaritmisch, macht, polynoom (graad 2 tot 6) en voortschrijdend gemiddelde, gerekend zoals Excel
- De waarden van a, b en c los, met R²
- Terugrekenen bij elk type, bij een kwadratische lijn met de abc-formule binnen het meetbereik
- Formules als echte wiskunde (MathML), algemeen en ingevuld; kopiëren als Word-vergelijking of LaTeX

**Klaar als**: elke trendlijn dezelfde formule en R² geeft als Excel bij dezelfde data.

**Klaar**: zeven soorten trendlijnen in de grafiek en in de statistiek, met dezelfde coëfficiënten en R² als Excel (getest tegen NumPy 2.5.5 en SciPy 1.18.1). De formule staat algemeen en ingevuld als echte wiskunde, met a, b, c los en kopieerbaar, en is te kopiëren voor Word (vergelijking), als LaTeX of als tekst. Terugrekenen werkt bij elk type, bij een kwadratische lijn met beide oplossingen van de abc-formule. In de grafiek kies je e^(…) of exp(…). Keuzes in [ADR 0007](docs/adr/0007-trendlijnen-zoals-excel.md). Nog te controleren: plakken van de vergelijking in Word.

### v0.15.0: Standaardreeks
- Concentratie en signaal aanwijzen, met een kolom voor onbekende monsters die wordt teruggerekend
- Waarschuwing als een monster buiten het lineaire bereik valt
- LOD en LOQ, een residuenplot en een zin voor je verslag

**Klaar als**: een Bradford- of spectrofotometriereeks van begin tot eind zonder Excel kan.

**Klaar**: bij een lineaire lijn in de statistiek staat de kaart Standaardreeks met σ, LOD (3,3·σ/a), LOQ (10·σ/a) en het meetbereik. Rijen met een signaal maar zonder concentratie worden teruggerekend met hun standaardfout, en krijgen een waarschuwing buiten het meetbereik of onder de LOQ. Eén knop zet de teruggerekende concentraties in een berekende kolom (ook voorgesteld bij een kolom als `BSA berekend`). Een residuenplot en een kopieerbare zin voor het verslag. Getest tegen SciPy 1.18.1. Keuzes in [ADR 0008](docs/adr/0008-standaardreeks-lod-loq.md).

### v0.16.0: Groeicurve
- Exponentiële lijn als standaard, log-as voorgesteld
- Groeisnelheid en verdubbelingstijd, met de formule erbij
- De exponentiële fase kiezen (lag-, log- en stationaire fase)

**Klaar als**: een OD600-meting een groeisnelheid en verdubbelingstijd geeft die overeenkomen met een handberekening.

**Klaar**: tijd en OD krijgen vanzelf een exponentiële lijn, en de grafiekeditor stelt een logaritmische y-as voor. De kaart Groeicurve geeft μ, t_d = ln 2 / μ (ingevuld als formule) en generaties per uur, wijst lag-, log- en stationaire fase aan en rekent na een klik alleen met de log-fase, met een zin voor het verslag. Elke trendlijn kan nu een fitbereik krijgen (alleen x van … tot …). Getest tegen een handberekening en SciPy 1.18.1. Keuzes in [ADR 0009](docs/adr/0009-groeicurve.md).

### v0.17.0: Uitschieters
- Punten en cellen uitsluiten zonder ze te wissen
- Dixons Q-toets en Grubbs-toets
- De site wijst opvallende waarden aan

**Klaar als**: een uitgesloten punt overal (statistiek, trendlijn, toetsen, grafiek) op dezelfde manier telt.

**Klaar**: een cel uitsluiten kan met de knop Uitsluiten, met Ctrl+Shift+E of vanuit de kaart Uitschieters. De waarde blijft bewaard, is doorgestreept en telt nergens mee, omdat het uitsluitteken in de cel zelf staat. In grafieken staat hij grijs en open, met een vakje om hem te verbergen. De site wijst opvallende waarden aan met een oranje stip: Dixons Q-toets per rij herhalingen of per kolom (3 tot 10 waarden), anders de Grubbs-toets, getest tegen SciPy 1.18.1 en de tabel van Rorabacher. Keuzes in [ADR 0010](docs/adr/0010-uitsluiten-met-een-teken-in-de-cel.md).

### v0.18.0: Werken in de grafiek
- Dubbelklikken op een as, titel, legenda, punt of trendlijn opent de instellingen daarvan
- Kolommen en rijen in de tabel selecteren en naar de x- of y-as sturen; rijen en kolommen omwisselen
- Annotaties (pijl en tekst), stijl overnemen van een andere grafiek
- Meerdere datasets in één grafiek

**Klaar als**: elke instelling in de grafiekeditor ook vanuit de grafiek te bereiken is.

**Klaar**: dubbelklikken op as, astitel, titel, legenda, punt, trendlijn of annotatie opent de bijbehorende instelling; titels zijn direct te wijzigen en een punt springt naar zijn cel. Kolommen kiezen met Ctrl/Shift en naar de x- of y-as sturen, rijen en kolommen omwisselen, annotaties (tekst, lijn, pijl), stijl overnemen en reeksen uit andere datasets. Zie ADR 0011.

### v0.19.0: Meer toetsen
- Hulp bij het kiezen van een toets
- Voorwaarden controleren (normaliteit, gelijke varianties)
- Mann-Whitney, Wilcoxon en Kruskal-Wallis
- Tukey na ANOVA, ook voor de sterretjes
- Correlatie (Pearson en Spearman)

**Klaar als**: alle nieuwe toetsen getest zijn tegen SciPy.

**Klaar**: keuzehulp (vier vragen, één advies), voorwaarden per toets (Shapiro-Wilk en Levene) met de rangtoets als voorstel, Mann-Whitney, Wilcoxon, Kruskal-Wallis, Tukey na de ANOVA en als keuze voor de sterretjes, Pearson en Spearman. Alles nagerekend met SciPy 1.18.1. Zie ADR 0012.

### v0.20.0: Verslag en delen
- Een project als bestand delen, met grafieken, figuren en toetsen
- Notities per dataset
- Het hele project naar Word (.docx)

**Klaar als**: een gedeeld project bij iemand anders hetzelfde opent, en de Word-export een bruikbare resultatensectie is.

**Klaar**: menu ‘Delen en exporteren’ met een deellink (gecomprimeerd na #, eerst vragen bij openen), een projectbestand (.stativiewer) dat via het projectmenu of de startpagina weer opent, een Word-verslag met genummerde tabellen, grafieken, toetsen en figuren, en de Excel-reservekopie. Notities per dataset. Binnenkomende bestanden en links worden gecontroleerd en opgeschoond. Zie ADR 0013.

### v0.21.0: Meer reeksen
Verdunningsreeks, dosis-respons (EC50), kinetiek, enzymkinetiek (Michaelis-Menten), titratie, spectrum, temperatuurreeks en DNA-ladder.

**Klaar als**: elke reeks herkend wordt en de bijbehorende berekening getest is.

**Klaar**: acht reeksen herkend aan de grootheden van x en y, elk met een kaart onder de regressie en een zin voor het verslag: verdunning (terugrekenen, 30–300 kolonies), dosis-respons (4PL, EC50/IC50), kinetiek (orde, k, halfwaardetijd), Michaelis-Menten (niet-lineair, met Lineweaver-Burk ter vergelijking), titratie (equivalentiepunt, pKa), spectrum (λmax), temperatuuroptimum en DNA-ladder (onbekende banden). 4PL en Michaelis-Menten ook als trendlijn. Nagerekend met SciPy 1.18.1. Zie ADR 0014.

### v0.22.0: Testronde
- Jij maakt opnieuw een echt verslag met StatiViewer
- Gevonden bugs worden opgelost (als v0.22.1, v0.22.2, ...)

**Klaar als**: er geen bekende bugs meer zijn in alles tot en met v0.21.0.

**Overgeslagen**: op jouw verzoek doorgebouwd zonder testronde. Bugs die later gevonden worden, worden opgelost als Z-versie van de versie waarin ze dan zitten.

## Na de tweede testronde

Gekozen uit [ideas.md](ideas.md) (de nummers staan erbij). Meerdere ideeën zitten samen in één versie.

### v0.23.0: Mooie tabellen
De stijl van de tabellen uit je practicumhandleiding (SNP-lijst, planning, reactiemix) wordt het hoofdthema van alle tabellen:
- Standaardstijl **Practicum**: lichtblauwe kopregel, afwisselend grijze rijen, één dunne rand om de tabel, geen lijnen tussen de kolommen, tekst links en getallen rechts uitgelijnd
- Eenheden in de kop (`Amplicon (bp)`) of in de cellen (`1 µl`), getallen met punt als duizendtalscheiding (`33.951.588`)
- Een totaalrij met een lijn erboven (zoals `Totaal volume`)
- Kopjes over meerdere kolommen (zoals `Duo 1 (Meike/Benthe)`), samengevoegde cellen en een scheidingslijn na de eerste kolom (zoals in de planning)
- **Elke data omzetten naar een mooie tabel**: ook tekst-tabellen zonder getallen (genen, SNP's, planningen) plakken en als opgemaakte tabel kopiëren
- Herkenning van rs-nummers (met link naar dbSNP) en gennamen (desgewenst cursief, zoals de vakconventie)
- Andere tabelstijlen: APA en zonder lijnen (71)
- Tabelnummer en bijschrift (72)
- Eén tabel met de uitkomsten van meerdere toetsen (73)
- Gemiddelde ± SD in één cel (74)
- Kolommen samenvoegen en splitsen in de uitvoer (75)
- Kopiëren naar Word en Excel met precies deze opmaak

**Klaar als**: de vier tabellen uit de handleiding in StatiViewer na te maken zijn en er in Word hetzelfde uitzien.

**Klaar**: drie tabelstijlen (Practicum als standaard, APA, zonder lijnen); de tabel in de site is dezelfde HTML die gekopieerd wordt, en de Word-export volgt de stijl. Eenheden in kop of cel, duizendtalscheiding vanaf 10 000, totaalrij, kopjes boven kolommen (automatisch uit de groepen of zelf gekozen), samengevoegde cellen en een lijn na de eerste kolom. rs-nummers linken naar dbSNP, gennamen cursief. Een tabel met de uitkomsten van alle toetsen, gemiddelde ± SD in één cel, kolommen samenvoegen en splitsen. Toetsuitkomsten ook in de Practicum-stijl. Zie ADR 0015.

### v0.24.0: Werken in de tabel zoals in Excel
- Vulgreepje om een reeks door te trekken (1)
- Zoeken en vervangen (2)
- Rijen en kolommen verbergen (3) en kolommen verslepen (4)
- Meerdere cellen tegelijk selecteren, kopiëren en wissen (5)
- Opmerking bij een cel (12), cellen kleuren of markeren (13)
- Sneltoetsen met een overzicht (98)

**Klaar als**: je een dataset zonder muis kunt invoeren en bewerken.

**Klaar**: een blok cellen kiezen met Shift, slepen of Shift+klik, en kopiëren, knippen, plakken en wissen. Vulgreepje en Ctrl+D trekken getallenreeksen (ook verdunningen) en genummerde tekst door. Zoeken en vervangen (Ctrl+F, Ctrl+H). Rijen en kolommen verbergen (tellen wel mee), kolommen verslepen of met Alt+Shift+pijl verplaatsen. Opmerking (Shift+F2) en kleur per cel, die meeschuiven bij sorteren en verwijderen. Pijltjes naar links en rechts, rij invoegen en verwijderen met het toetsenbord, en een overzicht van alle sneltoetsen (F1). Zie ADR 0016.

### v0.25.0: Datasets combineren en ordenen
- Dataset dupliceren (6) en datasets samenvoegen, onder of naast elkaar (7)
- Breed naar lang en terug (8)
- Filteren op een voorwaarde (9) en groeperen op een tekstkolom (10)
- Datum- en tijdkolommen met echte tijdsassen (11), verstreken tijd vanaf de start (33)

**Klaar als**: een groeicurve met kloktijden zonder Excel tot een grafiek met verstreken uren wordt.

**Klaar**: venster ‘Combineren en ordenen’ met dupliceren, onder elkaar (met een kolom voor de bron), naast elkaar (rij voor rij of op een sleutelkolom zoals VERT.ZOEKEN), breed naar lang en terug, filteren op voorwaarden en groeperen op een tekstkolom (gemiddelde, SD en n). Elke handeling maakt een nieuwe dataset. Kloktijden en datums worden herkend; verstreken tijd is een berekende kolom die over middernacht doorrekent, en een tijdkolom op de x-as geeft een echte tijdas. Zie ADR 0017.

### v0.26.0: Importeren uit het lab
- Een 96-wellsplaat als raster invoeren, met standaarden, blanco's en monsters aanwijzen (18), en als heatmap tonen (56)
- Platereaderbestanden (17) en spectrofotometerexports (19)
- Importeren uit Google Sheets via een link (16)
- Een tabel uit een foto of scan halen (14), in de browser, zonder upload

**Klaar als**: een echte platereaderexport zonder knippen en plakken tot een standaardreeks wordt.

**Klaar**: platereaderexports (kopregel 1–12 met rijen A–H, of een lijst A1, A2, …) worden herkend; in de plaateditor met heatmap wijs je standaarden, blanco's en monsters aan, en er komt een dataset uit met herhalingen en een kolom die de monsters terugrekent. Apparaatbestanden: de regels met apparaatinformatie gaan naar de notities. Google Sheets via een deellink. Een tabel uit een foto met Tesseract in de browser, met het programma en taalmodel op de eigen site. Zie ADR 0018.

### v0.27.0: Rekenhulpen
- C1V1 = C2V2 en verdunningen (21), oplossingen maken (22), Lambert-Beer (23)
- Rendement en opbrengst (24), relatieve fout en afwijking van een literatuurwaarde (25)
- **Reactiemix**: een mix zoals de sequencingreactie voor n monsters plus extra, als mooie tabel met totaalrij

**Klaar als**: elke rekenhulp getest is met een voorbeeld uit een practicumhandleiding.

**Klaar**: venster ‘Rekenhulpen’ met C₁V₁ (één veld leeg laten), verdunningsreeks, oplossing maken (molair, massa per volume en % m/v, met zuiverheid), Lambert-Beer met terugrekenen van een verdunning, rendement, terugwinning en relatieve fout. Reactiemix met water als aanvulling, template apart en extra voor pipetteerverlies, als tabel met totaalrij. Getest met algemene voorbeelden (BSA-verdunning, NaCl, NADH bij 340 nm, aspirinesynthese, PCR en BigDye); de voorbeelden komen niet uit een bepaalde handleiding. Zie ADR 0019.

### v0.28.0: Meer kolomberekeningen
- Een vrije formulebalk (`=A*2+B`) (20)
- Gewogen (26) en geometrisch gemiddelde (27), variatiecoëfficiënt (28)
- Cumulatieve som en verschil met de vorige rij (29)
- Afgeleide en oppervlakte onder de curve (30), interpoleren (31), normaliseren (32)

**Klaar als**: alle berekeningen getest zijn tegen NumPy of SciPy.

**Klaar**: eigen formules zoals `=A*2+[Massa]`, in het kolomvenster of met `=` in een cel van een lege kolom, met een eigen parser (geen eval) en foutenvoortplanting. Nieuwe berekende kolommen: CV% en geometrisch gemiddelde van herhalingen, cumulatieve som, verschil met de vorige rij, afgeleide, oppervlakte onder de curve, interpoleren en normaliseren. CV% in de samenvatting; geometrisch en gewogen gemiddelde onder ‘Meer maten’. Getest tegen NumPy 2.5.3 en SciPy 1.18.1. Zie ADR 0020.

### v0.29.0: Betere statistiek
- Betrouwbaarheidsinterval bij elke schatting (34) en effectgrootte bij elke toets (39)
- Power en steekproefgrootte (40)
- Bonferroni- of Holm-correctie bij veel toetsen (49)
- Uitleg bij elke uitkomst in gewone taal (47) en een waarschuwing bij te weinig metingen (48)
- **Uitschieterdetectie** voor de hele dataset: boxplotregel (IQR), gemodificeerde z-score (mediaan en MAD), generalized ESD voor meerdere uitschieters, per kolom, per rij herhalingen en rond de trendlijn (residuen, Cook's distance); bouwt voort op v0.17.0

**Klaar als**: alles getest is tegen SciPy of R, en de uitschieterdetectie op een bekende dataset dezelfde punten vindt.

**Klaar**: effectgrootte bij elke toets (d, d_z, η², ε², rangbiserieel, r met BI, Cramérs V) met klein/middel/groot, 95%-BI van het verschil, van elk gemiddelde en van elke trendlijncoëfficiënt. ‘Wat betekent dit?’ in gewone taal bij elke toets, een waarschuwing bij minder dan 5 metingen per groep, Holm bij meerdere toetsen op een dataset en ‘p na correctie’ (Holm of Bonferroni) in de toetsentabel. Rekenhulp ‘Power en aantal metingen’. Uitschieters met de boxplotregel, mediaan en MAD, of generalized ESD, en rond de trendlijn met residuen en Cooks afstand. Getest tegen SciPy 1.18.1, statsmodels 0.15.0 en PyAstronomy 0.25.0; generalized ESD vindt in de gegevens van Rosner (NIST e-Handbook) dezelfde 3 uitschieters. Zie ADR 0021.

### v0.30.0: Meer toetsen
- Twee-weg ANOVA (35) en herhaalde-metingen-ANOVA (36)
- ANCOVA, bijvoorbeeld hellingen van twee standaardreeksen vergelijken (37)
- Fisher's exact test (38)
- Bland-Altman-plot (41)

**Klaar als**: alle toetsen getest zijn tegen SciPy, statsmodels of R.

**Klaar**: vijf nieuwe toetsen in het toetsenblok. Twee-weg ANOVA met twee kolommen als factoren (Type II, met interactie en partiële η²). ANOVA met herhaalde metingen met Greenhouse-Geisser. Hellingen vergelijken (ANCOVA): eerst gelijke hellingen, dan gelijke hoogte. Fisher's exact test op een 2×2-tabel met odds ratio. Bland-Altman met bias, grenzen van overeenstemming, hun 95%-BI, proportionele bias en een plot. De keuzehulp raadt herhaalde metingen aan; de toetsentabel toont een rij per effect. Getest tegen statsmodels 0.15.0, pingouin 0.7.0 en SciPy 1.18.1. Zie ADR 0022.

### v0.31.0: Modellen
- Meervoudige lineaire regressie (42)
- Niet-lineaire regressie met een eigen formule (43)
- Logistische regressie (44)
- Overlevingscurve (Kaplan-Meier) (45)
- Bootstrap voor betrouwbaarheidsintervallen (46)

**Klaar als**: elk model dezelfde uitkomst geeft als statsmodels, SciPy of R.

**Klaar**: kaart ‘Modellen’ in het statistiekpaneel. Meervoudige lineaire regressie, niet-lineaire regressie met een eigen formule (met vijf voorbeelden en startwaarden), logistische regressie met odds ratio's, Kaplan-Meier met Greenwood-BI, mediaan, log-ranktoets en plot, en bootstrap-intervallen (percentiel en BCa, vaste seed). Gelijk aan statsmodels 0.15.0 en SciPy 1.18.1; de BCa-grenzen zijn gelijk aan die van scipy's eigen code op dezelfde trekkingen. Zie ADR 0023.

### v0.32.0: Nieuwe grafieksoorten
- Taartdiagram (50), gestapeld en gegroepeerd (51) en horizontaal staafdiagram (52)
- Vioolplot (53), beeswarm (54), staafdiagram met de losse punten (55)
- Tweede y-as (57) en gebroken as (58)

**Klaar als**: elke soort werkt met de vakjes, stijlen, export en figuren.

**Klaar**: taartdiagram met percentages, viool (kerndichtheid zoals gaussian_kde, met mediaan en kwartielen), beeswarm zonder overlap, gestapelde en liggende staven, losse herhalingen op staven, een tweede y-as rechts en een gebroken y-as. Elke soort compileert met elke stijl en werkt in figuren en export. Zie ADR 0024.

### v0.33.0: Grafiekopmaak
- Foutbalken in x- en y-richting (59), betrouwbaarheidsband rond de trendlijn (60)
- Gearceerd gebied (61) en hulplijnen (62)
- Eigen kleuren per reeks (63), lettertype en grootte (64), kleurenpaletten (65)
- Stijlen van tijdschriften (66), grafiek als sjabloon voor een andere dataset (70)

**Klaar als**: een grafiek zonder nabewerking aan de eisen van een tijdschrift voldoet.

**Klaar**: foutbalken in x en y (ook uit een eigen kolom), betrouwbaarheidsband bij een lineaire of polynomiale trendlijn (getoetst tegen statsmodels), gearceerde gebieden en hulplijnen met label, eigen kleuren per reeks, vier paletten, lettertype en -grootte, stijlen voor Nature, Cell, PLOS en een verslag, en een grafiek als sjabloon voor een andere dataset. Science is weggelaten omdat de maten niet te controleren waren (zie ADR 0025).

### v0.34.0: Presenteren en schema's
- Getekende schema's met blokken en pijlen (69), bijvoorbeeld een werkwijze als PCR, gel, clean-up, Sanger
- Animatie van een tijdreeks (67)
- Een interactieve grafiek als HTML-bestand (68)

**Klaar als**: een werkwijzeschema en een geanimeerde groeicurve te exporteren zijn.

**Klaar**: schema's met stappen, toelichting, vormen, kleuren en tekst bij de pijlen, in een rij of als slang, met voorbeelden voor PCR tot Sanger, een groeicurve en ELISA, als PNG, SVG of naar het klembord. Spreidings- en lijndiagrammen spelen af als animatie op vaste assen en zijn als GIF te bewaren. Elke grafiek kan als interactief HTML-bestand dat zonder internet werkt, met waarden onder de muis en inzoomen. Zie ADR 0026.

### v0.35.0: Export en verslag
- PDF (76), LaTeX (77) en PowerPoint met één grafiek per dia (78)
- Een poster van een project (79)
- Automatische nummering van figuren en tabellen (80)
- Voorstel voor de methodensectie (81) en een citatie van StatiViewer (82)
- Afdrukken met een nette opmaak (83)

**Klaar als**: een project in één keer als PDF, Word en PowerPoint te exporteren is.

**Klaar**: één verslagmodel voor Word, PDF, PowerPoint (één dia per grafiek), LaTeX (zip met booktabs-tabellen en figuren), een poster op één pagina (A0 tot A2) en afdrukken. ‘Alles’ maakt ze in één zip. Tabellen en figuren zijn overal gelijk genummerd, ook in de editors; de gegevens staan in een bijlage. Er is een voorstel voor de methodensectie en een APA- en BibTeX-verwijzing naar StatiViewer. De PDF bevat Liberation Serif voor Griekse letters. Zie ADR 0027.

### v0.36.0: Delen en bewaren
- Versiegeschiedenis (88), prullenbak (89), mappen of labels voor projecten (91)
- Een project delen via een link (85)
- Opslaan in Google Drive of OneDrive (87)
- Samen tegelijk in één project werken (86)

Delen gaat zonder eigen server, zie [ADR 0006](docs/adr/0006-delen-zonder-eigen-server.md): de link bevat het project zelf, en cloudopslag gebruikt je eigen Google- of Microsoft-account. Voor samen tegelijk werken (86) is nog een keuze nodig, want dat vraagt een dienst die berichten doorgeeft.

**Klaar als**: een project na een vergissing terug te halen is en een gedeelde link bij iemand anders hetzelfde project opent.

**Klaar**: per project een versiegeschiedenis in deze browser (automatisch hoogstens één per tien minuten, zelf een versie met naam bewaren, terugzetten of als kopie openen), een prullenbak die projecten 30 dagen bewaart, en labels om projecten te filteren. ‘Ongedaan maken’ herstelt nu ook schema's. Delen via een link (85) bestond al. Opslaan in Google Drive of OneDrive (87) en samen tegelijk werken (86) zijn op verzoek overgeslagen. Zie ADR 0028.

### v0.37.0: Leren
- Uitleg bij elke grafieksoort (92) en elke toets, met een voorbeeld (93)
- Oefenmodus: eerst zelf rekenen, dan controleren (94)
- Formules met tussenstappen (95)
- Voorbeeldprojecten (96) en een woordenlijst (97)

**Klaar als**: elke grafieksoort en toets uitleg heeft in beide talen.

**Klaar**: een uitlegvenster met per grafieksoort en per toets wat het is, wanneer je het gebruikt, voorwaarden en een voorbeeld, in beide talen (getest). Formules met tussenstappen bij elke toets en bij gemiddelde, SD, SEM en mediaan, nagerekend met NumPy, SciPy en statsmodels. Een oefenmodus die de uitkomsten verbergt tot je zelf gerekend en gecontroleerd hebt. Zes voorbeeldprojecten met verzonnen gegevens en een doorzoekbare woordenlijst van 34 begrippen. Zie ADR 0029.

### v0.38.0: Gebruiksgemak
- Opdrachtenmenu met Ctrl+K (99)
- Donkere modus (100)
- Werken zonder internet, installeerbaar als app (101)
- Rondleiding bij het eerste gebruik (104)
- Grotere tekst en hoog contrast (105)

**Klaar als**: de site offline werkt en in beide modi aan WCAG 2.2 AA voldoet.

**Klaar**: een opdrachtenmenu (Ctrl+K of ⌘K, of de knop Zoeken) om datasets, uitvoer, figuren, schema's en projecten te openen en om grafieken, tabellen, toetsen, delen, weergave, oefenmodus, taal en uitleg te starten. Een weergavemenu met licht, donker of zoals het systeem, grotere tekst en hoog contrast, bewaard in deze browser. Grafieken, tabellen en toetsen blijven als wit papier in beeld, zoals in je verslag. De site werkt zonder internet na het eerste bezoek en is als app te installeren; tekstherkenning, PDF met lettertypen, PowerPoint en de interactieve HTML-export komen pas in de cache als je ze een keer gebruikt hebt. Bij een nieuwe versie verschijnt een melding met ‘Bijwerken’. Een rondleiding van zes stappen bij het eerste project. axe-core vond in licht, donker en beide hoog-contrastmodi geen WCAG 2.2 AA-fouten. Zie ADR 0030.

**v0.38.1** (beveiligingsreview): projectbestanden en deellinks worden nu per veld gecontroleerd, zodat een vervalst project de site niet meer kan laten vastlopen; kleuren en lettertypen kunnen geen CSS meer bevatten. De gebouwde site heeft een Content-Security-Policy die ingevoegde scripts blokkeert. Zie ADR 0031.

**v0.38.2** (bugcheck): punten precies op de rand van een zelf gekozen asbereik worden niet meer half afgeknipt, en een groepsnaam met een regelscheider breekt de as-labels van beeswarm en viool niet meer.

**v0.38.3** (browsertest met een Bradford-standaardreeks): de eenheid van herhalingen staat nu in de samenvatting (‘A595 (AU), alle herhalingen’) en in de tabelkoppen (‘Gemiddelde (AU)’, ‘SD (AU)’). Een reeks zonder negatieve getallen, zoals 200, 100, 0, stelt in de lege rij geen negatief vervolg meer voor.

**v0.38.4**: tweede ronde ideeën in [ideas.md](ideas.md) (106 t/m 200); de gekozen ideeën staan hieronder als v0.40.0 t/m v0.58.0.

**v0.38.5**: in de grafiekeditor is één klik genoeg om een as, titel, legenda, punt, trendlijn of annotatie te bewerken (was dubbelklikken). Een klik op de achtergrond doet niets. De figuureditor houdt dubbelklikken. Zie ADR 0011.

### v0.39.0: Testronde
- Jij maakt een verslag met de nieuwe onderdelen
- Gevonden bugs worden opgelost (als v0.39.1, v0.39.2, ...)

**Klaar als**: er geen bekende bugs meer zijn.

**Overgeslagen**: op jouw verzoek geen testronde. In plaats daarvan volgde een beveiligingsreview en bugcheck; de herstellingen staan bij v0.38.0 als v0.38.1 en v0.38.2.

## Ronde 2 (gekozen in december 2026)

Gekozen uit de tweede ronde van [ideas.md](ideas.md) (de nummers staan erbij). Niet gekozen en dus niet gepland: 106, 110, 181 t/m 187, 189 en 191.

### v0.40.0: Invoer controleren
- Invoerfouten aanwijzen, zoals een waarde die tien keer zo groot is als de buren door een vergeten komma (111)
- Waarschuwing als eenheden in één reeks door elkaar staan (112)
- Grenzen per kolom (113). Alleen een waarschuwing, de waarde blijft staan: een pH kan ook negatief zijn
- Waarden onder de detectiegrens invoeren als `<LOD` en daar netjes mee rekenen (114)
- Testdata maken: een standaardreeks of groeicurve met instelbare ruis, om mee te oefenen (116)

**Klaar als**: een geplakte dataset met een vergeten komma, gemengde eenheden en een `<LOD` vanzelf de juiste waarschuwingen krijgt, zonder dat er iets geweigerd wordt.

**Klaar**: een knop Controle met teller wijst een vergeten komma aan (vergeleken met de herhalingen in de rij of de buren in de kolom), een eenheid in de cel (met ‘Verbeteren’ of ‘Omrekenen’), gemengde eenheden in een groep en waarden buiten de grenzen. Grenzen zijn per kolom in te stellen en geven alleen een waarschuwing. `<0,05`, `<LOD` en `n.d.` rekenen mee volgens een keuze: weglaten, de helft, grens/√2, de grens of 0; een tabel ‘zoals ingevoerd’ houdt `<0,05`. ‘Testdata maken’ geeft zes soorten krommen met ruis en een zaadgetal. In de browser getest met de Bradford-reeks (1146 → 1,146) en `<0,05`. Zie ADR 0032.

### v0.41.0: Meer apparaten en qPCR
- qPCR-exports importeren: Ct-waarden uit Bio-Rad CFX en QuantStudio (107)
- ΔΔCt-methode met referentiegen, ook met efficiëntiecorrectie volgens Pfaffl (117)
- HPLC- en GC-exports importeren, met retentietijd en piekoppervlak (108)
- Results-tabellen uit ImageJ en Fiji importeren (109)
- Een plaatindeling ontwerpen vóór het experiment en als werkblad afdrukken (115)

**Klaar als**: een echte qPCR-export in één keer een fold change per monster geeft, getest tegen een handberekening.

**Klaar**: exports van Bio-Rad CFX en QuantStudio (ook met `Cт`, Omit en Undetermined), piektabellen van Shimadzu en Agilent en Results-tabellen van ImageJ worden herkend en netjes ingelezen. Een qPCR-kaart geeft per monster en gen ΔCt, ΔΔCt en de fold change met bereik, volgens Livak of, met efficiënties, Pfaffl, ook met meer referentiegenen; met één klik een dataset met staafgrafiek. Een plaatindeling ontwerp je vóór het experiment, drukt je af als werkblad en pak je na de meting terug. In de browser getest: een geplakte QuantStudio-export gaf 7,46 (handberekening 7,464) en met 90 % efficiëntie 6,53. Zie ADR 0033.

### v0.42.0: Rekenhulpen voor het practicum
- Celtelling met een telkamer (Bürker, Neubauer) (121)
- Een verdunningsreeks plannen: stock en verdunner per buisje (122)
- Mastermix voor n reacties plus 10 % (123)
- Smelttemperatuur en GC-gehalte van een primer (124)
- Molaire massa uit een brutoformule (125)
- Buffer maken met Henderson-Hasselbalch (126)
- Rf-waarden bij dunnelaagchromatografie (127)
- Temperatuur, druk en energie omrekenen (138)

**Klaar als**: elke rekenhulp getest is tegen een voorbeeld uit een handleiding of naslagwerk.

**Klaar**: zeven nieuwe tabbladen in het rekenvenster: een standaardreeks uit één stock (met pipetteerschema als tabel), telkamer (Neubauer, Bürker, Fuchs-Rosenthal, met levensvatbaarheid), primer (GC, Tm volgens nearest neighbour, Wallace en basisformule), molaire massa uit een brutoformule (met hydraten en haakjes), buffer met Henderson-Hasselbalch (veertien buffers, volumes uit stocks of grammen), Rf-waarden met referenties, en temperatuur, druk en energie omrekenen. De verdunningsreeks en de mastermix met +10 % bestonden al. Elke hulp getest tegen een voorbeeld; de Tm tegen Biopython. Zie ADR 0034.

### v0.43.0: Eiwitten en enzymen
- Eiwitbepaling compleet: Bradford, BCA of Lowry, met verdunningsfactor en mg/ml in het monster (118)
- Enzymactiviteit in U en U/mg (119)
- Zuiveringstabel met opbrengst en zuiveringsfactor per stap (120)
- Beginsnelheid per put van een kinetische platereadermeting, voor de hele plaat tegelijk (129)
- Arrhenius-plot met activeringsenergie (130)
- Lineweaver-Burk, Hanes en Eadie-Hofstee naast Michaelis-Menten (131)
- Het type remming bepalen uit reeksen met en zonder remmer (132)
- Bindingscurve met Kd en Bmax (133)

**Klaar als**: een Bradford-reeks met monsters in één keer de eiwitconcentratie in het oorspronkelijke monster geeft, en de kinetische waarden kloppen met SciPy.

**Klaar**: de standaardreeks-kaart rekent met een verdunning (vast of per rij uit een kolom) terug naar het oorspronkelijke monster, ook in de berekende kolom, met hints voor Bradford, BCA en Lowry. Nieuwe rekenhulpen voor enzymactiviteit (U/mL en U/mg) en een zuiveringstabel. Een kaart geeft de beginsnelheid van elke put van een kinetische plaat, met een keuze tussen de eerste punten en het steilste stuk. De enzymkaart toont Lineweaver-Burk, Hanes-Woolf en Eadie-Hofstee naast de niet-lineaire fit en bepaalt het type remming met globale fits en AICc. Er zijn nieuwe reeksen voor binding (Kd, Bmax, Scatchard) en Arrhenius (Ea en Q10 tot het optimum). Alle waarden nagerekend met SciPy. Zie ADR 0035.

### v0.44.0: Analytische chemie
- λmax en pieken in een spectrum vinden en labelen (128)
- Kalibratie met een interne standaard (134)
- Standaardadditie (135)
- Terugvinding van een gespiket monster (136)
- Methodevalidatie in één rapport: lineariteit, herhaalbaarheid, juistheid, LOD en LOQ (137)

**Klaar als**: het validatierapport voor een voorbeeldmethode dezelfde getallen geeft als een uitwerking in Excel.

**Klaar**: de spectrumkaart vindt alle pieken (prominentie zoals SciPy) en zet ze als labels in de grafiek. Met een kolom ‘Interne standaard’ kalibreert de standaardreeks op de verhouding. Standaardadditie is een nieuwe soort reeks, met de concentratie en de fout volgens Miller & Miller. Nieuwe rekenhulpen voor terugvinding met herhalingen en een methodevalidatie (lineariteit, LOD en LOQ, herhaalbaarheid en juistheid) waarvan de getallen gelijk zijn aan de Excel-functies, nagerekend met SciPy. Delen door een kolom houdt nu minstens vier significante cijfers. Zie ADR 0036.

### v0.45.0: Regressie en methodevergelijking
- Zien of een rechte lijn wel past (lack-of-fit- en Mandel-toets), met een voorstel voor het lineaire bereik als de reeks afbuigt (139)
- Gewogen regressie met 1/x of 1/x² (140)
- Deming- en Passing-Bablok-regressie (141)
- Equivalentietoets (TOST) (142)

**Klaar als**: de Bradford-reeks uit de browsertest een waarschuwing krijgt dat hij afbuigt, en alles getest is tegen R of SciPy.

**Klaar**: de standaardreeks-kaart toont de Mandel- en de lack-of-fit-toets. Als de reeks afbuigt, stelt ze met één klik een lineair bereik voor; de Bradford-testdata krijgt die waarschuwing nu. Gewogen regressie met 1/x of 1/x² werkt ook in de berekende kolom. Een nieuwe soort reeks ‘methodevergelijking’ geeft gewone regressie, Deming en Passing-Bablok met 95%-intervallen, plus een equivalentietoets (TOST) met een eigen marge. Getest tegen SciPy, NumPy en statsmodels; R was niet beschikbaar. Zie ADR 0037.

### v0.46.0: Meer toetsen en maten
- Chi-kwadraattoets op verwachte verhoudingen, zoals 3:1 of 9:3:3:1 (143)
- Hardy-Weinberg-toets (144)
- Permutatietoets (148)
- Mediaan ± MAD (149)
- Onzekerheidsbudget: welke bron draagt het meest bij (150)
- Resultaten van de hele klas samenvoegen, met de spreiding tussen groepen (151)

**Klaar als**: alle toetsen getest zijn tegen SciPy of R.

**Klaar**: de chi-kwadraattoets op één reeks tellingen neemt een verwachte verhouding (9:3:3:1) of Hardy-Weinberg. Er is een permutatietoets voor twee groepen (exact tot 200 000 verdelingen), en een kolom MAD in de beschrijvende tabel. Twee nieuwe rekenhulpen: een onzekerheidsbudget dat laat zien welke bron het meest bijdraagt, en de resultaten van de klas met s_r, s_L en s_R (ISO 5725-2). Alles getest tegen SciPy. Bij de browsertest bleek dat plakken de laatste rij verloor bij groepen van ongelijke grootte; dat is opgelost. Zie ADR 0038.

### v0.47.0: Veel variabelen
- Gemengde modellen met een willekeurig effect voor dag, groep of student (145)
- PCA (146)
- Clusteranalyse met een dendrogram (147)
- Correlatiematrix als heatmap (155)
- Spreidingsmatrix: elke variabele tegen elke andere (156)

**Klaar als**: PCA, clusters en gemengde modellen dezelfde uitkomst geven als R.

**Klaar**: de modelkaart heeft vijf nieuwe soorten: een gemengd model met een willekeurig intercept (REML), PCA met een biplot, clusteranalyse met een dendrogram (en de clusters als kolom), een correlatiematrix als heatmap en een spreidingsmatrix. R was niet beschikbaar. De uitkomsten zijn getest tegen NumPy, SciPy en statsmodels, die dezelfde definities gebruiken als `prcomp`, `hclust` en `lmer`. Zie ADR 0039.

### v0.48.0: Nieuwe grafieksoorten
- Q-Q-plot (152)
- Vulkaanplot (153)
- Forest plot (154)
- Contourplot en 3D-oppervlak (157)
- Radargrafiek (158)
- Venn-diagram (159)
- Ingezoomd stukje als kleine grafiek in de hoek (160)

**Klaar als**: elke nieuwe grafiek werkt met een echte dataset en als PNG en SVG te exporteren is.

**Klaar**: zeven nieuwe grafieksoorten: Q-Q-plot, vulkaanplot, forest plot, contourplot en 3D-oppervlak (met een kwadratisch responsoppervlak), radargrafiek en Venn-diagram. Spreidings- en lijndiagrammen kunnen een ingezoomd stukje in de hoek tonen. Elke soort wordt in de tests gecompileerd; het rekenwerk klopt met SciPy en NumPy. Zie ADR 0040.

### v0.49.0: Foto's in figuren
- Een foto als paneel in een figuur, met labels en pijlen (161)
- Schaalbalk op een microscoopfoto (162)
- Banden op een gelfoto labelen en de grootte aflezen (163)
- Kaart met meetlocaties (164)

**Klaar als**: een figuur met een gelfoto (A) en een grafiek (B) netjes naar Word gaat.

**Klaar**: een foto is een grafiek van de soort ‘Foto’. Zo kan hij als paneel in een figuur en gaat hij mee naar PNG, SVG en Word. Klikken op de foto zet labels met pijlen, ladderbanden en monsterbanden; de grootte van een band komt uit een log-lineaire pasvorm door de ladder. Een schaalbalk volgt uit de echte breedte van de foto. De soort ‘Kaart’ toont meetlocaties met een schaalbalk in km en het noorden. Zie ADR 0041.

### v0.50.0: Grafiekadvies en toegankelijkheid
- Grafiekadvies met een reden (165)
- Alt-tekst bij elke grafiek, voorgesteld uit de data (166)
- Dezelfde grafiek met en zonder uitgesloten punten naast elkaar (167)
- Grafieken voor schermlezers, met een voorleesbare samenvatting (197)

**Klaar als**: een grafiek met een schermlezer te begrijpen is en axe-core geen fouten vindt.

**Klaar**: onder de grafieksoorten staat advies met een reden, en een waarschuwing bij bekende valkuilen (taart met veel stukken, staaf die weinig herhalingen verbergt). Elke grafiek krijgt een alt-tekst die uit de gegevens wordt voorgesteld; die gaat mee naar Word en HTML. Een verborgen tabel geeft schermlezers de getallen. Een grafiek kan met en zonder uitgesloten punten naast elkaar staan. De axe-core-controle staat in de browsertest van dit blok. Zie ADR 0042.

### v0.51.0: Meer aan tabellen
- Letters na Tukey in de tabel en de grafiek (168)
- Voetnoten (169)
- Cellen kleuren op hun waarde (170)
- Een tabel als afbeelding exporteren (171)
- Een lange tabel in twee helften naast elkaar (172)

**Klaar als**: de letters na Tukey kloppen met R en alles in Word goed overkomt.

**Klaar**: een tabel met gemiddelden kan letters na Tukey krijgen. Die komen met het algoritme van `multcompLetters` en kloppen met R voor PlantGrowth (trt2 a, ctrl ab, trt1 b). Dezelfde letters kunnen boven de staven. Verder zijn er voetnoten, cellen die op hun waarde kleuren, een export als PNG of SVG en een lange tabel in twee helften naast elkaar. Voetnoten, kleuren en de lijn tussen de helften gaan mee naar Word. Kolommen vanaf ‘… 10’ horen nu bij hun groep herhalingen. Zie ADR 0043.

### v0.52.0: Verslag schrijven
- De resultatensectie voorstellen in lopende tekst (173)
- Controlelijst voor je verslag (174)
- Een verslagopzet met de figuren al op hun plek (175)
- De ruwe data automatisch als bijlage (176)

**Klaar als**: een project in één keer een verslagopzet geeft waarin alleen de inleiding en discussie nog leeg zijn.

**Klaar**: met ‘Als verslagopzet’ geeft het verslag in één keer inleiding, methode, resultaten, discussie en de gegevens als bijlage. Alleen de inleiding en de discussie zijn nog leeg. Bovenaan de resultaten van elke dataset staat een alinea met de nummers van de tabellen en figuren, de ijklijn (vergelijking, R² en n) en de toetszinnen. Die alinea is ook los te kopiëren. Een controlelijst kijkt bijschriften, eenheden op de assen, decimalen, dubbele figuren en alt-teksten na. Zie ADR 0044.

### v0.53.0: Naar andere programma's
- Excel met werkende formules (177)
- Google Docs (178)
- Een R- of Python-script dat dezelfde analyse opnieuw uitvoert (179)
- Markdown en Quarto (180)

**Klaar als**: het R- en Python-script dezelfde getallen geven als de site.

**Klaar**: het Python-script gaf voor dertien toetsen en een ijklijn dezelfde getallen als de site, tot op 10⁻¹¹. Het R-script gebruikt base R met de opties die het dichtst bij de site liggen; R kon ik hier niet draaien. Excel krijgt echte formules voor berekende kolommen, statistiek en de rechte lijn. Doorgerekend zoals Excel dat doet, kwamen ze overeen met de site. Verder is er een export naar Markdown en Quarto (zip met figuren) en kan het verslag naar Google Docs via het klembord. Zie ADR 0045.

### v0.54.0: Leren door te doen
- Punten verslepen en zien hoe helling, R² en p veranderen (188)
- Fouten zoeken in een slechte grafiek (190)
- Een p-waarde stap voor stap opbouwen (192)

**Klaar als**: elk onderdeel in beide talen werkt en met het toetsenbord te bedienen is.

**Klaar**: het uitlegvenster heeft een tabblad ‘Zelf doen’ met drie oefeningen. Je versleept punten (ook met Tab en de pijltjes) en ziet helling, R² en p meebewegen. Je wijst de fouten in een slechte staafgrafiek aan en krijgt per plek uitleg. En je bouwt een p-waarde in vijf stappen op, met een schuif die groep 2 verschuift. De getallen komen overeen met SciPy. Beide talen staan erin; de toetsenbordcontrole zit in de browsertest van dit blok. Zie ADR 0046.

### v0.55.0: Sneller werken
- Plak je data en krijg meteen een voorstel voor grafiek, statistiek en tabel (193)
- Twee datasets of grafieken naast elkaar (194)
- Projectoverzicht met kleine voorbeelden van de grafieken (195)
- Twee versies van een project vergelijken (196)
- Grote datasets (100.000 rijen) vlot houden (198)
- Herinnering om een reservekopie te maken (199)

**Klaar als**: een dataset van 100.000 rijen soepel scrolt en een geplakte standaardreeks met één klik een grafiek, regressie en tabel heeft.

**Klaar**: een nieuwe dataset krijgt een voorstel. Een standaardreeks wordt met één klik een spreidingsdiagram met rechte lijn, regressie en tabel; groepen krijgen een staafdiagram met t-toets of ANOVA. Het tabblad ‘Overzicht’ toont alle grafieken als voorbeeld en zet er twee naast elkaar. De versiegeschiedenis kan een versie met nu vergelijken. Grote tabellen tekenen alleen de rijen in beeld. Na een week zonder reservekopie verschijnt een herinnering. Het scrollen door 100.000 rijen is gecontroleerd in de browsertest van dit blok. Zie ADR 0047.

### v0.56.0: Vragen in gewone taal
- Een vraag stellen als "maak een staafdiagram van groei per stam", met een AI-sleutel die je zelf invult (200)
- Zonder sleutel blijft alles werken; de sleutel blijft in deze browser

**Klaar als**: tien gewone vragen de juiste grafiek of toets opleveren, en er zonder sleutel niets naar buiten gaat.

**Klaar**: de vraagbalk boven de uitvoer begrijpt gewone vragen zelf, in de browser: tien voorbeeldvragen in het Nederlands en het Engels geven de juiste grafiek of toets. Met een eigen Anthropic-sleutel gaan vragen die de site niet begrijpt naar Claude, met alleen de kolomnamen en nooit de meetwaarden. Het antwoord wordt gecontroleerd voordat er iets in het project komt. Zonder sleutel wordt de SDK niet eens geladen en gaat er niets naar buiten (getest). Zie ADR 0048.

### v0.57.0: Elke code een andere opgave
- Testdata met een code van zes tekens: de code bepaalt ook de kromme en de ruis, en dus de R² en de p
- Een antwoordblad bij de code, voor de docent; de code komt in de notities van de dataset

**Klaar als**: dezelfde code altijd dezelfde dataset en antwoorden geeft, en andere codes een andere helling, R² of groepsverschil.

**Klaar**: het formulier ‘Testdata maken’ heeft een code in plaats van een zaadgetal en het vinkje ‘Elke code een andere opgave’ (standaard aan). Met het vinkje komen de kromme en de ruis uit de code, binnen grenzen waarin de proef herkenbaar blijft. Een rechte lijn heeft dan bijvoorbeeld een R² tussen 0,96 en 0,9995, en een groepsvergelijking soms p = 0,0003 en soms p = 0,97. Het antwoordblad toont de ingestelde waarden en wat er met deze getallen uit hoort te komen: de fit en R² van de rechte lijn, de R² van de echte kromme, of de groepsgemiddelden en de p van de ANOVA. Zonder vinkje en met alleen cijfers als code komt precies dezelfde testdata als vroeger. Zie ADR 0049.

### v0.58.0: Testronde
- Jij maakt een verslag met de nieuwe onderdelen
- Gevonden bugs worden opgelost (als v0.58.1, v0.58.2, ...)

**Klaar als**: er geen bekende bugs meer zijn.

### v1.0.0: De site is goed
Alles hierboven werkt zonder bekende bugs, beide talen zijn er en jij hebt de site getest.

## Misschien later
Zie [ideas.md](ideas.md): de ideeën die nog niet gepland zijn.
