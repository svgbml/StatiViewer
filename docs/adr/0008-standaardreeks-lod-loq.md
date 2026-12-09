# Standaardreeks: LOD en LOQ uit de residuen, onbekenden zonder concentratie, bereik van de standaarden

Een standaardreeks is een lineaire regressie van het signaal op de concentratie (ADR 0002). Daarbij geldt:

- **σ** is de standaardfout van de residuen, s(y/x) = √(Σ residu² / (n − 2)), of n − 1 bij een lijn door de oorsprong.
- **LOD = 3,3·σ/a** en **LOQ = 10·σ/a**, met a de helling (ICH Q2(R2)). De blanco telt als gewone standaard met concentratie 0.
- **Onbekende monsters** zijn de rijen met een signaal maar zonder concentratie. Zo werkt een tabel zoals leerlingen hem in Excel maken (standaarden boven, monsters eronder) zonder iets in te stellen. Een aparte kolom met signalen kan met een berekende kolom `Terugrekenen met de standaardreeks`.
- **Terugrekenen** geeft x₀ = (y₀ − b)/a met de standaardfout s(x₀) = s(y/x)/a · √(1/m + 1/n + (y₀ − ȳ)²/(a²·Sxx)) (Miller & Miller), met m het aantal herhalingen van het monster. Die onzekerheid bepaalt de afronding van de kolom (ADR 0005).
- **Buiten het lineaire bereik** betekent: een teruggerekende concentratie onder de laagste of boven de hoogste standaard. Een waarde onder de LOQ krijgt een eigen, mildere melding.

## Overwogen opties

- **LOD uit de SD van herhaalde blanco's (3·s_blanco)**: afgewezen als standaard. Op school zijn er zelden genoeg blanco's; de methode uit de residuen werkt met elke reeks.
- **Het lineaire bereik zelf schatten (bijvoorbeeld door punten weg te laten tot R² stijgt)**: afgewezen. Dat is niet uit te leggen en hangt af van een willekeurige grens. De residuenplot laat zien of de lijn krom wordt.
- **Monsters in een aparte tabel invoeren**: afgewezen. Dat is een tweede invoerplek naast de dataset.

## Gevolgen

De kaart Standaardreeks verschijnt alleen bij een lineaire trendlijn in het statistiekpaneel.
