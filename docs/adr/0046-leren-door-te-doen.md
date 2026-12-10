# Leren door te doen (v0.54.0)

Een vijfde tabblad in het uitlegvenster, ‘Zelf doen’, met drie oefeningen. De rekenkant staat in `src/learn/play.ts` (getest in `play.test.ts`); de onderdelen staan in `src/components/learn/`.

- **Punten verslepen** (188): acht punten van een standaardreeks met ruis. Met de muis gaat dat door te slepen, met het toetsenbord door een punt te kiezen met Tab en de pijltjes te gebruiken (Shift voor stappen van 1).
  - Elk punt is een `role="slider"` met de y-waarde als `aria-valuenow`.
  - Helling, snijpunt, R² en p staan in een `aria-live`-gebied en komen uit dezelfde `regression` als de rest van de site.
  - Getoetst tegen `scipy.stats.linregress`.
- **Fouten zoeken** (190): een met de hand getekende staafgrafiek met vijf fouten:
  - een nietszeggende titel;
  - geen eenheid;
  - een y-as die niet bij 0 begint;
  - geen spreiding;
  - een overbodige legenda in felle kleuren.

  De x-as is goed en dient als afleider. Elke plek is een knop (`role="button"`, `aria-pressed`) over dat deel van de tekening, dus ook met Tab en Enter te bedienen. Na ‘Nakijken’ staat bij elke plek of je hem goed zag, miste of onterecht aanwees, met de reden.

  Een Vega-grafiek zou die plekken niet als knoppen laten aanwijzen. Daarom is de grafiek een eigen SVG.
- **Een p-waarde opbouwen** (192): PlantGrowth (ctrl en trt2) in vijf stappen:
  1. het verschil van de gemiddelden;
  2. de standaardfout;
  3. t;
  4. de vrijheidsgraden volgens Welch;
  5. de t-verdeling met beide staarten gekleurd, en p.

  Met een schuif (een gewone `input type="range"`, dus met pijltjes te bedienen) verschuif je groep 2. Elke stap rekent dan mee. De uitkomst is gelijk aan de t-toets van de site en aan `scipy.stats.ttest_ind(equal_var=False)`: t = 2,134, df = 16,79, p = 0,0479.
- De teksten staan in beide vertaalbestanden onder `learn.play`.
