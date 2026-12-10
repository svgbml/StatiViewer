# Nieuwe grafieksoorten: taart, viool, beeswarm, gestapelde en liggende staven, tweede en gebroken as

**Viool en beeswarm rekenen zelf, niet in Vega-Lite.** Vega-Lite kan een viool tekenen met een density-transform en facetten per groep. Facetten zijn echter lastig te combineren met de lagen, stijlen en figuren die de site al heeft. Daarom rekent `charts/shapes.ts` de vorm uit en tekent Vega-Lite alleen vlakken en punten. De categorieën staan op een getallenas (0, 1, 2 …) met de namen als labels. De labels staan als JSON-tekst in een Vega-expressie, dus een kolomnaam met aanhalingstekens kan niets breken.

- **Viool**: Gaussische kerndichtheid met de bandbreedte van Scott, zoals `scipy.stats.gaussian_kde`. De dichtheid loopt alleen van de kleinste tot de grootste waarde (seaborn rekent standaard twee bandbreedtes verder). Een staart voorbij de metingen suggereert waarden die er niet zijn, zoals een negatieve concentratie. Alle violen delen één schaal, zodat een bredere viool echt meer waarden bij elkaar heeft. Erin staan de mediaan (wit punt) en de kwartielen (zwarte balk).
- **Beeswarm**: elk punt schuift opzij tot het geen ander punt raakt, in pixels berekend met de hoogte en breedte van de stijl. Een punt gaat nooit verder dan 45% van de breedte van een categorie (bij heel veel gelijke waarden kunnen ze daar overlappen). Een streep markeert de mediaan.

**Taartdiagram** met de x-kolom als stukken en één y-reeks als grootte. Nul, negatief en leeg vallen weg, omdat die geen stuk van een taart kunnen zijn. Percentages staan standaard bij de stukken, met drie significante cijfers.

**Staven**: gestapeld (alleen bij meer reeksen) en liggend. Bij gestapelde staven vallen foutbalken, getallen, sterretjes en losse punten weg: een foutbalk op een gestapeld stuk is niet goed te lezen. Liggend wisselt alle x- en y-codering om, zodat foutbalken, punten en getallen meekomen. ‘Losse punten’ toont bij een groep herhalingen elke herhaling op de staaf, met een witte vulling, zodat het ook op zwarte staven zichtbaar is.

**Tweede y-as** alleen bij spreidings- en lijndiagrammen. De rechter reeksen hebben een eigen schaal, dezelfde legenda en open punten (en een gestippelde lijn), zodat in zwart-wit te zien is welke as bij welke reeks hoort. Trendlijnen en aantekeningen horen bij de linker as.

**Gebroken y-as** als twee panelen onder elkaar met dezelfde x-as (bovenste derde en onderste twee derde), met ‘//’ op de breuk. Niet bij een log-as, liggende staven of een tweede y-as. Een uitleg bij de instelling vraagt om de breuk in het bijschrift te noemen, omdat een gebroken as een verschil groter kan laten lijken.

Alle soorten werken met de stijlen, export (PNG, SVG, kopiëren) en figuren; de tests compileren elke soort met elke stijl.
