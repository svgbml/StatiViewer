# Projectbestand, deellink en Word-verslag

Dit werkt ADR 0006 uit.

**Projectbestand.** Een project gaat als JSON in een bestand met de extensie `.stativiewer`: `{ format: "stativiewer", version: 1, project }`. Wat alleen voor het open tabblad telt (open uitvoer, open figuur) gaat niet mee. Een nieuwere `version` weigert de site met de vraag de pagina te verversen, zodat een oude versie een nieuw bestand niet half leest.

**Deellink.** Hetzelfde JSON, ingepakt met `deflate-raw` (de `CompressionStream` van de browser) en in base64url na `#p=`. Boven 100 000 tekens stelt de site het bestand voor (ADR 0006). Wie een link opent, krijgt eerst de vraag of hij het project als kopie wil openen; daarna haalt de site de data uit de adresbalk, zodat verversen het niet nog eens toevoegt.

**Alles wat binnenkomt is onbetrouwbaar.** Een bestand of link kan door iedereen gemaakt zijn. `parseProject` laat daarom alleen door wat de site verwacht: elke cel wordt tekst, rijen krijgen precies zoveel cellen als er kolommen zijn, een kolom verwijst alleen naar een groep die bestaat, en grafieken, tabellen en toetsen alleen naar een dataset die bestaat. Sleutels als `__proto__` vallen weg op elke diepte. Er zijn grenzen aan grootte (50 MB tekst, 200 000 rijen, 2000 kolommen), ook bij het uitpakken van een link, zodat een kleine link niet tot iets enorms kan uitpakken. Een geïmporteerd project krijgt een nieuw id en, als de naam al bestaat, "(2)" erachter; het overschrijft nooit iets.

**Word.** De bibliotheek `docx` (MIT) maakt het bestand in de browser. Hij laadt pas als iemand op de knop drukt, zodat de site niet trager opent. Per dataset komen achter elkaar: de notities (uit te zetten), de ingevoerde gegevens (aan te zetten), de tabellen, de grafieken als PNG van 15 cm bij 300 dpi, en de toetsen met tabel en zin. Daarna de figuren. Tabellen en figuren zijn doorlopend genummerd ("Tabel 1.", "Figuur 1."), met het onderschrift of anders de naam. Tabellen hebben alleen lijnen boven, onder de kop en onder, zoals in de site. Elke uitvoer houdt zijn eigen taal en decimaalteken.

**Notities** horen bij een dataset en staan als gewone tekst in het project. Ze gaan mee in het projectbestand, de link en (als aangevinkt) het Word-verslag, en vallen onder ongedaan maken.

## Overwogen opties

- **Het Excel-reservebestand als projectbestand gebruiken**: afgewezen. Daar passen grafieken, toetsen en figuren niet in zonder een eigen indeling die Excel-gebruikers in de war brengt. De Excel-reservekopie blijft bestaan.
- **Een eigen compressie of een bibliotheek als lz-string voor de link**: afgewezen. `CompressionStream` zit in alle huidige browsers en comprimeert beter.
- **Het Word-verslag als HTML met de extensie .doc**: afgewezen. Word opent dat met waarschuwingen en zet plaatjes niet goed in het bestand.
- **Een gedeelde link meteen openen zonder te vragen**: afgewezen. Dan kan een link ongemerkt projecten toevoegen.

## Gevolgen

Een projectbestand bevat alle ingevoerde data; de site zegt bij de link dat iedereen met de link de data ziet. Het Word-bestand gebruikt Times New Roman 12; wie een ander lettertype wil, past de stijl in Word aan.
