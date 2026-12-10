# Regressie en methodevergelijking (v0.45.0)

De rekenregels staan in `src/stats/methodcomp.ts` en zijn getest in `methodcomp.test.ts`.

- **Past een rechte lijn?** (139) De standaardreeks-kaart toont twee toetsen, op elke meting apart (herhalingen tellen los):
  - de Mandel-toets (ISO 8466-1, DIN 38402-51): rechte tegen tweedegraads lijn, F met 1 en n − 3 vrijheidsgraden;
  - bij herhalingen de lack-of-fit-toets: de afwijking van de lijn tegen de zuivere fout, F met k − 2 en n − k vrijheidsgraden.

  Is één van de twee significant, dan waarschuwt de kaart dat de reeks afbuigt. Ze stelt het grootste bereik vanaf de laagste concentratie voor waarin Mandel niet meer significant is, met minstens vier concentraties. Een klik zet dat bereik bij ‘Alleen x van … tot …’.
  - De Bradford-testdata uit de browsertest krijgt nu de waarschuwing (Mandel p < 0,001) met het voorstel 0 tot 500 µg/ml.
- **Gewogen regressie** (140) met 1/x of 1/x². De gewichten worden genormaliseerd tot Σw = n (Miller & Miller), en punten met x ≤ 0 vallen weg. Terugrekenen gebruikt Miller & Miller 5.15, met het gewicht van het monster uit zijn eigen x.
  - De weging is een instelling van de regressie (`regression.weight`) en van de berekende kolom (`backCalc.weight`); beide staan in sanitize.
  - LOD en LOQ blijven die van de ongewogen lijn. De trendlijn in de grafiek blijft ook ongewogen, omdat de trendlijnen in `fit.ts` voor alle grafieken gelden. De kaart zegt dat erbij.
  - Getest tegen statsmodels WLS.
- **Deming en Passing-Bablok** (141), in een nieuwe soort reeks ‘methodevergelijking’. Die wordt herkend aan x en y met dezelfde grootheid en eenheid, of aan ‘methode’ of ‘referentie’ in beide namen.
  - Deming (vaste formule, λ = σ²y/σ²x, standaard 1) is getest tegen een SVD, en scipy.odr geeft hetzelfde op zes decimalen. Het interval komt uit een jackknife met t(n − 1), zoals mcr.
  - Passing-Bablok volgt het artikel uit 1983: de verschoven mediaan, de rangnummers M1 en M2 voor het interval, en het snijpunt als mediaan van y − b·x.
  - Het pakket methcomp bleek fouten te hebben in beide formules; het is niet als referentie gebruikt.
  - De kaart concludeert ‘geen verschil’ als het interval van de helling 1 bevat en dat van het snijpunt 0.
- **Equivalentietoets** (142), in dezelfde kaart. TOST voor gepaarde metingen (y − x) met een zelf gekozen marge: p is de grootste van de twee eenzijdige p's, met het 90%-interval erbij. Getest tegen statsmodels `ttost_paired`.
