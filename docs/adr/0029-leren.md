# Leren: uitleg, oefenmodus, tussenstappen, voorbeeldprojecten en woordenlijst

**Eén uitlegvenster, pas geladen als je het opent.** De knop ‘Uitleg’ bovenaan en de ?-knoppen naast de grafieksoort en de toets openen hetzelfde venster, met tabbladen voor grafieken, toetsen, de woordenlijst en voorbeeldprojecten. De teksten staan in `src/learn/content/nl.json` en `en.json`, niet in de gewone vertaalbestanden: ze zijn samen zo'n 40 kB en zitten zo in een eigen deel van de site dat pas laadt bij het openen. Een test controleert dat elke grafieksoort (wat, wanneer, voorbeeld, let op) en elke toets (wat, wanneer, voorwaarden, nulhypothese, voorbeeld) in beide talen tekst heeft; dat is de ‘klaar als’ van deze versie. Bij een grafieksoort of toets met een passend voorbeeldproject staat een knop om dat te openen.

**Tussenstappen uit dezelfde getallen als de toets.** `learn/steps.ts` schrijft per toets de algemene formule en de ingevulde formule. De invoer komt uit `testInput` in `testOut.ts`, dat `runTest` nu ook gebruikt; zo rekenen de stappen en de toets altijd met dezelfde waarden. De eindwaarde (t, F, H, U, T, r, χ², OR) komt uit dezelfde functie als de toets. Tussenuitkomsten staan op vier significante cijfers (bij grote getallen één cijfer meer dan het gehele deel), de p-waarde staat erbij met de opmerking dat die uit de verdeling komt en niet met de hand. De tussenwaarden zijn in `steps.test.ts` vergeleken met NumPy 2.5.3, SciPy 1.18.1 en statsmodels 0.15.0:
- Welch: SE en df volgens Welch–Satterthwaite ([Welch, 1947](https://doi.org/10.1093/biomet/34.1-2.28)); Student met de gepoolde variantie.
- ANOVA: SSB en SSW gelijk aan `anova_lm`.
- ANCOVA: de rest (SSE) van drie modellen, met de formules voor parallelle lijnen (ΣSyy − (ΣSxy)²/ΣSxx); gelijk aan de `ssr` van statsmodels.
- Mann-Whitney en Kruskal-Wallis met rangsommen en de correctie voor gelijke waarden zoals in [`scipy.stats.kruskal`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.kruskal.html).
- Chi-kwadraat met de verwachte aantallen zoals `expected_freq`; Fisher met de kans op de tabel zoals `hypergeom.pmf`.
- Twee-weg ANOVA toont de MS en F per factor uit de type II-kwadratensommen; het afleiden van die kwadratensommen zelf (modellen vergelijken) is voor de hand te ingewikkeld en staat er als uitleg bij.

**Oefenmodus: eerst zelf rekenen.** Eén schakelaar in het statistiekpaneel en bij elke toets, onthouden in deze browser. Aan: de uitkomsten (tabel, zin, uitleg, kopiëren) zijn verborgen en er verschijnen invulvakjes voor de toetsgrootheid en de vrijheidsgraden, plus de vraag of de uitkomst significant is. In het statistiekpaneel: gemiddelde, SD, SEM en mediaan van een gekozen reeks. Na ‘Controleren’ staan de tussenstappen eronder. Nakijken (`checkAnswer`):
- goed: de uitkomst afgerond op het aantal decimalen dat de student typte, en hoogstens 0,5% ernaast;
- goed afgerond maar te grof (bijvoorbeeld 2 voor 2,33): vraag om meer decimalen;
- tot 2% ernaast: ‘bijna’, meestal door tussendoor af te ronden;
- anders fout.
De p-waarde wordt niet gevraagd: die is met de hand alleen uit een tabel te benaderen. De vraag ‘significant?’ toetst wel of de student de uitkomst goed leest.

**Voorbeeldprojecten.** Zes voorbeelden die passen bij een practicum: groeicurve, Bradford-ijklijn, drie antibiotica (ANOVA), resistentie in een kruistabel (chi-kwadraat), hartslag voor en na (gepaard) en twee meetmethoden (Bland-Altman). Een voorbeeld opent als nieuw project met het label ‘Voorbeeld’ en gaat door dezelfde controle als een geopend projectbestand. De gegevens zijn met ruis gemaakt in een realistisch bereik, en de notities zeggen dat ze verzonnen zijn, zodat niemand ze voor echte metingen aanziet.

**Woordenlijst.** 34 begrippen in beide talen, alfabetisch en doorzoekbaar. De definities volgen gangbare handboeken, onder meer het [NIST/SEMATECH e-Handbook of Statistical Methods](https://www.itl.nist.gov/div898/handbook/); LOD en LOQ volgen [ICH Q2(R1)](https://database.ich.org/sites/default/files/Q2%28R1%29%20Guideline.pdf) (3,3σ/S en 10σ/S), Bland-Altman volgt [Bland en Altman (1986)](https://doi.org/10.1016/S0140-6736(86)90837-8), en de snorharen van de boxplot (1,5 × de kwartielafstand) zijn de standaard van [Vega-Lite](https://vega.github.io/vega-lite/docs/boxplot.html) die de site gebruikt.
