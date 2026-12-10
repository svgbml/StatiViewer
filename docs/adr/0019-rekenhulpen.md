# Rekenhulpen: verdunnen, oplossingen, Lambert-Beer, rendement en reactiemix

De rekensommen die bij bijna elk practicum terugkomen, in één venster (knop ‘Rekenhulpen’ bovenin), los van een dataset. Elke rekenhulp is een zuivere functie in `src/calc/helpers.ts`: getallen erin, getallen eruit, `null` als het niet kan. De component doet alleen de invoer en de weergave.

**Eén veld leeg laten.** Bij C₁V₁ = C₂V₂ en Lambert-Beer (A = ε·l·c) laat je het veld leeg dat je zoekt; dat wordt uitgerekend. Zo is er één venster per formule in plaats van vier. Een verdunning waarbij de nieuwe concentratie hoger is dan de stock, of V₁ groter dan V₂, geeft een melding in plaats van een getal.

**Eenheden.** Bij C₁V₁ moeten beide concentraties en beide volumes in dezelfde eenheid; de eenheid is alleen een label en wordt niet omgerekend. Bij een oplossing maken worden concentratie en volume wel omgerekend (via `concentrationUnit` uit de formules, ADR 0008), omdat daar de massa in grammen uit moet komen. **% betekent massa per volume** (g per 100 mL), de gangbare betekenis bij oplossingen in het lab; % (v/v) is daar een verdunning en hoort bij C₁V₁. Een zuiverheid onder 100% deelt de massa door de zuiverheid.

**Getallen.** Uitkomsten met 4 significante cijfers; boven 100 000 en onder 0,0001 als macht van tien (1 × 10⁸ kve/mL), wat bij een verdunningsreeks van bacteriën anders onleesbaar wordt.

**Reactiemix.** Eén component zonder volume (meestal water) vult elke reactie aan tot het totaalvolume. Wat per buis apart gaat, zoals het template, staat met ‘apart’ wel in de tabel maar niet in de mastermix. Extra voor pipetteerverlies is een percentage of een aantal reacties. ‘Als tabel toevoegen’ maakt een dataset met de mix en een tabel in de Practicum-stijl met totaalrij, die zo naar Word kan. De volumes in die dataset zijn op 0,001 µL afgerond, zodat de totaalrij precies klopt; de decimalen van de tabel zijn daarna in te stellen.

De voorbeelden (PCR van 25 µL en een BigDye-sequencingreactie van 10 µL) zijn algemene voorbeelden, niet uit een bepaalde handleiding. Het venster zegt erbij dat je ze met je eigen handleiding controleert.

## Overwogen opties

- **De rekenhulpen als berekende kolommen in een dataset**: afgewezen. Een verdunning reken je meestal één keer uit voordat er een dataset is; een kolom per rij past daar niet bij. Voor rij-voor-rij-berekeningen bestaan de berekende kolommen al (ADR 0005).
- **Eenheden bij C₁V₁ omrekenen** (mg/mL naar µg/mL): afgewezen. Dat vraagt per veld een eenheid en levert meer kans op een verkeerde keuze dan het oplevert.
- **% standaard als m/m**: afgewezen. Op het practicum gaat het bij een procentuele oplossing bijna altijd om m/v (een 0,9%-zoutoplossing is 0,9 g per 100 mL).

## Gevolgen

De rekenhulpen bewaren niets: sluit je het venster, dan zijn de getallen weg, behalve een reactiemix die je als tabel hebt toegevoegd. Wie een eigen mix vaker gebruikt, maakt hem één keer als tabel en dupliceert die dataset.
