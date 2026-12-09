# Meer reeksen: herkennen aan grootheden, één kaart per soort, niet-lineaire fits

De site herkent acht soorten meetreeksen aan de grootheden van x en y (ADR 0005 en `quantity.ts`): verdunningsreeks (verdunning op x), dosis-respons (dosis op x, of concentratie met een percentage op y), reactiekinetiek (tijd met concentratie of absorbantie), enzymkinetiek (concentratie met snelheid), titratie (volume met pH), spectrum (golflengte op x), temperatuurreeks (temperatuur op x) en DNA-ladder (afstand met grootte). Onder de regressie staat dan een kaart met de berekening die bij die soort hoort, met een zin voor het verslag. De herkenning is een voorstel: de soort is met de hand te kiezen of uit te zetten.

De berekeningen:

- **Verdunning**: meting × verdunningsfactor. Een factor onder 1 (0,1 of 10⁻⁴) is de fractie, daarboven (10, 100) het aantal keer verdund. Bij kolonietellingen tellen alleen platen met 30 tot 300 kolonies, de gebruikelijke telbare grenzen. De helling van log(meting) tegen log(verdunning) laat zien of de reeks evenredig is (ideaal 1).
- **Dosis-respons**: de vierparameter-logistische kromme y = d + (a − d)/(1 + (x/c)^b), met c de EC50 (of IC50 als de kromme daalt) en b de Hill-helling.
- **Michaelis-Menten**: v = Vmax·[S]/(Km + [S]), rechtstreeks gefit. Lineweaver-Burk staat ernaast ter vergelijking, omdat lesboeken die nog gebruiken, met de opmerking dat die methode de laagste concentraties te zwaar laat wegen.
- **Kinetiek**: nulde, eerste en tweede orde als rechte lijn van [A], ln[A] en 1/[A] tegen de tijd. De hoogste R² wijst de orde aan, met k en de halfwaardetijd.
- **Titratie**: het equivalentiepunt in het midden van de steilste stap (grootste ΔpH/ΔV), en de pH bij het halve equivalentievolume als pKa. Zo doen leerlingen het ook met de hand.
- **Spectrum en temperatuur**: het hoogste punt, verfijnd met de top van een parabool door dat punt en zijn buren. Ligt de top aan de rand, dan zegt de site dat.
- **DNA-ladder**: log₁₀(grootte) lineair in de afstand; een rij zonder grootte is een onbekende band en krijgt een berekende grootte, met een waarschuwing buiten de ladder.

4PL en Michaelis-Menten zijn ook trendlijnen in grafieken en in de regressie, met formule en terugrekenen. Ze worden gefit met Levenberg-Marquardt, zoals `scipy.optimize.curve_fit` zonder grenzen, vanuit een paar startwaarden; de beste fit telt. De EC50 en Km zijn intern logaritmisch of positief gehouden. Een reeks begint met de passende trendlijn: 4PL bij dosis-respons, Michaelis-Menten bij een enzym, exponentieel bij een ladder met de grootte op y (dat is precies de semi-log-lijn).

Alle berekeningen zijn nagerekend met SciPy 1.18.1 en NumPy 2.5.3 (`series.test.ts`).

## Overwogen opties

- **Een aparte pagina per soort reeks**: afgewezen. De gegevens staan al in de dataset; een kaart onder de regressie houdt alles op één plek.
- **Lineweaver-Burk als hoofdmethode**: afgewezen. De omgekeerde waarden vergroten de fouten bij lage concentraties; de niet-lineaire fit is de huidige standaard.
- **Het equivalentiepunt met de tweede afgeleide of een fit op de hele curve**: uitgesteld. De steilste stap is wat de practicumhandleidingen vragen en is goed na te rekenen.
- **Een 5PL (asymmetrische) dosis-responskromme**: uitgesteld. Bij 8 tot 12 punten is een extra parameter vaak niet te schatten.

## Gevolgen

De regressie bewaart `series` (zelf gekozen soort). Een oudere versie van StatiViewer kent de trendlijnen `logistic4` en `michaelisMenten` niet en tekent dan geen lijn.
