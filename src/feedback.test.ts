import { expect, test } from 'vitest'
import { feedbackUrl } from './feedback'

test('het bericht bevat alleen versie, browser, systeem en taal', () => {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'
  const url = new URL(feedbackUrl({ question: 'Wat?', public: 'Openbaar.' }, 'v1.2.3', 'nl', ua))
  expect(url.pathname).toBe('/svgbml/StatiViewer/issues/new')
  expect([...url.searchParams.keys()]).toEqual(['body'])
  expect(url.searchParams.get('body')).toBe('**Wat?**\n\n\n\n_Openbaar._\n\n---\nStatiViewer v1.2.3\nEdge 140, Windows\nnl\n')
})
