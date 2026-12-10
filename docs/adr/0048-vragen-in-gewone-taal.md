# Vragen in gewone taal (v0.56.0)

Boven de uitvoer staat een vraagbalk (`AskBar.vue`). Je typt bijvoorbeeld ‘staafdiagram van groei per stam’ en de site maakt die grafiek en opent hem. De logica zonder scherm staat in `src/ask.ts` en wordt getest in `ask.test.ts` (200).

## Twee wegen

1. **De site begrijpt de vraag zelf.** `understand()` zoekt woorden voor een grafiek of toets, in het Nederlands en het Engels, en de namen van kolommen en groepen. Langere namen gaan voor, zodat ‘Groei 2’ niet als ‘Groei’ telt. Wat na ‘per’, ‘tegen’, ‘versus’ of ‘by’ staat, komt op de x-as. Een vraag om te vergelijken zonder naam van een toets wordt een t-toets bij twee reeksen en een ANOVA bij meer. Dit gebeurt in de browser, zonder netwerk.
2. **Claude, alleen met een eigen sleutel.** Begrijpt de site de vraag niet en heb je een sleutel van Anthropic ingevuld, dan gaan de vraag en de kolommen (naam, eenheid, soort) naar Claude. Meetwaarden gaan nooit mee. Het antwoord is JSON volgens een vast schema (structured outputs).

Zonder sleutel en zonder herkenbare vraag krijg je uitleg over hoe je de vraag kunt stellen, en er gebeurt verder niets.

## Waarom zo

- **Eerst zelf.** De roadmap vraagt om tien gewone vragen die de juiste grafiek of toets opleveren. Die lukken zonder AI, en dan hoeft niemand een sleutel aan te maken of te betalen. Claude is er voor vragen die de woordenlijst niet dekt, zoals ‘welke behandeling werkt het best als de data niet normaal verdeeld zijn’.
- **Alles wordt gecontroleerd.** `checkIntent()` laat alleen bekende grafiek- en toetssoorten door en alleen kolommen van deze dataset. Een verzonnen kolom valt weg. Een onbekende soort, een weigering of een antwoord dat geen JSON is, maakt niets.
- **De sleutel blijft hier.** Hij staat in `localStorage` en gaat alleen naar `api.anthropic.com`. StatiViewer heeft geen server die hem kan zien. Daarom roept de browser de API rechtstreeks aan, met de officiële SDK en `dangerouslyAllowBrowser`: de sleutel is van de gebruiker zelf en bedoeld voor deze browser. De SDK wordt pas geladen bij de eerste vraag aan Claude. Zonder sleutel komt hij niet eens in de pagina.
- **Content-Security-Policy.** `connect-src` staat nu ook `https://api.anthropic.com` toe. Andere sites blijven dicht.
- **Model.** `claude-opus-5-5` met `effort: low`, omdat het om één korte keuze gaat. `fallbacks: 'default'` zorgt dat een onterechte weigering naar een ander model gaat in plaats van niets op te leveren.

## Getest

- De tien vragen uit de roadmap, plus twee extra, geven de verwachte grafiek of toets: staaf, spreiding, histogram, boxplot, lijn, t-toets, gepaarde t-toets, ANOVA, Pearson en Mann-Whitney, in het Nederlands en het Engels.
- Woorden als ‘kopie’ en ‘machine’ worden geen grafiek of toets.
- Zonder sleutel wordt de SDK niet aangemaakt en gaat er geen `fetch` de deur uit.
- Een vraag die de site zelf begrijpt, gaat ook met een sleutel niet naar buiten.
- Met sleutel bevat het verzoek de kolomnamen maar geen enkele meetwaarde. Een verzonnen kolom in het antwoord wordt eruit gehaald.
- In de browser: ‘boxplot van gewicht per groep’ maakt een boxplot, er was geen verkeer naar buiten en axe vond niets.

De echte aanroep naar Claude is hier niet uitgeprobeerd, want daarvoor is een sleutel nodig. De vorm van het verzoek is gecontroleerd met de typen van SDK 1.19.0 en met de nagebootste SDK in de test.
