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

## Na de browsertest van blok 2 (v0.55.1)

- **100.000 rijen**: de tabel tekende maar 85 rijen, en toch kostte elke stap ongeveer 130 ms. De oorzaak zat in het statistiekpaneel: de grafiek van de regressie was een SVG met 100.091 elementen, en die moest de browser bij elke wijziging op de pagina opnieuw verwerken. Grafieken met meer dan 3000 punten tekenen op het scherm nu op canvas (`CANVAS_FROM` in `render.ts`). Exporteren als SVG of PNG blijft gelijk. Daarna kost een scrollstap 15 tot 17 ms.
- **Zoeken** sprong niet naar een treffer buiten het getekende deel. Nu scrolt de tabel er eerst heen.
- **Opvulrijen** gebruiken het echte aantal kolommen als `colspan`, niet 1000.
- **Versies vergelijken** meldde elke grafiek als ‘aangepast’. De opgeslagen versie was door de controle van het projectbestand gegaan en de huidige stand niet. Nu gaan beide erdoor. De meldingen zijn herschreven, zodat er geen ‘Dataset Dataset 21’ meer staat.
- **Voorstel**: twee getalkolommen werden altijd een lijn, ook bij ‘Controle’ en ‘Behandeld’. Nu alleen als de eerste kolom steeds oploopt of afloopt; anders wordt het een vergelijking van groepen.
- **Overzicht**:
  - Op + klikken sloot het overzicht niet.
  - Met veel datasets scrolde de hele pagina zijwaarts. Nu scrolt alleen de tabbalk.
  - De voorbeeldgrafiek is geen knop meer, omdat de tekst op de assen niet bij de naam van de knop paste (axe). De naam onder het voorbeeld is de knop.
- **Herinnering**: een knop ‘Nu bewaren’, en de balk verdwijnt zodra er een reservekopie gemaakt is.
- **Google Docs**: de platte tekst op het klembord had geen regeleinden (`innerText` werkt niet in een los document). `htmlToText` zet nu elk blok op een eigen regel en een tab tussen de cellen.
- **Fouten zoeken**: de uitleg zei ‘een verschil van 18 % lijkt bijna een verdubbeling’. Het verschil tussen trt1 en trt2 is 19 %, en vanaf 4,5 is de staaf ruim zes keer zo hoog. Een test controleert dit nu.
