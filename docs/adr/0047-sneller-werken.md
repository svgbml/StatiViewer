# Sneller werken (v0.55.0)

De logica zonder scherm staat in `src/workflow.ts` en wordt getest in `workflow.test.ts`.

- **Voorstel na het plakken** (193): een nieuwe dataset zonder grafiek, tabel of toets krijgt een kaart boven de tabel (`SetupCard.vue`). Eén klik op ‘Zo doen’ maakt het voorstel; ‘Zelf kiezen’ verbergt de kaart. Het voorstel hangt af van de gegevens:
  - Een onafhankelijke x (concentratie, tijd, verdunning) of precies twee getalkolommen: een spreidingsdiagram met rechte lijn, de regressie in de statistiek van de dataset en een gegevenstabel.
  - Twee of meer meetreeksen: een staafdiagram, een samenvattingstabel (of gemiddelden bij groepen) en een t-toets of ANOVA.
  - Eén meetkolom: een histogram en een samenvatting.

  `setupSeen` op de dataset onthoudt dat de kaart weg mag. Het projectbestand bewaart dit ook.
- **Overzicht en naast elkaar** (195, 194): een tabblad ‘Overzicht’ toont elke dataset met kleine voorbeelden van zijn grafieken. Klik op een voorbeeld om de grafiek te openen. Vink twee grafieken of datasets aan om ze groot naast elkaar te zien; een derde vinkje vervangt het oudste. Naast elkaar kijken gebeurt in het overzicht en niet in het werkscherm, zodat de tabel en de uitvoer hun ruimte houden.
- **Twee versies vergelijken** (196): in de versiegeschiedenis legt ‘Vergelijken’ een versie naast de huidige stand. `diffProjects` vergelijkt op id, zodat een hernoemde dataset of grafiek niet als nieuw telt. Het meldt:
  - hernoemde, nieuwe en verwijderde datasets en kolommen;
  - een ander aantal rijen;
  - veranderde cellen, met hoogstens vijf voorbeelden (berekende kolommen tellen niet mee, die volgen vanzelf);
  - nieuwe, verwijderde en aangepaste grafieken, tabellen, toetsen, figuren en schema's.
- **100.000 rijen** (198): vanaf 400 zichtbare rijen tekent de tabel alleen de rijen in beeld, met 30 rijen buffer erboven en eronder. Twee lege opvulrijen houden de schuifbalk op de goede lengte. De hoogte van een rij en van de kop worden gemeten, zodat het bij elke zoomstand klopt. Een cel buiten beeld (pijltjes, zoeken, klik in een grafiek) wordt eerst in beeld gescrold en krijgt daarna de focus. Onder de 400 rijen verandert er niets.
- **Herinnering voor een reservekopie** (199): na zeven dagen met wijzigingen zonder reservekopie (projectbestand of Excel via Delen) verschijnt een balk. ‘Later’ stelt de herinnering drie dagen uit. De datum staat per project in `localStorage`. Een leeg project krijgt geen herinnering.
