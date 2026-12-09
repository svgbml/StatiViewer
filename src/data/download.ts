/** Laat de browser een bestand opslaan. Er gaat niets naar een server. */
export function download(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Een bestandsnaam zonder tekens die Windows niet toestaat. */
export function fileName(name: string, ext: string) {
  return `${name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'dataset'}.${ext}`
}
