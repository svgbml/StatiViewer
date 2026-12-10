# Meer toetsen en maten (v0.46.0)

De rekenregels staan in `src/stats/moretests.ts`, getest in `moretests.test.ts` tegen SciPy.

- **Verwachte verhouding** (143) en **Hardy-Weinberg** (144) zitten in de bestaande chi-kwadraattoets, niet in een nieuwe soort toets.
  - Bij één reeks tellingen verschijnt het veld ‘Verwachte verhouding’: leeg is een gelijke verdeling (zoals eerst), `9:3:3:1` een verhouding, `hw` Hardy-Weinberg. De tellingen staan in één kolom of in één rij.
  - Hardy-Weinberg schat de allelfrequentie uit de data en heeft daarom df = 1.
  - Opgeslagen als `TestOut.expected`. De rekenstappen bij ‘Zelf rekenen’ volgen dezelfde berekening.
- **Permutatietoets** (148): een nieuwe soort toets voor twee onafhankelijke groepen, op het verschil in gemiddelde.
  - Exact bij hoogstens 200 000 verdelingen; anders 20 000 willekeurige met een vast zaad, zodat dezelfde data steeds dezelfde p geeft.
  - Tweezijdig zoals `scipy.stats.permutation_test`: 2 · de kleinste eenzijdige p.
- **Mediaan ± MAD** (149): een kolom MAD in de beschrijvende tabel. Het is de geschaalde MAD (× 1,4826), zodat hij naast de SD te lezen is.
- **Onzekerheidsbudget** (150): een rekenhulp. Je typt een formule met namen (dezelfde parser als het niet-lineaire model) en per naam een waarde en u. De uitkomst toont u_c volgens de GUM en per bron het aandeel in u², gesorteerd. Er is bewust geen koppeling met de kolommen gekozen: een budget gaat over één uitkomst, niet over een rij.
- **Resultaten van de klas** (151): een rekenhulp. Per regel een groep met een of meer metingen.
  - Het gemiddelde over de groepen met een interval uit de groepsgemiddelden, zodat elke groep even zwaar telt.
  - Met herhalingen ook s_r, s_L en s_R volgens ISO 5725-2, met n₀ voor ongelijke groepen, plus een one-way ANOVA.
- **Fout bij plakken opgelost**: het herkennen van apparaatinformatie eiste minstens twee getallen per rij. Daardoor viel bij twee groepen van ongelijke grootte de laatste rij weg. Een blok loopt nu door over rijen met alleen getallen en lege cellen.
