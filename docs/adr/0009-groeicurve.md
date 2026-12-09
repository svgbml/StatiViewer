# Groeicurve: μ uit ln(OD), de log-fase als voorstel, een fitbereik voor elke trendlijn

Bij tijd op x en OD (of een telling) op y begint een nieuwe grafiek en de statistiek met een exponentiële lijn y = a·e^(μt). De groeisnelheid is μ = b, de helling van ln(OD) tegen de tijd (dezelfde lineaire regressie op de ln-schaal als Excel, ADR 0007). De verdubbelingstijd is t_d = ln 2 / μ, met de ingevulde formule erbij, zodat leerlingen de handberekening herkennen.

De exponentiële fase is een **fitbereik**: alleen punten met x tussen twee waarden tellen mee. Dat bereik bestaat voor elke trendlijn (ook voor het lineaire deel van een standaardreeks), in de statistiek en per grafiek apart. De site stelt de log-fase voor: de langste reeks opeenvolgende punten waarop ln(OD) recht is (R² ≥ 0,99), met een helling van minstens 85% van de steilste helling over drie punten en geen stap tussen buren onder 60% daarvan. Punten ervoor heten lag-fase, punten erna stationaire fase. Het voorstel wordt pas gebruikt na een klik, en geldt dan ook voor de grafieken van die dataset met dezelfde assen en een exponentiële lijn.

Een logaritmische y-as wordt in de grafiekeditor voorgesteld, niet vanzelf aangezet.

## Overwogen opties

- **Gompertz- of logistisch groeimodel over alle punten**: uitgesteld. Op school wordt de groeisnelheid uit de log-fase gevraagd; een model met vier parameters is lastig na te rekenen.
- **De fase kiezen als rijnummers**: afgewezen. Rijnummers veranderen bij sorteren; een x-bereik niet.
- **De log-fase zonder klik toepassen**: afgewezen, zoals elk voorstel (ADR 0005).

## Gevolgen

Een fitbereik in de statistiek en een fitbereik in een grafiek kunnen verschillen. De knop in de groeicurvekaart zet ze gelijk.
