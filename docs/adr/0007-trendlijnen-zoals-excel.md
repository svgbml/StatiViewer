# Trendlijnen: gerekend zoals Excel, R² op de schaal van de fit

Elke trendlijn wordt berekend zoals Excel dat doet, zodat een leerling zijn uitkomst met die van een klasgenoot in Excel kan vergelijken:

- **Exponentieel** (y = a·e^(bx)) en **macht** (y = a·x^b) zijn lineaire regressies op de logaritme van y (en x). R² geldt op die logaritmische schaal, net als in Excel. Punten met y ≤ 0 (of x ≤ 0) tellen niet mee; de site zegt hoeveel punten zijn overgeslagen en waarom.
- **Logaritmisch** (y = a·ln(x) + b) laat punten met x ≤ 0 weg.
- **Polynoom** (graad 2 tot 6) met de kleinste-kwadratenmethode, ook door de oorsprong. R² door de oorsprong is 1 − SSres / Σy², zoals bij een lineaire lijn (ADR 0002).
- **Exponentieel met verschuiving** (y = a·e^(bx) + c) heeft Excel niet. De site zoekt b met een gulden-snedezoektocht; bij een vaste b zijn a en c lineair. R² is hier de gewone R² op de oorspronkelijke schaal.
- **Voortschrijdend gemiddelde** volgt de punten op volgorde van x en heeft geen formule en geen R².

Terugrekenen kan bij elk type behalve het voortschrijdend gemiddelde. Een kwadratische lijn gebruikt de abc-formule; bij twee oplossingen kiest de site die binnen het meetbereik (of het dichtst bij het midden ervan) en toont beide. Bij hogere graden zoekt de site tekenwisselingen rond het meetbereik.

De vergelijking in de grafiek is platte tekst met Unicode-machten waar dat kan (x², eᵇˣ). Een e-macht met een getal staat als e^(0,231x) of exp(0,231x), naar keuze. In het statistiekpaneel staat de formule als MathML; kopiëren voor Word zet die MathML als tekst op het klembord, wat Word als vergelijking plakt.

## Overwogen opties

- **Exponentieel met niet-lineaire kleinste kwadraten op de oorspronkelijke schaal**: afgewezen als standaard. Dat geeft andere waarden dan Excel, wat verwarrend is bij het nakijken. Wie een verschuiving nodig heeft, kiest Exponentieel + c.
- **De formule in de grafiek als MathML of afbeelding**: afgewezen. Vega tekent alleen tekst; platte tekst blijft scherp in PNG en SVG.
- **Bij twee oplossingen niets kiezen**: afgewezen. De oplossing buiten het meetbereik is bij een ijklijn vrijwel altijd fout.

## Gevolgen

R² van een exponentiële lijn of machtslijn is niet te vergelijken met R² van een lineaire lijn op dezelfde data. De site zegt dat erbij.
