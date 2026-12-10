# Betere statistiek: effectgrootte, intervallen, power, correctie en meer uitschietermethoden

**Effectgrootte bij elke toets.** Een p-waarde zegt of een verschil toeval kan zijn, niet hoe groot het is. Bij elke toets staat daarom een effectgrootte, met klein, middelgroot en groot volgens Cohen (1988):

| Toets | Effectgrootte |
|---|---|
| t-toets | Cohen's d met de gepoolde SD, ook als de toets Welch is |
| gepaarde t-toets | d_z = gemiddeld verschil / SD van de verschillen |
| ANOVA | η² = SS tussen / SS totaal |
| Mann-Whitney | rangbiseriële correlatie 2U₁/(n₁n₂) − 1 |
| Wilcoxon | rangbiseriële correlatie (W⁺ − W⁻)/(W⁺ + W⁻) (Kerby, 2014) |
| Kruskal-Wallis | ε² = H/(n − 1) |
| correlatie | r of ρ zelf; bij Pearson met een 95%-BI via Fisher z |
| chi-kwadraat | Cramérs V, of Cohens w bij één kolom tellingen |

Bij de t-toetsen staat ook het verschil met een 95%-betrouwbaarheidsinterval, met dezelfde vrijheidsgraden als de toets. De zin met effectgrootte en interval staat na de zin van de toets, ook bij kopiëren en in het Word-verslag; de toetsentabel heeft een kolom Effectgrootte.

**Intervallen bij schattingen.** Het 95%-BI van elk gemiddelde (x̄ ± t·s/√n) staat onder ‘Meer maten’. Bij de trendlijn heeft elke coëfficiënt een 95%-BI uit s²·(JᵀJ)⁻¹, met J de afgeleiden van het model naar de parameters. Voor een rechte lijn en een polynoom is dat exact de kleinste-kwadratenformule (statsmodels OLS), voor 4PL, Michaelis-Menten en exponentieel met verschuiving de gangbare benadering (scipy curve_fit). Exponentieel en macht worden net als in Excel op de log-schaal gefit; het interval wordt daar berekend en teruggezet, en is voor a dus scheef.

**Uitleg in gewone taal.** Onder elke toets staat ‘Wat betekent dit?’: wat de p-waarde zegt (de kans op een minstens zo sterke uitkomst als er geen verschil is), wat de effectgrootte zegt, en twee valkuilen: significant maar verwaarloosbaar klein, en niet significant maar wel een groot effect. Bij een groep met minder dan 5 metingen staat een waarschuwing.

**Meerdere toetsen.** Bij twee of meer toetsen op dezelfde dataset noemt de toets de p-waarde na Holm-correctie. In een toetsentabel is ‘p na correctie’ te kiezen: Holm of Bonferroni, voor alle toetsen in die tabel samen. Holm is de standaard in de uitleg: even veilig als Bonferroni en minder streng.

**Power en steekproefgrootte.** In de rekenhulpen staat ‘Power en aantal metingen’: hoeveel metingen nodig zijn voor een gekozen power (standaard 80%), of welke power een gegeven aantal heeft. Voor twee groepen en paren met de niet-centrale t-verdeling (algoritme AS 243, omdat die van jStat niet nauwkeurig genoeg is), zoals statsmodels TTestIndPower en TTestPower; voor een correlatie met de Fisher-benadering. De effectgrootte kan ook uit een verwacht verschil en een SD komen.

**Uitschieters.** Naast Dixon en Grubbs (ADR 0010) zijn per kolom te kiezen: de boxplotregel (buiten Q1 − 1,5·IQR of Q3 + 1,5·IQR, kwartielen zoals numpy en Excel KWARTIEL.INC), de gemodificeerde z-score met mediaan en MAD (boven 3,5, Iglewicz en Hoaglin 1993) en generalized ESD voor meerdere uitschieters tegelijk (Rosner 1983, met hoogstens 10). Herhalingen in een rij en kolommen met minder dan 6 waarden blijven bij Dixon of Grubbs: de andere methoden zeggen bij zo weinig waarden niets. Rond een rechte trendlijn worden punten aangewezen met een Bonferroni-p van het extern gestudentiseerde residu onder 0,05 (ver van de lijn) of een Cooks afstand boven 4/n (veel invloed). Een kolom met een ingestelde grootheid (concentratie, tijd, lengte) wordt alleen overgeslagen als de waarden oplopen of aflopen; een lengte in cm kan ook een meting zijn.

## Overwogen opties

- **Hedges' g in plaats van Cohen's d**: afgewezen als standaard. Op school en in de meeste handleidingen staat d; het verschil is bij n ≥ 10 klein.
- **Achteraf de power van de eigen toets berekenen (observed power)**: afgewezen. Die volgt direct uit de p-waarde en zegt niets nieuws; de power-rekenhulp is voor het plannen.
- **Automatisch corrigeren voor meerdere toetsen**: afgewezen. Welke toetsen samen een familie vormen, hangt van de onderzoeksvraag af; de site laat het zien en laat de keuze aan de gebruiker.
- **Uitschieters zelf uitsluiten**: blijft afgewezen (ADR 0010).

## Gevolgen

Bestaande toetsentabellen krijgen een kolom Effectgrootte; die is als elke kolom uit te zetten. Bij een trendlijn met maar zoveel punten als parameters is er geen interval.
