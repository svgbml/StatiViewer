/** Opdrachtenmenu (Ctrl+K, v0.38.0, ADR 0030): zoeken en sorteren van opdrachten. */
export interface Command {
  id: string
  group: 'go' | 'make' | 'view' | 'help' | 'project'
  label: string
  /** Extra zoekwoorden, bijvoorbeeld het Engelse woord of een synoniem. */
  keywords?: string
  /** Sneltoets om te tonen, zoals 'Ctrl+Z'. */
  keys?: string
  run: () => void
}

/** Kleine letters zonder accenten, zodat 'formule' ook 'formulé' vindt. */
export function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * Hoe goed een opdracht bij de zoektekst past: elk woord moet ergens voorkomen. Een treffer aan het begin
 * van de naam telt het zwaarst, dan aan het begin van een woord, dan ergens in de naam, dan in de zoekwoorden.
 * Geeft -1 als een woord nergens voorkomt.
 */
export function score(c: Pick<Command, 'label' | 'keywords'>, query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (!words.length) return 0
  const label = normalize(c.label)
  const extra = normalize(c.keywords ?? '')
  let total = 0
  for (const w of words) {
    if (label.startsWith(w)) total += 8
    else if (new RegExp(`(^|[\\s(/:-])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(label)) total += 5
    else if (label.includes(w)) total += 3
    else if (extra.includes(w)) total += 1
    else return -1
  }
  return total
}

export function rankCommands<C extends Pick<Command, 'label' | 'keywords'>>(commands: C[], query: string, limit = 50): C[] {
  if (!query.trim()) return commands.slice(0, limit)
  return commands
    .map((c, i) => ({ c, i, s: score(c, query) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.c)
}
