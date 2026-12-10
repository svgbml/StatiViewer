import { describe, expect, it } from 'vitest'
import { normalize, rankCommands, score } from './commands'

const cmds = [
  { label: 'Nieuwe grafiek', keywords: 'new chart' },
  { label: 'Ga naar: Groeicurve', keywords: 'dataset' },
  { label: 'Donkere modus', keywords: 'dark theme' },
  { label: 'Uitleg: woordenlijst', keywords: 'glossary' },
  { label: 'Formulé test', keywords: '' },
]

describe('opdrachten zoeken', () => {
  it('zonder accenten en hoofdletters', () => expect(normalize('Formulé')).toBe('formule'))
  it('begin van de naam telt het zwaarst', () => {
    expect(score(cmds[0]!, 'nieuw')).toBeGreaterThan(score(cmds[1]!, 'groei'))
    expect(rankCommands(cmds, 'gr').map((c) => c.label)).toEqual(['Nieuwe grafiek', 'Ga naar: Groeicurve'])
  })
  it('elk woord moet voorkomen', () => {
    expect(rankCommands(cmds, 'nieuwe tabel')).toEqual([])
    expect(rankCommands(cmds, 'ga groei').map((c) => c.label)).toEqual(['Ga naar: Groeicurve'])
  })
  it('zoekwoorden in een andere taal', () => {
    expect(rankCommands(cmds, 'dark').map((c) => c.label)).toEqual(['Donkere modus'])
    expect(rankCommands(cmds, 'glossary').map((c) => c.label)).toEqual(['Uitleg: woordenlijst'])
  })
  it('accenten en tekens in de zoektekst', () => {
    expect(rankCommands(cmds, 'formule').map((c) => c.label)).toEqual(['Formulé test'])
    expect(rankCommands(cmds, '(')).toEqual([])
  })
  it('lege zoektekst geeft alles in volgorde', () => expect(rankCommands(cmds, '  ')).toHaveLength(5))
})
