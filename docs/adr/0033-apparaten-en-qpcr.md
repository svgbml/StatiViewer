# Meer apparaten en qPCR (v0.41.0)

**Exports herkennen.** `src/data/instruments.ts` kijkt bij plakken, CSV of Excel eerst of de tabel van een bekend apparaat komt. Pas daarna zoekt de site het grootste getallenblok (ADR 0018). Wordt een export herkend, dan meldt de site wat er gevonden is. Met ‘Toch alles inlezen’ krijg je het bestand zoals het is.

- **qPCR**: een kopregel met een kolom voor het monster (`Sample`, `Sample Name`), een kolom voor het gen (`Target`, `Target Name`, `Gene`, `Detector`) en een Cq-kolom. Die kolom heet `Cq`, `Ct`, `CT` of `Cт`: QuantStudio gebruikt soms een Cyrillische т. `Cq Mean` en `Ct SD` tellen niet als Cq-kolom. Dit dekt Bio-Rad CFX (*Quantification Cq Results*, met een lege eerste kolom) en QuantStudio (kopregels met `*`, een sectie `[Results]`, en `Well` naast `Well Position`). De tabel eindigt bij de volgende sectie. Wells met `Omit = true` vallen weg. `Undetermined` en `NaN` worden een lege cel, en welke wells dat zijn staat in de notities. De kolommen heten daarna Well, Monster, Target, Taak en Cq.
- **HPLC en GC**: een piektabel met een kolom voor de retentietijd (`R.Time`, `RetTime [min]`, `Retention Time`, `RT`) en een kolom `Area`. Zo werken Shimadzu LabSolutions (`[Peak Table(Detector A)]`) en Agilent ChemStation. De retentietijd krijgt de eenheid min (of s) en `Area%` wordt `Area (%)`. Staan er meer tabellen in het bestand (meer detectoren), dan leest de site de eerste en meldt hoeveel er nog zijn.
- **ImageJ en Fiji**: een Results-tabel met een eerste kolom zonder kop die 1, 2, 3, … telt, en kolommen als Area, Mean, IntDen. De rijnummerkolom vervalt.

**Relatieve expressie.** Heeft een dataset kolommen voor monster, gen en Cq (geïmporteerd of zelf getypt), dan toont het statistiekpaneel de qPCR-kaart (`src/stats/qpcr.ts`). Je kiest referentiegen(en) en een controlemonster; een bekend huishoudgen zoals GAPDH of ACTB is het voorstel. Per monster en gen geeft de kaart Cq ± SD van de technische herhalingen, ΔCt, ΔΔCt en de fold change. Wells met taak NTC, standaard of negatieve controle tellen niet mee.

- Zonder efficiënties is dit de ΔΔCt-methode van Livak en Schmittgen: 2^−ΔΔCt.
- Met een efficiëntie per gen wordt het de methode van Pfaffl: E_doel^(Cq controle − Cq monster) gedeeld door E_ref^(…). In de tooltip staat hoe je E uit de helling van een standaardreeks haalt: E = 10^(−1/helling) − 1.
- Bij meer referentiegenen telt het gemiddelde van de log-verhoudingen, dus het geometrisch gemiddelde, zoals in geNorm. Met E = 2 is dat hetzelfde als het gemiddelde van hun Cq.
- Het bereik is 2^−(ΔΔCt ± SD), met de SD van ΔCt uit de technische herhalingen. Dat is de gangbare weergave; de onzekerheid van de controle zit er niet in.
- Herhalingen die meer dan 0,5 cyclus uiteenlopen worden oranje.
- ‘Als dataset met grafiek’ maakt een tabel met monsters als rijen en genen als kolommen, met een staafgrafiek.
- De keuzes staan in `Dataset.qpcr`.

Getest tegen een handberekening (ΔΔCt −2,9 → 7,46; met 90 % voor het doelgen 6,53) en met twee referentiegenen.

**Plaatindeling ontwerpen.** Het plaatscherm (ADR 0018) heeft een ontwerpmodus zonder meetwaarden: kies een formaat van 6 tot 384 wells en wijs standaarden, blanco's en monsters toe. ‘Werkblad afdrukken’ maakt een A4 (liggend) met de plaat, regels voor datum en naam, en per waarde de wells. De HTML wordt ge-escapet en via een verborgen iframe afgedrukt (`src/print.ts`, ook gebruikt door het verslag). ‘Indeling bewaren’ zet de indeling in `Project.plateLayouts`. Na de meting kies je haar terug bij een plaat van hetzelfde formaat.
