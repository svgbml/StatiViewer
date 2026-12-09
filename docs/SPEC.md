# Spec: StatiViewer

Begrippen in deze spec komen uit [GLOSSARY.md](../GLOSSARY.md). Beslissingen staan in [docs/adr](adr/). De volgorde van bouwen staat in [ROADMAP.md](../ROADMAP.md).

## Probleem

Wie data verzamelt voor school, labwerk of een eigen onderzoek, moet daar tabellen en grafieken van maken voor een verslag, een presentatie of om zelf te bekijken. Excel kan dat, maar het kost veel klikken om een grafiek netjes te krijgen. Foutbalken van herhalingen, eenheden op de assen, een trendlijn met vergelijking en de juiste notatie (decimale komma of punt) moet je elke keer met de hand regelen. Statistiekprogramma's als R of SPSS kunnen meer, maar zijn zwaar om te leren en te installeren. Er is geen eenvoudig hulpmiddel dat direct goede tabellen en grafieken maakt van je eigen data, zonder dat die data je computer verlaat.

## Oplossing

StatiViewer is een website die volledig in de browser draait. Je maakt een project aan, voert een of meer datasets in (plakken uit Excel, een CSV- of Excelbestand openen of zelf typen) en maakt daar tabellen, grafieken en later figuren van. Je kiest eerst een stijl (verslag, presentatie of scherm), daarna zet je onderdelen met vakjes aan of uit. De site rekent de statistiek die nodig is: gemiddelde, SD, regressie en later toetsen. Alles exporteer je in een formaat dat direct in Word, PowerPoint of Excel past. De site en de uitvoer zijn er in het Nederlands en het Engels. Er is geen account en geen server: de data blijft in je browser.

## Gebruikersverhalen

### Projecten
1. Als gebruiker wil ik een project aanmaken, zodat ik het werk per practicum of onderzoek bij elkaar houd.
2. Als gebruiker wil ik meerdere projecten hebben, zodat werk van verschillende vakken niet door elkaar loopt.
3. Als gebruiker wil ik een project hernoemen, zodat de naam blijft kloppen als het werk verandert.
4. Als gebruiker wil ik een project verwijderen, met een bevestiging vooraf, zodat ik oud werk opruim zonder per ongeluk iets kwijt te raken.
5. Als gebruiker wil ik dat mijn werk automatisch bewaard wordt, zodat ik morgen verder kan waar ik gebleven was.
6. Als gebruiker wil ik op de site zien dat mijn werk alleen in deze browser staat, zodat ik weet dat ik een reservekopie moet exporteren.

### Datasets invoeren
7. Als gebruiker wil ik cellen uit Excel of Google Sheets plakken, zodat ik mijn data niet opnieuw hoef te typen.
8. Als gebruiker wil ik een CSV-bestand openen, zodat ik data uit een meetapparaat of ander programma kan gebruiken.
9. Als gebruiker wil ik een Excelbestand (.xlsx) openen en een tabblad kiezen, zodat ik bestaande werkbladen kan gebruiken.
10. Als gebruiker wil ik zelf data typen in een tabel op de site, zodat ik een kleine dataset snel kan invoeren.
11. Als gebruiker wil ik meerdere datasets in één project, zodat ik bijvoorbeeld een ijklijn en mijn monsters naast elkaar heb.
12. Als gebruiker wil ik een dataset een naam geven, zodat ik hem terugvind in een project met meerdere datasets.
13. Als gebruiker wil ik dat een kolomkop als `Concentratie (mg/L)` automatisch wordt gesplitst in naam en eenheid, zodat ik eenheden niet apart hoef in te vullen.
14. Als gebruiker wil ik de naam en de eenheid van een kolom aanpassen, zodat ik fouten in de herkenning kan herstellen.
15. Als gebruiker wil ik aangeven welke kolommen herhalingen zijn van dezelfde meting, zodat de site gemiddelde en SD per rij kan berekenen.
16. Als gebruiker wil ik getallen met een decimale komma én met een punt kunnen invoeren, zodat data uit Nederlandse en Engelse bronnen allebei werkt.
17. Als gebruiker wil ik dat lege cellen en tekst in een getallenkolom worden overgeslagen, zodat een ontbrekende meting mijn berekening niet stukmaakt.
18. Als gebruiker wil ik zien hoeveel waarden echt meetellen (n), zodat ik weet of er cellen zijn overgeslagen.
19. Als gebruiker wil ik waarden in een dataset aanpassen, rijen en kolommen toevoegen en verwijderen, zodat ik fouten kan herstellen zonder opnieuw te beginnen.

### Datasets exporteren
20. Als gebruiker wil ik een dataset exporteren als CSV, zodat ik hem in een ander programma kan gebruiken.
21. Als gebruiker wil ik een dataset exporteren als Excelbestand, zodat ik een reservekopie heb en hem op een andere computer weer kan inladen.

### Statistiek
22. Als gebruiker wil ik per kolom of per groep herhalingen het gemiddelde, de SD, de mediaan, het minimum, het maximum en n zien, zodat ik mijn data snel samenvat.
23. Als gebruiker wil ik een lineaire regressie met de vergelijking van de lijn en R², zodat ik een ijklijn kan maken.
24. Als gebruiker wil ik een onbekende concentratie terugrekenen uit een ijklijn, zodat ik monsters kan bepalen. *(open punt, zie Verdere opmerkingen)*
25. Als gebruiker wil ik een t-toets (onafhankelijk en gepaard), zodat ik twee groepen kan vergelijken. *(v1.1.0)*
26. Als gebruiker wil ik een one-way ANOVA, zodat ik meer dan twee groepen kan vergelijken. *(v1.1.0)*
27. Als gebruiker wil ik een chi-kwadraattoets, zodat ik tellingen per categorie kan toetsen. *(v1.1.0)*
28. Als gebruiker wil ik de uitkomst van een toets (toetsgrootheid, vrijheidsgraden, p-waarde) in een tabel, zodat ik die in mijn verslag kan zetten. *(v1.1.0)*
29. Als gebruiker wil ik significantiesterretjes in een staafdiagram aan- of uitzetten, zodat ik verschillen in de grafiek kan laten zien. *(v1.1.0)*

### Grafieken
30. Als gebruiker wil ik een spreidingsdiagram met trendlijn, zodat ik een verband of ijklijn laat zien.
31. Als gebruiker wil ik een lijngrafiek, zodat ik een meting over de tijd laat zien.
32. Als gebruiker wil ik een staafdiagram met foutbalken uit mijn herhalingen, zodat ik gemiddelden met spreiding laat zien.
33. Als gebruiker wil ik een staafdiagram van categorieën, zodat ik tellingen of percentages uit een enquête laat zien.
34. Als gebruiker wil ik een histogram, zodat ik de verdeling van een meting laat zien.
35. Als gebruiker wil ik een boxplot, zodat ik spreiding en uitschieters per groep laat zien.
36. Als gebruiker wil ik kiezen welke kolommen op welke as komen, zodat de grafiek laat zien wat ik bedoel.
37. Als gebruiker wil ik dat een grafiek meteen verandert als ik de dataset aanpas, zodat grafiek en data altijd kloppen.
38. Als gebruiker wil ik dat astitels automatisch de kolomnaam en de eenheid tonen, bijvoorbeeld `Concentratie (mg/L)`, zodat ik ze niet zelf hoef te typen.
39. Als gebruiker wil ik astitels, de titel en het bijschrift zelf aanpassen, zodat de grafiek past bij mijn verslag.

### Opmaak
40. Als gebruiker wil ik een stijl kiezen (verslag, presentatie of scherm), zodat de grafiek in één keer goed staat voor die bestemming.
41. Als gebruiker wil ik na het kiezen van een stijl met vakjes onderdelen aan- of uitzetten: rasterlijnen, legenda, astitels, eenheden, foutbalken, datalabels, trendlijn en de vergelijking van de trendlijn, zodat ik precies krijg wat ik nodig heb.
42. Als gebruiker wil ik de assen kunnen instellen (begin, eind, logaritmisch), zodat ik de grafiek goed afstel op mijn data.
43. Als gebruiker wil ik kleuren die ook in zwart-wit en voor kleurenblinden te onderscheiden zijn, zodat iedereen mijn grafiek kan lezen.

### Tabellen
44. Als gebruiker wil ik van een dataset of een statistiekuitkomst een opgemaakte tabel maken, zodat ik die in mijn verslag kan zetten.
45. Als gebruiker wil ik het aantal decimalen per kolom instellen, zodat mijn tabel de juiste nauwkeurigheid toont.
46. Als gebruiker wil ik een tabel kopiëren en in Word plakken als echte Word-tabel, zodat ik hem daar verder kan opmaken.
47. Als gebruiker wil ik een tabel exporteren als CSV en als Excelbestand, zodat ik hem elders kan gebruiken.

### Export van grafieken en figuren
48. Als gebruiker wil ik een grafiek exporteren als PNG met een gekozen resolutie (bijvoorbeeld 300 dpi), zodat hij scherp is in print.
49. Als gebruiker wil ik een grafiek exporteren als SVG, zodat hij scherp blijft in Word en PowerPoint, ook als ik hem vergroot.
50. Als gebruiker wil ik de afmeting van een export kiezen, zodat de grafiek precies in mijn verslag of dia past.

### Taal
51. Als gebruiker wil ik met een taalknop wisselen tussen Nederlands en Engels, zodat ik de site in mijn eigen taal gebruik.
52. Als gebruiker wil ik per tabel, grafiek of figuur de uitvoertaal kiezen, zodat ik een Engels verslag kan maken terwijl de site Nederlands is.
53. Als gebruiker wil ik dat het decimaalteken in de uitvoer bij de uitvoertaal past (komma of punt) en dat ik het kan overschrijven, zodat de getallen kloppen met de eisen van mijn verslag.
54. Als gebruiker wil ik dat de uitvoertaal standaard gelijk is aan de taal van de site, zodat ik het meestal niet hoef in te stellen.

### Figuren *(v1.2.0)*
55. Als gebruiker wil ik meerdere grafieken naast en onder elkaar zetten als panelen in één figuur, zodat ik resultaten in één afbeelding kan vergelijken.
56. Als gebruiker wil ik dat panelen automatisch letters krijgen (A, B, C), zodat ik er in mijn tekst naar kan verwijzen.
57. Als gebruiker wil ik panelen uit verschillende datasets combineren, zodat bijvoorbeeld de ijklijn en de monsters in één figuur staan.
58. Als gebruiker wil ik een figuur exporteren als PNG en SVG, net als een losse grafiek.

### Algemeen
59. Als gebruiker wil ik de site op een gewone computer met een recente browser gebruiken zonder iets te installeren, zodat ik meteen kan beginnen, ook op school.
60. Als gebruiker wil ik het versienummer van de site zien, zodat ik weet welke versie ik gebruik als ik een fout meld.

## Implementatiebeslissingen

- **Statische site zonder server.** De site draait op GitHub Pages. Alle verwerking gebeurt in de browser en er gaat geen data naar een server ([ADR 0001](adr/0001-alle-data-blijft-in-de-browser.md)).
- **Framework.** Vue 3 met TypeScript, gebouwd met Vite. Een GitHub Actions-workflow bouwt de site bij elke push naar `main` en publiceert hem op GitHub Pages. Dat vervangt de huidige instelling waarin Pages de map `main` direct publiceert.
- **Grafieken.** Vega-Lite tekent alle grafieken. Een grafiekbouwer zet een dataset, de grafiekinstellingen, de stijl en de uitvoertaal om in een Vega-Lite-definitie. Dit is de enige plek die Vega-Lite kent, zodat een andere bibliotheek later alleen de grafiekbouwer raakt. Vega-Lite levert ook de PNG- en SVG-export.
- **Statistiek.** Een losse statistiekmodule zonder kennis van Vue of Vega-Lite. Beschrijvende statistiek en lineaire regressie schrijven we zelf. Voor de kansverdelingen achter de toetsen (t, F, chi-kwadraat) gebruiken we jStat. SD is de steekproef-SD (delen door n − 1).
- **Excel.** SheetJS leest en schrijft .xlsx-bestanden.
- **Opslag.** Projecten worden automatisch bewaard in de browser (IndexedDB), met een korte vertraging na elke wijziging. Er is geen projectbestand.
- **Gegevensmodel.** Een project bevat datasets, tabellen, grafieken en (vanaf v1.2.0) figuren. Een dataset bestaat uit kolommen. Elke kolom heeft een naam, een eenheid, een soort (getal of tekst) en eventueel een groep herhalingen waar hij bij hoort. Een grafiek en een tabel verwijzen naar precies één dataset. Een figuur verwijst naar meerdere grafieken.
- **Herhalingen in brede vorm.** Herhalingen staan als aparte kolommen in één rij. De gebruiker wijst aan welke kolommen samen één groep herhalingen vormen. Lange vorm (één rij per meting) wordt niet ondersteund.
- **Lege en foute cellen.** Lege cellen en tekst in een getallenkolom slaat de site over bij berekeningen en grafieken. De site past de data van de gebruiker nooit zelf aan. De n laat zien hoeveel waarden meetellen.
- **Decimaalteken bij invoer.** Staat er alleen een komma of alleen een punt in een getal, dan is dat het decimaalteken. Staan ze er allebei in, dan is het laatste het decimaalteken en scheidt het andere de duizendtallen (`1.234,5` en `1,234.5`). Getallen uit een Excelbestand krijgen het decimaalteken van de taal van de site.
- **Herhalingen voorstellen.** Naast elkaar staande getalkolommen met dezelfde naam en een volgnummer (`Meting 1`, `Meting 2`) worden bij het inlezen voorgesteld als één groep herhalingen. De gebruiker kan dat in het kolommenu aanpassen.
- **Kolomkoppen.** Een kop in de vorm `naam (eenheid)` wordt bij het inlezen gesplitst. Zonder haakjes is de eenheid leeg.
- **Stijlen.** Een stijl is een vaste set standaardinstellingen (lettergrootte, lijndikte, afmeting, welke onderdelen aan staan). De vakjes per grafiek overschrijven die standaard. Een stijl wisselen zet de vakjes terug naar de standaard van de nieuwe stijl.
- **Tabellen naar Word.** Kopiëren zet de tabel als HTML-tabel op het klembord, zodat Word er een echte tabel van maakt.
- **Talen.** De teksten van de site staan in vertaalbestanden (vue-i18n), vanaf v0.2.0 opgezet, met het Engels compleet in v0.8.0. De uitvoertaal bepaalt teksten als "Figuur" of "Figure" en het decimaalteken in de uitvoer, via de getalnotatie van Vega-Lite.
- **Alleen voor de computer.** De site is ontworpen voor een computerscherm. Telefoons worden niet ondersteund.
- **Versienummer.** De versie uit het bestand `VERSION` wordt bij het bouwen in de site gezet en is zichtbaar in de site.

## Testbeslissingen

- **Wat een goede test is.** Een test controleert wat de gebruiker merkt, dus uitkomsten en geen interne details. Een test voor de SD kijkt of het getal klopt, niet hoe het berekend wordt.
- **Testframework.** Vitest, passend bij Vite.
- **Drie testgrenzen**, zo hoog mogelijk gekozen:
  1. **Statistiekmodule.** Elke berekening (beschrijvend, regressie, en vanaf v1.1.0 de toetsen) wordt getest tegen vaste referentiewaarden uit SciPy, Excel of R, met datasets mét lege en foute cellen. Dit is de belangrijkste testgrens: een foute p-waarde in een verslag is erger dan een lelijke grafiek.
  2. **Datasetinvoer.** Tekst die uit Excel geplakt is, een CSV-bestand en een Excelbestand gaan erin. Er komt een dataset uit met de juiste kolommen, eenheden, getallen en overgeslagen cellen. Ook decimale komma's en punten worden getest.
  3. **Grafiekbouwer.** Een dataset met instellingen gaat erin, een Vega-Lite-definitie komt eruit. De test controleert wat de gebruiker zou zien: staat de eenheid in de astitel, zijn de rasterlijnen uit als het vakje uit staat, klopt het decimaalteken.
- **Bestaande voorbeelden.** Er zijn nog geen tests in deze repo. Werkwijze: eerst een falende test, dan de code die hem laat slagen, dan opruimen.
- **Handmatige test.** Vóór v1.0.0 test de gebruiker de site zelf door er minstens één echt verslag mee te maken.

## Buiten de scope

- Een server, accounts, inloggen, of opslag buiten de browser ([ADR 0001](adr/0001-alle-data-blijft-in-de-browser.md)).
- Een projectbestand om op te slaan en te openen, en synchronisatie tussen apparaten.
- Gebruik op een telefoon.
- Data in lange vorm (één rij per meting).
- Getekende schema's (blokken en pijlen); daarvoor zijn draw.io en BioRender. Mogelijk later.
- Taartdiagrammen en andere grafieksoorten buiten de startset. Mogelijk later.
- Export naar PDF of LaTeX. Mogelijk later.
- Samenwerken met meerdere mensen in hetzelfde project.

## Verdere opmerkingen

- **Open punten**, te beslissen bij het ontwerp of de bouw van de betreffende versie:
  - Foutbalken: alleen SD, of ook een keuze voor SEM en 95%-betrouwbaarheidsinterval?
  - Histogram: hoe wordt het aantal klassen standaard gekozen, en kan de gebruiker het aanpassen?
  - IJklijn: kan de gebruiker een onbekende concentratie laten terugrekenen (gebruikersverhaal 24)?
  - Regressie: altijd met een vrij snijpunt, of ook een lijn door de oorsprong?
- **UI eerst.** Er wordt niets gebouwd voordat het UI-ontwerp (v0.1.0) als design artifact is goedgekeurd.
- **Versies** volgen het schema in [CLAUDE.md](../CLAUDE.md): vX.Y.Z, met X op 0 tot v1.0.0.
