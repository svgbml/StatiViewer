import { store } from '../store'
import { ProjectFileError, parseProject } from './projectFile'

/** Opent een projectbestand als nieuw project. Geeft de foutcode terug, of null als het lukte. */
export async function openProjectFile(file: File): Promise<ProjectFileError['code'] | null> {
  try {
    if (file.size > 50_000_000) return 'tooLarge'
    store.add(parseProject(await file.text()))
    return null
  } catch (e) {
    return e instanceof ProjectFileError ? e.code : 'broken'
  }
}
