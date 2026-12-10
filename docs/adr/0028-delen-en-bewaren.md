# Delen en bewaren: versiegeschiedenis, prullenbak en labels

**Versiegeschiedenis per project, alleen in deze browser.** `versions.ts` bewaart na een geslaagde opslag een versie, maar hoogstens één per tien minuten en alleen als de inhoud echt veranderd is (de wijzigdatum telt niet mee). Zo ontstaat geen versie bij elke toetsaanslag; voor kleine stappen is er al ‘ongedaan maken’.
- Een versie is het projectbestand (zoals bij ‘Project bewaren’), gecomprimeerd met fflate, in IndexedDB onder `stativiewer-versions:<id>`. Bij terugzetten gaat het door dezelfde controle als een geïmporteerd bestand (`parseProject`), dus een beschadigde versie kan het project niet kapotmaken.
- Hoogstens 40 versies per project. Bij meer valt eerst de oudste versie zonder naam weg; een versie met een eigen naam blijft het langst.
- Terugzetten bewaart eerst de huidige stand als versie ‘Voor het terugzetten’. Terugzetten is daarmee zelf ook terug te draaien. ‘Als kopie openen’ laat het project zelf ongemoeid.
- Versies staan los van het project en gaan niet mee in een projectbestand of link. Een link of bestand is bedoeld om te delen, niet om iemands hele geschiedenis mee te sturen.

**Prullenbak in plaats van meteen weg.** Verwijderen zet een project 30 dagen in de prullenbak; daarna verdwijnt het bij het openen van de site. Terugzetten geeft het dezelfde id (zodat de versies er weer bij horen) en een vrije naam als er intussen een project met dezelfde naam is. ‘Definitief verwijderen’ vraagt om bevestiging en wist ook de versies. Dertig dagen is gelijk aan de prullenbak van Google Drive en OneDrive, waar studenten aan gewend zijn.

**Labels in plaats van mappen.** Een project kan meerdere labels hebben (bijvoorbeeld ‘Blok 2’ en ‘Microbiologie’); een map dwingt één plek af. Boven de lijst staan de labels als filter. Labels worden opgeschoond: spaties eraf, hoogstens 40 tekens, geen dubbele (hoofdletters tellen niet), hoogstens 20 per project. Ze gaan wel mee in een projectbestand en link.

**Ongedaan maken herstelt nu ook schema's en labels.** De momentopname voor ‘ongedaan maken’ nam de schema's (v0.34.0) nog niet mee; dat is hier rechtgezet.

**Wat niet gebouwd is, en waarom.**
- Delen via een link (85) bestond al sinds v0.8.0, zie [ADR 0006](0006-delen-zonder-eigen-server.md).
- Opslaan in Google Drive of OneDrive (87) en samen tegelijk werken (86) zijn op verzoek overgeslagen. Drive en OneDrive vragen een geregistreerde app met OAuth-toestemming bij Google en Microsoft; samen werken vraagt een dienst die berichten doorgeeft. Beide passen niet bij een site zonder eigen server. Een projectbestand bewaren in een gesynchroniseerde map van Drive of OneDrive werkt wel al.
