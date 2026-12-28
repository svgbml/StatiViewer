// Link naar een vooraf ingevuld GitHub-bericht. De gebruiker leest het daar na en verstuurt het zelf.
// Er gaat niets uit het project mee: alleen naam en versie, browser en systeem, en de taal.
const BROWSERS: [string, RegExp][] = [
  ['Edge', /Edg\w*\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari/],
]
const SYSTEMS: [string, RegExp][] = [
  ['Android', /Android/],
  ['iPhone/iPad', /iPhone|iPad/],
  ['Windows', /Windows/],
  ['macOS', /Macintosh/],
  ['Linux', /Linux|CrOS/],
]

export function feedbackUrl(text: { question: string; public: string }, version: string, lang: string, ua: string): string {
  const browser = BROWSERS.map(([name, re]) => (ua.match(re) ? `${name} ${ua.match(re)![1]}` : '')).find(Boolean) ?? '?'
  const system = SYSTEMS.find(([, re]) => re.test(ua))?.[0]
  const body = `**${text.question}**\n\n\n\n_${text.public}_\n\n---\nStatiViewer ${version}\n${browser}${system ? `, ${system}` : ''}\n${lang}\n`
  return `https://github.com/svgbml/StatiViewer/issues/new?body=${encodeURIComponent(body)}`
}
