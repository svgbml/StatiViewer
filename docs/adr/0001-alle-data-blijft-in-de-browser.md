# Alle data blijft in de browser

> Aangevuld door [ADR 0006](0006-delen-zonder-eigen-server.md): delen via een link, een projectbestand en eigen cloudopslag mogen wel, want StatiViewer slaat dan zelf niets op.

StatiViewer draait als statische site op GitHub Pages, zonder server, database of accounts. Datasets zijn van de gebruiker. Daarom gebeurt alle verwerking in de browser en worden projecten alleen daar automatisch bewaard. Er is bewust geen projectbestand en geen synchronisatie tussen apparaten. Wie werk wil meenemen of veiligstellen, exporteert een dataset als CSV of Excel en laadt die later weer in.

## Overwogen opties

- **Projectbestand opslaan en openen**: afgewezen. Bewaren in de browser plus CSV/Excel-export is genoeg.
- **Backend met accounts (bijvoorbeeld Supabase)**: afgewezen. Dan verlaat data de browser van de gebruiker, en komen er inlog, opslagkosten en privacyvragen bij.

## Gevolgen

Werk is gebonden aan één browser op één apparaat. Het is weg als de browsergegevens worden gewist.
