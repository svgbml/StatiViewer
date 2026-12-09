# StatiViewer

Site: https://svgbml.github.io/StatiViewer/

## Lokaal draaien

Nodig: Node.js 24 of nieuwer.

```bash
npm install
npm run dev     # ontwikkelserver op http://localhost:5173/StatiViewer/
npm test        # tests met Vitest
npm run build   # bouwt de site in dist/
```

Bij elke push naar `main` bouwt GitHub Actions de site en publiceert hem op GitHub Pages. Dependabot houdt de npm-pakketten en de Actions wekelijks bij.
