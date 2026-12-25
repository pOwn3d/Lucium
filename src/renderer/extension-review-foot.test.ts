// The foot of the sheet that reviews an extension: only a permission an installed extension asks for has one (the profile it holds for, where it is taken
// back). Drawn here for real, with its channel replaced.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { ExtensionReviewRequest } from '@shared/extension-review'

vi.mock('./api', () => ({ api: () => ({ answerExtensionReview: () => undefined }) }))

import { ExtensionReview } from './ExtensionReview'

afterEach(() => setLanguage('fr'))

const request = (mode: 'install' | 'update' | 'optional', optionalCount: number): ExtensionReviewRequest => ({
  id: 'r1',
  mode,
  extensionId: 'a'.repeat(32),
  profile: 'Perso',
  review: { name: 'Exemple', version: '1.0', description: '', permissions: [], sites: { scope: 'none' } as ExtensionReviewRequest['review']['sites'], optionalCount, broad: false, warning: '' }
})

/** The text of the foot, with ordinary spaces in place of the non-breaking ones the French typography puts in. */
function foot(mode: 'install' | 'update' | 'optional', optionalCount: number): string {
  const markup = renderToStaticMarkup(createElement(ExtensionReview, { request: request(mode, optionalCount) }))
  const found = /<p class="ext-foot ext-held">([\s\S]*?)<\/p>/.exec(markup)
  expect(found, markup).not.toBeNull()
  return found![1]!.replaceAll(' ', ' ').replaceAll(' ', ' ')
}

describe('the foot of the extension review', () => {
  it('has no foot for an installation or an update: the profile is in the head, the facultative permissions under the details', () => {
    for (const mode of ['install', 'update'] as const) {
      const markup = renderToStaticMarkup(createElement(ExtensionReview, { request: request(mode, 2) }))
      expect(markup).not.toContain('ext-held')
      // Nothing to fold without a permission, a site or a facultative one.
      expect(markup).toContain('<details')
    }
  })

  it('says, for a permission an installed extension asks for, the profile it will hold for and where it is taken back, and never the store nor an installation', () => {
    expect(foot('optional', 0)).toBe('L’autorisation vaudra pour le profil « Perso » seulement. Vous pourrez la retirer dans la page Extensions.')
    const markup = renderToStaticMarkup(createElement(ExtensionReview, { request: request('optional', 0) })).replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ')
    expect(markup).toContain('Autoriser « Exemple » ?')
    expect(markup).toContain('data-width="460"')
    expect(markup).toContain('Cette extension demande, en plus de ce qu’elle a déjà :')
    expect(markup).toContain('<p class="ext-sub">Version 1.0</p>')
    expect(markup).toMatch(/<button[^>]*data-action="allow"[^>]*>Autoriser<\/button>/)
    expect(markup).toMatch(/<button[^>]*data-action="refuse"[^>]*>Refuser<\/button>/)
    expect(markup).not.toContain('Chrome Web Store')
    expect(markup).not.toContain('Ajouter')
    setLanguage('en')
    expect(foot('optional', 0)).toBe('The permission will apply to the profile “Perso” only. You can take it back on the Extensions page.')
  })
})
