# Verslag schrijven (v0.52.0)

De nieuwe functies staan in `src/export/results.ts`, getest in `results.test.ts`. `buildReport` krijgt één nieuwe optie, `outline`.

- **Resultaten in lopende tekst** (173): per dataset een alinea. Eerst een verwijzing naar de tabellen en figuren met hun nummers uit het verslag, dan de ijklijn (vergelijking, R² en n) en daarna de zin van elke toets met het nummer van de toetstabel.
  - De zinnen van de toetsen komen uit dezelfde toetsuitvoer als in de rest van de site. Ze worden dus niet opnieuw geschreven.
  - Getallen staan op vier significante cijfers. Het is een voorstel: de student kopieert de tekst en past die aan.
- **Controlelijst** (174): zes punten die de site zelf kan nakijken:
  - bijschriften;
  - een eenheid in de astitels (een haakje, een schuine streep of ‘in’);
  - meetkolommen met wisselende decimalen (0,30 dat 0,3 werd);
  - tabellen met meer decimalen dan de metingen toelaten;
  - grafieken die los én in een figuur staan en daardoor twee nummers krijgen;
  - alt-teksten.

  De lijst waarschuwt alleen. Een kolom zonder eenheid kan terecht zijn (een aantal, een verhouding).
- **Verslagopzet** (175): met `outline` krijgt het verslag de volgorde inleiding, methode, resultaten, discussie, bijlage.
  - Inleiding en discussie bevatten alleen een cursieve aanwijzing tussen haken, zodat duidelijk is wat de student nog moet schrijven.
  - De resultatenalinea staat bovenaan elke dataset. De toetszin onder de tabel vervalt dan, zodat dezelfde zin niet twee keer in het verslag staat.
  - De nummers van tabellen en figuren blijven gelijk aan die van het gewone verslag.
- **Ruwe data als bijlage** (176): in de opzet staat de bijlage met gegevens altijd aan. De optie ‘Ook de gegevens’ verdwijnt dan uit het scherm.
