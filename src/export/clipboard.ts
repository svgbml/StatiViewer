/**
 * Browsers halen de resolutie uit een PNG op het klembord, en Word rekent dan met 96 dpi.
 * Met twee keer zoveel pixels blijft de afbeelding scherp; Word maakt hem zelf passend op de pagina.
 */
export const COPY_DPI = 192

/** Zet een PNG op het klembord. De blob mag nog worden gemaakt: Safari wil de aanroep meteen bij de klik. */
export async function copyImage(png: Promise<Blob>) {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('Klembord niet beschikbaar')
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
}
