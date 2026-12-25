// « Archiver l'onglet » in the command bar: found by the words a person types to close, and no command is offered for letters scattered in its name.

import { afterEach, describe, expect, it } from 'vitest'
import { actionToDispatch, rankCandidates } from './command-bar'
import { setLanguage } from './i18n'
import { createInitialState, reduce } from './sidebar'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://site.example/page' }, ctx)
const actions = (query: string): string[] => rankCandidates(query, state, [], [], [], { platform: 'darwin' }).flatMap((c) => (c.kind === 'action' ? [c.action] : []))

afterEach(() => setLanguage('fr'))

describe('the command bar and closing a tab', () => {
  it.each(['fermer', 'archiver', 'quitter'])('offers to archive the tab for « %s »', (word) => {
    setLanguage('fr')
    expect(actions(word)).toContain('close-tab')
  })

  it('does it as ⌘W does', () => {
    expect(actionToDispatch('close-tab', state)).toEqual({ type: 'tab/close', id: state.tabs.at(-1)!.id })
  })

  it('does not offer the downloads for « thème »', () => {
    setLanguage('fr')
    expect(actions('thème')).not.toContain('downloads')
    expect(actions('thème')).toContain('edit-theme')
  })

  it('puts the commands whose name begins with the text first', () => {
    setLanguage('fr')
    expect(actions('capturer')[0]).toBe('capture')
  })
})
