// The help page as the main process serves it: the README in the language of the interface, read from the application's resources (or the folder of the
// project in development). Nothing here reaches the network.

import { app, clipboard } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { helpCode, helpDocument, type HelpDocument } from '@shared/help-document'
import { getLanguage, type Language } from '@shared/i18n'
import { isBuiltApp } from '../runtime'

/** The README « Premiers pas » shows: the French one in a French interface, the English one otherwise. Both ship in the resources. */
export function gettingStartedFile(language: Language): string {
  return language === 'fr' ? 'README.fr.md' : 'README.md'
}

/** The folder of the guides. */
export function documentationFolder(): string {
  return join(isBuiltApp() ? process.resourcesPath : app.getAppPath(), 'docs')
}

export function gettingStartedPath(): string {
  return join(isBuiltApp() ? documentationFolder() : app.getAppPath(), gettingStartedFile(getLanguage()))
}

/** The help in the language of the interface, or null when its file cannot be read (the page says so). */
export async function readHelp(): Promise<HelpDocument | null> {
  try {
    return helpDocument(await readFile(gettingStartedPath(), 'utf8'))
  } catch (error) {
    console.error('[help] the README could not be read:', error)
    return null
  }
}

/** Puts the n-th block of code of the help on the clipboard. False when there is no such block. */
export async function copyHelpCode(index: unknown): Promise<boolean> {
  if (typeof index !== 'number' || !Number.isSafeInteger(index)) return false
  const doc = await readHelp()
  const text = doc === null ? null : helpCode(doc, index)
  if (text === null) return false
  await clipboard.writeText(text)
  return true
}
