// The entry that shows a finished download in the file manager: named in the language of the interface at the time the menu opens,
// even when the platform was made before the language was set.

import { setLanguage, SOURCE_LANGUAGE, type Language } from '@shared/i18n'
import type { PlatformId } from '@shared/platform'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPlatform, type Platform } from '../platform'
import '../catalogues'
import { downloadMenuItems } from './context-menu-download'

const current = vi.hoisted(() => ({ platform: null as unknown }))
vi.mock('electron', () => ({ clipboard: {}, shell: {} }))
vi.mock('../platform', async (original) => ({ ...(await original<object>()), currentPlatform: () => current.platform as Platform }))

afterEach(() => setLanguage(SOURCE_LANGUAGE))

function copiesLink(patch: object): boolean | undefined {
  current.platform = createPlatform('darwin')
  const browser = { snapshot: () => ({ downloads: [{ id: 'dl-1', state: 'completed', filename: 'a.pdf', path: '/dl/a.pdf', url: 'https://site.example/a.pdf', ...patch }] }), isPrivate: () => false }
  const store = { get: () => ({ settings: { downloadPause: false, downloadResume: false, openWithMemory: false, openWithApps: {} } }) }
  return downloadMenuItems({ kind: 'download', id: 'dl-1' }, browser as never, store as never).find((item) => item.label === 'Copier le lien de téléchargement')?.enabled
}

/** The labels of the menu of a finished download, the platform being made while the interface is still in French. */
function labels(id: PlatformId, language: Language): string[] {
  setLanguage(SOURCE_LANGUAGE)
  current.platform = createPlatform(id)
  setLanguage(language)
  const browser = { snapshot: () => ({ downloads: [{ id: 'dl-1', state: 'completed', filename: 'a.pdf', path: '/dl/a.pdf', url: 'https://site.example/a.pdf' }] }), isPrivate: () => false }
  const store = { get: () => ({ settings: { downloadPause: false, downloadResume: false, openWithMemory: false, openWithApps: {} } }) }
  return downloadMenuItems({ kind: 'download', id: 'dl-1' }, browser as never, store as never).map((item) => item.label ?? '')
}

const REVEAL: Record<PlatformId, Record<Language, string>> = {
  linux: { fr: 'Afficher dans le dossier', en: 'Show in Folder', es: 'Mostrar en la carpeta' },
  darwin: { fr: 'Afficher dans le Finder', en: 'Show in Finder', es: 'Mostrar en el Finder' },
  win32: { fr: 'Afficher dans l’Explorateur de fichiers', en: 'Show in File Explorer', es: 'Mostrar en el Explorador de archivos' }
}

describe('the download menu names the file manager in the language of the interface', () => {
  const cases = (Object.keys(REVEAL) as PlatformId[]).flatMap((id) => (['fr', 'en', 'es'] as const).map((language) => [id, language] as const))

  it.each(cases)('%s, %s', (id, language) => {
    expect(labels(id, language)).toContain(REVEAL[id][language])
  })
})

describe('« Relancer le téléchargement »', () => {
  it('is there for a file that was cut and can be asked again, with no setting, and asks the browser for it', () => {
    current.platform = createPlatform('darwin')
    const retryDownload = vi.fn(async () => undefined)
    const entry = (patch: object) => {
      const browser = { snapshot: () => ({ downloads: [{ id: 'dl-1', state: 'interrupted', filename: 'a.zip', path: '/dl/a.zip', url: 'https://site.example/a.zip', ...patch }] }), isPrivate: () => false, retryDownload }
      const store = { get: () => ({ settings: { downloadPause: false, downloadResume: false, openWithMemory: false, openWithApps: {} } }) }
      return downloadMenuItems({ kind: 'download', id: 'dl-1' }, browser as never, store as never).find((item) => item.label === 'Relancer le téléchargement')
    }
    expect([entry({}), entry({ retryable: false }), entry({ retryable: true, state: 'completed' })]).toEqual([undefined, undefined, undefined])
    ;(entry({ retryable: true })!.click as () => void)()
    expect(retryDownload).toHaveBeenCalledWith('dl-1')
  })
})

describe('« Copier le lien de téléchargement »', () => {
  it('is greyed for a file of an earlier launch, whose address was kept without its query', () => {
    expect(copiesLink({})).toBe(true)
    expect(copiesLink({ kept: true })).toBe(false)
  })
})
