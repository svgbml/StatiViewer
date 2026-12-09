# Tabelstijlen: Practicum als standaard, de voorbeeldweergave is de kopie

Een nieuwe tabel krijgt de stijl **Practicum**, die van de tabellen in de practicumhandleiding: een lichtblauwe kopregel (#DDEBF7), afwisselend lichtgrijze rijen (#F2F2F2), één dunne grijze rand om de tabel (#808080) en geen lijnen tussen de kolommen. Daarnaast zijn er **APA** (drie lijnen) en **Zonder lijnen**. Toetsuitkomsten staan altijd in de Practicum-stijl.

De tabel in de site is de HTML die `toHtml` maakt, dezelfde die bij Kopiëren voor Word op het klembord komt. Zo ziet de tabel in Word er precies uit zoals op het scherm. De Word-export (`docx.ts`) bouwt dezelfde stijl na met celkleuren, kolom- en rijspans en randen, met dezelfde kleurcodes (`STYLE_COLORS`).

Verder:

- **Duizendtallen**: een getal vanaf 10 000 krijgt een duizendtalscheiding (33.951.588 in het Nederlands, 33,951,588 in het Engels), kleinere getallen niet (1317). Zo doet de handleiding het, en het past bij de gangbare regel dat getallen van vier cijfers geen scheiding krijgen.
- **Eenheden**: in de kop (Volume (µl)) of in elke cel (1 µl).
- **Kopjes boven kolommen**: zonder eigen keuze komt de naam van een groep herhalingen boven zijn kolommen, en verdwijnt die naam uit de koppen eronder (Meting boven Gemiddelde, SD en n). Eigen kopjes gaan van kolom tot en met kolom. `spans: null` is automatisch, `[]` is geen kopjes.
- **rs-nummers** (rs gevolgd door cijfers) worden een link naar dbSNP. Andere tekst blijft tekst; alles wordt geëscapet voordat het in de HTML komt.
- **Gennamen** staan cursief in een kolom met de naam Gen of Gene, zoals de vakconventie. Met de knoppen is dat voor elke tekstkolom aan of uit te zetten.
- **Toetsentabel**: één rij per toets bij de dataset, met de vergelijking, de toetsgrootheid, df en p, uit dezelfde berekening als de toets zelf (`testRows`).
- **Totaalrij**: de som van elke getalkolom, met een lijn erboven. Ook bij kolommen waar een som weinig zegt (een positie); de gebruiker zet hem zelf aan.

## Overwogen opties

- **APA als standaard**: afgewezen. Het verslag volgt de handleiding van de opleiding, en die gebruikt de blauwe kop. APA blijft een keuze. Bestaande tabellen zonder stijl blijven APA, zodat een oud project er niet anders uitziet.
- **Een aparte voorbeeldweergave in Vue naast de kopie-HTML**: afgewezen. Twee weergaven lopen uit elkaar; nu is er één bron.
- **Opmaak in het Excel-bestand**: niet gedaan. De gebruikte Excel-bibliotheek schrijft in de gratis versie geen celopmaak. Kopiëren en plakken in Excel neemt de kleuren wel mee, omdat Excel de inline-stijlen van de HTML leest.
- **Duizendtalscheiding bij elk getal vanaf 1000**: afgewezen, zie hierboven.

## Gevolgen

`TableOut` heeft nieuwe, optionele velden (style, total, meanSd, merge, firstLine, unitsInCells, spans, italic, joins, splits). Een oudere versie van StatiViewer negeert ze en toont de tabel in APA, zonder totaalrij en kopjes. De soort `tests` kent een oudere versie niet.
