# Regressie: vrij snijpunt, door de oorsprong als keuze, en terugrekenen

Een lineaire regressie heeft standaard een vrij snijpunt (y = ax + b). Met een vakje kan de gebruiker de lijn door de oorsprong laten gaan (y = ax), omdat een ijklijn met een blanco daar soms om vraagt. Bij een groep herhalingen rekent de regressie met het gemiddelde per rij, net als de grafiek die de gemiddelden met foutbalken toont. Een onbekende x kan worden teruggerekend uit de lijn: x = (y − b) / a, zonder betrouwbaarheidsinterval.

## Overwogen opties

- **Alleen een vrij snijpunt**: afgewezen. Een lijn door de oorsprong is bij ijklijnen gebruikelijk genoeg om er een vakje voor te hebben.
- **Regressie over alle losse metingen in plaats van de gemiddelden per rij**: afgewezen. De helling is gelijk als elke rij evenveel herhalingen heeft, maar R² past dan niet bij de grafiek met gemiddelden.
- **Terugrekenen met een betrouwbaarheidsinterval**: uitgesteld. De formule is lastiger uit te leggen en voor een schoolverslag meestal niet nodig.

## Gevolgen

R² van een lijn door de oorsprong wordt berekend zoals Excel dat doet (1 − SSres / Σy²). Die waarde is meestal hoger dan bij een vrij snijpunt en is daar niet mee te vergelijken; de site zegt dat erbij.
