# Datasets combineren en ordenen, en tijdkolommen

Onder **Combineren en ordenen** bij een dataset staan acht handelingen: dupliceren, onder elkaar, naast elkaar, breed naar lang, lang naar breed, filteren, groeperen en verstreken tijd. Behalve verstreken tijd maakt elke handeling een **nieuwe dataset** en laat de oude staan. Zo is er altijd een weg terug, ook na veel stappen, en blijven grafieken en toetsen bij de oorspronkelijke gegevens kloppen. De logica staat in `combine.ts` en `time.ts`.

Keuzes:

- **Onder elkaar** zet kolommen met dezelfde naam en eenheid samen (zonder hoofdlettergevoeligheid), andere komen erbij. Standaard komt er een kolom Dataset voor, zodat je daarna per dag of per groep kunt groeperen of toetsen.
- **Naast elkaar** met een sleutelkolom werkt als VERT.ZOEKEN: elke rij krijgt de eerste nog niet gebruikte rij met dezelfde sleutel; rijen die alleen in de andere dataset staan komen onderaan. Zonder sleutel gaat het rij voor rij.
- **Lang naar breed** verliest nooit iets: komt dezelfde combinatie vaker voor, dan krijgt elke herhaling een eigen rij.
- **Filteren** vergelijkt als getal als beide kanten een getal zijn (0,2 en 0.2 zijn gelijk), anders als tekst zonder hoofdletters. Alle voorwaarden moeten kloppen (en, niet of).
- **Groeperen** geeft per groep het gemiddelde, de SD (n − 1) en n van elke getalkolom, met één decimaal meer dan de invoer.
- **Tijden** blijven tekst in de cel. `time.ts` leest kloktijden (9:15, 09:15:30), datums (9-12-2026, 2026-12-09) en beide. Een datum met streepjes of schuine strepen is dag-maand-jaar, zoals in Nederland; Amerikaanse maand-dag-jaar wordt niet herkend. Alles in UTC, zodat de overgang naar zomertijd geen uur verschil geeft. Kloktijden zonder datum lopen over middernacht door: een tijd die kleiner is dan de vorige hoort bij de volgende dag.
- **Verstreken tijd** is een berekende kolom (ADR 0005) met de eenheid van de kolom zelf: verander je h in min, dan rekent hij opnieuw. Zo wordt een groeicurve met kloktijden zonder Excel een grafiek met uren, inclusief trendlijn.
- **Een tijdas**: staat een kolom met tijden of datums op de x-as van een punt- of lijngrafiek, dan wordt het een echte tijdas met kloktijden of datums als labels. Trendlijnen, logaritmische assen en aantekeningen werken alleen met getallen; daarvoor is verstreken tijd er.

## Overwogen opties

- **De dataset zelf aanpassen** (in plaats van een nieuwe maken): afgewezen voor alles behalve verstreken tijd. Filteren of omzetten van breed naar lang breekt anders de grafieken en toetsen die al bij de dataset horen.
- **Een eigen kolomsoort voor tijd**: uitgesteld. Elke kolom is nu getal of tekst; een derde soort raakt de invoer, het plakken, de export en alle berekeningen. Een tekstkolom die als tijd gelezen wordt, geeft hetzelfde resultaat.
- **Maand-dag-jaar herkennen aan de taal van de site**: afgewezen. Dezelfde dataset zou dan in het Engels andere tijden geven. ISO (2026-12-09) werkt in beide talen.

## Gevolgen

Berekende kolommen kennen `{ op: 'elapsed', of }`. Een oudere versie van StatiViewer kent die niet en laat de laatst berekende waarden staan.
