# Veel variabelen (v0.47.0)

De rekenregels staan in `src/stats/multivar.ts`, getest in `multivar.test.ts`. R was niet beschikbaar; de referenties komen uit NumPy, SciPy en statsmodels, die hier dezelfde definities gebruiken als R.

Alles zit in de bestaande kaart ‘Modellen’, als vijf nieuwe soorten. Zo is er één plek voor analyses over meer dan twee reeksen, met dezelfde opslag (`dataset.model`), dezelfde kopieerknop en dezelfde grafiek onder de tabel.

- **Gemengd model** (145): een willekeurig intercept per groep (dag, groep, student), met REML zoals `lmer` en statsmodels MixedLM.
  - Voor een vaste θ = σ²_b/σ² is alles exact uit te rekenen, omdat V⁻¹ per groep een eenvoudige vorm heeft. θ volgt uit een gulden-snedezoektocht op log θ, en θ = 0 wordt apart bekeken. Zo komt de grens ‘geen spreiding tussen groepen’ er net zo uit als bij statsmodels.
  - De p-waarden zijn Wald-toetsen (z), zoals in statsmodels. De kaart toont de varianties en de ICC.
- **PCA** (146) op de correlatiematrix, zoals `prcomp(scale. = TRUE)`, met eigenwaarden via Jacobi. Het teken van een component is vrij; de grootste lading is steeds positief, zodat de uitkomst vastligt. De biplot toont de scores en de ladingen als pijlen.
- **Clusteranalyse** (147): hiërarchisch op gestandaardiseerde variabelen, met Ward (zoals `ward.D2` en scipy `ward`), gemiddelde of complete koppeling.
  - Het aantal clusters is zelf te kiezen, of automatisch bij de grootste sprong in de hoogte (2 tot 6).
  - Het dendrogram ligt op zijn kant, zodat lange namen leesbaar blijven. De clusters kunnen als tekstkolom in de dataset, om er een grafiek mee te kleuren of een toets mee te doen.
- **Correlatiematrix** (155) als tabel en heatmap. Een * markeert p < 0,05, zonder correctie; de uitleg zegt dat erbij.
- **Spreidingsmatrix** (156): hoogstens zes variabelen, als losse kleine grafieken in plaats van Vega-Lite `repeat`. Zo krijgt elke as de echte naam van de variabele, en kunnen namen met punten of haakjes geen kapotte veldnamen opleveren.
- Elke grafiek van deze soorten wordt in de tests met Vega-Lite gecompileerd. Bij de browsertest bleek een pijl met een vaste x en een veld-x2 niet te compileren; die fout vangen de tests nu.
