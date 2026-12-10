# Vrije formules en meer kolomberekeningen

**Vrije formule.** Een berekende kolom kan een eigen formule hebben, zoals `=A*2+B` of `=[Massa]/[Volume]`. Je typt hem in het kolomvenster (‘Eigen formule’) of, zoals in Excel, met `=` in een cel van een lege kolom en Enter. Een formule geldt altijd voor de hele kolom, net als doortrekken in Excel; zo blijft het een berekende kolom volgens ADR 0005, met de uitkomst als tekst in de cellen.

De formule wordt gelezen door een eigen kleine parser (`src/data/expr.ts`), niet met `eval` of `new Function`: een gedeeld project kan zo geen code uitvoeren. Kolommen zijn een letter zoals in Excel (A is de eerste kolom) of een naam tussen haken. Bewaard wordt de formule met interne verwijzingen (`{c:<id>}`), zodat hernoemen of verschuiven van kolommen de formule niet breekt; getoond wordt hij met namen. Rekenen kan met + − * / ^ en haakjes. De functies zijn log, ln, exp, sqrt, abs, round, min, max, sin, cos, tan en pi. Machtsverheffen gaat voor het minteken (−2^2 = −4), zoals in de wiskunde; Excel doet dat andersom. **Tussen argumenten staat een puntkomma**, zoals in de Nederlandse Excel; een komma tussen twee cijfers is een decimaalteken (`round(2,345; 2)`).

De onzekerheid van een vrije formule volgt uit die van de kolommen waarnaar hij verwijst, met de eerste-orde-regel u² = Σ (∂f/∂xᵢ · uᵢ)². De afgeleiden worden numeriek bepaald, zodat dit voor elke formule werkt. Zonder onzekerheid houdt de kolom de decimalen van de invoer aan, met minstens twee significante cijfers.

**Nieuwe berekeningen.** Per rij over de herhalingen: variatiecoëfficiënt (CV% = SD / gemiddelde × 100) en geometrisch gemiddelde. Over de rijen: cumulatieve som, verschil met de vorige rij, afgeleide dy/dx (zoals `numpy.gradient` met x-waarden: tweede orde in het midden, eerste orde aan de randen), oppervlakte onder de curve vanaf de eerste rij (trapeziumregel, zoals `scipy.integrate.cumulative_trapezoid`), lege cellen lineair interpoleren (zoals `numpy.interp`, maar zonder buiten het meetbereik door te trekken) en normaliseren (van 0 tot 1, ten opzichte van de eerste waarde of van het maximum).

In de samenvatting staat CV% bij elke kolom. Onder ‘Meer maten’ staan het geometrisch gemiddelde (alleen als alle waarden groter dan 0 zijn) en een gewogen gemiddelde met een kolom als gewichten, Σ wᵢxᵢ / Σ wᵢ.

## Overwogen opties

- **De formule uitvoeren met JavaScript (`eval`)**: afgewezen. Een project komt ook binnen via een link of bestand van iemand anders (ADR 0013); dan zou een formule willekeurige code kunnen draaien.
- **Formules per cel, zoals in Excel**: afgewezen. Dan is een kolom niet meer één grootheid met één berekening, en weten grafieken en toetsen niet meer wat ze tonen.
- **De komma als scheidingsteken tussen argumenten**: afgewezen. Bij decimale komma's is `max(2,5)` dan dubbelzinnig.
- **Buiten het meetbereik interpoleren (extrapoleren)**: afgewezen, net als bij terugrekenen (ADR 0008).

## Gevolgen

Een formule die verwijst naar een weggehaalde kolom geeft lege cellen; in het kolomvenster staat dan `[?]`. Het gewogen gemiddelde is een getal in de statistiek en geen kolom.
