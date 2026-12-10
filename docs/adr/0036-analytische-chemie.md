# Analytische chemie (v0.44.0)

De rekenregels staan in `src/stats/analytical.ts`, nagerekend met SciPy in `analytical.test.ts`.

- **Pieken in een spectrum** (128). De spectrumkaart toont alle lokale maxima met een prominentie van minstens 1 tot 25 % van het bereik (standaard 5 %). Prominentie betekent hier hetzelfde als in `scipy.signal.peak_prominences`: de hoogte boven het hoogste van de twee dalen ernaast. Een vlakke top telt één keer. Daarna wordt de x verfijnd met een parabool door de top en de buren. Een knop zet de pieken als labels (met pijl) in elke grafiek van de dataset met dezelfde x. Daarvoor zijn de bestaande annotaties gebruikt, dus je kunt de labels daarna gewoon verschuiven of weghalen.
- **Interne standaard** (134). Heeft de dataset een kolom ‘Interne standaard’ (of ‘internal standard’, of ‘IS’), dan biedt de standaardreeks-kaart aan om op de verhouding te kalibreren. De site maakt een berekende kolom y / IS en zet die op de y-as.
  - Daarbij kwam een oude fout boven: delen door een kolom hield het aantal decimalen van de teller aan. Een verhouding 5100/4800 werd zo ‘1’. Nu houdt `times`/`divide` minstens vier significante cijfers.
- **Standaardadditie** (135). Een nieuwe soort reeks, herkend aan een x-naam met ‘toegevoegd’, ‘added’, ‘spike’ of ‘standaardadditie’, behalve bij een volume-eenheid of een pH op y (dan is het een titratie). De concentratie is snijpunt / helling. De standaardfout volgt Miller & Miller, s = s(y/x)/a · √(1/n + ȳ²/(a²·Sxx)), met een 95%-interval uit t(n − 2). Getest: 17,26 ± 0,75.
- **Terugvinding** (136). Een rekenhulp met herhalingen: per gespiket monster (gespiket − gemiddelde zonder spike) / toegevoegd, met gemiddelde en SD. Buiten 80–120 % volgt een hint, omdat de grens van de richtlijn afhangt. De oude terugwinning in ‘Rendement en terugwinning’ kon maar één meting aan; die is vervangen, en dat tabblad heet nu ‘Rendement’.
- **Methodevalidatie** (137). Een rekenhulp waarin je de standaarden als twee kolommen plakt, de herhaalde bepalingen invult en eventueel een bekende waarde. Het rapport geeft:
  - lineariteit: helling en snijpunt met SE, R², s(y/x) = STAND.FOUT.YX, LOD = 3,3·s/a en LOQ = 10·s/a volgens ICH Q2;
  - herhaalbaarheid: gemiddelde, SD, RSD en het 95%-BI;
  - juistheid: bias, terugvinding en een t-toets tegen de bekende waarde.

  De getallen komen overeen met `linregress` en `ttest_1samp`. Die rekenen met dezelfde formules als de Excel-functies HELLING, SNIJPUNT, R.KWADRAAT, STAND.FOUT.YX, STDEV en T.TEST. Het rapport kan als tabel in het project.
