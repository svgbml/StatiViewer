# Roadmap

De volgorde waarin StatiViewer gebouwd wordt. Wat elke versie inhoudt staat in [docs/SPEC.md](docs/SPEC.md); de versieregels staan in [CLAUDE.md](CLAUDE.md). Elke Y-versie hieronder kan onderweg Z-versies krijgen voor kleine fixes (bijvoorbeeld v0.3.1).

Een versie is af als alles onder **Klaar als** klopt.

## Op weg naar v1.0.0

Toetsen en figuren stonden eerst na v1.0.0. Ze zijn naar voren gehaald, zodat de testronde de hele site omvat.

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

### v0.11.0: Testronde
- Jij maakt minstens één echt verslag met StatiViewer
- Gevonden bugs worden opgelost (als v0.11.1, v0.11.2, ...)

**Klaar als**: er geen bekende bugs meer zijn in de startset, de toetsen, de figuren, de export en de talen.

### v1.0.0: De site is goed
De startset werkt zonder bugs, de toetsen en figuren werken, de export werkt, beide talen zijn er, jij hebt de site getest en de UI is vastgesteld via het design artifact.

## Misschien later
- Getekende schema's (blokken en pijlen)
- Taartdiagrammen en andere grafieksoorten
- Export naar PDF en LaTeX
