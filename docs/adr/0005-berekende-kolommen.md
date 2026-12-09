# Berekende kolommen: uitkomst in de cellen, SD als onzekerheid, afronden per kolom

Een berekende kolom (gemiddelde, min de blanco, log, vermenigvuldigen, procent van de controle, eenheid omrekenen, onzekerheid) bewaart zijn formule bij de kolom en zet de uitkomst als tekst in de cellen. Zo werken statistiek, grafieken, toetsen en export er zonder aanpassing mee. De cellen zijn niet te typen; ze worden opnieuw berekend zodra er iets verandert.

De onzekerheid van een gemiddelde van herhalingen is de SD van die rij. Daarna rekent de site met de gewone regels voor foutenvoortplanting: bij optellen en aftrekken √(u₁² + u₂²), bij vermenigvuldigen met een factor u · |k|, bij log10 u / (x · ln 10). De hele kolom krijgt één aantal decimalen: dat van de mediane onzekerheid, afgerond op één significant cijfer, of twee als dat cijfer een 1 of 2 is. Zonder onzekerheid houdt de site de decimalen van de invoer aan.

De blanco is standaard de rij met een tekstcel `blanco` (of `blank`), anders de rij(en) waar de concentratie of dosis 0 is. Meerdere blancorijen worden gemiddeld. Een kolom die `Blanco` heet, gaat voor als die er is. De controle bij procent van de controle is de rij met een tekstcel `controle` (of `control`).

Een voorstel op basis van de kolomnaam wordt nooit vanzelf toegepast: de gebruiker klikt op Toepassen.

## Overwogen opties

- **De uitkomst alleen tonen en niet bewaren**: afgewezen. Dan moet elke plek die met kolommen rekent de formules kennen.
- **SEM als onzekerheid van het gemiddelde**: afgewezen als standaard. Op school wordt bijna altijd gemiddelde ± SD gevraagd.
- **Afronden per rij**: afgewezen. Een kolom met wisselende decimalen is lastig te lezen en past niet in een verslag.

## Gevolgen

Wie een berekende kolom weghaalt, houdt de laatste getallen als gewone cellen. Een formule die via andere kolommen naar zichzelf verwijst, geeft lege cellen.
