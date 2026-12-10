# Elke code een andere opgave (v0.57.0)

Testdata (v0.40.0, ADR 0032) had een zaadgetal dat alleen de ruis bepaalde. De kromme was altijd dezelfde: helling 0,1, EC50 1 µM, Km 1,8 mM, groepen 20 % en 45 % hoger. Een docent die elke student een eigen dataset wil geven, kreeg dus overal dezelfde antwoorden met wat andere ruis.

## Wat er nu is

- **Een code** van zes tekens in plaats van een zaadgetal, zonder O, 0, I of 1, zodat hij goed over te typen is. Hoofd- en kleine letters tellen gelijk. `codeSeed()` maakt er met FNV-1a een getal van. Een code van alleen cijfers blijft dat getal, zodat een oud zaadgetal dezelfde data geeft.
- **‘Elke code een andere opgave’** (standaard aan): `testdataSetup()` haalt dan de parameters van de kromme en de ruis uit de code, met een eigen generator naast die van de ruis. De grenzen houden de proef herkenbaar:
  - rechte lijn: helling 0,02 tot 0,25 per mg/L, ruis 0,5 tot 12 %;
  - Bradford: plateau, afbuiging en blanco;
  - groeicurve: plateau, groeisnelheid en lag-fase;
  - dosis-respons: EC50 van 0,1 tot 5 µM, Hill-helling 0,7 tot 2;
  - enzymkinetiek: Vmax 0,8 tot 5 en Km 0,5 tot 6 mM;
  - groepen: behandeld 0,9 tot 1,35 keer en hoge dosis 0,9 tot 1,6 keer de controle, met 5 tot 20 % ruis. Soms is er dus geen verschil, en dan hoort de toets dat ook te laten zien.

  De ruisstap ligt vaker laag dan hoog (`u²`), zodat de meeste opgaven netjes zijn en een paar rommelig.
- **Antwoordblad** (`testdataKey()`) in een uitklapblok onder het formulier: de ingestelde waarden en wat er met precies deze getallen uit hoort te komen. Bij de rechte lijn zijn dat de helling, het snijpunt en de R² van de kleinste-kwadratenlijn. Bij de krommen is het de R² van de echte kromme; een goede fit komt daar net boven uit. Bij de groepen zijn het de gemiddelden in de tabel en de p van een one-way ANOVA. Het blad rekent met de afgeronde getallen die in de tabel staan.
- **De code in de notities** van de dataset, zodat een docent in het project van een student ziet welke opgave het was.

## Waarom zo

- Zonder vinkje verandert er niets aan de getallen. De bestaande tests bewijzen dat.
- Het antwoordblad staat in hetzelfde formulier als de code. Een site zonder server kan docent en student niet uit elkaar houden; wie het blad wil zien, kan het openen. Het blad is bedoeld om na te kijken, niet om af te schermen. Een docent die dat wel wil, maakt de datasets zelf en deelt het projectbestand.
- Een tekstcode is makkelijker te delen dan een getal van zeven cijfers, en houdt toch ruim vier miljard opgaven mogelijk.
