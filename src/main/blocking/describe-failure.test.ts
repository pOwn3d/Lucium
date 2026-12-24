// What a failed download of a filter list says: a cause in plain words, never the code of Chromium's network stack.

import { describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { describeFailure } from './list-updater'

describe('describeFailure', () => {
  it.each([
    ['net::ERR_INTERNET_DISCONNECTED', 'list-updater.serveur-introuvable-pas-de-connexion'],
    ['net::ERR_NAME_NOT_RESOLVED', 'list-updater.serveur-introuvable-pas-de-connexion'],
    ['net::ERR_CONNECTION_RESET', 'list-updater.connexion-refusee-ou-interrompue'],
    ['net::ERR_TIMED_OUT', 'list-updater.delai-depasse'],
    ['net::ERR_NETWORK_CHANGED', 'list-updater.erreur-reseau'],
    ['net::ERR_PROXY_CONNECTION_FAILED', 'list-updater.erreur-reseau'],
    ['net::ERR_HTTP2_PROTOCOL_ERROR', 'list-updater.erreur-reseau']
  ] as const)('says %s in words', (message, key) => {
    setLanguage('fr')
    expect(describeFailure(new Error(message))).toBe(t(key))
  })

  it.each(['fr', 'en', 'es'] as const)('says any network code as a whole sentence in %s, and keeps the code in the log', (language) => {
    setLanguage(language)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const said = describeFailure(new Error('net::ERR_SSL_PROTOCOL_ERROR'))
    expect(said).not.toContain('net::')
    expect(said).toMatch(/\.$/)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('net::ERR_SSL_PROTOCOL_ERROR'))
    warn.mockRestore()
  })
})
