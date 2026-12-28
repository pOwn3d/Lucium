import { t } from '@shared/i18n'
import { describe, expect, it } from 'vitest'
import { ExportCryptoError } from './export-crypto'
import { vaultErrorMessage } from './vault-crypto'

describe('vaultErrorMessage', () => {
  it('has a sentence for a passphrase that is too common', () => {
    expect(vaultErrorMessage(new ExportCryptoError('common-passphrase', 'passphrase too common'))).toBe(t('passwords.la-phrase-est-trop-courante'))
  })
})
