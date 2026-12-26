// The sheet that reviews an extension (ExtensionReview.tsx), drawn with the real component: which sites it says the extension will act on, what it
// does not offer (a limit Electron cannot hold), and where the technical names of the permissions are.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { addedAccess, describeAccess, type ExtensionReviewRequest } from '@shared/extension-review'

vi.mock('./api', () => ({ api: () => ({ answerExtensionReview: () => undefined }) }))

import { ExtensionReview } from './ExtensionReview'

function sheet(review: ExtensionReviewRequest['review'], mode: ExtensionReviewRequest['mode']): string {
  const request: ExtensionReviewRequest = { id: 'r1', mode, extensionId: 'a'.repeat(32), profile: 'Perso', review }
  return renderToStaticMarkup(createElement(ExtensionReview, { request })).replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ')
}
const view = (manifest: Record<string, unknown>, mode: ExtensionReviewRequest['mode'] = 'install'): string => sheet({ name: 'Surligneur', version: '2.1.0', description: '', ...describeAccess(manifest) }, mode)
/** What is read at first: the sheet without what is folded under « Détails techniques ». */
const unfolded = (markup: string): string => markup.replace(/<details[\s\S]*?<\/details>/, '')

const EVERYWHERE = { host_permissions: ['<all_urls>'], permissions: ['tabs', 'storage'], optional_permissions: ['downloads', 'history'] }

describe('the sites of an extension in the review sheet', () => {
  it('asks the question, answers it once, and offers no choice that could not be held', () => {
    const markup = view(EVERYWHERE)
    expect(markup).toContain('Sur quels sites pourra-t-elle agir ?')
    expect(markup).toContain('Sur tous les sites')
    expect(markup).toContain('mots de passe saisis compris')
    expect(markup).toContain('Lucium ne peut pas la limiter à certains sites')
    expect(markup).not.toMatch(/type="radio"|role="radio"/)
    // Said once: no red banner repeating it, no « Accès étendu » beside the site line.
    expect(markup).not.toContain('lu-banner')
    expect(markup.split('Sur tous les sites')).toHaveLength(2)
  })

  it('names the sites of an extension that asks for some', () => {
    const markup = view({ host_permissions: ['https://example.test/*'] })
    expect(markup).toContain('example.test')
    expect(markup).not.toContain('Sur tous les sites')
  })

  it.each(['install', 'update', 'optional'] as const)('says which sites and that Lucium cannot limit them, whatever is asked (%s)', (mode) => {
    for (const [manifest, sites] of [[EVERYWHERE, 'Sur tous les sites'], [{ host_permissions: ['https://example.test/*'] }, 'example.test']] as const) {
      const markup = unfolded(view(manifest, mode))
      expect(markup.includes('Sur quels sites pourra-t-elle agir ?')).toBe(mode === 'install')
      expect(markup).toContain(sites)
      expect(markup).toContain('Lucium ne peut pas la limiter à certains sites')
    }
  })

  it.each([['update', 'La version 2 demande des accès que la version installée n’avait pas :'], ['optional', 'Cette extension demande, en plus de ce qu’elle a déjà :']] as const)('says that a site alone is added, and does not pass it off as the whole list (%s)', (mode, intro) => {
    const access = (hosts: string[]) => ({ name: 'Surligneur', version: '2', host_permissions: hosts })
    const review = addedAccess(access(['https://a.test/*']), access(['https://a.test/*', 'https://b.test/*']))!
    const markup = unfolded(sheet(review, mode))
    expect(markup).toContain(intro)
    expect(markup.indexOf(intro)).toBeLessThan(markup.indexOf('b.test'))
    expect(markup.split(intro)).toHaveLength(2)
    expect(markup).not.toContain('a.test')
    expect(markup).not.toContain('Sur quels sites')
  })

  it('keeps the warning of an update that asks for more', () => {
    expect(view(EVERYWHERE, 'update')).toContain('lu-banner')
  })

  it('says what it will do in sentences, the names of the permissions folded under the details', () => {
    const markup = view(EVERYWHERE)
    expect(markup).toContain('Elle pourra aussi')
    expect(unfolded(markup)).not.toMatch(/>(tabs|storage)</)
    expect(markup).toContain('<summary>Détails techniques (noms des autorisations, 2 facultatives)</summary>')
    expect(markup).toMatch(/<details[\s\S]*>tabs<[\s\S]*<\/details>/)
    expect(markup).not.toContain('<details open')
  })

  it('puts the profile in the head and names what the button adds', () => {
    const markup = view(EVERYWHERE)
    expect(markup).toContain('Version 2.1.0 · Chrome Web Store · profil « Perso » seulement')
    expect(markup).toMatch(/data-action="allow"[^>]*>Ajouter l’extension<\/button>/)
  })

  it('shows no question for an extension that reaches no site', () => {
    const markup = view({ permissions: ['storage'] })
    expect(markup).not.toContain('Sur quels sites')
    expect(markup).not.toContain('Lucium ne sait pas la limiter')
  })
})

describe('what the review sheet starts on and says last', () => {
  it.each([['install', EVERYWHERE], ['install', { permissions: ['storage'] }], ['update', EVERYWHERE], ['optional', EVERYWHERE]] as const)('puts the focus on the refusal, never on the yes, and says where to switch the extension off (%s)', (mode, manifest) => {
    const markup = view(manifest, mode)
    expect(markup).toMatch(/data-autofocus="true"[^>]*data-action="refuse"/)
    expect(markup).not.toMatch(/data-autofocus="true"[^>]*data-action="allow"/)
    expect(markup).toContain('Vous pourrez la désactiver ensuite dans Réglages › ')
  })

  it('says in one sentence each what an extension of every site can do, and that Lucium cannot limit it', () => {
    const markup = view(EVERYWHERE)
    expect(markup).toContain('Elle pourra lire et modifier toutes les pages, mots de passe saisis compris.')
    expect(markup).toContain('Lucium ne peut pas la limiter à certains sites.')
  })
})
