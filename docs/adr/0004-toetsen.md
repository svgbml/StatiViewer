# Toetsen: Welch als standaard, geen Yates-correctie, sterretjes tegen de eerste staaf

De t-toets voor twee onafhankelijke groepen is standaard de Welch-toets, die geen gelijke varianties aanneemt; met een vakje kan de gebruiker de Student-toets kiezen. De chi-kwadraattoets rekent zonder Yates-correctie, ook bij een 2×2-tabel, en meldt het als een verwacht aantal kleiner is dan 5. Sterretjes in een staafdiagram vergelijken elke staaf met de eerste staaf (Welch, op de herhalingen van die rijen), zonder correctie voor meerdere vergelijkingen; de site zegt dat erbij. De kansverdelingen komen uit jStat, de toetsgrootheden rekenen we zelf.

## Overwogen opties

- **Student als standaard**: afgewezen. Welch is bijna even sterk bij gelijke varianties en veel beter als die verschillen.
- **Yates-correctie bij 2×2** (zoals SciPy standaard doet): afgewezen. De correctie is omstreden en maakt de uitkomst anders dan in de meeste lesboeken en in Excel.
- **Alle paren vergelijken met een correctie (Tukey, Bonferroni)**: uitgesteld. Een vergelijking met een controle (de eerste staaf) past bij de meeste practica.

## Gevolgen

Wie de chi-kwadraattoets van SciPy wil narekenen, moet `correction=False` gebruiken. Bij veel staven is de kans op een toevallig sterretje groter; dat staat in de uitleg onder het vakje.
