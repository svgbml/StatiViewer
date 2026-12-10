# Importeren uit het lab: platen, apparaatbestanden, Google Sheets en foto's

Vier nieuwe manieren om gegevens binnen te halen, allemaal zonder eigen server (ADR 0001 en 0006).

**Wellsplaten.** `findPlates` zoekt in een export een kopregel 1, 2, 3, … met daaronder rijen A, B, C, … (BioTek Gen5, Tecan, BMG en de meeste andere platereaders), of een lijst met wellnamen (A1, A01) en waarden. Platen van 6 tot 384 wells; staan er meer platen in een bestand (bijvoorbeeld twee golflengten), dan kies je er een. In de plaateditor wijs je wells aan als standaard (met concentratie), blanco, monster of niet gebruikt, door te slepen of op een rij- of kolomkop te klikken. Eén waarde per rij betekent herhalingen naast elkaar, de gangbaarste indeling; per kolom kan ook. De plaat is een heatmap van wit naar teal, zodat een lege of afwijkende well meteen opvalt.

Een ingedeelde plaat wordt een dataset met één rij per standaard, de blanco (als concentratie 0) en elk monster, met de wells als groep herhalingen, en een berekende kolom die de monsters terugrekent met de standaardreeks (ADR 0002 en 0008). Een platereaderexport wordt zo zonder knippen en plakken een standaardreeks met uitkomsten.

**Apparaatbestanden.** Een spectrofotometer of ander apparaat zet vaak regels met informatie boven en onder de meting. `findDataBlock` neemt het grootste blok rijen met minstens twee getallen, met de kopregel erboven; de rest komt in de notities van de dataset, en is met één vinkje toch in te lezen. Het scheidingsteken wordt gekozen op alle regels, niet alleen de eerste (die is bij een apparaat vaak `Instrument;UV-1900`).

**Google Sheets.** Een deellink wordt het CSV-adres van de gviz-export van docs.google.com. Je browser haalt de sheet daar rechtstreeks op, zonder cookies en zonder verwijzer; andere adressen dan https://docs.google.com worden geweigerd. De sheet moet gedeeld zijn met iedereen met de link. Dit is de enige plek waar de site zelf iets van een andere server haalt, en alleen als je daar zelf om vraagt.

**Foto of scan.** Tekstherkenning met Tesseract (tesseract.js, Apache 2.0) in een webworker. Het programma (3,9 MB) en het Engelse LSTM-taalmodel (2,9 MB, Apache 2.0) staan op de site zelf, niet op een CDN, en worden pas geladen als iemand een foto kiest. Engels volstaat: het gaat om getallen en korte kopjes. De herkende tekst komt in het plakvak, zodat je elk getal kunt nakijken voordat er een dataset van wordt. Bekende verwarringen in getallen (O voor 0, l voor 1) worden hersteld.

## Overwogen opties

- **Een eigen parser per merk platereader**: afgewezen. De kopregel 1–12 met rijen A–H staat in vrijwel elke export; per merk zou een lijst bijgehouden moeten worden.
- **Tekstherkenning via een online dienst** (zoals Google Vision): afgewezen. Dan gaat de foto naar een server, en dat past niet bij ADR 0001.
- **Het Nederlandse taalmodel erbij**: afgewezen. Nog 10 MB voor weinig winst bij getallen.
- **Google Sheets via de API met inloggen**: afgewezen. Vraagt een Google-project, sleutels en toestemming; een deellink is genoeg voor een practicumtabel.

## Gevolgen

De site wordt bij het bouwen ongeveer 7 MB groter (Tesseract en het taalmodel), maar die bestanden worden alleen bij een foto gedownload. Een offline versie (v0.38.0) moet ze niet vooraf opslaan. Of de gviz-export van Google cross-origin te lezen blijft, bepaalt Google; als dat verandert, geeft de site een foutmelding en blijft downloaden als CSV en dat bestand openen werken.
