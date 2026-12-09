# Foutbalken: SD of SEM; histogramklassen volgens Sturges

Foutbalken bij een groep herhalingen tonen standaard ± 1 SD. De gebruiker kan kiezen voor ± 1 SEM of geen foutbalken. Een histogram kiest het aantal klassen met de regel van Sturges (⌈log₂ n⌉ + 1); de gebruiker kan zelf een aantal opgeven. Vega-Lite rondt de klassengrenzen af op mooie getallen, dus het aantal klassen kan een of twee afwijken van het gevraagde aantal.

## Overwogen opties

- **Ook een 95%-betrouwbaarheidsinterval**: uitgesteld tot v0.9.0, omdat daarvoor de t-verdeling nodig is. Sinds v0.9.0 kan het: gemiddelde ± t(0,975; n − 1) × SEM.
- **Alleen SD**: afgewezen. SEM wordt in veel verslagen gevraagd en kost bijna niets extra.
- **Vaste klassenbreedte in plaats van een aantal klassen**: afgewezen. Een aantal klassen is makkelijker te begrijpen voor wie net begint.

## Gevolgen

Wie SEM kiest, moet dat in het bijschrift vermelden; de site zet het niet zelf in de grafiek.
