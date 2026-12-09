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

### v0.15.0: Standaardreeks
- Concentratie en signaal aanwijzen, met een kolom voor onbekende monsters die wordt teruggerekend
- Waarschuwing als een monster buiten het lineaire bereik valt
- LOD en LOQ, een residuenplot en een zin voor je verslag

**Klaar als**: een Bradford- of spectrofotometriereeks van begin tot eind zonder Excel kan.

### v0.16.0: Groeicurve
- Exponentiële lijn als standaard, log-as voorgesteld
- Groeisnelheid en verdubbelingstijd, met de formule erbij
- De exponentiële fase kiezen (lag-, log- en stationaire fase)

**Klaar als**: een OD600-meting een groeisnelheid en verdubbelingstijd geeft die overeenkomen met een handberekening.

### v0.17.0: Uitschieters
- Punten en cellen uitsluiten zonder ze te wissen
- Dixons Q-toets en Grubbs-toets
- De site wijst opvallende waarden aan

**Klaar als**: een uitgesloten punt overal (statistiek, trendlijn, toetsen, grafiek) op dezelfde manier telt.

### v0.18.0: Werken in de grafiek
- Dubbelklikken op een as, titel, legenda, punt of trendlijn opent de instellingen daarvan
- Kolommen en rijen in de tabel selecteren en naar de x- of y-as sturen; rijen en kolommen omwisselen
- Annotaties (pijl en tekst), stijl overnemen van een andere grafiek
- Meerdere datasets in één grafiek

**Klaar als**: elke instelling in de grafiekeditor ook vanuit de grafiek te bereiken is.

### v0.19.0: Meer toetsen
- Hulp bij het kiezen van een toets
- Voorwaarden controleren (normaliteit, gelijke varianties)
- Mann-Whitney, Wilcoxon en Kruskal-Wallis
- Tukey na ANOVA, ook voor de sterretjes
- Correlatie (Pearson en Spearman)

**Klaar als**: alle nieuwe toetsen getest zijn tegen SciPy.

### v0.20.0: Verslag en delen
- Een project als bestand delen, met grafieken, figuren en toetsen
- Notities per dataset
- Het hele project naar Word (.docx)

**Klaar als**: een gedeeld project bij iemand anders hetzelfde opent, en de Word-export een bruikbare resultatensectie is.

### v0.21.0: Meer reeksen
Verdunningsreeks, dosis-respons (EC50), kinetiek, enzymkinetiek (Michaelis-Menten), titratie, spectrum, temperatuurreeks en DNA-ladder.

**Klaar als**: elke reeks herkend wordt en de bijbehorende berekening getest is.

### v0.22.0: Testronde
- Jij maakt opnieuw een echt verslag met StatiViewer
- Gevonden bugs worden opgelost (als v0.22.1, v0.22.2, ...)

**Klaar als**: er geen bekende bugs meer zijn.

### v1.0.0: De site is goed
Alles hierboven werkt zonder bekende bugs, beide talen zijn er en jij hebt de site getest.

## Misschien later
Zie [ideas.md](ideas.md): een lange lijst ideeën om uit te kiezen.
