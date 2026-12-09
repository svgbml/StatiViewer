# Delen zonder eigen server: link, bestand en je eigen cloudopslag

ADR 0001 sluit een eigen server, database en accounts uit. Delen mag wel, zolang StatiViewer zelf niets opslaat:

- **Link**: het project gaat gecomprimeerd in het deel van de link na `#`. Een browser stuurt dat deel nooit naar de server, dus ook GitHub Pages ziet de data niet. Wie de link opent, krijgt een kopie van het project in zijn eigen browser. De link is een momentopname: latere wijzigingen gaan er niet vanzelf in mee.
- **Projectbestand**: exporteren en weer openen, voor projecten die te groot zijn voor een link. Dit vervangt de afwijzing van een projectbestand in ADR 0001.
- **Eigen cloudopslag**: opslaan in Google Drive of OneDrive gaat met het account van de gebruiker, rechtstreeks vanuit de browser. De data staat dan bij de gebruiker, niet bij StatiViewer.

## Overwogen opties

- **Een eigen database met deellinks**: afgewezen, om dezelfde redenen als in ADR 0001.
- **Een linkverkorter of plakdienst**: afgewezen. Dan staat de data bij een derde partij.

## Gevolgen

Iedereen met de link kan de data zien; de site zegt dat bij het delen. Een link wordt lang bij grote datasets. Boven een grens van ongeveer 100 kB stelt de site een projectbestand voor, omdat chat- en mailprogramma's lange links soms afkappen.

Samen tegelijk in één project werken (idee 86) blijft open. Dat vraagt een dienst die berichten doorgeeft tussen browsers, ook bij peer-to-peer. Voor die keuze wordt een aparte ADR geschreven.
